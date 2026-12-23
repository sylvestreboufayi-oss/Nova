'use strict';
// NOVA AI — serveur : sert l'interface et relaie OpenRouter sans exposer la clé.
const express = require('express');
const crypto = require('crypto');
const path = require('path');

const OR = 'https://openrouter.ai/api/v1';
const SESSION_MS = 7 * 24 * 3600 * 1000;

function createApp(env = process.env, fetchImpl = fetch) {
  const app = express();
  const KEY = env.OPENROUTER_API_KEY || '';
  const PASSWORD = env.ACCESS_PASSWORD || '';
  const SECRET = env.SESSION_SECRET || crypto.randomBytes(32).toString('hex');
  const TAVILY = env.TAVILY_API_KEY || '';
  app.disable('x-powered-by');
  if (env.TRUST_PROXY) app.set('trust proxy', Number(env.TRUST_PROXY));

  app.use((req, res, next) => {
    res.set({
      'X-Content-Type-Options': 'nosniff',
      'Referrer-Policy': 'no-referrer',
      'Content-Security-Policy': req.path === '/preview.html'
        ? "sandbox allow-scripts; default-src 'none'; script-src 'unsafe-inline'; style-src 'unsafe-inline'; img-src data:; frame-ancestors 'self'"
        : "frame-ancestors 'none'"
    });
    next();
  });

  // Limitation des requêtes (en mémoire, par adresse IP)
  function limit(max, windowMs) {
    const hits = new Map();
    return (req, res, next) => {
      const now = Date.now();
      if (hits.size > 5000) for (const [k, v] of hits) if (v.until < now) hits.delete(k);
      let h = hits.get(req.ip);
      if (!h || h.until < now) hits.set(req.ip, h = { n: 0, until: now + windowMs });
      if (++h.n > max) {
        res.set('Retry-After', String(Math.ceil((h.until - now) / 1000)));
        return res.status(429).json({ error: { message: 'Trop de requêtes, patiente un instant.' } });
      }
      next();
    };
  }

  const sign = v => crypto.createHmac('sha256', SECRET).update(v).digest('hex');
  const same = (a, b) => crypto.timingSafeEqual(Buffer.from(sign(a)), Buffer.from(sign(b)));
  function authed(req) {
    if (!PASSWORD) return true;
    const m = /(?:^|;\s*)nova_session=(\d+)\.([a-f0-9]{64})/.exec(req.headers.cookie || '');
    return !!m && Number(m[1]) > Date.now() && same(m[2], sign(m[1]));
  }
  const guard = (req, res, next) => authed(req) ? next() : res.status(401).json({ error: { message: 'Connexion requise.' }, auth: true });
  // Refuse les requêtes d'écriture venant d'un autre site
  function sameOrigin(req, res, next) {
    const origin = req.headers.origin;
    let ok = !origin;
    try { ok = ok || new URL(origin).host === req.headers.host; } catch (e) { ok = false; }
    if (!ok || !req.is('application/json')) return res.status(403).json({ error: { message: 'Requête refusée.' } });
    next();
  }
  const api = express.Router();
  api.use(limit(Number(env.RATE_LIMIT) || 60, 60000));
  api.use((req, res, next) => { res.set('Cache-Control', 'no-store'); next(); });

  api.get('/health', (req, res) => res.json({ server: true, hasKey: !!KEY, authRequired: !!PASSWORD, authed: authed(req), search: !!TAVILY }));

  api.post('/login', limit(8, 15 * 60000), sameOrigin, express.json({ limit: '2kb' }), (req, res) => {
    const given = String((req.body || {}).password || '');
    if (!PASSWORD || !same(given, PASSWORD)) return res.status(401).json({ error: { message: 'Mot de passe incorrect.' } });
    const exp = String(Date.now() + SESSION_MS);
    res.cookie('nova_session', exp + '.' + sign(exp), { httpOnly: true, sameSite: 'strict', secure: req.secure, maxAge: SESSION_MS });
    res.json({ ok: true });
  });
  api.post('/logout', sameOrigin, (req, res) => { res.clearCookie('nova_session'); res.json({ ok: true }); });

  async function relayJson(res, url, headers) {
    try {
      const r = await fetchImpl(url, { headers, signal: AbortSignal.timeout(20000) });
      res.status(r.status).json(await r.json());
    } catch (e) {
      res.status(502).json({ error: { message: 'Service injoignable.' } });
    }
  }
  const auth = () => ({ Authorization: 'Bearer ' + KEY });
  const needKey = (req, res, next) => KEY ? next() : res.status(503).json({ error: { message: 'OPENROUTER_API_KEY absente sur le serveur.' } });

  api.get('/models', guard, (req, res) => relayJson(res, OR + '/models', {}));
  api.get('/key', guard, needKey, (req, res) => relayJson(res, OR + '/key', auth()));

  api.post('/chat', guard, needKey, sameOrigin, express.json({ limit: '12mb' }), async (req, res) => {
    const problem = validateChat(req.body, env.ALLOW_PAID === 'true');
    if (problem) return res.status(400).json({ error: { message: problem } });
    const { model, messages, temperature, max_tokens, reasoning } = req.body;
    const controller = new AbortController();
    res.on('close', () => controller.abort());
    try {
      const upstream = await fetchImpl(OR + '/chat/completions', {
        method: 'POST',
        signal: controller.signal,
        headers: Object.assign({ 'Content-Type': 'application/json', 'X-Title': 'NOVA AI' }, auth()),
        body: JSON.stringify({ model, messages, temperature, max_tokens, reasoning: reasoning ? { effort: 'high' } : undefined, stream: true })
      });
      res.status(upstream.status).set('Content-Type', upstream.headers.get('content-type') || 'text/event-stream');
      res.flushHeaders();
      for await (const chunk of upstream.body) res.write(chunk);
      res.end();
    } catch (e) {
      if (res.headersSent) res.end();
      else res.status(502).json({ error: { message: 'OpenRouter injoignable.' } });
    }
  });

  api.get('/search', guard, async (req, res) => {
    const q = String(req.query.q || '').slice(0, 400);
    if (!TAVILY) return res.status(503).json({ error: { message: 'Aucun fournisseur de recherche configuré.' } });
    if (!q) return res.status(400).json({ error: { message: 'Question vide.' } });
    try {
      const r = await fetchImpl('https://api.tavily.com/search', {
        method: 'POST', signal: AbortSignal.timeout(20000),
        headers: { 'Content-Type': 'application/json', Authorization: 'Bearer ' + TAVILY },
        body: JSON.stringify({ query: q, max_results: 5 })
      });
      if (!r.ok) return res.status(502).json({ error: { message: 'Recherche refusée (' + r.status + ').' } });
      const data = await r.json();
      res.json({ results: (data.results || []).map(x => ({ title: x.title, url: x.url, text: String(x.content || '').slice(0, 1500) })) });
    } catch (e) {
      res.status(502).json({ error: { message: 'Recherche injoignable.' } });
    }
  });
  app.use('/api', api);

  // Seuls les fichiers de l'interface sont publics (jamais .env ni server.js)
  app.get(['/', '/index.html'], (req, res) => res.sendFile(path.join(__dirname, 'index.html')));
  app.get('/preview.html', (req, res) => res.sendFile(path.join(__dirname, 'preview.html')));
  for (const dir of ['css', 'js', 'vendor']) app.use('/' + dir, express.static(path.join(__dirname, dir)));

  app.use((err, req, res, next) => res.status(err.status || 500).json({ error: { message: err.status === 413 ? 'Message trop volumineux.' : 'Requête invalide.' } }));
  return app;
}

function validateChat(b, allowPaid) {
  if (!b || typeof b !== 'object') return 'Requête vide.';
  if (typeof b.model !== 'string' || !/^[\w.\/:-]{3,120}$/.test(b.model)) return 'Modèle invalide.';
  if (!allowPaid && !b.model.endsWith(':free') && b.model !== 'openrouter/free') return 'Seuls les modèles gratuits sont autorisés.';
  if (!Array.isArray(b.messages) || !b.messages.length || b.messages.length > 200) return 'Messages invalides.';
  const part = p => p && ((p.type === 'text' && typeof p.text === 'string') ||
    (p.type === 'image_url' && p.image_url && /^data:image\/(png|jpe?g|webp|gif);base64,/.test(p.image_url.url)));
  for (const m of b.messages) {
    if (!m || !['system', 'user', 'assistant'].includes(m.role)) return 'Rôle invalide.';
    if (typeof m.content !== 'string' && !(Array.isArray(m.content) && m.content.every(part))) return 'Contenu invalide.';
  }
  if (b.temperature !== undefined && !(b.temperature >= 0 && b.temperature <= 2)) return 'Température invalide.';
  if (b.max_tokens !== undefined && !(Number.isInteger(b.max_tokens) && b.max_tokens > 0 && b.max_tokens <= 32000)) return 'Limite de tokens invalide.';
  return null;
}

module.exports = { createApp, validateChat };

if (require.main === module) {
  try { process.loadEnvFile(path.join(__dirname, '.env')); } catch (e) { /* pas de fichier .env */ }
  const host = process.env.HOST || '127.0.0.1';
  const port = Number(process.env.PORT) || 3000;
  if (!['127.0.0.1', 'localhost', '::1'].includes(host) && !process.env.ACCESS_PASSWORD) {
    console.error('Refus de démarrer : définis ACCESS_PASSWORD avant d\'exposer le serveur (HOST=' + host + ').');
    process.exit(1);
  }
  createApp().listen(port, host, () => console.log('NOVA AI : http://' + host + ':' + port));
}

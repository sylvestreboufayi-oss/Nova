'use strict';
// Accès à OpenRouter : via le serveur NOVA si présent, sinon directement depuis le navigateur.
const API = (() => {
  const OR = 'https://openrouter.ai/api/v1';
  const state = { server: false, hasKey: false, authRequired: false, authed: false, search: false, models: [], status: {}, verified: false };
  const getKey = () => App.settings.key;
  const ready = () => state.server ? state.hasKey && state.authed : !!getKey();

  async function fail(res) {
    const body = await res.json().catch(() => ({}));
    const e = new Error((body.error && body.error.message) || 'Erreur ' + res.status);
    e.status = res.status; e.auth = body.auth;
    return e;
  }
  async function json(url, init) {
    const res = await fetch(url, init);
    if (!res.ok) throw await fail(res);
    return res.json();
  }
  async function detect() {
    try {
      const h = await json('api/health');
      if (h && h.server) Object.assign(state, h);
    } catch (e) { state.server = false; }
  }
  async function models() {
    const { data } = await json(state.server ? 'api/models' : OR + '/models');
    state.models = data.filter(m => m.id.endsWith(':free') && (!m.architecture || !m.architecture.output_modalities || m.architecture.output_modalities.indexOf('text') >= 0))
      .map(m => {
        const params = m.supported_parameters || [];
        return {
          id: m.id, name: m.name, provider: m.id.split('/')[0], description: m.description || '', context: m.context_length || 0, created: m.created || 0,
          images: !!(m.architecture && (m.architecture.input_modalities || []).indexOf('image') >= 0),
          reasoning: params.indexOf('reasoning') >= 0, tools: params.indexOf('tools') >= 0
        };
      });
    return state.models;
  }
  // Classement indicatif (contexte, capacités, date) : ce n'est pas une mesure de qualité.
  const score = m => Math.log2(m.context || 1) + (m.reasoning ? 3 : 0) + (m.tools ? 1 : 0) + m.created / 1.6e7 - /nano|mini\b|tiny|1b|3b|guard|safety|embed/i.test(m.id) * 8;
  function candidates(chosen, needImages) {
    const failed = id => state.status[id] && !state.status[id].ok;
    let pool = state.models.filter(m => !needImages || m.images).slice().sort((a, b) => score(b) - score(a)).map(m => m.id);
    pool = pool.filter(id => !failed(id)).concat(pool.filter(failed));
    const first = chosen !== 'auto' ? [chosen] : [];
    const auto = App.settings.favorite && chosen === 'auto' && pool.indexOf(App.settings.favorite) >= 0 ? [App.settings.favorite] : [];
    const list = first.concat(auto, pool).filter((id, i, a) => a.indexOf(id) === i);
    return (chosen !== 'auto' && !App.settings.fallback ? [chosen] : list.slice(0, 3).concat('openrouter/free'));
  }
  const mark = (id, ok, message) => { state.status[id] = { ok, message, at: Date.now() }; };

  async function once(body, onDelta, signal) {
    const controller = new AbortController();
    const stop = () => controller.abort();
    signal.addEventListener('abort', stop);
    let timer, timedOut = false;
    const arm = ms => { clearTimeout(timer); timer = setTimeout(() => { timedOut = true; controller.abort(); }, ms); };
    try {
      arm(45000);
      const headers = { 'Content-Type': 'application/json' };
      if (!state.server) headers.Authorization = 'Bearer ' + getKey();
      const res = await fetch(state.server ? 'api/chat' : OR + '/chat/completions', {
        method: 'POST', headers, signal: controller.signal,
        body: JSON.stringify(state.server ? body : Object.assign({}, body, { reasoning: body.reasoning ? { effort: 'high' } : undefined, stream: true }))
      });
      if (!res.ok) throw await fail(res);
      const reader = res.body.getReader(), dec = new TextDecoder();
      let buf = '';
      for (;;) {
        const chunk = await reader.read();
        arm(60000);
        buf += dec.decode(chunk.value, { stream: !chunk.done });
        const lines = buf.split('\n');
        buf = chunk.done ? '' : lines.pop();
        for (const line of lines) {
          if (line.indexOf('data:') !== 0 || line.indexOf('[DONE]') >= 0) continue;
          const j = JSON.parse(line.slice(5));
          if (j.error) { const e = new Error(j.error.message); e.status = Number(j.error.code) || 502; throw e; }
          const d = ((j.choices || [])[0] || {}).delta || {};
          onDelta(d.content || '', d.reasoning || '', j.model);
        }
        if (chunk.done) return;
      }
    } catch (e) {
      if (timedOut) { const x = new Error('Délai dépassé.'); x.status = 408; throw x; }
      throw e;
    } finally {
      clearTimeout(timer);
      signal.removeEventListener('abort', stop);
    }
  }
  // Essaie les modèles l'un après l'autre tant qu'aucun texte n'a été reçu.
  async function chat(opts) {
    const list = candidates(opts.model, opts.needImages);
    for (let i = 0; i < list.length; i++) {
      const id = list[i];
      let got = false, used = id;
      opts.onModel(id, i);
      const body = { model: id, messages: opts.messages, temperature: opts.temperature, max_tokens: opts.maxTokens };
      const info = state.models.filter(m => m.id === id)[0];
      if (opts.reasoning && info && info.reasoning) body.reasoning = true;
      try {
        await once(body, (text, thought, real) => {
          if (real) used = real;
          if (text) got = true;
          opts.onDelta(text, thought);
        }, opts.signal);
        if (!got) { const e = new Error('Réponse vide.'); e.status = 502; throw e; }
        mark(id, true); state.verified = true;
        return used;
      } catch (e) {
        if (opts.signal.aborted) throw e;
        const network = !e.status;
        if (!network && e.status !== 401 && e.status !== 402) mark(id, false, e.message);
        const retry = !got && !e.auth && [400, 404, 408, 429, 500, 502, 503, 529].indexOf(e.status) >= 0 && !/per[- ]day/i.test(e.message);
        if (!retry || i === list.length - 1) throw e;
        opts.onReset();
      }
    }
  }
  async function quota() {
    const r = await json(state.server ? 'api/key' : OR + '/key', state.server ? {} : { headers: { Authorization: 'Bearer ' + getKey() } });
    return r.data;
  }
  // NOVA Search : fournisseur web du serveur, sinon Wikipédia.
  async function search(q, signal) {
    if (state.server && state.search) return { provider: 'Web (Tavily)', results: (await json('api/search?q=' + encodeURIComponent(q), { signal })).results };
    const lang = LANG === 'en' ? 'en' : 'fr';
    const url = 'https://' + lang + '.wikipedia.org/w/api.php?origin=*&action=query&format=json&generator=search&gsrlimit=4&prop=extracts|info&exintro=1&explaintext=1&exlimit=4&inprop=url&gsrsearch=' + encodeURIComponent(q.slice(0, 280));
    const data = await json(url, { signal });
    const pages = Object.keys((data.query || {}).pages || {}).map(k => data.query.pages[k]).sort((a, b) => a.index - b.index);
    return { provider: 'Wikipédia', results: pages.map(p => ({ title: p.title, url: p.fullurl, text: (p.extract || '').slice(0, 1500) })) };
  }
  // Point d'extension : brancher ici un futur fournisseur d'images ou de vidéos.
  const media = { image: null, video: null };
  return {
    state, ready, detect, models, chat, quota, search, candidates, media, mark,
    login: password => json('api/login', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ password }) }),
    logout: () => json('api/logout', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: '{}' })
  };
})();

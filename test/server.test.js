const test = require('node:test');
const assert = require('node:assert');
const { createApp, validateChat } = require('../server');

const ok = { model: 'a/b:free', messages: [{ role: 'user', content: 'salut' }] };

test('validation', () => {
  assert.equal(validateChat(ok, false), null);
  assert.ok(validateChat({ ...ok, model: 'openai/gpt' }, false));
  assert.ok(validateChat({ ...ok, messages: [{ role: 'user', content: [{ type: 'image_url', image_url: { url: 'http://x' } }] }] }, false));
});

test('session, origine, relais et fichiers privés', async () => {
  let sent;
  const fake = async (url, init) => {
    sent = init;
    return new Response('data: [DONE]\n\n', { headers: { 'content-type': 'text/event-stream' } });
  };
  const server = createApp({ OPENROUTER_API_KEY: 'secret-key', ACCESS_PASSWORD: 'pw' }, fake).listen(0, '127.0.0.1');
  await new Promise(r => server.once('listening', r));
  const base = 'http://127.0.0.1:' + server.address().port;
  const post = (path, body, headers) => fetch(base + path, { method: 'POST', headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body) });
  try {
    assert.equal((await post('/api/chat', ok)).status, 401);
    assert.equal((await post('/api/login', { password: 'non' })).status, 401);
    const cookie = (await post('/api/login', { password: 'pw' })).headers.get('set-cookie').split(';')[0];
    assert.equal((await post('/api/chat', ok, { cookie, origin: 'https://mechant.example' })).status, 403);
    const res = await post('/api/chat', ok, { cookie });
    assert.equal(res.status, 200);
    assert.match(await res.text(), /DONE/);
    assert.equal(sent.headers.Authorization, 'Bearer secret-key');
    for (const p of ['/.env', '/server.js', '/package.json', '/js/../server.js']) assert.equal((await fetch(base + p)).status, 404, p);
    assert.ok(!(await (await fetch(base + '/api/health')).text()).includes('secret-key'));
  } finally { server.close(); }
});

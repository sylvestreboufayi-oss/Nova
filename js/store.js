'use strict';
// Persistance IndexedDB, avec repli en mémoire si le navigateur la refuse.
const Store = (() => {
  const mem = new Map();
  let db = null;
  const open = () => new Promise(done => {
    try {
      const r = indexedDB.open('nova-ai', 1);
      r.onupgradeneeded = () => { r.result.createObjectStore('chats', { keyPath: 'id' }); r.result.createObjectStore('kv'); };
      r.onsuccess = () => { db = r.result; done(true); };
      r.onerror = () => done(false);
    } catch (e) { done(false); }
  });
  const run = (store, mode, fn) => new Promise((ok, no) => {
    const tx = db.transaction(store, mode), req = fn(tx.objectStore(store));
    tx.oncomplete = () => ok(req && req.result);
    tx.onerror = tx.onabort = () => no(tx.error);
  });
  const old = k => { try { return JSON.parse(localStorage.getItem('nova_' + k)); } catch (e) { return null; } };
  return {
    open,
    // Récupère les réglages et discussions de la version précédente
    async migrate() {
      if (await this.get('migrated')) return;
      const cfg = old('cfg'), chats = old('chats');
      if (cfg && cfg.orKey) await this.set('settings', { key: cfg.orKey });
      for (const c of chats || []) await this.saveChat({ id: c.id, title: c.title, updated: c.id, msgs: c.msgs.map(m => ({ role: m.role === 'model' ? 'assistant' : 'user', text: m.parts.map(p => p.text || '').join(''), files: [] })) });
      await this.set('migrated', true);
      try { localStorage.removeItem('nova_cfg'); localStorage.removeItem('nova_chats'); } catch (e) { /* rien */ }
    },
    get: async k => db ? run('kv', 'readonly', s => s.get(k)) : mem.get(k),
    set: async (k, v) => db ? run('kv', 'readwrite', s => s.put(v, k)) : void mem.set(k, v),
    chats: async () => db ? run('chats', 'readonly', s => s.getAll()) : [],
    saveChat: async c => db ? run('chats', 'readwrite', s => s.put(c)) : null,
    deleteChat: async id => db ? run('chats', 'readwrite', s => s.delete(id)) : null,
    async clear() {
      mem.clear();
      if (db) { await run('chats', 'readwrite', s => s.clear()); await run('kv', 'readwrite', s => s.clear()); }
      try { localStorage.clear(); } catch (e) { /* rien */ }
    }
  };
})();

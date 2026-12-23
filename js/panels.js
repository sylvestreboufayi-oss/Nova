'use strict';
const Panels = (() => {
  const { $, el, button, toast, ask, settings, save, short } = App;
  let onClose = null;
  function open(title, html) {
    close();
    $('mTitle').textContent = title;
    $('mBody').innerHTML = html || '';
    $('modal').hidden = false;
    return $('mBody');
  }
  function close() { $('modal').hidden = true; $('mBody').textContent = ''; if (onClose) onClose(); onClose = null; }

  function preview(code) {
    const frame = el('iframe'); frame.id = 'preview-frame'; frame.setAttribute('sandbox', 'allow-scripts'); frame.title = t('Aperçu');
    frame.onload = () => frame.contentWindow.postMessage(code, '*');
    frame.src = 'preview.html';
    open(t('Aperçu')).appendChild(frame);
  }

  function studio() {
    const b = open(t('Atelier'), '<div class="cards"></div><p>Génération d\'images et de vidéos : aucun service n\'est connecté, donc non disponible.</p>');
    [[ICON.code, 'Générer du code', 'code', 'Écris le code suivant (précise le langage) : '], [ICON.bug, 'Résoudre un problème', 'code', 'Aide-moi à corriger ce problème : '], [ICON.pen, 'Article ou document', '', 'Rédige un article structuré sur : '], [ICON.summary, 'Résumer', 'analyst', 'Résume ce texte en points clés : '], [ICON.lang, 'Traduire', '', 'Traduis en anglais : '], [ICON.book, 'Expliquer', 'study', 'Explique simplement : '], [ICON.idea, 'Idées de projets', 'creative', 'Propose des idées de projets sur : '], [ICON.wand, 'Prompt professionnel', '', 'Crée un prompt professionnel et détaillé pour : '], [ICON.spark, 'Contenu créatif', 'creative', 'Écris un contenu créatif sur : '], [ICON.chart, 'Analyser un fichier', 'analyst', 'Analyse ce fichier : extrais les informations et résume. ']].forEach(x => {
      b.firstChild.appendChild(button(x[0] + '<span>' + x[1] + '</span>', '', () => { close(); App.setMode(x[2]); App.fill(x[3]); if (x[1] === 'Analyser un fichier') App.pickFile(); }));
    });
  }

  async function models() {
    const b = open(t('Modèles'), '<input id="mSearch" type="search" placeholder="Rechercher un modèle"><div class="row wrap" style="margin-top:10px"></div><p></p><div></div><h4></h4><p></p>');
    const search = b.children[0], actions = b.children[1], info = b.children[2], list = b.children[3];
    const auto = button(t('Automatique'), '', () => choose('auto'), 'btn');
    actions.appendChild(auto);
    actions.appendChild(button(t('Actualiser'), '', () => load(), 'btn'));
    function choose(id) { settings.model = id; save(); App.status(); draw(); toast(id === 'auto' ? t('Automatique') : short(id)); }
    function draw() {
      const q = search.value.toLowerCase();
      auto.className = 'btn' + (settings.model === 'auto' ? ' pri' : '');
      list.textContent = '';
      API.state.models.slice().sort((x, y) => (y.id === settings.favorite) - (x.id === settings.favorite) || x.name.localeCompare(y.name))
        .filter(m => (m.name + m.id).toLowerCase().indexOf(q) >= 0).forEach(m => {
          const s = API.state.status[m.id];
          const state = !s ? t('Non vérifié') : (s.ok ? '🟢 ' + t('Vérifié') : '🔴 ' + t('Indisponible')) + ' ' + new Date(s.at).toLocaleTimeString();
          const card = el('div', 'model' + (settings.model === m.id ? ' on' : ''));
          card.innerHTML = '<b>' + MD.esc(m.name) + '</b><small>' + MD.esc(m.provider) + ' · ' + Math.round(m.context / 1000) + 'k tokens · ' + state + (s && !s.ok ? ' — ' + MD.esc(String(s.message).slice(0, 140)) : '') + '</small><div><span class="tag">Texte</span>' +
            (m.images ? '<span class="tag">' + t('Images') + '</span>' : '') + (m.reasoning ? '<span class="tag">' + t('Raisonnement') + '</span>' : '') + (m.tools ? '<span class="tag">Outils</span>' : '') + '</div><small class="desc">' + MD.esc(m.description) + '</small><div class="row"></div>';
          const row = card.lastChild;
          row.appendChild(button(t('Choisir'), '', () => choose(m.id), 'btn'));
          row.appendChild(button(t('Tester'), '', async btn => {
            if (!API.ready()) return needKey();
            btn.disabled = true; btn.textContent = '…';
            const fallback = settings.fallback; settings.fallback = false;
            try {
              const signal = new AbortController().signal;
              await API.chat({ model: m.id, messages: [{ role: 'user', content: 'Réponds seulement : OK' }], maxTokens: 64, temperature: 0, signal, onModel() {}, onDelta() {}, onReset() {} });
            } catch (e) { toast(e.message); }
            settings.fallback = fallback; App.status(); if (list.isConnected) draw();
          }, 'btn'));
          const fav = button(ICON.star, t('Favori'), () => { settings.favorite = settings.favorite === m.id ? '' : m.id; save(); draw(); }, 'ib' + (settings.favorite === m.id ? ' pri' : ''));
          row.appendChild(fav);
          list.appendChild(card);
        });
    }
    async function load() {
      info.textContent = '…';
      try { await API.models(); info.textContent = API.state.models.length + ' modèles gratuits listés par OpenRouter. « Automatique » classe selon contexte, capacités et date (indicatif, pas une mesure de qualité). Chaque test consomme une requête.'; }
      catch (e) { info.textContent = 'Liste indisponible : ' + e.message; }
      draw();
    }
    search.oninput = draw;
    const log = await Store.get('log') || [];
    const votes = {};
    App.allChats().forEach(c => c.msgs.forEach(m => { if (m.vote) { const v = votes[m.model] || (votes[m.model] = [0, 0]); v[m.vote > 0 ? 0 : 1]++; } }));
    b.children[4].textContent = t('Historique d\'utilisation');
    b.children[5].innerHTML = log.slice(0, 15).map(x => MD.esc(short(x.model)) + ' · ' + new Date(x.at).toLocaleString() + ' · ' + (x.ms / 1000).toFixed(1) + ' s').join('<br>') +
      Object.keys(votes).map(k => '<br>' + MD.esc(short(k || '?')) + ' : 👍 ' + votes[k][0] + ' 👎 ' + votes[k][1]).join('') || '—';
    if (API.state.models.length) { info.textContent = API.state.models.length + ' modèles gratuits.'; draw(); } else load();
  }

  function field(label, html) { return '<label>' + t(label) + '</label>' + html; }
  function settingsPanel() {
    const server = API.state.server && API.state.hasKey;
    const opt = (v, label, cur) => '<option value="' + v + '"' + (v === cur ? ' selected' : '') + '>' + label + '</option>';
    const b = open(t('Paramètres'),
      (server ? '<p>🔒 La clé OpenRouter est conservée sur le serveur.</p>'
        : field('Clé API OpenRouter', '<input id="sKey" type="password" autocomplete="off">') + '<p>Crée-la sur openrouter.ai/settings/keys. Sans serveur, elle reste dans ce navigateur et n\'est envoyée qu\'à OpenRouter. N\'utilise pas un appareil partagé.</p>') +
      field('Modèle', '<select id="sModel">' + opt('auto', t('Automatique'), settings.model) + API.state.models.map(m => opt(MD.esc(m.id), MD.esc(m.name), settings.model)).join('') + (settings.model !== 'auto' && !API.state.models.some(m => m.id === settings.model) ? opt(MD.esc(settings.model), MD.esc(settings.model), settings.model) : '') + '</select>') +
      '<label class="check"><input id="sFallback" type="checkbox"> ' + t('Basculement automatique si un modèle échoue') + '</label>' +
      field('Température', '<input id="sTemp" type="range" min="0" max="2" step="0.1"><span id="sTempV"></span>') +
      field('Limite de tokens', '<input id="sMax" type="number" min="64" max="32000" step="64">') +
      field('Consignes pour l\'IA', '<textarea id="sPersona" rows="3"></textarea>') +
      field('Langue', '<select id="sLang">' + opt('fr', 'Français', settings.lang) + opt('en', 'English', settings.lang) + '</select>') +
      field('Thème', '<select id="sTheme">' + opt('dark', t('Sombre'), settings.theme) + opt('light', t('Clair'), settings.theme) + opt('system', t('Système'), settings.theme) + '</select>') +
      field('Couleur d\'accent', '<input id="sAccent" type="color">') +
      '<div class="row end"><button class="btn pri" id="sSave">' + t('Enregistrer') + '</button></div>' +
      '<h4>' + t('Quotas et limites') + '</h4><p>Les modèles gratuits sont limités en requêtes par minute et par jour (compteur remis à zéro à minuit UTC). Les tests et les bascules comptent aussi.</p><button class="btn" id="sQuota">' + t('Vérifier mon quota') + '</button><p id="sQuotaOut"></p>' +
      '<h4>' + t('Discussions') + '</h4><div class="row wrap" id="sData"></div>' +
      '<p>Raccourcis : Ctrl+K rechercher · Ctrl+Maj+O nouvelle discussion · Ctrl+B barre latérale · Échap arrêter ou fermer.</p>');
    const q = id => b.querySelector('#' + id);
    if (!server) q('sKey').value = settings.key;
    q('sFallback').checked = settings.fallback;
    q('sTemp').value = settings.temperature; q('sTempV').textContent = settings.temperature;
    q('sTemp').oninput = () => { q('sTempV').textContent = q('sTemp').value; };
    q('sMax').value = settings.maxTokens; q('sPersona').value = settings.persona; q('sAccent').value = settings.accent;
    q('sSave').onclick = () => {
      if (!server) { const key = q('sKey').value.trim(); if (key !== settings.key) API.state.verified = false; settings.key = key; }
      Object.assign(settings, {
        model: q('sModel').value, fallback: q('sFallback').checked, temperature: Number(q('sTemp').value),
        maxTokens: Math.min(32000, Math.max(64, Math.round(Number(q('sMax').value)) || 4096)),
        persona: q('sPersona').value.trim(), lang: q('sLang').value, theme: q('sTheme').value, accent: q('sAccent').value
      });
      save(); App.applyLook(); App.render(true); close(); toast(t('Enregistré.'));
    };
    q('sQuota').onclick = async () => {
      if (!API.ready()) return toast(t('Ajoute ta clé OpenRouter dans les Paramètres.'));
      q('sQuotaOut').textContent = '…';
      try {
        const d = await API.quota(), f = d.free_model_daily_requests;
        API.state.verified = true; App.status();
        q('sQuotaOut').textContent = (f ? 'Requêtes gratuites aujourd\'hui : ' + f.used + ' / ' + f.limit + ' (reste ' + f.remaining + '). ' : 'Compteur quotidien non communiqué. ') + 'Dépense de la clé : ' + d.usage + ' $.';
      } catch (e) { q('sQuotaOut').textContent = e.message; }
    };
    const data = q('sData');
    data.appendChild(button(t('Exporter toutes les discussions'), '', () => App.exportChats(App.allChats()), 'btn'));
    data.appendChild(button(t('Supprimer') + ' : ' + t('Discussions'), '', async () => { if (await ask('Supprimer toutes les discussions ?')) { await App.clearChats(); toast('OK'); } }, 'btn'));
    data.appendChild(button(t('Supprimer toutes les données'), '', async () => { if (await ask(t('Supprimer toutes les données de cet appareil ?'))) App.wipe(); }, 'btn'));
    if (API.state.authRequired) data.appendChild(button(t('Se déconnecter'), '', async () => { await API.logout(); location.reload(); }, 'btn'));
  }
  function needKey() {
    if (API.state.server && API.state.authRequired && !API.state.authed) return login();
    if (API.state.server && !API.state.hasKey) return toast('Le serveur n\'a pas de clé OPENROUTER_API_KEY.');
    settingsPanel(); toast(t('Ajoute ta clé OpenRouter dans les Paramètres.'));
  }
  function login() {
    const b = open(t('Se connecter'), '<form><label></label><input type="password" autocomplete="current-password"><div class="row end"><button class="btn pri"></button></div></form>');
    const form = b.firstChild;
    form.querySelector('label').textContent = t('Mot de passe d\'accès');
    form.querySelector('button').textContent = t('Se connecter');
    form.onsubmit = async e => {
      e.preventDefault();
      try { await API.login(form.querySelector('input').value); API.state.authed = true; close(); App.status(); }
      catch (err) { toast(err.message); }
    };
  }
  return { close, preview, studio, models, settings: settingsPanel, needKey, login };
})();
App.init();

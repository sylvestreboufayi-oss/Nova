'use strict';
// Markdown minimal et sûr : tout texte est échappé avant d'ajouter des balises.
const MD = (() => {
  const esc = s => String(s).replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const math = (tex, display) => {
    try { return katex.renderToString(tex, { displayMode: display, throwOnError: false }); }
    catch (e) { return esc(tex); }
  };
  function inline(s) {
    const keep = [];
    const hold = html => '\u0000' + (keep.push(html) - 1) + '\u0000';
    s = s.replace(/\u0000/g, '')
      .replace(/`([^`\n]+)`/g, (_, c) => hold('<code class="in">' + esc(c) + '</code>'))
      .replace(/\\\((.+?)\\\)/g, (_, m) => hold(math(m, false)))
      .replace(/\$\$(.+?)\$\$/g, (_, m) => hold(math(m, true)))
      .replace(/\$(?!\s)([^$\n]*[^$\s\\])\$(?!\d)/g, (_, m) => hold(math(m, false)))
      .replace(/\[([^\]\n]+)\]\((https?:\/\/[^\s)]+)\)/g, (_, label, url) => hold('<a href="' + esc(url) + '" target="_blank" rel="noopener noreferrer">' + esc(label) + '</a>'));
    return esc(s).replace(/\*\*([^*\n]+)\*\*/g, '<b>$1</b>').replace(/\*([^*\s][^*\n]*)\*/g, '<i>$1</i>')
      .replace(/\u0000(\d+)\u0000/g, (_, i) => keep[i]);
  }
  function code(lang, src) {
    let html = esc(src);
    if (window.hljs && lang && hljs.getLanguage(lang)) html = hljs.highlight(src, { language: lang }).value;
    return '<div class="code"><div class="bar"><span>' + esc(lang || 'code') + '</span>' +
      (/^(html|svg)$/i.test(lang) ? '<button data-act="run">' + ICON.play + t('Aperçu') + '</button>' : '') +
      '<button data-act="copy" aria-label="' + t('Copier') + '">' + ICON.copy + '</button></div><pre><code class="hljs">' + html + '</code></pre></div>';
  }
  function blocks(text) {
    const lines = text.split('\n'), out = [];
    let list = '';
    const close = () => { if (list) { out.push('</' + list + '>'); list = ''; } };
    for (let i = 0; i < lines.length; i++) {
      const l = lines[i], tr = l.trim();
      let m;
      if (tr === '$$' || tr === '\\[') {
        const end = tr === '$$' ? '$$' : '\\]', tex = [];
        while (++i < lines.length && lines[i].trim() !== end) tex.push(lines[i]);
        close(); out.push(math(tex.join('\n'), true));
      } else if ((m = /^(?:\\\[(.+)\\\]|\$\$(.+)\$\$)$/.exec(tr))) {
        close(); out.push(math(m[1] || m[2], true));
      } else if (/^\|.*\|$/.test(tr)) {
        const rows = [];
        while (i < lines.length && /^\|.*\|$/.test(lines[i].trim())) rows.push(lines[i++].trim().slice(1, -1).split('|'));
        i--; close();
        out.push('<div class="table"><table>' + rows.filter(r => !r.every(c => /^\s*:?-+:?\s*$/.test(c)))
          .map((r, n) => '<tr>' + r.map(c => (n ? '<td>' : '<th>') + inline(c.trim()) + (n ? '</td>' : '</th>')).join('') + '</tr>').join('') + '</table></div>');
      } else if ((m = /^\s*([-*]|\d+\.)\s+(.*)$/.exec(l))) {
        const type = /\d/.test(m[1]) ? 'ol' : 'ul';
        if (list !== type) { close(); list = type; out.push(type === 'ol' ? '<ol start="' + parseInt(m[1], 10) + '">' : '<ul>'); }
        out.push('<li>' + inline(m[2]) + '</li>');
      } else if ((m = /^(#{1,4})\s+(.*)$/.exec(tr))) {
        close(); out.push('<h' + (m[1].length + 2) + '>' + inline(m[2]) + '</h' + (m[1].length + 2) + '>');
      } else if (/^>\s?/.test(tr)) {
        close(); out.push('<blockquote>' + inline(tr.replace(/^>\s?/, '')) + '</blockquote>');
      } else if (tr) { close(); out.push('<p>' + inline(l) + '</p>'); }
      else close();
    }
    close();
    return out.join('');
  }
  return {
    esc,
    render: text => text.split(/^\s*```/m).map((part, i) => {
      if (!(i % 2)) return blocks(part);
      const nl = part.indexOf('\n'), lang = nl < 0 ? '' : part.slice(0, nl).trim().toLowerCase();
      return code(lang.replace(/[^\w+#-]/g, ''), (nl < 0 ? part : part.slice(nl + 1)).replace(/\n$/, ''));
    }).join('')
  };
})();

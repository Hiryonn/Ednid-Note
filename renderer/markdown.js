'use strict';
// Markdown -> HTML pour l'aperçu d'Ednid Notes. Module pur (testable avec Node).
// Sûr par conception : tout le texte est échappé avant la mise en forme, et seuls
// les liens http(s) / mailto sont gardés. Aucune image distante, aucun script.
(function (root) {
  const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;').replace(/'/g, '&#39;');

  // Mise en forme d'une ligne de texte déjà échappée
  function inline(text) {
    const codes = [];
    // 1) code `…` : protégé pour que rien d'autre n'y soit interprété
    let out = text.replace(/`([^`\n]+)`/g, (_, c) => { codes.push(c); return `\u0000${codes.length - 1}\u0000`; });
    // 2) liens [texte](url) : url gardée seulement si http(s) ou mailto
    out = out.replace(/\[([^\]\n]+)\]\(([^)\s]+)\)/g, (m, label, url) => {
      const u = url.replace(/&amp;/g, '&');
      if (!/^(https?:\/\/|mailto:)/i.test(u)) return m;
      return `<a href="${esc(u)}" rel="noopener noreferrer">${label}</a>`;
    });
    // 3) gras, italique, barré
    out = out.replace(/\*\*([^*\n]+?)\*\*/g, '<strong>$1</strong>');
    out = out.replace(/__([^_\n]+?)__/g, '<strong>$1</strong>');
    out = out.replace(/(^|[^*\w])\*([^*\n]+?)\*(?!\w)/g, '$1<em>$2</em>');
    out = out.replace(/(^|[^_\w])_([^_\n]+?)_(?!\w)/g, '$1<em>$2</em>');
    out = out.replace(/~~([^~\n]+?)~~/g, '<s>$1</s>');
    // 4) #tags
    out = out.replace(/(^|\s)#([\p{L}\d_-]{2,40})/gu, (_, sp, t) => `${sp}<span class="tag">#${t}</span>`);
    // 5) on remet le code
    out = out.replace(/\u0000(\d+)\u0000/g, (_, i) => `<code>${codes[+i]}</code>`);
    return out;
  }

  function toHtml(md) {
    const lines = String(md || '').replace(/\r\n?/g, '\n').split('\n');
    const out = [];
    let i = 0;
    let para = [];
    const flushPara = () => {
      if (para.length) { out.push(`<p>${para.map(inline).join('<br>')}</p>`); para = []; }
    };
    while (i < lines.length) {
      const raw = lines[i];
      const line = esc(raw);
      // bloc de code
      const fence = /^\s*```\s*([\w+-]*)\s*$/.exec(raw);
      if (fence) {
        flushPara();
        const body = [];
        i++;
        while (i < lines.length && !/^\s*```\s*$/.test(lines[i])) body.push(esc(lines[i++]));
        i++; // la ligne de fermeture
        out.push(`<pre><code>${body.join('\n')}</code></pre>`);
        continue;
      }
      if (/^\s*$/.test(raw)) { flushPara(); i++; continue; }
      const h = /^(#{1,3})\s+(.*)$/.exec(raw);
      if (h) { flushPara(); out.push(`<h${h[1].length}>${inline(esc(h[2]))}</h${h[1].length}>`); i++; continue; }
      if (/^\s*([-*_])(\s*\1){2,}\s*$/.test(raw)) { flushPara(); out.push('<hr>'); i++; continue; }
      if (/^>\s?/.test(raw)) {
        flushPara();
        const q = [];
        while (i < lines.length && /^>\s?/.test(lines[i])) q.push(esc(lines[i++].replace(/^>\s?/, '')));
        out.push(`<blockquote>${q.map(inline).join('<br>')}</blockquote>`);
        continue;
      }
      const li = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(raw);
      if (li) {
        flushPara();
        const ordered = /\d/.test(li[2]);
        const tag = ordered ? 'ol' : 'ul';
        const items = [];
        while (i < lines.length) {
          const m = /^(\s*)([-*+]|\d+[.)])\s+(.*)$/.exec(lines[i]);
          if (!m || /\d/.test(m[2]) !== ordered) break;
          let text = m[3];
          const task = /^\[( |x|X)\]\s+(.*)$/.exec(text);
          if (task) {
            const done = task[1] !== ' ';
            items.push(`<li class="task"><input type="checkbox" disabled${done ? ' checked' : ''}> ${inline(esc(task[2]))}</li>`);
          } else items.push(`<li>${inline(esc(text))}</li>`);
          i++;
        }
        out.push(`<${tag}>${items.join('')}</${tag}>`);
        continue;
      }
      para.push(line.replace(/^\s+/, ''));
      i++;
    }
    flushPara();
    return out.join('\n');
  }

  // Tags (#projet, #idée…) trouvés dans le texte, hors blocs de code
  function extractTags(md) {
    const text = String(md || '').replace(/```[\s\S]*?```/g, ' ').replace(/`[^`\n]*`/g, ' ');
    const found = new Set();
    for (const m of text.matchAll(/(^|\s)#([\p{L}\d_-]{2,40})/gu)) {
      // « #1 », « #10 » ne sont pas des tags (ils n'ont pas de lettre)
      if (/\p{L}/u.test(m[2])) found.add(m[2].toLowerCase());
    }
    return [...found].sort();
  }

  // Titre affiché : première ligne non vide, sans les symboles Markdown
  function titleOf(md) {
    const first = String(md || '').split('\n').find((l) => l.trim() !== '');
    if (!first) return '';
    return first.replace(/^#{1,6}\s*/, '').replace(/[*_`~>]/g, '').trim().slice(0, 80);
  }

  // Texte brut (pour la recherche et l'aperçu de liste)
  function plainOf(md) {
    return String(md || '')
      .replace(/```[\s\S]*?```/g, ' ')
      .replace(/`([^`]*)`/g, '$1')
      .replace(/!?\[([^\]]*)\]\([^)]*\)/g, '$1')
      .replace(/^#{1,6}\s+/gm, '')
      .replace(/^\s*>\s?/gm, '')
      .replace(/^\s*(?:[-*+]|\d+[.)])\s+/gm, '')
      .replace(/[*_~]/g, '')
      .replace(/\s+/g, ' ')
      .trim();
  }

  const api = { toHtml, extractTags, titleOf, plainOf, esc };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.NotesMarkdown = api;
})(typeof window !== 'undefined' ? window : globalThis);

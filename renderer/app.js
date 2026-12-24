'use strict';
// Ednid Notes : interface. La logique (carnets, pages, tags, recherche) est dans notes-model.js,
// le rendu Markdown dans markdown.js. Ici : affichage, saisie, sauvegarde et liens avec le socle.
(function () {
  const $ = (id) => document.getElementById(id);
  const DATA_FILE = 'notes-donnees.json';

  let model = null;
  let currentId = null;      // page ouverte
  let notebookId = null;     // carnet sélectionné (null = tous)
  let tag = null;            // tag sélectionné
  let dirty = false;
  let saveTimer = null;
  let flashTimer = null;
  let hist = null;           // annuler / rétablir de l'éditeur (historique.js), une pile par page ouverte
  let histPageId = null;

  const esc = (s) => NotesMarkdown.esc(s);
  const current = () => model.pages.find((p) => p.id === currentId) || null;

  function toast(msg) {
    const t = $('toast');
    t.textContent = msg;
    t.hidden = false;
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => { t.hidden = true; }, 2600);
  }

  // ------------------------------------------------------------------ sauvegarde
  function scheduleSave() {
    dirty = true;
    $('saveState').textContent = 'Modifications…';
    clearTimeout(saveTimer);
    saveTimer = setTimeout(save, 500);
  }

  async function save() {
    clearTimeout(saveTimer);
    try {
      await window.app.writeStore(DATA_FILE, NotesModel.serialize(model));
      dirty = false;
      $('saveState').textContent = 'Enregistré automatiquement';
    } catch {
      $('saveState').textContent = 'Échec de la sauvegarde';
    }
  }

  // ------------------------------------------------------------------ affichage
  function visiblePages() {
    return NotesModel.searchPages(model, $('search').value, { notebookId: notebookId, tag: tag });
  }

  function renderNotebooks() {
    const ul = $('notebooks');
    const rows = [`<li data-nb="" class="${notebookId === null ? 'sel' : ''}"><span class="name">Toutes les pages</span></li>`];
    for (const nb of model.notebooks) {
      const n = model.pages.filter((p) => p.notebookId === nb.id).length;
      rows.push(`<li data-nb="${esc(nb.id)}" class="${notebookId === nb.id ? 'sel' : ''}"><span class="name">${esc(nb.name)} <small>(${n})</small></span></li>`);
    }
    ul.innerHTML = rows.join('');
  }

  function renderTags() {
    const tags = NotesModel.allTags(model);
    $('tags').innerHTML = tags.length
      ? tags.map(([t, n]) => `<li data-tag="${esc(t)}" class="${tag === t ? 'sel' : ''}">#${esc(t)} ${n}</li>`).join('')
      : '<li style="cursor:default;color:var(--muted)">Aucun tag</li>';
  }

  function renderPages() {
    const list = visiblePages();
    $('pagesTitle').textContent = tag ? `#${tag}` : 'Pages';
    $('pages').innerHTML = list.length
      ? list.map((p) => {
          const date = p.updated ? new Date(p.updated).toLocaleDateString('fr-FR') : '';
          const snippet = NotesMarkdown.plainOf(p.body).slice(0, 90);
          return `<li data-page="${esc(p.id)}" class="${p.id === currentId ? 'sel' : ''}">
            <span class="name">${esc(p.title)}</span>
            <span class="sub">${esc(date)} · ${esc(snippet)}</span></li>`;
        }).join('')
      : '<li style="cursor:default;color:var(--muted)">Aucune page</li>';
  }

  function renderEditor() {
    const page = current();
    const editor = $('editor');
    const title = $('pageTitle');
    if (!page) {
      histPageId = null;
      editor.value = '';
      editor.disabled = true;
      title.value = '';
      $('preview').innerHTML = '<p style="color:var(--muted)">Créez une page pour commencer.</p>';
      $('stats').textContent = '';
      return;
    }
    editor.disabled = false;
    if (histPageId !== page.id) {
      // Autre page : son texte, et un historique d'annulation neuf
      editor.value = page.body;
      histPageId = page.id;
      if (hist) hist.reset();
    } else if (document.activeElement !== editor && editor.value !== page.body) {
      editor.value = page.body;
      if (hist) hist.reset();
    }
    title.value = page.title;
    renderPreview(page.body);
    const words = NotesMarkdown.plainOf(page.body).split(/\s+/).filter(Boolean).length;
    const nb = model.notebooks.find((n) => n.id === page.notebookId);
    $('stats').textContent = `${nb ? nb.name : ''} · ${words} mot${words > 1 ? 's' : ''} · ${page.tags.length} tag${page.tags.length > 1 ? 's' : ''}`;
  }

  function renderPreview(body) {
    // Le HTML est produit par markdown.js, qui échappe tout le texte saisi.
    $('preview').innerHTML = NotesMarkdown.toHtml(body);
  }

  function renderAll() {
    renderNotebooks();
    renderTags();
    renderPages();
    renderEditor();
  }

  // ------------------------------------------------------------------ actions
  function openPage(id) {
    currentId = id;
    if (window.ednid?.resume && id) {
      const page = current();
      if (page) window.ednid.resume({ title: page.title, subtitle: 'Page Ednid Notes', resume: 'page:' + id }).catch(() => {});
    }
    renderAll();
  }

  function newPage(body = '') {
    const nbId = notebookId || model.notebooks[0].id;
    const page = NotesModel.addPage(model, nbId, body);
    scheduleSave();
    tag = null;
    $('search').value = '';
    openPage(page.id);
    $('editor').focus();
  }

  // Pas de window.prompt dans Electron : le carnet se crée avec un nom par défaut,
  // puis on le renomme en double-cliquant dessus.
  function newBook() {
    const nb = NotesModel.addNotebook(model, 'Nouveau carnet ' + (model.notebooks.length + 1));
    notebookId = nb.id;
    scheduleSave();
    renderAll();
    renameNotebookInline(nb.id);
  }

  function renameNotebookInline(id) {
    const li = document.querySelector(`#notebooks li[data-nb="${id}"] .name`);
    if (!li) return;
    li.contentEditable = 'true';
    li.focus();
    const range = document.createRange();
    range.selectNodeContents(li);
    const sel = window.getSelection();
    sel.removeAllRanges();
    sel.addRange(range);
    const finish = () => {
      li.contentEditable = 'false';
      NotesModel.renameNotebook(model, id, li.textContent.replace(/\s*\(\d+\)$/, '').trim());
      scheduleSave();
      renderAll();
    };
    li.addEventListener('blur', finish, { once: true });
    li.addEventListener('keydown', (e) => { if (e.key === 'Enter') { e.preventDefault(); li.blur(); } }, { once: true });
  }

  // Suppression en deux clics (confirm() n'est pas fiable dans Electron)
  let armedDelete = false;
  let armTimer = null;
  function deleteCurrent() {
    const page = current();
    if (!page) return;
    if (!armedDelete) {
      armedDelete = true;
      $('btnDelete').textContent = 'Confirmer la suppression';
      $('btnDelete').style.borderColor = 'var(--tag)';
      clearTimeout(armTimer);
      armTimer = setTimeout(disarmDelete, 4000);
      return;
    }
    disarmDelete();
    NotesModel.deletePage(model, page.id);
    currentId = model.pages.find((p) => p.notebookId === notebookId)?.id || model.pages[0]?.id || null;
    scheduleSave();
    renderAll();
    toast('Page supprimée');
  }
  function disarmDelete() {
    armedDelete = false;
    clearTimeout(armTimer);
    $('btnDelete').textContent = 'Supprimer';
    $('btnDelete').style.borderColor = '';
  }

  async function exportMarkdown() {
    const page = current();
    if (!page) return;
    const safe = page.title.replace(/[\\/:*?"<>|]/g, '').trim() || 'page';
    try {
      const path = await window.app.save({
        title: 'Exporter la page',
        defaultPath: safe + '.md',
        filters: [{ name: 'Markdown', extensions: ['md'] }],
        content: NotesModel.pageToMarkdown(page),
      });
      if (path) toast('Page exportée');
    } catch {
      toast('Export impossible');
    }
  }

  async function importMarkdown() {
    try {
      const f = await window.app.open({ title: 'Importer un fichier Markdown', filters: [{ name: 'Markdown ou texte', extensions: ['md', 'txt'] }] });
      if (!f) return;
      const page = NotesModel.addPage(model, notebookId || model.notebooks[0].id, String(f.text || ''));
      scheduleSave();
      openPage(page.id);
      toast('Fichier importé');
    } catch {
      toast('Import impossible');
    }
  }

  // Éditeur : chaque frappe met à jour le modèle, l'aperçu, et planifie la sauvegarde
  function onEdit() {
    const page = current();
    if (!page) return;
    NotesModel.updatePage(model, page.id, $('editor').value);
    $('pageTitle').value = page.title;
    renderPreview(page.body);
    renderNotebooks();
    renderTags();
    renderPages();
    scheduleSave();
  }

  // ------------------------------------------------------------------ événements
  function bind() {
    $('btnNewPage').addEventListener('click', () => newPage());
    $('btnNewBook').addEventListener('click', newBook);
    $('btnImport').addEventListener('click', importMarkdown);
    $('btnExport').addEventListener('click', exportMarkdown);
    $('btnDelete').addEventListener('click', deleteCurrent);
    $('editor').addEventListener('input', onEdit);
    // Ctrl+Z / Ctrl+Y / Ctrl+Maj+Z : l'annulation native ne revenait qu'une lettre en arrière,
    // car l'aperçu et les listes sont redessinés à chaque frappe
    hist = window.EdnidHistorique.bindField($('editor'), { onChange: onEdit });
    $('search').addEventListener('input', () => { renderPages(); });

    $('notebooks').addEventListener('click', (e) => {
      const li = e.target.closest('li[data-nb]');
      if (!li) return;
      notebookId = li.dataset.nb || null;
      tag = null;
      renderAll();
    });
    $('notebooks').addEventListener('dblclick', (e) => {
      const li = e.target.closest('li[data-nb]');
      if (li && li.dataset.nb) renameNotebookInline(li.dataset.nb);
    });
    $('tags').addEventListener('click', (e) => {
      const li = e.target.closest('li[data-tag]');
      if (!li) return;
      tag = tag === li.dataset.tag ? null : li.dataset.tag;
      renderAll();
    });
    $('pages').addEventListener('click', (e) => {
      const li = e.target.closest('li[data-page]');
      if (li) openPage(li.dataset.page);
    });

    // Aperçu : les liens ne s'ouvrent pas dans la fenêtre de l'application
    $('preview').addEventListener('click', (e) => {
      if (e.target.closest('a')) e.preventDefault();
      const tagEl = e.target.closest('.tag');
      if (tagEl) {
        tag = tagEl.textContent.replace(/^#/, '').toLowerCase();
        renderAll();
      }
    });

    document.querySelectorAll('.modes button').forEach((b) => b.addEventListener('click', () => {
      document.querySelectorAll('.modes button').forEach((x) => x.classList.toggle('on', x === b));
      $('workspace').dataset.mode = b.dataset.mode;
    }));

    $('search').addEventListener('keydown', (e) => { if (e.key === 'Escape') { $('search').value = ''; renderPages(); } });

    document.addEventListener('keydown', (e) => {
      const mod = e.ctrlKey || e.metaKey;
      if (!mod) return;
      const k = e.key.toLowerCase();
      if (k === 'n') { e.preventDefault(); newPage(); }
      else if (k === 's') { e.preventDefault(); save(); }
      else if (k === 'f') { e.preventDefault(); $('search').focus(); }
    });

    window.addEventListener('beforeunload', () => { if (dirty) save(); });
  }

  // Reprise depuis le launcher : jeton « page:<id> »
  function openResume(token) {
    if (typeof token !== 'string' || !token.startsWith('page:')) return;
    const id = token.slice(5);
    if (model.pages.some((p) => p.id === id)) {
      const page = model.pages.find((p) => p.id === id);
      notebookId = page.notebookId;
      openPage(id);
    }
  }

  // ------------------------------------------------------------------ démarrage
  (async function start() {
    bind();
    try {
      const text = await window.app.readStore(DATA_FILE);
      model = text ? NotesModel.parse(text) : NotesModel.createModel();
    } catch {
      model = NotesModel.createModel();
    }
    if (!model.pages.length) {
      NotesModel.addPage(model, model.notebooks[0].id, '# Bienvenue\n\nÉcrivez en **Markdown**. Ajoutez des étiquettes avec le signe # (par exemple #idée) pour les retrouver.\n\n- [ ] Essayer la recherche\n- [x] Créer une page');
      await save();
    }
    currentId = model.pages[0]?.id || null;
    renderAll();

    try { await window.EdnidUI?.init({ accentVars: ['--accent'], softVar: '--accent-soft', accountEl: $('ednidAccount') }); } catch { /* socle absent */ }
    window.ednid?.on('resume-open', openResume);
    try { openResume(await window.ednid?.takeResume()); } catch { /* */ }
  })();
})();

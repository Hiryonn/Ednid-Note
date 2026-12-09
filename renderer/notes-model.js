'use strict';
// Modèle de données d'Ednid Notes : carnets, pages, tags, recherche. Module pur (testable avec Node).
(function (root) {
  const MD = typeof require === 'function' && typeof module !== 'undefined'
    ? require('./markdown.js')
    : root.NotesMarkdown;

  const FORMAT = 'ednid-notes';
  const VERSION = 1;

  let seq = 0;
  const newId = (prefix) => `${prefix}${Date.now().toString(36)}${(seq++).toString(36)}`;

  function createModel() {
    const m = { format: FORMAT, version: VERSION, notebooks: [], pages: [] };
    addNotebook(m, 'Mes notes');
    return m;
  }

  function addNotebook(m, name) {
    const nb = { id: newId('n'), name: String(name || 'Carnet').trim().slice(0, 80) || 'Carnet' };
    m.notebooks.push(nb);
    return nb;
  }

  function renameNotebook(m, id, name) {
    const nb = m.notebooks.find((n) => n.id === id);
    if (nb) nb.name = String(name || '').trim().slice(0, 80) || nb.name;
    return nb || null;
  }

  // Supprimer un carnet supprime ses pages. Il reste toujours au moins un carnet.
  function deleteNotebook(m, id) {
    if (m.notebooks.length <= 1) return false;
    m.notebooks = m.notebooks.filter((n) => n.id !== id);
    m.pages = m.pages.filter((p) => p.notebookId !== id);
    return true;
  }

  function addPage(m, notebookId, body = '') {
    const nb = m.notebooks.find((n) => n.id === notebookId) || m.notebooks[0];
    const now = new Date().toISOString();
    const page = { id: newId('p'), notebookId: nb.id, body: '', title: '', tags: [], created: now, updated: now };
    setBody(page, body);
    m.pages.push(page);
    return page;
  }

  // Met à jour le texte d'une page et recalcule titre et tags
  function setBody(page, body) {
    page.body = String(body ?? '').slice(0, 500000);
    page.title = MD.titleOf(page.body) || 'Sans titre';
    page.tags = MD.extractTags(page.body);
    page.updated = new Date().toISOString();
    return page;
  }

  function updatePage(m, id, body) {
    const page = m.pages.find((p) => p.id === id);
    return page ? setBody(page, body) : null;
  }

  function movePage(m, id, notebookId) {
    const page = m.pages.find((p) => p.id === id);
    if (page && m.notebooks.some((n) => n.id === notebookId)) page.notebookId = notebookId;
    return page || null;
  }

  function deletePage(m, id) {
    const before = m.pages.length;
    m.pages = m.pages.filter((p) => p.id !== id);
    return m.pages.length < before;
  }

  // Recherche : texte (insensible à la casse et aux accents) + tag optionnel + carnet optionnel
  const fold = (s) => String(s).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();

  function searchPages(m, query = '', opts = {}) {
    const words = fold(query).split(/\s+/).filter(Boolean);
    const tag = opts.tag ? fold(opts.tag).replace(/^#/, '') : null;
    return m.pages
      .filter((p) => !opts.notebookId || p.notebookId === opts.notebookId)
      .filter((p) => !tag || p.tags.some((t) => fold(t) === tag))
      .filter((p) => {
        if (!words.length) return true;
        const hay = fold(p.title + ' ' + MD.plainOf(p.body));
        return words.every((w) => hay.includes(w));
      })
      .sort((a, b) => (a.updated < b.updated ? 1 : -1));
  }

  // Tous les tags du classeur, avec leur nombre de pages
  function allTags(m) {
    const count = new Map();
    for (const p of m.pages) for (const t of p.tags) count.set(t, (count.get(t) || 0) + 1);
    return [...count.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }

  function serialize(m) {
    return JSON.stringify({ format: FORMAT, version: VERSION, notebooks: m.notebooks, pages: m.pages }, null, 2);
  }

  // Lecture sûre : vérifie le format et reconstruit des objets propres
  function parse(text) {
    let data;
    try { data = JSON.parse(String(text)); } catch { return createModel(); }
    if (!data || data.format !== FORMAT || !Array.isArray(data.notebooks) || !Array.isArray(data.pages)) {
      return createModel();
    }
    const m = { format: FORMAT, version: VERSION, notebooks: [], pages: [] };
    for (const n of data.notebooks) {
      if (n && typeof n.id === 'string' && typeof n.name === 'string') m.notebooks.push({ id: n.id, name: n.name.slice(0, 80) });
    }
    if (!m.notebooks.length) addNotebook(m, 'Mes notes');
    for (const p of data.pages) {
      if (!p || typeof p.id !== 'string') continue;
      const nbId = m.notebooks.some((n) => n.id === p.notebookId) ? p.notebookId : m.notebooks[0].id;
      const page = { id: p.id, notebookId: nbId, body: '', title: '', tags: [], created: p.created || '', updated: p.updated || '' };
      setBody(page, p.body);
      page.updated = p.updated || page.updated;
      page.created = p.created || page.created;
      m.pages.push(page);
    }
    return m;
  }

  // Export d'une page en Markdown (fichier .md)
  function pageToMarkdown(page) {
    return String(page.body || '');
  }

  const api = {
    FORMAT, VERSION, createModel, addNotebook, renameNotebook, deleteNotebook,
    addPage, updatePage, movePage, deletePage, searchPages, allTags,
    serialize, parse, pageToMarkdown, fold,
  };
  if (typeof module !== 'undefined' && module.exports) module.exports = api;
  root.NotesModel = api;
})(typeof window !== 'undefined' ? window : globalThis);

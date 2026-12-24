'use strict';
// Ednid Notes sur téléphone : passer de la liste à une page, et un menu à la place de la barre de boutons.
(() => {
  const $ = (id) => document.getElementById(id);
  const icon = (d) => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round">${d}</svg>`;
  const button = (cls, svg, label, run) => {
    const b = document.createElement('button');
    b.className = cls;
    b.innerHTML = icon(svg);
    b.setAttribute('aria-label', label);
    b.addEventListener('click', run);
    return b;
  };
  const DOTS = '<circle cx="12" cy="5" r="1"/><circle cx="12" cy="12" r="1"/><circle cx="12" cy="19" r="1"/>';
  const inPage = () => document.body.dataset.vue === 'page';
  const show = (view) => {
    menu.hidden = true;
    document.body.dataset.vue = view;
    if (view === 'liste') document.activeElement.blur();
  };

  const menu = document.createElement('div');
  menu.className = 'm-menu';
  menu.hidden = true;
  document.body.append(menu);
  const openMenu = (items) => {
    menu.innerHTML = '';
    for (const [label, run] of items) {
      const b = document.createElement('button');
      b.textContent = label;
      b.addEventListener('click', () => { menu.hidden = true; run(b); });
      menu.append(b);
    }
    menu.hidden = false;
  };
  document.addEventListener('pointerdown', (e) => {
    if (!menu.hidden && !menu.contains(e.target) && !e.target.closest('.m-rond')) menu.hidden = true;
  });

  // Renommer un carnet : double-clic sur PC, appui long sur le carnet ici
  $('notebooks').addEventListener('contextmenu', (e) => {
    const li = e.target.closest('li[data-nb]');
    if (!li || !li.dataset.nb) return;
    e.preventDefault();
    li.dispatchEvent(new MouseEvent('dblclick', { bubbles: true }));
  });

  document.querySelector('.topbar').append(button('m-rond', DOTS, 'Menu', () => openMenu([
    ['Nouveau carnet', () => $('btnNewBook').click()],
    ['Importer un fichier Markdown', () => $('btnImport').click()],
  ])));
  const bar = document.querySelector('.editbar');
  bar.prepend(button('m-rond', '<path d="M15 5l-7 7 7 7"/>', 'Retour', () => show('liste')));
  $('pageTitle').after(button('m-rond', DOTS, 'Menu de la page', () => openMenu([
    ['Exporter en Markdown', () => $('btnExport').click()],
    ['Supprimer la page', () => openMenu([
      ['Oui, supprimer cette page', () => { $('btnDelete').click(); $('btnDelete').click(); show('liste'); }],
      ['Annuler', () => {}],
    ])],
  ])));
  document.body.append(button('m-ajout', '<path d="M12 5v14M5 12h14"/>', 'Nouvelle page', () => { $('btnNewPage').click(); mode('edit'); show('page'); $('editor').focus(); }));

  const mode = (m) => document.querySelector(`.modes [data-mode="${m}"]`).click();
  $('search').placeholder = 'Rechercher';
  $('pages').addEventListener('click', (e) => { if (e.target.closest('li[data-page]')) show('page'); });
  // Un fichier importé ou « Reprendre » ouvre directement la page
  $('btnImport').addEventListener('click', () => {
    const before = $('pages').childElementCount;
    const o = new MutationObserver(() => { if ($('pages').childElementCount > before) { show('page'); o.disconnect(); } });
    o.observe($('pages'), { childList: true });
    setTimeout(() => o.disconnect(), 120000);
  });
  $('preview').addEventListener('click', (e) => {
    if (e.target.closest('.tag')) show('liste');
  });
  window.ednid.on('resume-open', () => show('page'));
  show('liste');

  window.ednidRetour = () => {
    if (!menu.hidden) { menu.hidden = true; return true; }
    if (inPage()) { show('liste'); return true; }
    if ($('tags').querySelector('.sel')) { $('tags').querySelector('.sel').click(); return true; }
    return false;
  };
})();

'use strict';
const test = require('node:test');
const assert = require('node:assert/strict');
const MD = require('../renderer/markdown.js');
const M = require('../renderer/notes-model.js');

test('le HTML échappe le texte et bloque les scripts', () => {
  const h = MD.toHtml('<script>alert(1)</script> **x**');
  assert.ok(!h.includes('<script>'));
  assert.ok(h.includes('&lt;script&gt;'));
  assert.ok(h.includes('<strong>x</strong>'));
});

test('les liens javascript: ne deviennent pas des liens', () => {
  const h = MD.toHtml('[clic](javascript:alert(1))');
  assert.ok(!/href=/.test(h));
  const ok = MD.toHtml('[site](https://example.com/a?b=1&c=2)');
  assert.ok(ok.includes('href="https://example.com/a?b=1&amp;c=2"'));
});

test('titres, listes, cases à cocher, citations et blocs de code', () => {
  const h = MD.toHtml('# T\n\n- a\n- [x] b\n\n> cite\n\n```\n<b>code</b>\n```');
  assert.ok(h.includes('<h1>T</h1>'));
  assert.ok(h.includes('<ul><li>a</li>'));
  assert.ok(h.includes('checked'));
  assert.ok(h.includes('<blockquote>cite</blockquote>'));
  assert.ok(h.includes('&lt;b&gt;code&lt;/b&gt;'));
});

test('tags : pris hors code, sans les numéros seuls', () => {
  assert.deepEqual(MD.extractTags('#Idée #1 `#caché` #projet-2'), ['idée', 'projet-2']);
});

test('gras dans le code non interprété', () => {
  assert.ok(MD.toHtml('`**pas gras**`').includes('<code>**pas gras**</code>'));
});

test('ajout, mise à jour et titre automatique', () => {
  const m = M.createModel();
  const p = M.addPage(m, m.notebooks[0].id, '## Courses\n- lait #maison');
  assert.equal(p.title, 'Courses');
  assert.deepEqual(p.tags, ['maison']);
  M.updatePage(m, p.id, 'Nouveau titre #travail');
  assert.equal(m.pages[0].title, 'Nouveau titre #travail');
  assert.deepEqual(m.pages[0].tags, ['travail']);
});

test('recherche : mots multiples, sans accents, filtre tag et carnet', () => {
  const m = M.createModel();
  const nb2 = M.addNotebook(m, 'Projet');
  M.addPage(m, m.notebooks[0].id, 'Réunion café #idée');
  M.addPage(m, nb2.id, 'Plan du café #idée');
  M.addPage(m, nb2.id, 'Autre chose');
  assert.equal(M.searchPages(m, 'cafe').length, 2);
  assert.equal(M.searchPages(m, 'cafe plan').length, 1);
  assert.equal(M.searchPages(m, '', { tag: '#idée' }).length, 2);
  assert.equal(M.searchPages(m, 'cafe', { notebookId: nb2.id }).length, 1);
});

test('suppression : le dernier carnet reste, supprimer un carnet retire ses pages', () => {
  const m = M.createModel();
  assert.equal(M.deleteNotebook(m, m.notebooks[0].id), false);
  const nb2 = M.addNotebook(m, 'B');
  M.addPage(m, nb2.id, 'x');
  assert.equal(M.deleteNotebook(m, nb2.id), true);
  assert.equal(m.pages.length, 0);
});

test('sauvegarde et relecture : aller-retour, format inconnu => classeur neuf', () => {
  const m = M.createModel();
  M.addPage(m, m.notebooks[0].id, '# Note #a');
  const back = M.parse(M.serialize(m));
  assert.equal(back.pages.length, 1);
  assert.equal(back.pages[0].title, 'Note #a');
  const fresh = M.parse('{"pas":"le bon format"}');
  assert.equal(fresh.pages.length, 0);
  assert.equal(fresh.notebooks.length, 1);
  assert.equal(M.parse('pas du json').notebooks.length, 1);
});

test('lecture : une page avec un carnet inconnu est rangée dans le premier carnet', () => {
  const text = JSON.stringify({ format: 'ednid-notes', version: 1,
    notebooks: [{ id: 'n1', name: 'A' }],
    pages: [{ id: 'p1', notebookId: 'inconnu', body: 'x' }, { body: 'sans id' }] });
  const m = M.parse(text);
  assert.equal(m.pages.length, 1);
  assert.equal(m.pages[0].notebookId, 'n1');
});

test('tags du classeur triés par fréquence', () => {
  const m = M.createModel();
  M.addPage(m, m.notebooks[0].id, '#aa #bb');
  M.addPage(m, m.notebooks[0].id, '#bb');
  assert.deepEqual(M.allTags(m)[0], ['bb', 2]);
});

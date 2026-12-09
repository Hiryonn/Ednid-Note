# Ednid Notes

Carnet de notes Markdown dans l'esprit d'OneNote et Obsidian : carnets, #tags, recherche.

## Fonctions

- Carnets et pages ; un carnet supprimé retire ses pages.
- Markdown : titres, gras, italique, barré, listes, cases à cocher, citations, code, liens.
- Aperçu sécurisé : tout le texte est échappé, les scripts ne s'exécutent pas, seuls les liens http(s) et mailto sont gardés.
- #tags repris dans une liste cliquable, recherche sans accents, sauvegarde automatique.
- Import et export de fichiers `.md`, reprise depuis le launcher Ednid Factory.

## Développer

```
npm install
npm start
npm test
```

## Limites connues

- Les liens de l'aperçu ne s'ouvrent pas dans l'application.
- Pas d'images dans les pages ni de sous-carnets.
- Suppression de page : deux clics pour confirmer.

## Publier

Même procédure que les autres logiciels Ednid Factory : `publier-logiciel.bat` depuis ce dossier.

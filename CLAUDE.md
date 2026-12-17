# CLAUDE.md — appreel

Plugin Claude Code + CLI qui produit des vidéos (promo, tutoriel) à partir d'une application web.

## Avant de travailler

1. Lire `docs/conception.md` : il fait foi sur le périmètre, le format du scénario et les critères de terminé.
2. Lire les dernières lignes de `docs/journal.md` pour savoir où on en est.
3. Ne construire que ce qui est dans le périmètre de la version en cours (section « Périmètre »).

## Conventions

- Code, noms de fichiers et clés YAML en anglais ; documentation, messages du CLI et textes du plugin en français.
- La CLI (`cli/`) est en TypeScript, Node 22, ESM. Le scénario est validé par un schéma zod, source unique de sa forme.
- L'interface de la CLI suit `docs/conception.md` §7 (clig.dev) : sorties standard et d'erreur séparées, codes de sortie, `--json`, `--no-input`. Utiliser le skill cli-design pour toute nouvelle commande.
- Préférer une bibliothèque reconnue (§8 de la conception) à du code maison ; un paquet ajouté hors de cette liste est noté dans la section « Décisions ».
- La CLI est déterministe : mêmes entrées, même vidéo. Aucune durée saisie à la main : elles viennent de la voix.
- Un échec arrête la CLI avec un code de sortie non nul et un message qui dit quoi corriger. Jamais de vidéo produite à partir d'une étape en échec.
- Les éléments sont ciblés par rôle et nom accessible, ou par texte ; jamais par coordonnées pixel.
- Les tests de bout en bout tournent sur `cli/tests/fixtures/site/` (site local) ; `examples/airbnb/` est une démonstration, jamais un test.
- Les fichiers de travail vont dans `.appreel/` (ignoré par Git) ; les vidéos dans `out/`.

## Fin d'une tâche

- `npm test` et `npx tsc --noEmit` passent dans `cli/`.
- Une ligne ajoutée dans `docs/journal.md` : date, ce qui a été fait, ce qui reste.
- Si une décision s'écarte de `docs/conception.md`, la noter dans la section « Décisions » de ce document.

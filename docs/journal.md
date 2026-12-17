# Journal

- 17/12/2026 · Création du dépôt : squelette, `CLAUDE.md`, `docs/conception.md` (brouillon : CLI en TypeScript, interface selon clig.dev, bibliothèques vérifiées sur npm, exemple Airbnb, tests sur site local). Reste : valider la conception, puis CLI v0.1.
- 17/12/2026 · CLI v0.1 : `init`, `check`, `build`, `voices`, `doctor` ; voix Edge en cache, tournage calé sur la voix, montage ffmpeg 1080p avec fondus, bandeaux, sous-titres SRT et rapport (images figées, silences). 30 tests (unitaires et bout en bout sur `cli/tests/fixtures/site`), `tsc` sans erreur, audit clig.dev sans échec. Exemple Airbnb produit en environ 2 min 20. Reste : le chemin « fichier verrouillé » n'a pas été déclenché en test ; plugin (v0.3) ; formats 9:16 et 1:1 (v0.2).
- 17/12/2026 · Licence MIT ; README réécrit (problème, fonctionnement, installation, commandes, limites).
- 17/12/2026 · v0.2.0 : skill `video`, agents scénariste et relecteur, lanceur du plugin, commandes `inspect` et `frames`, CONTRIBUTING et CHANGELOG. Reste : essayer le plugin installé depuis la marketplace dans une nouvelle session.
- 17/12/2026 · v0.2.1 : la CLI devient un composant du plugin (`bin/`), visible dans sa fiche ; logo et bannière.

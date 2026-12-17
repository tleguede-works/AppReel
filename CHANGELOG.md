# Journal des versions

Les changements notables d'appreel, de la plus récente à la plus ancienne. Le format suit [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et les numéros de version suivent [la gestion sémantique de version](https://semver.org/lang/fr/) : tant que la version commence par 0, le format du scénario peut encore changer d'une version mineure à l'autre.

## [Non publié]

## [0.2.1] - 2026-12-17

### Ajouté

- La CLI est un composant du plugin : le dossier `bin/` (lanceurs `appreel` et `appreel.cmd`) met la commande `appreel` à disposition de Claude tant que le plugin est actif, et la fait figurer dans la fiche du plugin.
- Logo et bannière (`assets/`), nom d'affichage du plugin, champs de fiche pour l'annuaire Claude Code.

### Modifié

- La skill et les agents appellent `appreel` par son nom ; la forme complète `node …/scripts/appreel.mjs` reste en secours.

## [0.2.0] - 2026-12-17

### Ajouté

- Skill `/appreel:video` : interroge la personne sur la vidéo voulue (type, adresse, public, message, parcours, habillage, voix), fait écrire et vérifier le scénario, lance le tournage, fait relire et livre la vidéo.
- Agent `scenariste` : explore l'application, propose un découpage à valider, puis écrit `scenario.yaml` et `theme.yaml` jusqu'à ce que `check` passe.
- Agent `relecteur` : relit la vidéo à partir du rapport et d'images extraites, et rend les défauts classés avec leur correction.
- Lanceur `scripts/appreel.mjs` : installe et compile la CLI dans le dossier de données du plugin à la première utilisation et après chaque mise à jour.
- Commande `appreel inspect <adresse>` : liste les éléments ciblables d'une page (rôle et nom) et en fait une capture.
- Commande `appreel frames <vidéo>` : planche d'images horodatées extraites d'une vidéo.
- Fichiers `CONTRIBUTING.md` et `CHANGELOG.md`.

## [0.1.0] - 2026-12-17

### Ajouté

- CLI `appreel` avec les commandes `init`, `check`, `build`, `voices` et `doctor`.
- Scénario YAML validé par un schéma, avec erreurs en français et numéro de ligne.
- Voix off par les voix neuronales d'Edge, gardée en cache.
- Tournage dans Chrome cadencé par la voix, avec curseur visible et cibles désignées par rôle, libellé ou texte.
- Montage ffmpeg en 1080p 30 i/s : cartons, bandeaux de chapitre, fondus, son normalisé à -16 LUFS.
- Sous-titres SRT et rapport `report.json` (images figées, silences).
- Exemple de démonstration sur airbnb.fr et tests de bout en bout sur un site local.
- Manifeste du plugin et marketplace pour Claude Code.
- Licence MIT.

[Non publié]: https://github.com/tleguede-works/AppReel/compare/v0.2.1...HEAD
[0.2.1]: https://github.com/tleguede-works/AppReel/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/tleguede-works/AppReel/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/tleguede-works/AppReel/releases/tag/v0.1.0

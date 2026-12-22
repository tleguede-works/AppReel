# Journal des versions

Les changements notables d'appreel, de la plus récente à la plus ancienne. Le format suit [Keep a Changelog](https://keepachangelog.com/fr/1.1.0/) et les numéros de version suivent [la gestion sémantique de version](https://semver.org/lang/fr/) : tant que la version commence par 0, le format du scénario peut encore changer d'une version mineure à l'autre.

## [0.3.0] - 2026-12-22

### Ajouté

- Montage « fait main » (v0.3) : chaque image finale est composée dans une page HTML puis capturée, à 60 images/s.
  - Caméra automatique : plan large à l'ouverture de chaque scène, zoom doux sur l'élément visé, recul pendant les chargements et les défilements ; `zoom` sur une étape pour l'interdire ou le forcer.
  - Fenêtre de navigateur (barre d'adresse, ombre, coins arrondis) sur un fond aux couleurs du thème ; `window` dans le thème.
  - Curseur dessiné : trajectoire courbe, ralenti à l'arrivée, temps de survol avant le clic, onde au clic ; frappe à rythme irrégulier et reproductible.
  - Cartons animés (mots qui montent un à un, formes qui dérivent, logo) ; nouveau carton `chapter` ; bandeau de chapitre animé.
  - Transitions par modèle (`zoom`, `push`, `black`…) et `transition` sur une scène.
  - Musique de fond composée pour la durée de la vidéo et baissée sous la voix ; bruits de clic, de frappe et de transition ; `music` et `sounds` dans le thème.
- `app.scale` : densité de la capture (2 par défaut), pour zoomer sans flou.
- `npm run demo` dans `cli/` : produit la vidéo du site de test dans `cli/.appreel/demo/`.

### Modifié

- Capture par le screencast de Chrome au lieu de l'enregistreur de Playwright : images nettes, à leur instant réel, en double résolution.
- Le curseur injecté dans la page filmée est remplacé par le curseur dessiné au montage.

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

[0.3.0]: https://github.com/tleguede-works/AppReel/compare/v0.2.1...v0.3.0
[0.2.1]: https://github.com/tleguede-works/AppReel/compare/v0.2.0...v0.2.1
[0.2.0]: https://github.com/tleguede-works/AppReel/compare/v0.1.0...v0.2.0
[0.1.0]: https://github.com/tleguede-works/AppReel/releases/tag/v0.1.0

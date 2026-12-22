# appreel — document de conception

Statut : brouillon à valider · 17/12/2026

## 1. Objectif

Produire en quelques minutes, et de façon reproductible, une vidéo de présentation ou un tutoriel d'une application web, à partir d'un scénario lisible. Le scénario est écrit par un agent (le plugin Claude Code) ou à la main ; la CLI fait le reste : voix off, tournage dans un navigateur piloté, montage.

Les deux usages partagent la même CLI et diffèrent par un modèle :

| | Promo | Tutoriel |
| --- | --- | --- |
| Durée | 30 à 90 s | 1 à 5 min, découpable en clips |
| Rythme | rapide, gestes résumés | chaque clic montré, plus lent |
| Habillage | cartons forts, musique | bandeaux de chapitre, sous-titres |
| Formats | 16:9, 9:16, 1:1 | 16:9 surtout |

## 2. Périmètre

**v0.1 — la CLI produit une vidéo complète**
- Scénario YAML validé par un schéma (section 6).
- Voix off par la synthèse d'Edge (`msedge-tts`), derrière une interface de fournisseur.
- Vérification à blanc, tournage Playwright cadencé par la voix, montage ffmpeg en 16:9.
- Cartons et bandeaux en HTML/CSS, avec un thème (couleurs, polices, logo).
- Sous-titres SRT, rapport de tournage, arrêt net sur erreur.
- L'exemple `examples/airbnb/` produit une présentation de 60 s environ.

**v0.2 — plugin Claude Code** (fait)
- Skill `/appreel:video` (entretien, promo ou tutoriel), agents scénariste et relecteur.
- Lanceur qui installe la CLI pour le plugin ; commandes `inspect` et `frames` pour les agents.

**v0.3 — une vidéo qui paraît montée à la main** (fait le 22/12/2026)

Constat sur l'exemple Airbnb (22/12/2026) : source floue et saccadée (enregistreur de Playwright, VP9 à 25 i/s, 1 Mbit/s, agrandi en 1080p), page entière toujours à plat, curseur en ligne droite, cartons fixes, un seul fondu, pas de musique. Les chantiers, dans l'ordre :

1. **Capture nette et fluide** : images prises par le navigateur lui-même (screencast du protocole Chrome DevTools) à leur instant réel, en résolution double (`app.scale`, 2 par défaut), réassemblées à 30 i/s à débit constant.
2. **Caméra automatique** : zoom doux vers la zone de l'action, déduit de la chronologie (cible, position) ; l'auteur peut le forcer ou l'interdire par étape (`zoom`).
3. **Habillage** : l'application dans une fenêtre aux coins arrondis et ombrée, posée sur un fond aux couleurs du thème.
4. **Curseur humain** : flèche, trajectoire courbe qui ralentit à l'arrivée, survol avant le clic, frappe à rythme irrégulier mais reproductible (graine fixe).
5. **Cartons animés** : titre, chapitre et fin en HTML/CSS animé (animations CSS dont le compositeur fixe l'instant), rendus image par image par Playwright.
6. **Transitions variées** : glissé, poussé, zoom, choisies par le modèle (promo vive, tutoriel sobre) ; `transition:` sur une scène pour forcer.
7. **Son** : musique de fond composée par la CLI (ou fichier du thème), baissée sous la voix et effacée à la fin ; bruitages de clic, de frappe et de transition.

Les chantiers 2 à 5 partagent un **compositeur** : une page HTML de 1920×1080 où l'image brute du navigateur est posée dans la fenêtre, la caméra appliquée en transformation CSS et le curseur dessiné ; Playwright la capture image par image à 60 i/s. Les images identiques qui se suivent ne sont capturées qu'une fois.

Chaque chantier se déduit du scénario sans durée saisie à la main et reste déterministe.

**v0.4 — formats et chapitres**
- Surbrillance de l'élément ciblé, bulles d'annotation.
- Formats 9:16 et 1:1, vue mobile de l'application.
- Chapitres, un clip par chapitre, image de couverture.
- Cache : ne refilmer que les scènes modifiées.


**Hors périmètre** : applications mobiles natives et logiciels de bureau, avatars et présentateur filmé, éditeur graphique, hébergement des vidéos.

## 3. Principes

1. **Le scénario est la seule source de vérité.** Scènes, textes, ordre et habillage y sont ; aucun identifiant à aligner entre plusieurs fichiers.
2. **La voix fixe le temps.** Aucune durée saisie à la main : chaque phrase est synthétisée d'abord, et le tournage se cale sur sa durée.
3. **Échouer tôt et clairement.** La vérification à blanc trouve un élément manquant en quelques secondes ; toute erreur arrête la CLI avec un code non nul et dit quoi corriger.
4. **Cibler par le sens, pas par la position.** Rôle et nom accessible, libellé ou texte ; jamais de coordonnées pixel.
5. **Déterministe autant que l'application filmée le permet.** Mêmes entrées, même vidéo, sur une application aux données stables.
6. **Ne pas réinventer.** Une bibliothèque reconnue pour chaque besoin courant (section 8) ; le code maison se limite à ce qui fait la valeur d'appreel : la règle de temps, la chronologie et le montage.

## 4. Choix du langage : TypeScript

- Playwright est né en Node ; son API y est la plus complète et la mieux documentée.
- La synthèse d'Edge existe en Node (`msedge-tts`) : plus besoin de Python, une seule installation (`npm i -g appreel` ou `npx appreel`).
- Le plugin Claude Code et les cartons HTML/CSS vivent dans le même écosystème.
- Python apporterait surtout de meilleures bibliothèques d'analyse vidéo, inutiles ici : ffmpeg fait ce travail.

## 5. Structure du dépôt

```
appreel/
├── .claude-plugin/plugin.json      déclaration du plugin
├── skills/video/SKILL.md           /appreel:video
├── agents/
│   ├── scenariste.md               explore l'app, écrit scénario et voix
│   └── relecteur.md                relit rapport et images
├── cli/                            la CLI appreel (paquet npm)
│   ├── package.json                bin : appreel
│   ├── src/
│   │   ├── index.ts                point d'entrée : sous-commandes, options globales, signaux
│   │   ├── commands/               une sous-commande par fichier : init, check, build, voices, doctor
│   │   ├── scenario/               schema.ts (zod), load.ts (YAML + erreurs avec ligne), timing.ts
│   │   ├── voice/                  provider.ts (interface), edge.ts, cache.ts
│   │   ├── capture/                browser.ts, scene.ts, steps.ts, target.ts,
│   │   │                           screencast.ts (images du navigateur), human.ts (gestes, pur)
│   │   ├── render/                 filters.ts (graphes ffmpeg, pur), ffmpeg.ts (exécution), camera.ts (pur),
│   │   │                           stage.ts (pages HTML filmées), compositor.ts, style.ts, compose.ts, subtitles.ts
│   │   ├── audio/                  synth.ts (musique et bruitages, pur)
│   │   ├── report/                 report.ts, storyboard.ts, freeze.ts (détection d'images figées)
│   │   ├── ui/                     output.ts (stdout/stderr, couleurs, TTY), progress.ts, errors.ts
│   │   └── config.ts               fusion options > variables d'environnement > scénario > config utilisateur
│   ├── templates/                  promo.yaml, tutorial.yaml, theme.yaml (livrés avec le paquet)
│   └── tests/                      tests unitaires ; fixtures/site/ = petit site statique pour les tests de bout en bout
├── examples/airbnb/                scenario.yaml, theme.yaml
├── docs/conception.md, docs/journal.md
├── CLAUDE.md
└── README.md
```

Chaque dossier de `src/` a une responsabilité unique ; `commands/` ne fait qu'assembler les autres. `render/filters.ts` construit les graphes de filtres ffmpeg sans rien exécuter : c'est la partie la plus fragile, donc la plus testée.

## 6. Format du scénario

Les clés sont en anglais, les textes dans la langue de la vidéo.

```yaml
video:
  title: Trouver un logement sur Airbnb
  template: promo              # promo | tutorial
  formats: ["16:9"]            # v0.2 : "9:16", "1:1"
  lang: fr
  voice: fr-FR-DeniseNeural
app:
  baseUrl: https://www.airbnb.fr
  viewport: { width: 1600, height: 900 }
  locale: fr-FR
  setup:                       # appliqué au début de chaque scène
    dismiss:                   # bannières à fermer si elles apparaissent
      - { role: button, name: /Accepter|Fermer/ }
theme: ./theme.yaml
scenes:
  - card: title                # carton plein écran
    heading: Trouver le bon logement, en quelques gestes.
    say: Voyons comment trouver un logement sur Airbnb.
  - id: search
    chapter: Rechercher une destination
    steps:
      - goto: /
        say: Tout commence par la destination.
      - type: { target: { label: /Destination/ }, text: Lisbonne }
        say: On tape une ville, les suggestions arrivent aussitôt.
      - click: { role: button, name: /Rechercher/ }
```

**Étapes v0.1** : `goto`, `click`, `point` (le curseur va sur l'élément sans cliquer), `type`, `select`, `scroll` (`{ to: <cible> }` ou `{ by: <pixels> }`), `waitFor`. **v0.3** : option `zoom` d'une étape ; `transition` d'une scène. **v0.4** : `highlight`, `note`.

**Cible** : `{ role, name }`, `{ label }` ou `{ text }`, où un nom entre `/…/` est une expression régulière ; option `nth` quand plusieurs éléments correspondent.

**Règle de temps** : une étape qui porte `say` commence avec sa phrase ; l'étape suivante attend la fin de cette phrase. Les étapes sans `say` s'enchaînent au rythme du modèle (promo plus rapide que tutoriel). Une scène se termine à la fin de sa dernière phrase, plus une courte marge.

## 7. Interface de la CLI

Conçue selon les Command Line Interface Guidelines (clig.dev).

| Commande | Effet | Sortie standard |
| --- | --- | --- |
| `appreel init [dossier]` | crée `scenario.yaml` et `theme.yaml` à partir d'un modèle ; pose les questions seulement dans un terminal interactif | chemins créés |
| `appreel check <scenario>` | vérification à blanc : schéma, outils, chaque cible ; planche de captures | chemin de la planche, ou rapport en `--json` |
| `appreel build <scenario>` | voix, tournage, montage | chemins des fichiers produits, ou rapport en `--json` |
| `appreel voices` | liste les voix, filtrables par `--lang fr` | une voix par ligne, ou `--json` |
| `appreel doctor` | vérifie Node, navigateur, ffmpeg, accès au service de voix | état de chaque outil |

**Options** :
- Globales : `-h/--help`, `--version`, `-q/--quiet`, `-v/--verbose`, `--debug`, `--json`, `--no-color`, `--no-input`.
- `init` : `--template promo|tutorial`, `--url <url>`, `--force` pour écraser des fichiers existants.
- `build` : `--only <scène,…>`, `--out <dossier>` (`out/` par défaut), `--format <16:9>`.

**Règles retenues** :
- Les résultats vont sur la sortie standard, la progression et les messages sur la sortie d'erreur. Animations et couleurs seulement dans un terminal ; `NO_COLOR` et `TERM=dumb` respectés.
- Sans argument requis, la CLI affiche une aide courte avec deux exemples ; une faute de frappe dans une commande donne une suggestion.
- Toute question interactive a son option équivalente ; avec `--no-input` ou sans terminal, une valeur manquante est une erreur qui nomme l'option.
- Un message d'erreur dit la cause et la correction, avec la scène et l'étape en cause (« Scène search, étape 2 : aucun élément « Destination ». Lancez `appreel check` et regardez storyboard.png »). La trace complète n'apparaît qu'avec `--debug`.
- Ctrl-C ferme aussitôt navigateur et ffmpeg, puis sort avec le code 130 ; un second Ctrl-C saute le nettoyage.
- Reprise sans risque : les fichiers de travail de `.appreel/` sont nommés par empreinte de leur contenu ; relancer `build` réutilise ce qui est déjà juste.
- Précédence des réglages : options > variables `APPREEL_*` > scénario > configuration utilisateur (dossier fourni par `env-paths`). Une clé d'API de voix ne passe jamais par une option ni par une variable d'environnement : elle est lue dans un fichier désigné par la configuration.

**Codes de sortie** : 0 succès ; 1 erreur inattendue ; 2 commande ou scénario invalide ; 3 cible introuvable ou étape en échec ; 4 outil manquant ; 130 interruption.

## 8. Bibliothèques

Versions relevées sur npm le 17/12/2026, à confirmer dans leur documentation à l'implémentation.

| Besoin | Paquet | Raison |
| --- | --- | --- |
| Sous-commandes, aide, suggestions | `commander` 15 | le plus répandu en Node, aide et erreurs d'usage incluses |
| Schéma du scénario | `zod` 4 | validation et types TypeScript d'une seule source |
| Lecture du YAML | `yaml` 2 | positions de ligne pour des erreurs précises |
| Navigateur | `playwright` 1.66 | ciblage par rôle, enregistrement vidéo |
| Voix | `msedge-tts` 2 | voix neuronales d'Edge sans Python |
| Lancement de ffmpeg | `execa` 10 | arrêt propre des processus enfants, erreurs lisibles |
| Binaire ffmpeg | `ffmpeg-static` 5 | ffmpeg livré avec le paquet ; ffmpeg du système en priorité s'il existe |
| Questions de `init` | `@clack/prompts` 1 | questions propres, désactivables |
| Couleurs | `picocolors` | léger, respecte `NO_COLOR` |
| Dossiers de cache et de configuration | `env-paths` 4 | chemins propres à chaque système |
| Tests, compilation | `vitest` 5, `tsup` 9, `tsx` | standards actuels |

Écarté : `fluent-ffmpeg`, marqué abandonné sur npm ; les graphes de filtres sont construits par `render/filters.ts`.

## 9. Fonctionnement d'un `build`

1. **Voix** : une piste par phrase, durée mesurée, mise en cache par texte et voix.
2. **Vérification à blanc** : parcourt les scènes sans filmer, vérifie chaque cible, produit `storyboard.png`.
3. **Tournage** : un contexte Playwright par scène, curseur visible ; les images du navigateur sont reçues avec leur instant et réassemblées à 30 i/s ; chronologie des étapes (instant, cible, position à l'écran) écrite à côté.
4. **Montage** : chaque scène est composée image par image (fenêtre, caméra, curseur, bandeau ; cartons animés), sa voix posée sur la chronologie ; puis transitions, musique baissée sous la voix, bruitages, fondus d'ouverture et de fin, normalisation à −16 LUFS, sous-titres.

Fichiers de travail dans `.appreel/`, sorties dans `out/` : `<titre>.mp4`, `<titre>.srt`, `report.json`, `storyboard.png`.

## 10. Plugin (v0.2)

- **Skill `video`** : demande le type (promo ou tutoriel), l'application et la durée ; fait écrire le scénario ; lance `check` et montre la planche ; corrige ; lance `build` ; fait relire.
- **Agent scénariste** : parcourt l'application, propose un découpage à valider, puis écrit le scénario et la voix.
- **Agent relecteur** : lit le rapport et des images extraites de la vidéo ; signale images figées, éléments hors cadre, décalage entre voix et image.

## 11. Exemple Airbnb et tests

`examples/airbnb/` montre l'outil sur un site connu : recherche d'une destination, choix des dates, liste de logements, fiche d'un logement.

Un site public change sans prévenir et peut bloquer les navigateurs automatisés : contenu différent d'un jour à l'autre, bannières de cookies, vérifications anti-robot. L'exemple sert donc de démonstration, pas de test. Les tests de bout en bout tournent sur `cli/tests/fixtures/site/`, un petit site statique servi en local, stable et sans réseau. La vidéo de l'exemple reste un usage interne : la publier demanderait l'accord d'Airbnb.

## 12. Critères de terminé de la v0.1

- `appreel build examples/airbnb/scenario.yaml` produit une vidéo 16:9 sans intervention, tant que le site reste accessible. La durée suit le texte : environ 40 s pour le scénario d'exemple.
- Sur le site de test, le rapport ne signale rien : aucun silence de plus de 2,5 s entre deux phrases d'une scène, aucune image figée hors carton avec plus de 2 s sans voix, aucune image figée de plus de 8 s.
- Une cible introuvable arrête `check` au plus 8 s après le début de l'étape, avec le nom de la scène et de l'étape, une capture de l'écran, code 3.
- La CLI passe la liste de contrôle de clig.dev (aide, codes de sortie, sorties standard et d'erreur, couleurs, Ctrl-C).
- Tests unitaires du schéma, de la règle de temps et de la construction des filtres ffmpeg.

## 13. Questions ouvertes

- Canaux de diffusion prioritaires (fixent les formats de la v0.2).
- Voix pour les vidéos publiées : synthèse d'Edge ou service sous contrat (Azure Speech, ElevenLabs…), et budget.
- Langues au-delà du français.
- Auteurs des scénarios : développeurs, marketing, ou toujours via l'agent.
- Distribution : dépôt GitHub ou GitLab, paquet npm public ou privé, marketplace de plugins.
- Régénération automatique des tutoriels en intégration continue.

## 14. Décisions

| Date | Décision | Raison |
| --- | --- | --- |
| 17/12/2026 | Architecture hybride : CLI + plugin Claude Code, dans un seul dépôt | CLI testée et réutilisée ; l'agent écrit les scénarios ; une seule version à suivre |
| 17/12/2026 | TypeScript plutôt que Python | Playwright natif, voix sans Python, même écosystème que le plugin |
| 17/12/2026 | ffmpeg pour le montage, pas Remotion | suffit pour fondus, zooms, sous-titres ; Remotion payant au-delà de 3 personnes |
| 17/12/2026 | Nom : appreel | court, lisible en français et en anglais ; libre sur npm au 17/12/2026 |
| 17/12/2026 | Exemple sur Airbnb, tests sur un site local | un site public n'est ni stable ni sûr pour des tests automatiques |
| 17/12/2026 | `listr2` retiré | les étapes se suivent sans parallélisme : une ligne horodatée par étape sur la sortie d'erreur suffit |
| 17/12/2026 | Une image fixe sous la voix n'est pas un défaut | mesuré sur le site de test : en promo, la page reste immobile pendant la phrase ; le défaut réel de l'ancien outil était l'image figée sans voix. Le rapport signale donc plus de 2 s fixes sans voix, ou 8 s fixes en tout |
| 17/12/2026 | Chaque scène commence par `goto` et la session passe d'une scène à l'autre | une scène est filmée dans un onglet neuf ; garder cookies et stockage évite de revoir la bannière de consentement ou de se reconnecter |
| 17/12/2026 | Les `goto` et `waitFor` muets du début d'une scène ne sont pas montrés | une scène ne s'ouvre jamais sur une page à moitié chargée |
| 17/12/2026 | La vidéo est assemblée dans `.appreel/` puis copiée dans `out/` | sous Windows, une vidéo ouverte dans un lecteur est verrouillée ; le travail n'est pas perdu |
| 17/12/2026 | Le plugin passe avant les effets et formats (v0.2 au lieu de v0.3) | les personnes visées n'écrivent pas de YAML : sans skill ni agents, le plugin ne leur sert à rien |
| 17/12/2026 | Lanceur `scripts/appreel.mjs` qui installe la CLI dans `CLAUDE_PLUGIN_DATA` | le plugin livre les sources ; ce dossier survit aux mises à jour, et une empreinte des sources déclenche la réinstallation |
| 17/12/2026 | Commandes `inspect` et `frames` | le scénariste lit les rôles et noms exacts d'une page au lieu de les deviner ; le relecteur voit la vidéo par une planche horodatée |
| 17/12/2026 | La skill mène l'entretien, les agents travaillent sans parler à la personne | un sous-agent ne peut pas poser de question : chaque validation passe par la skill |
| 22/12/2026 | v0.3 recentrée sur la qualité perçue ; formats et chapitres repoussés en v0.4 | une vidéo floue, à plat et muette ne sert ni la promo ni le tutoriel, quel que soit son format |
| 22/12/2026 | Toujours pas de Remotion : cartons animés en HTML/CSS rendus image par image par Playwright, montage ffmpeg | gratuit quelle que soit la taille de l'équipe, déterministe, réutilise le thème HTML/CSS existant |
| 22/12/2026 | Animations CSS pilotées par l'API Web Animations, sans GSAP | standard du navigateur : aucune dépendance ni licence à vérifier ; `currentTime` fixé à chaque image rend le rendu déterministe |
| 22/12/2026 | Caméra, fenêtre et curseur composés dans une page HTML, pas par les filtres ffmpeg | `crop` et `zoompan` de ffmpeg arrondissent au pixel : un zoom lent tremble. Une transformation CSS est sous-pixel et l'ombre, les coins arrondis et le curseur viennent avec |
| 22/12/2026 | Compositeur par capture d'écran Playwright, pas par screencast | mesuré : le screencast livre souvent l'image précédente (103 images fausses sur 120), la capture d'écran est toujours juste ; 4 pages en parallèle et les images répétées capturées une seule fois compensent sa lenteur (environ 90 ms par image) |
| 22/12/2026 | Curseur dessiné au montage à partir des gestes enregistrés | le mouvement est parfait à 60 i/s quelle que soit la cadence de capture ; la vraie souris suit le même chemin, donc les effets de survol de la page restent filmés |
| 22/12/2026 | Tournage dans un second navigateur lancé avec `--force-device-scale-factor` | mesuré : Chrome sans fenêtre envoie des images à 1 px par px CSS quel que soit `deviceScaleFactor` ; seul ce drapeau donne la double résolution |
| 22/12/2026 | Sortie à 60 i/s | caméra et curseur sont calculés à chaque image : 60 i/s les rend aussi fluides qu'un enregistrement d'écran de démonstration ; la page elle-même est capturée à 25-50 i/s |
| 22/12/2026 | Capture par le screencast du protocole Chrome DevTools au lieu de l'enregistreur de Playwright | l'enregistreur fixe 25 i/s et un débit bas ; le screencast donne chaque image en JPEG de qualité choisie avec son instant, en résolution double pour zoomer sans flou |
| 22/12/2026 | Musique : composée par la CLI (`music.track: auto`), ou fichier désigné par le thème | aucun morceau à télécharger, à redistribuer ni à vérifier : la piste est synthétisée, reproductible et à la durée exacte de la vidéo. Remplace l'idée de morceaux CC0 livrés |

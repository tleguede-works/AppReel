<p align="center"><img src="assets/banner.png" alt="appreel : décrivez votre application en quelques lignes, appreel en fait la vidéo." width="720"></p>

# appreel

**Décrivez votre application en quelques lignes, appreel en fait la vidéo.**

appreel ouvre votre application web dans un vrai navigateur, la parcourt comme un visiteur, pose une voix off sur chaque geste et monte le tout en MP4 1080p avec sous-titres. Vous écrivez un fichier texte ; une commande produit la vidéo, en quelques minutes, sur votre machine.

```
appreel build demo/scenario.yaml
```

## Pourquoi cet outil existe

J'avais construit une application d'annonces immobilières et je voulais une courte vidéo pour la présenter : on arrive sur le site, on cherche un logement, on ouvre une fiche, une voix explique.

Trois chemins s'offraient à moi, et aucun ne me convenait :

- **Filmer mon écran et monter à la main.** Une après-midi par vidéo, et tout est à refaire dès que l'interface change.
- **Payer un outil vidéo à base d'IA.** Un abonnement mensuel pour quelques vidéos par an, et un résultat qui montre rarement ma vraie application.
- **Décrire la vidéo à une IA en longs prompts.** Beaucoup d'essais, et une vidéo différente à chaque fois.

J'ai donc écrit un premier script pour mon projet. Il marchait, mais les durées étaient réglées à la main et des plans restaient figés plusieurs secondes. appreel en est la version reprise et rendue réutilisable : la voix fixe le rythme, le scénario est vérifié avant le tournage, et un rapport signale les défauts.

## Ce que vous obtenez

- **Une vidéo de votre vraie application**, filmée dans Chrome, avec un curseur visible qui glisse vers chaque bouton.
- **Une voix off en français**, ou dans une autre langue parmi plus de 300 voix, calée sur les gestes : chaque phrase commence quand l'action commence.
- **Un montage propre** : cartons de titre et de fin, bandeaux de chapitre, fondus, son normalisé à -16 LUFS.
- **Des sous-titres SRT** tirés du texte du scénario.
- **Un rapport** (`report.json`) qui signale les images figées et les silences trop longs.
- **Une vidéo à jour en une commande** : quand l'interface change, vous relancez `build`.

Pour un ordre de grandeur, l'exemple fourni produit une vidéo de 37 s en 2 min 20 environ sur un ordinateur portable.

## Comment ça marche

1. **Vous écrivez le scénario** : des scènes, et dans chaque scène des gestes (ouvrir une page, cliquer, saisir, faire défiler) accompagnés d'une phrase.
2. **`appreel check` le vérifie sans filmer** : chaque élément visé doit exister. Vous obtenez une planche de captures étape par étape, et l'endroit exact d'une erreur.
3. **`appreel build` produit la vidéo** : synthèse de la voix, tournage calé sur la durée de chaque phrase, puis montage comme le ferait un monteur : l'application dans une fenêtre de navigateur, une caméra qui s'approche de chaque geste, un curseur au mouvement humain, des cartons animés, des transitions, une musique de fond qui se baisse sous la voix et les bruits de clic et de frappe. 1080p à 60 images/s.

Un scénario ressemble à ceci :

```yaml
video:
  title: Trouver un logement à Lisbonne
  template: promo            # ou tutorial : rythme plus lent, chaque clic montré

app:
  baseUrl: https://www.airbnb.fr
  setup:
    dismiss:                 # bannières à fermer si elles apparaissent
      - { role: button, name: Uniquement les cookies nécessaires }

scenes:
  - card: title
    heading: Trouver un logement à Lisbonne, en une minute.
    say: Voyons comment trouver un logement à Lisbonne.

  - id: recherche
    chapter: Choisir sa destination
    steps:
      - goto: /
      - type: { target: { role: searchbox, name: Destination }, text: Lisbonne }
        say: On saisit la destination,
      - click: { role: option, name: "Lisbonne, Portugal" }
        say: puis on choisit la bonne suggestion.
```

Les éléments sont désignés par ce que l'on voit à l'écran (un bouton « Rechercher », un champ « Destination »), jamais par des coordonnées : le scénario continue de fonctionner quand la mise en page bouge. Le scénario complet est dans [examples/airbnb](examples/airbnb/scenario.yaml).

## Installation

Il faut **Node.js 22** ou plus et **Google Chrome** (ou Edge). À défaut, `npx playwright install chromium` installe un navigateur. ffmpeg est fourni avec le paquet ; celui de votre système est utilisé s'il existe.

```
git clone https://github.com/tleguede-works/AppReel.git
cd AppReel/cli
npm install
npm run build
npm link            # rend la commande appreel disponible partout
appreel doctor      # vérifie Node, ffmpeg, le navigateur et le service de voix
```

### Avec Claude Code (sans écrire de scénario)

appreel est aussi un plugin Claude Code. Vous décrivez la vidéo voulue, Claude fait le reste :

```
/plugin marketplace add tleguede-works/AppReel
/plugin install appreel@appreel
```

Puis, dans votre projet : `/appreel:video`, ou simplement « fais une vidéo de présentation de mon application ».

La skill vous pose quelques questions (type de vidéo, adresse, public, message, parcours à montrer, habillage, voix), puis :

1. l'agent **scénariste** explore l'application et vous propose un découpage, scène par scène, avec le texte de la voix ;
2. après votre accord, il écrit le scénario et le vérifie ; vous voyez la planche de captures ;
3. la vidéo est tournée et montée ;
4. l'agent **relecteur** regarde le résultat, signale les défauts et fait corriger les scènes concernées.

Au premier usage, le plugin installe la CLI dans son dossier de données (1 à 3 minutes). Il faut Node.js 22 et Chrome sur la machine.

## Utilisation

```
appreel init demo --url https://mon-application.fr   # crée demo/scenario.yaml et demo/theme.yaml
appreel check demo/scenario.yaml                     # vérifie, sans filmer
appreel build demo/scenario.yaml                     # produit la vidéo
```

Les fichiers produits sont dans `demo/out/` :

| Fichier | Contenu |
| --- | --- |
| `<titre>.mp4` | la vidéo, 1920×1080, 30 i/s, H.264 et AAC |
| `<titre>.srt` | les sous-titres |
| `report.json` | durée, scènes, avertissements |

Les fichiers de travail (enregistrements bruts, captures de `check`, vidéo assemblée) sont dans `demo/.appreel/` ; les voix sont gardées en cache d'un build à l'autre.

### Commandes

| Commande | Rôle |
| --- | --- |
| `appreel init [dossier]` | crée un scénario et un thème à partir d'un modèle (`--template promo` ou `tutorial`, `--url`) |
| `appreel check <scenario>` | joue le scénario sans filmer et produit `storyboard.png` |
| `appreel build <scenario>` | produit la vidéo ; `--only scene1,scene2` refilme seulement ces scènes, `--out` choisit le dossier |
| `appreel inspect <adresse>` | liste les éléments d'une page que l'on peut viser (rôle et nom), avec une capture |
| `appreel frames <vidéo>` | planche d'images horodatées extraites d'une vidéo, pour la relire |
| `appreel voices --lang fr` | liste les voix disponibles |
| `appreel doctor` | vérifie les outils nécessaires |

Options communes : `--json` (résultat structuré sur la sortie standard), `-q` (silencieux), `-v` (détaillé), `--debug` (trace complète d'une erreur), `--no-input` (aucune question). `appreel <commande> --help` donne des exemples.

### Habillage

`theme.yaml` règle le nom affiché sur les cartons, le logo, les couleurs et les polices :

```yaml
brandName: Mon application
logo: ./logo.png
colors:
  background: "#F7F5F0"
  accent: "#E0484E"
fonts:
  heading: "Georgia, serif"
```

### Codes de sortie

`0` succès · `1` erreur inattendue · `2` commande ou scénario invalide · `3` élément introuvable pendant une étape · `4` outil manquant · `130` interruption. Une étape qui échoue arrête la commande avec un code non nul : une vidéo à moitié tournée n'est jamais livrée comme réussie.

## Limites à connaître

- **Format** : 16:9 seulement. Les formats 9:16 et 1:1 pour les réseaux sociaux sont prévus en v0.4.
- **Musique** : la piste `auto` est composée par appreel (synthèse, sans échantillon ni licence). Pour une autre ambiance, donnez un fichier dont vous avez les droits dans `music.track` du thème.
- **Voix** : les voix neuronales d'Edge sont gratuites mais n'ont pas de licence d'usage officielle. Elles conviennent à un usage interne ; pour une vidéo publiée, un service sous contrat (Azure Speech, ElevenLabs…) est plus sûr. La CLI prévoit une interface pour brancher un autre fournisseur.
- **Connexion Internet** : nécessaire pour la synthèse vocale ; le reste tourne en local.
- **Sites tiers** : filmer un site qui n'est pas le vôtre, comme dans l'exemple Airbnb, sert à la démonstration. Publier la vidéo demande l'accord de son propriétaire.
- **Applications avec connexion** : des cookies peuvent être fournis dans `app.setup.cookies` ; il n'y a pas encore d'étape de connexion dédiée.

## Organisation du dépôt

| Dossier | Contenu |
| --- | --- |
| `cli/` | la CLI en TypeScript, ses modèles (`templates/`) et ses tests |
| `skills/video/` | la skill `/appreel:video` et la référence du format de scénario |
| `agents/` | les sous-agents scénariste et relecteur |
| `bin/` | commande `appreel` fournie par le plugin (lanceurs sh et cmd) |
| `scripts/appreel.mjs` | installe la CLI à la première utilisation, puis la lance |
| `examples/airbnb/` | un scénario complet sur un site public |
| `.claude-plugin/` | déclaration du plugin et de la marketplace Claude Code |
| `docs/` | [conception](docs/conception.md) et [journal](docs/journal.md) |
| `assets/` | logo (SVG et PNG) et bannière ; `banner.html` sert à régénérer la bannière |

## Contribuer

```
cd cli
npm test            # tests unitaires et de bout en bout
npx tsc --noEmit    # vérification des types
```

Les tests de bout en bout filment un petit site local (`cli/tests/fixtures/site/`) et demandent Chrome, ffmpeg et un accès Internet pour la voix ; `APPREEL_SKIP_E2E=1` les saute. Le guide complet est dans [CONTRIBUTING.md](CONTRIBUTING.md) et l'historique des versions dans [CHANGELOG.md](CHANGELOG.md). Signalez un problème ou proposez une idée dans les [issues](https://github.com/tleguede-works/AppReel/issues).

## Licence

[MIT](LICENSE) © 2026 Komlagan Thibaut Legrand LEGUEDE. Vous pouvez utiliser, modifier et redistribuer appreel, y compris dans un projet commercial, à condition de conserver la mention de copyright et le texte de la licence.

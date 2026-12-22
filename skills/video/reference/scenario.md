# Format du scénario appreel

Un scénario est un fichier YAML : `scenario.yaml`, à côté d'un `theme.yaml`. `check` le valide et donne le numéro de ligne de chaque erreur.

## Structure

```yaml
video:
  title: Trouver un logement à Lisbonne   # obligatoire ; donne aussi le nom du fichier MP4
  template: promo                         # promo (rythme vif) ou tutorial (lent, chaque clic montré)
  lang: fr
  voice: fr-FR-DeniseNeural
  rate: 1                                 # vitesse de la voix, 1 = normale

app:
  baseUrl: https://www.exemple.fr         # les goto sont relatifs à cette adresse
  viewport: { width: 1600, height: 900 }  # taille de la fenêtre filmée
  locale: fr-FR
  setup:
    cookies: []                           # [{ name, value, domain, path }] ajoutés avant chaque scène
    dismiss:                              # bannières à fermer si elles apparaissent après un goto
      - { role: button, name: "/Refuser|Uniquement les cookies nécessaires/i" }

theme: ./theme.yaml                       # ou l'objet du thème directement

scenes: [...]
```

## Scènes

**Carton** (plein écran animé : les mots du titre montent un à un, voix possible) :

```yaml
- card: title            # title (ouverture), chapter (entre deux parties), text (intermédiaire) ou end (fin, logo)
  heading: Trouver un logement en une minute.
  subheading: Une ligne de plus, facultative.
  say: Voyons comment trouver un logement en une minute.
  transition: zoom       # facultatif : comment on arrive sur cette scène
```

Un carton `chapter` affiche un grand numéro (01, 02…) et le titre de la partie : c'est le carton de transition entre deux parties d'un tutoriel. En promo, préférer le bandeau `chapter:` des scènes, plus court.

**Scène d'application** (filmée) :

```yaml
- id: recherche                  # minuscules, chiffres, tirets ; unique
  chapter: Choisir sa destination # bandeau animé au début de la scène (facultatif)
  transition: push               # facultatif
  steps:
    - goto: /                    # obligatoire en première étape
    - type: { target: { role: searchbox, name: Destination }, text: Lisbonne }
      say: On saisit la destination.
    - click: { role: button, name: Rechercher }
      zoom: false                # facultatif : garder la page entière sur ce geste
```

Chaque étape a **une seule** action et, au plus, une phrase `say`.

## Mise en scène automatique

Rien à écrire : appreel monte la vidéo comme un monteur.

- **Caméra** : chaque scène s'ouvre sur la fenêtre entière, puis la caméra s'approche doucement de l'élément visé par `click`, `point`, `type` et `select`, suit le curseur d'un élément à l'autre et recule pendant un chargement ou un défilement. `zoom: false` sur une étape garde la vue large ; `zoom: 1.4` force le grossissement (1 à 2,5).
- **Curseur** : une flèche qui suit une trajectoire courbe, ralentit à l'arrivée, marque un temps avant de cliquer ; chaque clic l'enfonce et laisse une onde. La frappe suit un rythme irrégulier, comme une personne.
- **Habillage** : l'application tourne dans une fenêtre de navigateur posée sur un fond aux couleurs du thème (`window` dans le thème).
- **Transitions** : choisies par le modèle (promo : `zoom` après un carton, `push` entre deux scènes ; tutoriel : `fade`) ; `black` avant le carton de fin. `transition:` sur une scène la remplace : `fade`, `push`, `slide`, `zoom`, `wipe`, `circle`, `black`.
- **Son** : musique de fond composée pour la durée de la vidéo, baissée automatiquement sous la voix ; bruits de clic, de frappe et de transition. Réglables dans le thème (`music`, `sounds`).

## Actions

| Action | Forme | Effet |
| --- | --- | --- |
| `goto` | `goto: /chemin` | ouvre la page et ferme les bannières de `dismiss` |
| `click` | `click: <cible>` | le curseur glisse vers l'élément et clique |
| `point` | `point: <cible>` | le curseur glisse vers l'élément, sans cliquer : pour montrer |
| `type` | `type: { target: <cible>, text: "…" }` | clique dans le champ et tape le texte lettre par lettre |
| `select` | `select: { target: <cible>, value: "…" }` | choisit une valeur dans une liste déroulante native |
| `scroll` | `scroll: { by: 600 }` ou `scroll: { to: <cible> }` | défilement doux |
| `waitFor` | `waitFor: <cible>` | attend qu'un élément apparaisse (contenu chargé après la page) |
| `wait` | `wait: 1500` | pause en millisecondes ; à éviter, la voix fixe déjà le rythme |

## Cibles

Toujours par ce que l'on voit, jamais par coordonnées ni sélecteur CSS :

| Forme | Exemple | Quand |
| --- | --- | --- |
| rôle et nom | `{ role: button, name: Rechercher }` | le cas général : boutons, liens, champs, titres, onglets |
| libellé | `{ label: Destination }` | un champ de formulaire avec un libellé visible |
| texte | `{ text: "Plus de 1 000 logements" }` | un texte sans rôle particulier |

- Un nom entre barres obliques est une expression régulière : `name: "/Appartement/"`, `name: "/rech/i"`. Utile quand le texte exact change (nombres, dates).
- Sans `nth`, la cible est le **premier élément visible** qui correspond ; `nth: 2` prend le troisième (même invisible).
- Les rôles et noms exacts d'une page se lisent avec `inspect <adresse>` : une ligne `button "Rechercher"` donne `{ role: button, name: Rechercher }`.

## Rythme

Personne n'écrit de durée : chaque étape dure le temps de sa phrase, plus une courte respiration ; une étape sans phrase dure environ 0,7 s (promo) ou 1,2 s (tutoriel). Un carton dure le temps de sa phrase, 3 s au moins.

- Compter environ **2,5 mots par seconde** de voix. Une promo de 45 s, c'est 110 mots environ.
- Une phrase par geste important ; les gestes intermédiaires restent muets.
- Une phrase peut se couper sur deux étapes (« On saisit la destination, » puis « puis on choisit la suggestion. ») pour coller aux gestes.
- Promo : 3 à 5 scènes, 30 à 90 s. Tutoriel : un chapitre par sous-tâche, phrases à l'impératif (« Cliquez sur… »).

## Pièges connus

- **Une scène s'ouvre dans un onglet neuf** : elle commence toujours par `goto`, même si la scène précédente finissait sur la bonne page. Cookies et stockage sont conservés d'une scène à l'autre.
- **Les étapes muettes du début ne sont pas montrées** : mettre `goto` puis `waitFor` sans phrase, et la première phrase sur le premier geste visible. La scène ne s'ouvre ainsi jamais sur une page en chargement.
- **Contenu chargé après la page** (listes, résultats, cartes) : ajouter `waitFor` sur un élément de ce contenu juste après `goto`.
- **Bannières de cookies** : les mettre dans `dismiss`, en visant le bouton qui refuse ou limite aux cookies nécessaires.
- **Clic qui change de page** : l'étape suivante attend son élément ; inutile d'ajouter `wait`.
- **Listes de suggestions** (recherche avec autocomplétion) : `type`, puis `click: { role: option, name: … }`.
- **Élément présent en double** (menu mobile caché et menu visible) : le premier visible est pris ; sinon `nth`.

## Thème

```yaml
brandName: Mon application
logo: ./logo.png                       # chemin relatif au thème
colors:                                # #RRGGBB ; toutes facultatives
  background: "#F7F5F0"
  surface: "#FFFFFF"
  text: "#1B1A17"
  muted: "#5B574F"
  accent: "#E0484E"                    # barre des cartons, numéro des chapitres, curseur
  onAccent: "#FFFFFF"
fonts:
  heading: "Georgia, serif"
  body: "'Segoe UI', Roboto, Arial, sans-serif"
  files:                               # polices à embarquer (facultatif)
    - { family: "Ma Police", path: ./fonts/ma-police.woff2 }
window: browser                        # browser (fenêtre avec barre d'adresse), plain (sans barre) ou none (plein cadre)
music:
  track: auto                          # auto (composée par appreel), none, ou un fichier audio dont vous avez les droits
  volume: 1                            # 0,5 la divise par deux, 2 la double
sounds: true                           # clics, frappes, souffles de transition
```

## Fichiers produits

| Chemin | Contenu |
| --- | --- |
| `out/<titre>.mp4` | la vidéo 1920×1080 |
| `out/<titre>.srt` | les sous-titres |
| `out/report.json` | durée, scènes (début, durée, nombre de phrases), avertissements |
| `.appreel/storyboard.png` | planche de `check` |
| `.appreel/check/<scène>-<n>-erreur.png` | écran au moment d'un échec |

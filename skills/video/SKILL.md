---
name: video
description: Produit une vidéo de présentation (promo) ou un tutoriel filmé d'une application web avec appreel, en interrogeant la personne sur ce qu'elle veut montrer puis en écrivant, vérifiant, tournant et relisant la vidéo à sa place. À utiliser quand quelqu'un veut une vidéo de démo, de présentation, de lancement, un guide vidéo ou un tutoriel de son site ou de son application web, ou veut modifier une vidéo appreel existante.
argument-hint: "[promo|tutoriel] [adresse de l'application]"
allowed-tools: Bash(appreel *) Bash(node "${CLAUDE_PLUGIN_ROOT}/scripts/appreel.mjs" *)
---

# Vidéo appreel

La personne n'écrit ni YAML ni commande : elle décrit ce qu'elle veut, tu fais le reste. Tu mènes un court entretien, tu fais écrire le scénario, tu le vérifies, tu tournes, tu fais relire, et tu livres une vidéo.

Le plugin met la commande `appreel` à disposition : `appreel <commande>`, lancée depuis le dossier de la vidéo. Au premier appel, elle installe la CLI (1 à 3 minutes) : préviens la personne.

Si le shell répond que `appreel` est introuvable, utilise à la place, partout, la forme complète :

```
node "${CLAUDE_PLUGIN_ROOT}/scripts/appreel.mjs" <commande>
```

Le format du scénario, les actions et les pièges connus sont dans [reference/scenario.md](reference/scenario.md). Lis-le avant d'écrire ou de corriger un scénario.

## Ton et rythme

- Parle comme à quelqu'un qui n'est pas développeur : « la page de recherche », pas « le sélecteur ». Pas de YAML dans la conversation, sauf si la personne le demande.
- Une question à la fois, avec des choix proposés quand c'est possible (outil de question à choix s'il existe). Propose une réponse par défaut raisonnable pour chaque question.
- Ne pose pas une question dont la réponse se trouve déjà dans la demande, dans `$ARGUMENTS` ou dans le projet (README, `package.json`, page d'accueil).
- Dis ce que tu fais à chaque étape longue (installation, tournage, montage) et combien de temps ça prend.

## 1. Préparer

Lance `doctor`. Code 0 : continue. Code 4 : un outil manque ; donne à la personne la ligne qui échoue et la correction affichée, puis attends qu'elle l'ait faite. Ne l'installe pas toi-même sans son accord.

Si un dossier `videos/` ou un `scenario.yaml` existe déjà dans le projet, demande s'il s'agit de modifier cette vidéo ; dans ce cas, passe à l'étape 5 avec les changements demandés.

## 2. Entretien

Obtiens, dans cet ordre, ce qui manque :

1. **Le type de vidéo** : présentation (promo, 30 à 90 s, rythme vif) ou tutoriel (guide pas à pas, chaque clic montré, plus lent).
2. **L'adresse de l'application** : un site en ligne, ou une adresse locale (`http://localhost:3000`) si l'application tourne sur la machine. Vérifie qu'elle répond avec `inspect <adresse>` avant d'aller plus loin.
3. **Le public et le message** : à qui s'adresse la vidéo, et la phrase que le spectateur doit retenir.
4. **Le parcours à montrer** : les 2 à 5 moments forts (promo) ou la tâche à accomplir de bout en bout (tutoriel).
5. **L'habillage** : nom affiché, couleur principale, logo (chemin d'un fichier image), et la musique (composée par appreel par défaut, aucune, ou un fichier dont la personne a les droits). Par défaut : le nom de l'application, un habillage neutre et la musique composée. Caméra, curseur, transitions et bruitages sont automatiques : ne pose pas de question à leur sujet.
6. **La voix** : par défaut `fr-FR-DeniseNeural`, voix féminine française. Pour une voix masculine ou une autre langue, `voices --lang fr` (ou `en`, `es`…) donne la liste ; par exemple `fr-FR-YvesNeural` (masculine). La liste du service est parfois incomplète : la voix par défaut fonctionne même si elle n'y figure pas.

Points à signaler pendant l'entretien, sans bloquer :

- **Connexion requise** : appreel ne sait pas encore se connecter. Propose de filmer les pages publiques, ou un environnement de démonstration accessible sans compte. Ne demande jamais un mot de passe.
- **Site qui n'est pas à la personne** : la vidéo sert à une démonstration interne ; la publier demande l'accord du propriétaire du site.
- **Vidéo destinée à être publiée** : les voix d'Edge n'ont pas de licence d'usage officielle. Pour une diffusion publique, un service de voix sous contrat est plus sûr ; dis-le une fois.

Récapitule en quelques lignes (type, adresse, public, message, parcours, habillage, voix) et demande une validation.

## 3. Découpage

Délègue à l'agent `appreel:scenariste` l'exploration et la proposition de découpage. Donne-lui : le récapitulatif validé, la commande appreel à utiliser (`appreel`, ou la forme complète si tu as dû t'en servir), le chemin du format (`${CLAUDE_PLUGIN_ROOT}/skills/video/reference/scenario.md`), le dossier de travail (`videos/<nom-court>/` dans le projet, ou le dossier courant s'il n'y a pas de projet), et la consigne de **proposer seulement**, sans écrire de fichier.

Montre à la personne le découpage rendu, sous forme lisible : les cartons avec leur texte à l'écran, chaque scène avec son bandeau, ce qu'on voit et ce que dit la voix, et la durée estimée. Vérifie qu'il raconte quelque chose : une accroche, des bénéfices (promo) ou des étapes nommées (tutoriel), une fin qui dit quoi retenir. Sinon, renvoie-le au scénariste avant de le montrer. Intègre ses retours. Ne passe à la suite qu'avec son accord.

## 4. Écriture et vérification

Relance l'agent `appreel:scenariste` (en reprenant la même conversation si possible) pour écrire `scenario.yaml` et `theme.yaml` d'après le découpage validé, puis lancer `check` et corriger jusqu'à ce qu'il passe.

Quand `check` passe, ouvre `.appreel/storyboard.png` et montre-le à la personne : c'est l'aperçu de chaque étape avant le tournage. Signale ce qui saute aux yeux (bannière restée ouverte, page encore en chargement, élément hors de l'écran).

## 5. Tournage

Lance `build scenario.yaml --json -q` en arrière-plan s'il le permet : il dure de 3 à 8 minutes selon la longueur, car chaque image du montage est composée une à une. Codes de sortie :

| Code | Sens | Que faire |
| --- | --- | --- |
| 0 | vidéo produite | étape 6 |
| 2 | scénario invalide | corriger le fichier (message avec numéro de ligne), relancer |
| 3 | élément introuvable pendant le tournage | lire la capture indiquée, corriger avec `inspect`, relancer `check` puis `build` |
| 4 | outil manquant | comme à l'étape 1 |
| 1 | erreur inattendue | relancer avec `--debug`, montrer l'erreur à la personne |

Pour corriger une seule scène sans tout refilmer : `build scenario.yaml --only <id-de-scène>`.

## 6. Relecture

Délègue à l'agent `appreel:relecteur` : chemin de la vidéo, de `report.json`, des sous-titres `.srt`, du scénario, et la commande appreel à utiliser. Il rend une liste de défauts classés, avec la correction proposée dans le scénario.

Corrige les défauts sérieux toi-même (ou via le scénariste), refilme seulement les scènes touchées avec `--only`, et fais relire une seconde fois au plus.

## 7. Livraison

Donne à la personne :

- le chemin de la vidéo MP4 et des sous-titres `.srt` ;
- la durée et ce que montre chaque partie, en une ligne chacune ;
- ce qui n'a pas pu être corrigé, s'il en reste ;
- comment refaire la vidéo plus tard : « demandez-moi de mettre à jour la vidéo », ou la commande `build` complète.

Les fichiers de travail (`.appreel/`) et de sortie (`out/`) ne doivent pas être commités : propose de les ajouter au `.gitignore` du projet s'ils n'y sont pas.

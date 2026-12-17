# Contribuer à appreel

Merci de votre intérêt. Les signalements de problème, les idées et les corrections sont les bienvenus, qu'il s'agisse de la CLI, de la skill, des agents ou de la documentation.

## Signaler un problème

Ouvrez une [issue](https://github.com/tleguede-works/AppReel/issues) avec :

- ce que vous avez lancé et ce que vous attendiez ;
- la sortie de `appreel doctor --json` (version de Node, de ffmpeg, navigateur) ;
- le message d'erreur complet, en relançant la commande avec `--debug` ;
- si possible, le scénario réduit au plus petit cas qui reproduit le problème. Retirez-en toute adresse interne, donnée personnelle ou cookie de session.

Pour une idée de fonctionnalité, décrivez la vidéo que vous voulez obtenir avant la solution que vous imaginez.

## Préparer son poste

Il faut Node.js 22 ou plus, Git et Google Chrome (ou Edge). ffmpeg est fourni par les dépendances.

```
git clone https://github.com/tleguede-works/AppReel.git
cd AppReel/cli
npm install
npx tsx src/index.ts doctor      # lance la CLI depuis les sources
```

`npx tsx tests/serve.ts` sert le site de test local et affiche son adresse : pratique pour essayer un scénario à la main.

## Organisation du code

| Dossier | Rôle |
| --- | --- |
| `cli/src/scenario/` | schéma du scénario, chargement, règle de temps |
| `cli/src/voice/` | fournisseurs de voix et cache |
| `cli/src/capture/` | navigateur, curseur, exécution des étapes, tournage d'une scène |
| `cli/src/render/` | cartons, graphes ffmpeg, sous-titres, montage |
| `cli/src/report/` | planche de vérification, détection des images figées, rapport |
| `cli/src/commands/` | une commande par fichier |
| `skills/`, `agents/` | la skill et les sous-agents du plugin Claude Code |
| `scripts/appreel.mjs` | lanceur qui installe la CLI pour le plugin |

La conception et les décisions passées sont dans [docs/conception.md](docs/conception.md) ; lisez-la avant un changement important.

## Règles

- **Langues** : code, noms et commentaires en anglais ; messages de la CLI, documentation, skill et agents en français.
- **Bibliothèques** : préférez un paquet maintenu à du code écrit à la main. Un nouveau paquet s'ajoute avec `npm install` et une ligne dans le tableau des décisions de la conception.
- **Cibles** : un élément se désigne par son rôle, son libellé ou son texte, jamais par des coordonnées ni un sélecteur CSS.
- **Temps** : aucune durée écrite à la main dans un scénario ou dans le code ; la voix fixe le rythme.
- **Erreurs** : un échec renvoie un code de sortie non nul (`AppError` et `ExitCode`), avec un message qui dit quoi faire. Résultats sur la sortie standard, messages sur la sortie d'erreur. L'interface suit les [Command Line Interface Guidelines](https://clig.dev/).
- **Tests** : une logique nouvelle a ses tests, avec un cas d'erreur. Les tests de bout en bout tournent sur `cli/tests/fixtures/site/`, jamais sur un site public.

## Vérifier avant de proposer

Dans `cli/` :

```
npx tsc --noEmit    # types
npm test            # tests unitaires et de bout en bout
```

Les tests de bout en bout demandent Chrome, ffmpeg et un accès Internet pour la voix (environ 2 minutes). `APPREEL_SKIP_E2E=1 npm test` lance seulement les tests unitaires ; dites-le dans la demande de fusion si vous n'avez pas pu lancer les autres.

Si vous touchez la skill, les agents ou le lanceur, essayez le plugin en local : `claude --plugin-dir <chemin du dépôt>`, puis `/appreel:video`.

## Proposer une modification

1. Créez une branche depuis `main` (`fix/…`, `feat/…`, `docs/…`).
2. Gardez chaque commit centré sur un seul sujet, avec un message court au présent, en français.
3. Ajoutez votre changement sous « Non publié » dans [CHANGELOG.md](CHANGELOG.md).
4. Ouvrez une demande de fusion qui explique le problème réglé, comment vous l'avez vérifié, et une capture ou une courte vidéo quand le rendu change.

## Licence

En proposant une contribution, vous acceptez qu'elle soit publiée sous la [licence MIT](LICENSE) du projet.

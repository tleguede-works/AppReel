# appreel

Plugin Claude Code et CLI pour produire des vidéos à partir d'une application web :

- **vidéos promotionnelles** (30 à 90 s, musique, cartons, formats 16:9 et 9:16) ;
- **tutoriels et guides** (chaque clic montré, sous-titres, chapitres).

L'agent explore l'application et écrit un scénario YAML ; la CLI génère la voix, vérifie le scénario, filme l'application avec Playwright et monte la vidéo avec ffmpeg.

> Statut : CLI v0.1 utilisable (16:9, voix Edge). Le plugin arrive en v0.3. Voir [docs/conception.md](docs/conception.md).

## Installer le plugin dans Claude Code

```
/plugin marketplace add tleguede-works/AppReel
/plugin install appreel@appreel
```

## Démarrage

Node 22 ou plus et Chrome (ou `npx playwright install chromium`) ; ffmpeg est fourni.

```
cd cli && npm install && npm run build
node dist/index.js doctor
node dist/index.js init ../demo --url https://exemple.fr
node dist/index.js check ../demo/scenario.yaml
node dist/index.js build ../demo/scenario.yaml
```

`build` écrit dans `out/`, à côté du scénario : la vidéo MP4, les sous-titres SRT et `report.json`.

## Organisation

| Dossier | Rôle |
| --- | --- |
| `.claude-plugin/` | déclaration du plugin Claude Code |
| `skills/video/` | skill `/appreel:video` (promo ou tutoriel) — étape 3 |
| `agents/` | sous-agents scénariste et relecteur — étape 3 |
| `cli/` | la CLI `appreel` (TypeScript, paquet npm), avec ses modèles et ses tests |
| `examples/airbnb/` | exemple de présentation d'un site public |
| `docs/` | conception et journal |

import { Command, CommanderError, Option } from "commander";
import pkg from "../package.json" with { type: "json" };
import { buildCommand } from "./commands/build.js";
import { checkCommand } from "./commands/check.js";
import { doctorCommand } from "./commands/doctor.js";
import { framesCommand } from "./commands/frames.js";
import { inspectCommand } from "./commands/inspect.js";
import { initCommand } from "./commands/init.js";
import type { GlobalOptions, Runtime } from "./commands/shared.js";
import { voicesCommand } from "./commands/voices.js";
import { AppError, ExitCode, isAbort } from "./ui/errors.js";
import { Output } from "./ui/output.js";

const ISSUES = "https://github.com/tleguede-works/AppReel/issues";
const HELP_FOOTER = `
Exemples :
  appreel init mon-film --url https://exemple.fr      crée un scénario de départ
  appreel check mon-film/scenario.yaml                vérifie le scénario sans filmer
  appreel build mon-film/scenario.yaml                produit la vidéo, les sous-titres et le rapport

Codes de sortie : 0 succès, 1 erreur inattendue, 2 commande ou scénario invalide,
3 élément introuvable ou étape en échec, 4 outil manquant, 130 interruption.
Problèmes : ${ISSUES}`;
const examples = (...lines: string[]) => `\nExemples :\n${lines.map((l) => `  ${l}`).join("\n")}\n\nAide complète : appreel --help · Problèmes : ${ISSUES}`;
const controller = new AbortController();
let interrupted = false;

function onSignal(): void {
  if (interrupted) process.exit(ExitCode.Interrupted);
  interrupted = true;
  process.stderr.write("\nInterruption : arrêt du navigateur et de ffmpeg… (Ctrl-C de nouveau pour forcer)\n");
  controller.abort();
}
process.on("SIGINT", onSignal);
process.on("SIGTERM", onSignal);
process.stdout.on("error", (e: NodeJS.ErrnoException) => {
  if (e.code === "EPIPE") process.exit(0);
});

const list = (value: string) => value.split(",").map((s) => s.trim()).filter(Boolean);

const program = new Command("appreel")
  .description("Produit des vidéos de présentation et des tutoriels à partir d'une application web.")
  .version(pkg.version, "--version", "affiche la version")
  .helpOption("-h, --help", "affiche l'aide")
  .option("-q, --quiet", "n'affiche que les résultats et les erreurs")
  .option("-v, --verbose", "affiche le détail de chaque étape")
  .option("--debug", "affiche la trace complète des erreurs")
  .option("--json", "résultat au format JSON sur la sortie standard")
  .option("--no-color", "désactive les couleurs")
  .option("--no-input", "ne pose aucune question ; une valeur manquante est une erreur")
  .showHelpAfterError("(lancez `appreel --help` pour l'aide)")
  .showSuggestionAfterError(true)
  .exitOverride()
  .addHelpText("after", HELP_FOOTER);

function runtime(cmd: Command): Runtime {
  const global = cmd.optsWithGlobals() as GlobalOptions;
  return { out: new Output(global), signal: controller.signal, global };
}

program
  .command("init")
  .description("crée scenario.yaml et theme.yaml à partir d'un modèle")
  .argument("[dossier]", "dossier où créer les fichiers", ".")
  .addOption(new Option("-t, --template <nom>", "modèle de vidéo").choices(["promo", "tutorial"]))
  .option("-u, --url <adresse>", "adresse de l'application à filmer")
  .option("--title <titre>", "titre de la vidéo")
  .option("-f, --force", "écrase les fichiers existants")
  .addHelpText("after", examples("appreel init demo --template tutorial --url https://exemple.fr", "appreel init . --url http://localhost:3000 --no-input"))
  .action((dir: string, opts, cmd: Command) => initCommand(runtime(cmd), dir, opts));

program
  .command("check")
  .description("joue le scénario sans filmer et produit une planche de captures")
  .argument("<scenario>", "fichier scénario YAML")
  .option("--only <scènes>", "ne vérifie que ces scènes (séparées par des virgules)", list)
  .addHelpText("after", examples("appreel check demo/scenario.yaml", "appreel check demo/scenario.yaml --only recherche,resultats"))
  .action((file: string, opts, cmd: Command) => checkCommand(runtime(cmd), file, opts));

program
  .command("build")
  .description("produit la vidéo : voix, vérification, tournage, montage")
  .argument("<scenario>", "fichier scénario YAML")
  .option("--only <scènes>", "ne refilme que ces scènes ; les autres sont reprises du dernier build", list)
  .option("-o, --out <dossier>", "dossier de sortie (par défaut : out/ à côté du scénario)")
  .option("--no-check", "saute la vérification à blanc avant le tournage")
  .addHelpText("after", examples("appreel build demo/scenario.yaml", "appreel build demo/scenario.yaml --only resultats      refilme une scène, garde les autres", "appreel build demo/scenario.yaml --json | jq .warnings"))
  .action((file: string, opts, cmd: Command) => buildCommand(runtime(cmd), file, opts));

program
  .command("inspect")
  .description("liste les éléments ciblables d'une page (rôle et nom), pour écrire un scénario")
  .argument("<adresse>", "page à inspecter")
  .option("--width <px>", "largeur de la fenêtre", "1600")
  .option("--height <px>", "hauteur de la fenêtre", "900")
  .option("--locale <code>", "langue du navigateur", "fr-FR")
  .option("--wait <ms>", "attente après le chargement", "2500")
  .option("-o, --out <fichier>", "capture d'écran (par défaut : .appreel/inspect.png)")
  .addHelpText("after", examples("appreel inspect http://localhost:3000", "appreel inspect https://exemple.fr/tarifs --json"))
  .action((url: string, opts, cmd: Command) => inspectCommand(runtime(cmd), url, opts));

program
  .command("frames")
  .description("planche d'images extraites d'une vidéo, pour la relire")
  .argument("<video>", "fichier vidéo")
  .option("-n, --count <nombre>", "nombre d'images (1 à 36)", "12")
  .option("-o, --out <fichier>", "image produite (par défaut : <video>-planche.png)")
  .addHelpText("after", examples("appreel frames demo/out/ma-video.mp4", "appreel frames demo/out/ma-video.mp4 --count 20"))
  .action((video: string, opts, cmd: Command) => framesCommand(runtime(cmd), video, opts));

program
  .command("voices")
  .description("liste les voix disponibles")
  .option("-l, --lang <code>", "filtre par langue, par exemple fr ou fr-FR")
  .action((opts, cmd: Command) => voicesCommand(runtime(cmd), opts));

program
  .command("doctor")
  .description("vérifie Node, ffmpeg, le navigateur et le service de voix")
  .action((_opts, cmd: Command) => doctorCommand(runtime(cmd)));

async function main(): Promise<number> {
  if (process.argv.length <= 2) {
    process.stderr.write(`${program.helpInformation()}${HELP_FOOTER}\n`);
    return ExitCode.Usage;
  }
  try {
    await program.parseAsync(process.argv);
    return ExitCode.Ok;
  } catch (error) {
    return report(error);
  }
}

function report(error: unknown): number {
  const out = new Output(program.opts() as GlobalOptions);
  if (error instanceof CommanderError) {
    if (error.code === "commander.helpDisplayed" || error.code === "commander.version" || error.code === "commander.help") return ExitCode.Ok;
    return ExitCode.Usage;
  }
  if (interrupted || isAbort(error)) {
    out.error("interrompu à la demande.");
    return ExitCode.Interrupted;
  }
  if (error instanceof AppError) {
    out.error(error.message, error.hint);
    if (program.opts().debug && error.stack) process.stderr.write(`${error.stack}\n`);
    return error.code;
  }
  out.error(`erreur inattendue : ${error instanceof Error ? error.message : String(error)}`, `Relancez avec --debug et signalez-la : ${ISSUES}`);
  if (program.opts().debug && error instanceof Error) process.stderr.write(`${error.stack}\n`);
  return ExitCode.Unexpected;
}

process.exitCode = await main();

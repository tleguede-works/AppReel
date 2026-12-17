import { existsSync } from "node:fs";
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { isCancel, select, text } from "@clack/prompts";
import { AppError, ExitCode } from "../ui/errors.js";
import type { Runtime } from "./shared.js";

export type InitOptions = { template?: string; url?: string; title?: string; force?: boolean };

const TEMPLATES = ["promo", "tutorial"] as const;
type TemplateName = (typeof TEMPLATES)[number];

/** Templates ship next to dist/ (and next to src/ when run from source). */
function templatesDir(): string {
  return path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "..", "templates");
}

function templatesDirCandidates(): string[] {
  const here = path.dirname(fileURLToPath(import.meta.url));
  return [templatesDir(), path.resolve(here, "..", "templates")];
}

export async function initCommand(rt: Runtime, dir: string | undefined, opts: InitOptions): Promise<void> {
  const target = path.resolve(dir ?? ".");
  const scenarioFile = path.join(target, "scenario.yaml");
  const themeFile = path.join(target, "theme.yaml");
  const existing = [scenarioFile, themeFile].filter((f) => existsSync(f));
  if (existing.length && !opts.force) {
    throw new AppError(ExitCode.Usage, `Fichier déjà présent : ${existing.join(", ")}.`, "Ajoutez --force pour l'écraser, ou choisissez un autre dossier.");
  }
  const interactive = rt.global.input !== false && Boolean(process.stdin.isTTY) && Boolean(process.stderr.isTTY);

  let template = opts.template as TemplateName | undefined;
  if (template && !TEMPLATES.includes(template)) {
    throw new AppError(ExitCode.Usage, `Modèle inconnu : ${template}.`, `Modèles : ${TEMPLATES.join(", ")}.`);
  }
  if (!template && interactive) {
    const answer = await select({
      message: "Quel type de vidéo ?",
      options: [
        { value: "promo", label: "Promo", hint: "30 à 90 s, rythme rapide" },
        { value: "tutorial", label: "Tutoriel", hint: "chaque clic montré, plus lent" },
      ],
    });
    if (isCancel(answer)) throw new AppError(ExitCode.Interrupted, "Création annulée.");
    template = answer as TemplateName;
  }
  template ??= "promo";

  let url = opts.url;
  if (!url && interactive) {
    const answer = await text({ message: "Adresse de l'application à filmer ?", placeholder: "https://exemple.fr", validate: (v) => (URL.canParse(v ?? "") ? undefined : "Adresse invalide, avec http:// ou https://") });
    if (isCancel(answer)) throw new AppError(ExitCode.Interrupted, "Création annulée.");
    url = answer;
  }
  if (!url) throw new AppError(ExitCode.Usage, "Adresse de l'application manquante.", "Passez-la avec --url https://… (aucune question n'est posée hors d'un terminal interactif).");
  if (!URL.canParse(url)) throw new AppError(ExitCode.Usage, `Adresse invalide : ${url}.`, "Indiquez une adresse complète, par exemple https://exemple.fr.");

  const source = templatesDirCandidates().find((d) => existsSync(path.join(d, `${template}.yaml`)));
  if (!source) throw new AppError(ExitCode.Unexpected, "Les modèles de scénario sont introuvables dans le paquet.");
  const title = opts.title ?? (template === "promo" ? "Présentation de mon application" : "Guide de mon application");
  const scenario = (await readFile(path.join(source, `${template}.yaml`), "utf8")).replaceAll("{{baseUrl}}", url).replaceAll("{{title}}", title);
  await mkdir(target, { recursive: true });
  await writeFile(scenarioFile, scenario, "utf8");
  await writeFile(themeFile, await readFile(path.join(source, "theme.yaml"), "utf8"), "utf8");
  rt.out.result([scenarioFile, themeFile]);
  rt.out.step(`Scénario « ${template} » créé. Adaptez les étapes, puis lancez \`appreel check ${path.relative(process.cwd(), scenarioFile) || "scenario.yaml"}\`.`);
}

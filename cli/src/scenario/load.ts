import { readFile } from "node:fs/promises";
import path from "node:path";
import { LineCounter, parseDocument, isNode } from "yaml";
import type { z } from "zod";
import { AppError, ExitCode } from "../ui/errors.js";
import { normaliseStep, type Scenario, type Scene } from "./model.js";
import { scenarioSchema, themeSchema, type Theme } from "./schema.js";

type Issue = z.core.$ZodIssue;

/** Reads, validates and normalises a scenario file. Throws an AppError naming the line at fault. */
export async function loadScenario(file: string): Promise<Scenario> {
  const abs = path.resolve(file);
  let source: string;
  try {
    source = await readFile(abs, "utf8");
  } catch {
    throw new AppError(ExitCode.Usage, `Scénario introuvable : ${file}`, "Vérifiez le chemin, ou créez-en un avec `appreel init`.");
  }
  const dir = path.dirname(abs);
  const raw = parseYaml(source, file);
  const parsed = scenarioSchema.safeParse(raw.value);
  if (!parsed.success) throw invalid(file, parsed.error.issues, raw.lineOf);
  const data = parsed.data;

  const theme = await loadTheme(data.theme, dir);
  let cardCount = 0;
  let appCount = 0;
  let chapterCount = 0;
  const ids = new Set<string>();
  const scenes: Scene[] = data.scenes.map((s) => {
    let scene: Scene;
    if ("card" in s) {
      cardCount += 1;
      if (s.card === "chapter") chapterCount += 1;
      scene = { type: "card", id: s.id ?? `card-${cardCount}`, card: s.card, number: s.card === "chapter" ? chapterCount : 0, transition: s.transition, heading: s.heading, subheading: s.subheading, say: s.say };
    } else {
      appCount += 1;
      scene = { type: "app", id: s.id, chapter: s.chapter, number: appCount, transition: s.transition, steps: s.steps.map(normaliseStep) };
      if (scene.steps[0]?.action.kind !== "goto") {
        throw new AppError(
          ExitCode.Usage,
          `${file} : la scène « ${s.id} » doit commencer par une étape goto.`,
          "Chaque scène est filmée dans un onglet neuf : ouvrez d'abord la page voulue (goto: /chemin).",
        );
      }
    }
    if (ids.has(scene.id)) {
      throw new AppError(ExitCode.Usage, `${file} : la scène « ${scene.id} » est définie deux fois.`, "Donnez un `id` unique à chaque scène.");
    }
    ids.add(scene.id);
    return scene;
  });

  return { file: abs, dir, video: data.video, app: data.app, theme, scenes };
}

async function loadTheme(value: string | Theme | undefined, dir: string): Promise<Theme> {
  if (value === undefined) return themeSchema.parse({});
  if (typeof value !== "string") return resolveThemePaths(value, dir);
  const file = path.resolve(dir, value);
  let source: string;
  try {
    source = await readFile(file, "utf8");
  } catch {
    throw new AppError(ExitCode.Usage, `Thème introuvable : ${value}`, "Le chemin du thème est relatif au dossier du scénario.");
  }
  const raw = parseYaml(source, value);
  const parsed = themeSchema.safeParse(raw.value ?? {});
  if (!parsed.success) throw invalid(value, parsed.error.issues, raw.lineOf);
  return resolveThemePaths(parsed.data, path.dirname(file));
}

function resolveThemePaths(theme: Theme, dir: string): Theme {
  return {
    ...theme,
    logo: theme.logo ? path.resolve(dir, theme.logo) : undefined,
    fonts: { ...theme.fonts, files: theme.fonts.files.map((f) => ({ ...f, path: path.resolve(dir, f.path) })) },
    music: { ...theme.music, track: ["auto", "none"].includes(theme.music.track) ? theme.music.track : path.resolve(dir, theme.music.track) },
  };
}

function parseYaml(source: string, label: string): { value: unknown; lineOf: (p: PropertyKey[]) => number | undefined } {
  const lineCounter = new LineCounter();
  const doc = parseDocument(source, { lineCounter, prettyErrors: false });
  const first = doc.errors[0];
  if (first) {
    const line = lineCounter.linePos(first.pos[0]).line;
    throw new AppError(ExitCode.Usage, `${label}, ligne ${line} : YAML invalide (${first.code}).`, "Vérifiez l'indentation et les deux-points.");
  }
  const lineOf = (p: PropertyKey[]): number | undefined => {
    for (let n = p.length; n >= 0; n -= 1) {
      const node = doc.getIn(p.slice(0, n) as (string | number)[], true);
      if (isNode(node) && node.range) return lineCounter.linePos(node.range[0]).line;
    }
    return undefined;
  };
  return { value: doc.toJS(), lineOf };
}

function invalid(label: string, issues: Issue[], lineOf: (p: PropertyKey[]) => number | undefined): AppError {
  const lines = issues.slice(0, 5).map((issue) => {
    const line = lineOf(issue.path);
    const where = issue.path.length ? issue.path.join(".") : "racine";
    return `  ${line ? `ligne ${line}` : "?"} · ${where} : ${frenchMessage(issue)}`;
  });
  if (issues.length > 5) lines.push(`  … et ${issues.length - 5} autre(s) erreur(s)`);
  return new AppError(ExitCode.Usage, `${label} n'est pas un scénario valide :\n${lines.join("\n")}`, "Le format est décrit dans docs/conception.md §6.");
}

function frenchMessage(issue: Issue): string {
  switch (issue.code) {
    case "invalid_type":
      return issue.input === undefined ? "champ obligatoire manquant" : `type attendu : ${issue.expected}`;
    case "unrecognized_keys":
      return `clé inconnue : ${issue.keys.join(", ")}`;
    case "invalid_union":
      return "forme non reconnue (vérifiez les clés de cette entrée)";
    case "too_small":
      return "valeur trop petite ou liste vide";
    case "invalid_format":
      return issue.format === "url" ? "URL invalide" : "format invalide";
    default:
      return issue.message;
  }
}

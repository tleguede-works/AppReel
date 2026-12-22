import type { RawScenario, RawStep, Target, Theme, Transition } from "./schema.js";
import { ACTIONS } from "./schema.js";

/** A step after normalisation: exactly one action, plus its phrase. */
export type Action =
  | { kind: "goto"; url: string }
  | { kind: "click"; target: Target }
  | { kind: "point"; target: Target }
  | { kind: "type"; target: Target; text: string; delay?: number }
  | { kind: "select"; target: Target; value: string }
  | { kind: "scroll"; to?: Target; by?: number }
  | { kind: "waitFor"; target: Target }
  | { kind: "wait"; ms: number };

export type Step = { index: number; say?: string; zoom?: boolean | number; action: Action };

export type CardScene = {
  type: "card";
  id: string;
  card: "title" | "end" | "text" | "chapter";
  transition?: Transition;
  /** For a chapter card: its rank among chapter cards, from 1. */
  number: number;
  heading: string;
  subheading?: string;
  say?: string;
};

export type AppScene = { type: "app"; id: string; chapter?: string; number: number; transition?: Transition; steps: Step[] };

export type Scene = CardScene | AppScene;

export type Scenario = {
  /** Absolute path of the scenario file; relative paths in it resolve from its folder. */
  file: string;
  dir: string;
  video: RawScenario["video"];
  app: RawScenario["app"];
  theme: Theme;
  scenes: Scene[];
};

export function normaliseStep(raw: RawStep, index: number): Step {
  const name = ACTIONS.find((a) => raw[a] !== undefined);
  const say = raw.say;
  const zoom = raw.zoom;
  switch (name) {
    case "goto":
      return { index, say, zoom, action: { kind: "goto", url: raw.goto! } };
    case "click":
      return { index, say, zoom, action: { kind: "click", target: raw.click! } };
    case "point":
      return { index, say, zoom, action: { kind: "point", target: raw.point! } };
    case "type":
      return { index, say, zoom, action: { kind: "type", ...raw.type! } };
    case "select":
      return { index, say, zoom, action: { kind: "select", ...raw.select! } };
    case "scroll":
      return { index, say, zoom, action: { kind: "scroll", ...raw.scroll! } };
    case "waitFor":
      return { index, say, zoom, action: { kind: "waitFor", target: raw.waitFor! } };
    case "wait":
      return { index, say, zoom, action: { kind: "wait", ms: raw.wait! } };
    default:
      throw new Error("étape sans action : le schéma aurait dû la refuser");
  }
}

/** Human description of a target, used in messages: « bouton "Rechercher" ». */
export function describeTarget(t: Target): string {
  if ("role" in t) return `${t.role}${t.name ? ` « ${t.name} »` : ""}${t.nth ? ` n°${t.nth + 1}` : ""}`;
  if ("label" in t) return `champ « ${t.label} »${t.nth ? ` n°${t.nth + 1}` : ""}`;
  return `texte « ${t.text} »${t.nth ? ` n°${t.nth + 1}` : ""}`;
}

/** All phrases of a scenario, in order, keyed by scene and step. */
export function phrases(scenario: Scenario): { key: string; text: string }[] {
  const out: { key: string; text: string }[] = [];
  for (const scene of scenario.scenes) {
    if (scene.type === "card") {
      if (scene.say) out.push({ key: phraseKey(scene.id), text: scene.say });
    } else {
      for (const step of scene.steps) if (step.say) out.push({ key: phraseKey(scene.id, step.index), text: step.say });
    }
  }
  return out;
}

export function phraseKey(sceneId: string, stepIndex?: number): string {
  return stepIndex === undefined ? sceneId : `${sceneId}#${stepIndex}`;
}

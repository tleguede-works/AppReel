import type { Composition } from "../render/compose.js";
import type { Freeze } from "./freeze.js";

/** Silence longer than this between two phrases of the same scene is reported (a step without phrase is often a gesture shown in silence). */
export const SILENCE_WARN_S = 2.5;
/** Still image longer than this outside a card is reported. */
export const FREEZE_WARN_S = 2;

export type Report = {
  title: string;
  video: string;
  subtitles: string;
  durationS: number;
  scenes: { id: string; type: "card" | "app"; startS: number; durS: number; phrases: number }[];
  warnings: string[];
};

/** Gaps between the end of a phrase and the start of the next one, inside each scene. Pure. */
export function silences(comp: Composition): { sceneId: string; atS: number; durS: number }[] {
  const out: { sceneId: string; atS: number; durS: number }[] = [];
  comp.clips.forEach((clip, i) => {
    const sorted = [...clip.phrases].sort((a, b) => a.atS - b.atS);
    for (let k = 1; k < sorted.length; k += 1) {
      const prevEnd = sorted[k - 1]!.atS + sorted[k - 1]!.durS;
      const gap = sorted[k]!.atS - prevEnd;
      if (gap > SILENCE_WARN_S) out.push({ sceneId: clip.sceneId, atS: comp.offsets[i]! + prevEnd, durS: gap });
    }
  });
  return out;
}

export function buildReport(title: string, video: string, subtitles: string, comp: Composition, freezes: Freeze[]): Report {
  const warnings = [
    ...freezes.map((f) => `image figée de ${f.durS.toFixed(1)} s à ${f.startS.toFixed(1)} s`),
    ...silences(comp).map((s) => `silence de ${s.durS.toFixed(1)} s à ${s.atS.toFixed(1)} s (scène ${s.sceneId})`),
  ];
  return {
    title,
    video,
    subtitles,
    durationS: Number(comp.durationS.toFixed(2)),
    scenes: comp.clips.map((c, i) => ({ id: c.sceneId, type: c.type, startS: comp.offsets[i]!, durS: Number(c.durS.toFixed(2)), phrases: c.phrases.length })),
    warnings,
  };
}

export function stillRanges(comp: Composition): { startS: number; endS: number }[] {
  return comp.clips.flatMap((c, i) => (c.type === "card" ? [{ startS: comp.offsets[i]!, endS: comp.offsets[i]! + c.durS }] : []));
}

export function voicedRanges(comp: Composition): { startS: number; endS: number }[] {
  return comp.clips.flatMap((c, i) => c.phrases.map((p) => ({ startS: comp.offsets[i]! + p.atS, endS: comp.offsets[i]! + p.atS + p.durS })));
}

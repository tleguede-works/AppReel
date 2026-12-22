/**
 * What the template changes in the look and the sound: camera, transitions, music. Pure.
 * A promo moves faster and closer; a tutorial stays calmer so every click can be followed.
 */
import { cameraTrack, type Shot } from "./camera.js";
import { cursorAt } from "../capture/human.js";
import type { Take } from "../capture/scene.js";
import type { Scene } from "../scenario/model.js";
import type { Template } from "../scenario/timing.js";
import type { Transition } from "../scenario/schema.js";
import type { MusicStyle } from "../audio/synth.js";
import { ASSET_ORIGIN } from "./compositor.js";
import { LOWER_END_MS, type AppFrame, type Layout } from "./stage.js";

export const FPS = 60;

export type Style = { maxZoom: number; omega: number; music: MusicStyle };

export const STYLE: Record<Template, Style> = {
  promo: { maxZoom: 1.7, omega: 6.2, music: { bpm: 100, drums: true, pluckDecayS: 0.2 } },
  tutorial: { maxZoom: 1.45, omega: 4.6, music: { bpm: 84, drums: false, pluckDecayS: 0.32 } },
};

/** ffmpeg xfade name of each transition. */
export const XFADE: Record<Transition, string> = {
  fade: "fade",
  push: "smoothleft",
  slide: "slideleft",
  zoom: "zoomin",
  wipe: "wipeleft",
  circle: "circleopen",
  black: "fadeblack",
};

/** The transition into `next`: the one it names, else the template's choice for that pair. */
export function transitionInto(prev: Scene, next: Scene, template: Template): Transition {
  if (next.transition) return next.transition;
  if (next.type === "card") return next.card === "end" ? "black" : "push";
  if (template === "tutorial") return "fade";
  return prev.type === "card" ? "zoom" : "push";
}

/** Clicks press the cursor in for about 0.2 s and leave a ripple for half a second. */
const PRESS_IN_MS = 50;
const PRESS_OUT_MS = 170;
const RIPPLE_MS = 520;

const r1 = (n: number) => Math.round(n * 10) / 10;

/** The state of every frame of an app clip, from the take's frames, gestures and the camera. Pure. */
export function appFrames(take: Take, fromMs: number, durMs: number, layout: Layout, template: Template, chapter: boolean): AppFrame[] {
  const frames = take.frames ?? [];
  const g = take.gestures ?? { start: { x: 0, y: 0 }, moves: [], clicks: [], keys: [], scrolls: [] };
  const count = Math.max(1, Math.round((durMs / 1000) * FPS));
  const style = STYLE[template];
  const shots: Shot[] = cameraTrack({
    events: take.events,
    scrolls: g.scrolls,
    viewport: take.viewport,
    content: layout.content,
    frame: { width: 1920, height: 1080 },
    fromMs,
    count,
    fps: FPS,
    maxZoom: style.maxZoom,
    omega: style.omega,
  });
  const k = layout.content.width / take.viewport.width;
  const toStage = (p: { x: number; y: number }) => ({ x: layout.content.x + p.x * k, y: layout.content.y + p.y * k });
  const out: AppFrame[] = [];
  let f = 0;
  for (let i = 0; i < count; i += 1) {
    const tMs = fromMs + (i * 1000) / FPS;
    while (f + 1 < frames.length && frames[f + 1]!.atMs <= tMs) f += 1;
    const cur = toStage(cursorAt(g.start, g.moves, tMs));
    let press = 0;
    const rip: AppFrame["rip"] = [];
    for (const c of g.clicks) {
      const d = tMs - c;
      if (d > -PRESS_IN_MS && d < 0) press = Math.max(press, 1 + d / PRESS_IN_MS);
      else if (d >= 0 && d < PRESS_OUT_MS) press = Math.max(press, 1 - d / PRESS_OUT_MS);
      if (d >= 0 && d < RIPPLE_MS && rip.length < 2) {
        const u = d / RIPPLE_MS;
        const at = toStage(cursorAt(g.start, g.moves, c));
        rip.push({ x: r1(at.x), y: r1(at.y), r: r1(10 + 40 * (1 - (1 - u) ** 3)), o: Math.round(0.9 * (1 - u) ** 1.4 * 100) / 100 });
      }
    }
    const shot = shots[i]!;
    out.push({
      src: frames.length ? `${ASSET_ORIGIN}/raw/${frames[f]!.file}` : "",
      s: shot.s,
      cx: shot.cx,
      cy: shot.cy,
      px: r1(cur.x),
      py: r1(cur.y),
      press: Math.round(press * 100) / 100,
      rip,
      t: chapter ? Math.round(Math.min((i * 1000) / FPS, LOWER_END_MS)) : 0,
    });
  }
  return out;
}

/** Clicks and keystrokes of a take, as sounds placed in the clip (seconds from the clip start). */
export function handSounds(take: Take, fromMs: number, durMs: number, layout: Layout): { kind: "click" | "key"; atS: number; pan: number }[] {
  const g = take.gestures;
  if (!g) return [];
  const panAt = (tMs: number) => {
    const x = layout.content.x + cursorAt(g.start, g.moves, tMs).x * (layout.content.width / take.viewport.width);
    return Math.max(-0.6, Math.min(0.6, (x / 1920 - 0.5) * 1.2));
  };
  const inClip = (t: number) => t >= fromMs && t < fromMs + durMs;
  return [
    ...g.clicks.filter(inClip).map((t) => ({ kind: "click" as const, atS: (t - fromMs) / 1000, pan: panAt(t) })),
    ...g.keys.filter(inClip).map((t) => ({ kind: "key" as const, atS: (t - fromMs) / 1000, pan: panAt(t) })),
  ];
}

/**
 * The automatic camera: where the frame looks and how close, at every output frame. Pure.
 *
 * Each step that aims at an element (click, point, type, select) asks for a close-up on it from the
 * moment the hand starts moving; loading, scrolling and waiting ask for the whole window. A critically
 * damped spring follows those wishes, so the camera eases in, pans and eases out as an editor would.
 */
import type { Box } from "../capture/human.js";
import type { Rect } from "./stage.js";

export type Shot = { s: number; cx: number; cy: number };

export type CameraEvent = { kind: string; startMs: number; box?: Box; zoom?: boolean | number };

export type CameraInput = {
  events: CameraEvent[];
  scrolls: { startMs: number; endMs: number }[];
  /** Page size in CSS pixels, and where the page sits on the stage. */
  viewport: { width: number; height: number };
  content: Rect;
  frame: { width: number; height: number };
  /** Take time of output frame 0, number of frames and frame rate. */
  fromMs: number;
  count: number;
  fps: number;
  maxZoom: number;
  /** Spring speed in rad/s: higher follows faster. */
  omega: number;
};

const AIMED = new Set(["click", "point", "type", "select"]);
/** A wide shot shorter than this between two close-ups is skipped: the camera does not pump. */
const MIN_WIDE_MS = 900;

/** The shot a step asks for, in stage coordinates. */
export function wishFor(e: CameraEvent | undefined, input: Pick<CameraInput, "viewport" | "content" | "frame" | "maxZoom">): Shot {
  const wide: Shot = { s: 1, cx: input.frame.width / 2, cy: input.frame.height / 2 };
  if (!e || !e.box || !AIMED.has(e.kind) || e.zoom === false) return wide;
  const k = input.content.width / input.viewport.width;
  const box = { x: input.content.x + e.box.x * k, y: input.content.y + e.box.y * k, w: e.box.width * k, h: e.box.height * k };
  let s: number;
  if (typeof e.zoom === "number") s = e.zoom;
  else {
    // Keep generous context around the element: at least half the window, three times the element.
    const w = Math.max(box.w * 3, input.content.width * 0.5);
    const h = Math.max(box.h * 5, input.content.height * 0.5);
    s = Math.min(input.maxZoom, input.frame.width / w, input.frame.height / h);
  }
  if (s < 1.12) return wide;
  return clampShot({ s, cx: box.x + box.w / 2, cy: box.y + box.h / 2 }, input.frame);
}

/** Keeps the view inside the stage. */
export function clampShot(shot: Shot, frame: { width: number; height: number }): Shot {
  const s = Math.max(1, shot.s);
  const hw = frame.width / (2 * s);
  const hh = frame.height / (2 * s);
  return { s, cx: Math.min(frame.width - hw, Math.max(hw, shot.cx)), cy: Math.min(frame.height - hh, Math.max(hh, shot.cy)) };
}

type Wish = { fromMs: number; shot: Shot };

/** The wished shots over time, short wide shots between close-ups removed. */
export function wishes(input: CameraInput): Wish[] {
  const raw: Wish[] = [];
  const events = [...input.events].sort((a, b) => a.startMs - b.startMs);
  for (const e of events) raw.push({ fromMs: e.startMs, shot: wishFor(e, input) });
  for (const sc of input.scrolls) {
    raw.push({ fromMs: sc.startMs, shot: wishFor(undefined, input) });
  }
  raw.sort((a, b) => a.fromMs - b.fromMs);
  const out: Wish[] = [];
  for (let i = 0; i < raw.length; i += 1) {
    const w = raw[i]!;
    const next = raw[i + 1];
    const prev = out.at(-1);
    const isWide = w.shot.s === 1;
    if (isWide && prev && prev.shot.s > 1 && next && next.shot.s > 1 && next.fromMs - w.fromMs < MIN_WIDE_MS) continue;
    out.push(w);
  }
  return out;
}

/** One shot per output frame. The first frame is always wide: each scene opens on the whole window. */
export function cameraTrack(input: CameraInput): Shot[] {
  const list = wishes(input);
  const wide = wishFor(undefined, input);
  const target = (tMs: number): Shot => {
    let shot = wide;
    for (const w of list) {
      if (w.fromMs > tMs) break;
      shot = w.shot;
    }
    return shot;
  };
  // State in log-zoom, so zooming in and out feel symmetrical.
  let z = 0;
  let x = wide.cx;
  let y = wide.cy;
  let vz = 0;
  let vx = 0;
  let vy = 0;
  const o = input.omega;
  const sub = 4;
  const dt = 1 / input.fps / sub;
  const out: Shot[] = [];
  for (let i = 0; i < input.count; i += 1) {
    const tMs = input.fromMs + (i * 1000) / input.fps;
    const t = target(tMs);
    const tz = Math.log(t.s);
    for (let k = 0; k < sub; k += 1) {
      vz += (o * o * (tz - z) - 2 * o * vz) * dt;
      vx += (o * o * (t.cx - x) - 2 * o * vx) * dt;
      vy += (o * o * (t.cy - y) - 2 * o * vy) * dt;
      z += vz * dt;
      x += vx * dt;
      y += vy * dt;
    }
    const shot = clampShot({ s: Math.exp(z), cx: x, cy: y }, input.frame);
    out.push({ s: round(shot.s, 4), cx: round(shot.cx, 2), cy: round(shot.cy, 2) });
  }
  return out;
}

const round = (n: number, d: number) => Math.round(n * 10 ** d) / 10 ** d;

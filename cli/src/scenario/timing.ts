/**
 * The timing rule: the voice sets the pace. Pure functions, all durations in milliseconds.
 *
 * A step with a phrase starts with it; the next step waits for the phrase to end plus a gap.
 * A step without a phrase still lasts at least `stepMs`, so the viewer can follow.
 */
export type Template = "promo" | "tutorial";

export type Pacing = {
  /** Silence after a phrase before the next step starts. */
  gapMs: number;
  /** Minimum length of a step without a phrase. */
  stepMs: number;
  /** Cursor travel time to a target. */
  cursorMs: number;
  /** Kept before the first step of a scene (cut point) and absorbed by the cross-fade. */
  leadMs: number;
  /** Kept after the last step of a scene. */
  tailMs: number;
  /** Typing delay per character, on average. */
  typeDelayMs: number;
  /** Rest on an element before clicking it. */
  hoverMs: number;
};

export const PACING: Record<Template, Pacing> = {
  promo: { gapMs: 250, stepMs: 700, cursorMs: 650, leadMs: 500, tailMs: 700, typeDelayMs: 55, hoverMs: 160 },
  tutorial: { gapMs: 500, stepMs: 1200, cursorMs: 850, leadMs: 600, tailMs: 1200, typeDelayMs: 80, hoverMs: 280 },
};

/** Transition between scenes, in seconds: as long as the shortest lead, so a phrase never starts inside it. */
export const XFADE_S = 0.5;

/** How long to keep waiting after the action ended, so the step lasts as long as its phrase. */
export function remainingHoldMs(p: Pacing, phraseMs: number | undefined, elapsedMs: number): number {
  const wanted = phraseMs === undefined ? p.stepMs : Math.max(phraseMs + p.gapMs, p.stepMs);
  return Math.max(0, Math.round(wanted - elapsedMs));
}

/** Duration of a full-screen card: a short lead, its phrase, then a tail. */
export function cardDurationMs(p: Pacing, phraseMs: number | undefined): number {
  const body = phraseMs ?? 2500;
  return Math.max(3000, Math.round(p.leadMs + body + p.tailMs + 400));
}

/** Where to cut a raw recording: from just before the first step to just after the last. */
export function sceneWindow(p: Pacing, firstStartMs: number, lastEndMs: number): { startMs: number; endMs: number } {
  const startMs = Math.max(0, firstStartMs - p.leadMs);
  return { startMs, endMs: lastEndMs + p.tailMs };
}

/** How long a scene lasts after a closing silent click: the ripple is seen, then the transition leaves. */
export const CLOSING_CLICK_MS = 700;

/**
 * End of a scene. A scene that ends on a silent click (« Rechercher ») usually opens another page:
 * it is cut shortly after the click, so the transition hides the next page loading. Pure.
 */
export function sceneEndMs(windowEndMs: number, last: { kind: string; phraseKey?: string; startMs: number }, lastClickMs?: number): number {
  if (last.kind !== "click" || last.phraseKey || lastClickMs === undefined || lastClickMs < last.startMs) return windowEndMs;
  return Math.min(windowEndMs, lastClickMs + CLOSING_CLICK_MS);
}

/**
 * Index of the first step the video shows: opening steps that only load or wait, with nothing said,
 * are cut so a scene never opens on a half-loaded page. Pure.
 */
export function firstShownStep(events: { kind: string; phraseKey?: string }[]): number {
  const i = events.findIndex((e) => Boolean(e.phraseKey) || (e.kind !== "goto" && e.kind !== "waitFor"));
  return i === -1 ? 0 : i;
}

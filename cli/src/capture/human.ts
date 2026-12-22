/**
 * How a person moves a mouse and types, reproducibly. Pure functions: a seeded generator replaces
 * randomness, so the same scenario always gives the same gestures.
 */
export type Point = { x: number; y: number };
export type Box = { x: number; y: number; width: number; height: number };

/** One glide of the cursor: a slightly curved path from `from` to `to`, `bend` is the curve's depth. */
export type Move = { startMs: number; durMs: number; from: Point; to: Point; bend: number };

/** Deterministic generator in [0, 1) seeded by a string (mulberry32 over an FNV-1a hash). */
export function seeded(seed: string): () => number {
  let h = 2166136261;
  for (let i = 0; i < seed.length; i += 1) h = Math.imul(h ^ seed.charCodeAt(i), 16777619);
  let a = h >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** Where a person clicks in an element: near its centre, never exactly on it. */
export function aimPoint(box: Box, rand: () => number): Point {
  const spreadX = Math.min(box.width * 0.18, 40);
  const spreadY = Math.min(box.height * 0.14, 10);
  return {
    x: Math.round((box.x + box.width / 2 + (rand() * 2 - 1) * spreadX) * 10) / 10,
    y: Math.round((box.y + box.height / 2 + (rand() * 2 - 1) * spreadY) * 10) / 10,
  };
}

/** Glide duration: longer for a longer distance (Fitts), around the template's `baseMs`. */
export function moveDuration(from: Point, to: Point, baseMs: number): number {
  const d = Math.hypot(to.x - from.x, to.y - from.y);
  if (d < 2) return 0;
  return Math.round(baseMs * (0.55 + 0.45 * Math.min(1, d / 900)));
}

/** A curve depth between 6 % and 16 % of the distance, to the left or the right. */
export function bendFor(rand: () => number): number {
  const depth = 0.06 + rand() * 0.1;
  return rand() < 0.5 ? -depth : depth;
}

/**
 * Progress along a glide for a time fraction u: minimum-jerk profile (bell-shaped speed, as measured on
 * human pointing), shifted so the hand starts fast and spends longer settling on the target.
 */
export function glideProgress(u: number): number {
  const v = Math.min(1, Math.max(0, u)) ** 0.8;
  return v * v * v * (10 - 15 * v + 6 * v * v);
}

export function pointOnMove(m: Move, tMs: number): Point {
  if (m.durMs <= 0 || tMs >= m.startMs + m.durMs) return m.to;
  if (tMs <= m.startMs) return m.from;
  const p = glideProgress((tMs - m.startMs) / m.durMs);
  const dx = m.to.x - m.from.x;
  const dy = m.to.y - m.from.y;
  // Quadratic Bézier whose control point sits off the straight line, at mid-way.
  const cx = m.from.x + dx / 2 - dy * m.bend;
  const cy = m.from.y + dy / 2 + dx * m.bend;
  const q = 1 - p;
  return { x: q * q * m.from.x + 2 * q * p * cx + p * p * m.to.x, y: q * q * m.from.y + 2 * q * p * cy + p * p * m.to.y };
}

/** Cursor position at a time, given where it started and its glides in order. */
export function cursorAt(start: Point, moves: Move[], tMs: number): Point {
  let at = start;
  for (const m of moves) {
    if (tMs < m.startMs) return at;
    if (tMs < m.startMs + m.durMs) return pointOnMove(m, tMs);
    at = m.to;
  }
  return at;
}

/** Delay after each typed character: irregular, longer after a space or punctuation, as a person types. */
export function typingDelays(text: string, baseMs: number, rand: () => number): number[] {
  return [...text].map((ch) => {
    const jitter = 0.55 + rand() * 0.9;
    const pause = /[\s,.;:!?]/.test(ch) ? 1.8 : 1;
    return Math.round(baseMs * jitter * pause);
  });
}

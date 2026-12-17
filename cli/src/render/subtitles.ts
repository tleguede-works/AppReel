/** SubRip subtitles from the phrases' times in the final video. Pure functions. */

export type Cue = { startS: number; endS: number; text: string };

const LINE = 42;
const CUE_CHARS = LINE * 2;

/** Splits a phrase into cues of at most two lines, sharing its duration by length. */
export function phraseCues(text: string, startS: number, durS: number): Cue[] {
  const chunks: string[] = [];
  let current = "";
  for (const word of text.split(/\s+/).filter(Boolean)) {
    if (current && `${current} ${word}`.length > CUE_CHARS) {
      chunks.push(current);
      current = word;
    } else {
      current = current ? `${current} ${word}` : word;
    }
  }
  if (current) chunks.push(current);
  const total = chunks.reduce((n, c) => n + c.length, 0);
  let t = startS;
  return chunks.map((chunk) => {
    const d = (durS * chunk.length) / total;
    const cue = { startS: t, endS: t + d, text: wrap(chunk) };
    t += d;
    return cue;
  });
}

function wrap(text: string): string {
  if (text.length <= LINE) return text;
  const words = text.split(" ");
  let best = 0;
  let bestGap = Infinity;
  for (let i = 1; i < words.length; i += 1) {
    const gap = Math.abs(words.slice(0, i).join(" ").length - words.slice(i).join(" ").length);
    if (gap < bestGap) {
      bestGap = gap;
      best = i;
    }
  }
  return `${words.slice(0, best).join(" ")}\n${words.slice(best).join(" ")}`;
}

function time(t: number): string {
  const total = Math.max(0, Math.round(t * 1000));
  const h = Math.floor(total / 3_600_000);
  const m = Math.floor((total % 3_600_000) / 60_000);
  const sec = Math.floor((total % 60_000) / 1000);
  const msPart = total % 1000;
  const p = (n: number, w = 2) => String(n).padStart(w, "0");
  return `${p(h)}:${p(m)}:${p(sec)},${p(msPart, 3)}`;
}

export function toSrt(cues: Cue[]): string {
  return cues.map((c, i) => `${i + 1}\n${time(c.startS)} --> ${time(c.endS)}\n${c.text}\n`).join("\n");
}

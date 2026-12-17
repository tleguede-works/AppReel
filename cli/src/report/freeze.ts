import { execa } from "execa";

export type Freeze = { startS: number; durS: number };

/** Parses the lines printed by ffmpeg's freezedetect filter. Pure. */
export function parseFreezes(log: string): Freeze[] {
  const freezes: Freeze[] = [];
  let start: number | undefined;
  for (const line of log.split("\n")) {
    const s = /freeze_start: ([\d.]+)/.exec(line);
    if (s) start = Number(s[1]);
    const d = /freeze_duration: ([\d.]+)/.exec(line);
    if (d && start !== undefined) {
      freezes.push({ startS: start, durS: Number(d[1]) });
      start = undefined;
    }
  }
  return freezes;
}

/** Still frames longer than `minS` in a video. A freeze still running at the end has no duration line: it is ignored. */
export async function detectFreezes(ffmpeg: string, file: string, minS: number): Promise<Freeze[]> {
  const result = await execa(ffmpeg, ["-hide_banner", "-i", file, "-map", "0:v", "-vf", `freezedetect=n=0.002:d=${minS}`, "-f", "null", "-"], { reject: false });
  return parseFreezes(result.stderr);
}

type Range = { startS: number; endS: number };

/** Seconds of still image with no voice over it before it reads as dead air. */
export const SILENT_STILL_S = 2;
/** A still image this long is reported even when narrated. */
export const LONG_STILL_S = 8;

/**
 * Still images that look like a defect: not on a card, and either very long or with more than
 * SILENT_STILL_S of it unnarrated. A still page under the voice is normal in a promo. Pure.
 */
export function unexpectedFreezes(freezes: Freeze[], stillRanges: Range[], voicedRanges: Range[]): Freeze[] {
  return freezes.filter((f) => {
    const endS = f.startS + f.durS;
    if (stillRanges.some((r) => f.startS >= r.startS - 0.6 && endS <= r.endS + 0.6)) return false;
    if (f.durS >= LONG_STILL_S) return true;
    const voiced = voicedRanges.reduce((n, r) => n + Math.max(0, Math.min(endS, r.endS) - Math.max(f.startS, r.startS)), 0);
    return f.durS - voiced > SILENT_STILL_S;
  });
}

/**
 * Films a stage page frame by frame: each frame's state is applied, then the page is captured.
 * Identical consecutive states are captured once and held, so a still page costs one capture.
 * Several pages share the work.
 */
import { mkdir, rm, writeFile } from "node:fs/promises";
import { availableParallelism } from "node:os";
import path from "node:path";
import type { Browser, Page } from "playwright";
import { FRAME } from "./stage.js";

export const ASSET_ORIGIN = "https://appreel.invalid";

/** Runs of identical states: which unique state each run shows, and for how many frames. Pure. */
export function runsOf(keys: string[]): { key: string; first: number; count: number }[] {
  const runs: { key: string; first: number; count: number }[] = [];
  keys.forEach((key, i) => {
    const last = runs.at(-1);
    if (last && last.key === key) last.count += 1;
    else runs.push({ key, first: i, count: 1 });
  });
  return runs;
}

/** The ffmpeg concat list holding each captured image for its number of frames. Pure. */
export function heldList(runs: { file: string; count: number }[], fps: number): string {
  const lines = ["ffconcat version 1.0"];
  for (const r of runs) lines.push(`file ${r.file}`, `duration ${(r.count / fps).toFixed(6)}`);
  if (runs.length) lines.push(`file ${runs.at(-1)!.file}`);
  return `${lines.join("\n")}\n`;
}

export type FilmOptions = {
  browser: Browser;
  html: string;
  states: object[];
  dir: string;
  fps: number;
  /** Folder served at ASSET_ORIGIN/raw/, for the raw frames of a take. */
  rawDir?: string;
  signal?: AbortSignal;
  onProgress?: (done: number, total: number) => void;
};

/** Captures the states into `dir` and returns the concat list that replays them at `fps`. */
export async function film(opts: FilmOptions): Promise<string> {
  await rm(opts.dir, { recursive: true, force: true });
  await mkdir(opts.dir, { recursive: true });
  const keys = opts.states.map((s) => JSON.stringify(s));
  const runs = runsOf(keys);
  const workers = Math.max(1, Math.min(6, Math.floor(availableParallelism() / 2), Math.ceil(runs.length / 30)));
  const per = Math.ceil(runs.length / workers);
  let done = 0;
  await Promise.all(
    Array.from({ length: workers }, async (_, w) => {
      const mine = runs.slice(w * per, (w + 1) * per);
      if (mine.length === 0) return;
      const page = await openStage(opts.browser, opts.html, opts.rawDir);
      try {
        for (const run of mine) {
          opts.signal?.throwIfAborted();
          await page.evaluate((st) => (window as unknown as { __apply: (s: unknown) => Promise<void> }).__apply(st), opts.states[run.first]!);
          await page.screenshot({ path: path.join(opts.dir, fileOf(run.first)), type: "jpeg", quality: 93 });
          done += 1;
          opts.onProgress?.(done, runs.length);
        }
      } finally {
        await page.close();
      }
    }),
  );
  const list = path.join(opts.dir, "frames.txt");
  await writeFile(list, heldList(runs.map((r) => ({ file: fileOf(r.first), count: r.count })), opts.fps));
  return list;
}

const fileOf = (i: number) => `${String(i).padStart(6, "0")}.jpg`;

async function openStage(browser: Browser, html: string, rawDir?: string): Promise<Page> {
  const page = await browser.newPage({ viewport: FRAME, deviceScaleFactor: 1 });
  await page.route(`${ASSET_ORIGIN}/**`, async (route) => {
    const name = decodeURIComponent(new URL(route.request().url()).pathname);
    if (name === "/stage.html") return route.fulfill({ body: html, contentType: "text/html; charset=utf-8" });
    if (rawDir && name.startsWith("/raw/")) return route.fulfill({ path: path.join(rawDir, path.basename(name)), contentType: "image/jpeg" });
    return route.fulfill({ status: 404, body: "" });
  });
  await page.goto(`${ASSET_ORIGIN}/stage.html`, { waitUntil: "load" });
  await page.evaluate(() => document.fonts.ready);
  return page;
}

/** One still of a stage page, for the storyboard. */
export async function still(browser: Browser, html: string, state: object, file: string): Promise<void> {
  const page = await openStage(browser, html);
  try {
    await page.evaluate((st) => (window as unknown as { __apply: (s: unknown) => Promise<void> }).__apply(st), state);
    await page.screenshot({ path: file, type: "png" });
  } finally {
    await page.close();
  }
}

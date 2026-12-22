import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Browser, BrowserContext } from "playwright";
import { describeTarget, phraseKey, type Action, type AppScene, type Scenario } from "../scenario/model.js";
import { PACING, remainingHoldMs } from "../scenario/timing.js";
import { AppError, ExitCode } from "../ui/errors.js";
import { seeded } from "./human.js";
import { startScreencast, type Frame, type Screencast } from "./screencast.js";
import { perform, prepare, type Box, type Gestures, type Mode, type StepContext } from "./steps.js";

export type StepEvent = { index: number; kind: Action["kind"]; phraseKey?: string; startMs: number; endMs: number; box?: Box; zoom?: boolean | number };

/** Browser state carried from one scene to the next, so a consent or a login given once holds. */
export type Session = { state?: Awaited<ReturnType<BrowserContext["storageState"]>> };

/** What one scene produced: the timeline of its steps and, when recording, the raw video. */
export type Take = {
  sceneId: string;
  /** Record mode: folder of the frames the browser painted, and each frame's instant since the take began. */
  framesDir?: string;
  frames?: Frame[];
  /** Record mode: what the hand did, to draw the cursor and place the sounds. */
  gestures?: Gestures;
  viewport: { width: number; height: number };
  events: StepEvent[];
  screenshots: { step: number; file: string }[];
};

export type TakeOptions = {
  mode: Mode;
  dir: string;
  phraseMs: (key: string) => number | undefined;
  signal?: AbortSignal;
  session?: Session;
};

const CHECK_TIMEOUT_MS = 8000;
const RECORD_TIMEOUT_MS = 15000;

export async function takeScene(browser: Browser, scenario: Scenario, scene: AppScene, opts: TakeOptions): Promise<Take> {
  const { app, video } = scenario;
  const pacing = PACING[video.template];
  const framesDir = path.join(opts.dir, "raw", scene.id);
  const context = await browser.newContext({
    viewport: app.viewport,
    // Recorded at a higher density so the camera can zoom without blur; checks stay at 1 for speed.
    deviceScaleFactor: opts.mode === "record" ? app.scale : 1,
    locale: app.locale ?? video.lang,
    storageState: opts.session?.state,
  });
  if (app.setup.cookies.length) await context.addCookies(app.setup.cookies);
  const page = await context.newPage();
  const t0 = performance.now();
  const now = () => Math.round(performance.now() - t0);
  let screencast: Screencast | undefined;
  if (opts.mode === "record") screencast = await startScreencast(page, framesDir, performance.timeOrigin + t0, { width: app.viewport.width * app.scale, height: app.viewport.height * app.scale });
  page.setDefaultTimeout(opts.mode === "check" ? CHECK_TIMEOUT_MS : RECORD_TIMEOUT_MS);
  const ctx: StepContext = {
    page,
    mode: opts.mode,
    pacing,
    baseUrl: app.baseUrl,
    timeoutMs: opts.mode === "check" ? CHECK_TIMEOUT_MS : RECORD_TIMEOUT_MS,
    dismiss: app.setup.dismiss,
    now,
    rand: seeded(`${scene.id}:${video.title}`),
    pointer: { x: Math.round(app.viewport.width * 0.56), y: Math.round(app.viewport.height * 0.62) },
    gestures: { start: { x: 0, y: 0 }, moves: [], clicks: [], keys: [], scrolls: [] },
  };
  ctx.gestures.start = ctx.pointer;
  await page.mouse.move(ctx.pointer.x, ctx.pointer.y);

  const events: StepEvent[] = [];
  let frames: Frame[] = [];
  const screenshots: Take["screenshots"] = [];
  const shotsDir = path.join(opts.dir, "check");
  await mkdir(shotsDir, { recursive: true });
  try {
    for (const step of scene.steps) {
      opts.signal?.throwIfAborted();
      const key = step.say ? phraseKey(scene.id, step.index) : undefined;
      let startMs = now();
      try {
        const { locator, box } = await prepare(ctx, step.action);
        startMs = now();
        await perform(ctx, step.action, locator, box);
        // Waiting for a page or an element is not shown as part of the step: its phrase starts once it is there.
        if (step.action.kind === "goto" || step.action.kind === "waitFor") startMs = now();
        if (opts.mode === "record") {
          await page.waitForTimeout(remainingHoldMs(pacing, key ? opts.phraseMs(key) : undefined, now() - startMs));
        }
        events.push({ index: step.index, kind: step.action.kind, phraseKey: key, startMs, endMs: now(), box, zoom: step.zoom });
      } catch (error) {
        if (opts.signal?.aborted) throw error;
        const shot = path.join(shotsDir, `${scene.id}-${step.index + 1}-erreur.png`);
        await page.screenshot({ path: shot }).catch(() => undefined);
        throw stepError(scene.id, step.index, step.action, error, shot);
      }
      if (opts.mode === "check") {
        const file = path.join(shotsDir, `${scene.id}-${step.index + 1}.png`);
        await page.screenshot({ path: file });
        screenshots.push({ step: step.index, file });
      }
    }
    if (opts.mode === "record") await page.waitForTimeout(pacing.tailMs + 300);
    if (opts.session) opts.session.state = await context.storageState();
  } finally {
    frames = (await screencast?.stop().catch(() => [])) ?? [];
    await context.close();
  }

  if (opts.mode === "record" && frames.length === 0) {
    throw new AppError(ExitCode.Unexpected, `La scène « ${scene.id} » n'a produit aucune image.`, "Relancez avec --debug ; si cela persiste, essayez un autre navigateur via APPREEL_BROWSER.");
  }
  const take: Take =
    opts.mode === "record"
      ? { sceneId: scene.id, framesDir, frames: frames.sort((a, b) => a.atMs - b.atMs), gestures: ctx.gestures, viewport: app.viewport, events, screenshots }
      : { sceneId: scene.id, viewport: app.viewport, events, screenshots };
  if (opts.mode === "record") await writeFile(path.join(opts.dir, "raw", `${scene.id}.json`), JSON.stringify(take, null, 2));
  return take;
}

function stepError(sceneId: string, index: number, action: Action, error: unknown, shot: string): AppError {
  const what = "target" in action ? describeTarget(action.target) : action.kind === "goto" ? action.url : action.kind;
  const raw = error instanceof Error ? error.message.split("\n")[0] ?? "" : String(error);
  const reason = /Timeout/i.test(raw) ? `aucun élément visible ${what} dans le délai` : `${action.kind} ${what} : ${raw}`;
  return new AppError(
    ExitCode.StepFailed,
    `Scène « ${sceneId} », étape ${index + 1} : ${reason}.`,
    `Capture de l'écran au moment de l'échec : ${shot}`,
  );
}

import type { Locator, Page } from "playwright";
import type { Action } from "../scenario/model.js";
import type { Target } from "../scenario/schema.js";
import type { Pacing } from "../scenario/timing.js";
import { aimPoint, bendFor, moveDuration, pointOnMove, typingDelays, type Box, type Move, type Point } from "./human.js";
import { locate } from "./target.js";

export type { Box };
export type Mode = "check" | "record";

/** What the hand did during a take, in ms since its start: the cursor is drawn from this at montage. */
export type Gestures = { start: Point; moves: Move[]; clicks: number[]; keys: number[]; scrolls: { startMs: number; endMs: number }[] };

export type StepContext = {
  page: Page;
  mode: Mode;
  pacing: Pacing;
  baseUrl: string;
  /** Element-lookup timeout, kept short so a wrong target fails fast. */
  timeoutMs: number;
  dismiss: Target[];
  /** Record mode only: the clock of the take, the seeded generator and the log of gestures. */
  now: () => number;
  rand: () => number;
  pointer: Point;
  gestures: Gestures;
};

/** Finds and shows the element an action is about. Not counted in the step's duration. */
export async function prepare(ctx: StepContext, action: Action): Promise<{ locator?: Locator; box?: Box }> {
  const target = targetOf(action);
  if (!target) return {};
  const locator = locate(ctx.page, target);
  await locator.waitFor({ state: "visible", timeout: ctx.timeoutMs });
  if (action.kind !== "scroll") await locator.scrollIntoViewIfNeeded({ timeout: ctx.timeoutMs });
  const box = (await locator.boundingBox()) ?? undefined;
  return { locator, box };
}

/** Performs the action. In check mode, as fast as possible; in record mode, as a person would. */
export async function perform(ctx: StepContext, action: Action, locator?: Locator, box?: Box): Promise<void> {
  const { page, mode, pacing } = ctx;
  /** Glides to the element along a curved path, then rests on it a moment, as a hand does before clicking. */
  const glide = async () => {
    if (mode !== "record" || !box) return;
    const to = aimPoint(box, ctx.rand);
    const move: Move = { startMs: ctx.now(), durMs: moveDuration(ctx.pointer, to, pacing.cursorMs), from: ctx.pointer, to, bend: bendFor(ctx.rand) };
    for (let t = ctx.now(); t < move.startMs + move.durMs; t = ctx.now()) {
      const p = pointOnMove(move, t);
      await page.mouse.move(p.x, p.y);
      await new Promise((resolve) => setTimeout(resolve, 12));
    }
    await page.mouse.move(to.x, to.y);
    ctx.gestures.moves.push(move);
    ctx.pointer = to;
    await page.waitForTimeout(pacing.hoverMs);
  };
  /** Clicks where the cursor is, so the drawn cursor and the real click agree. */
  const press = async () => {
    if (mode !== "record" || !box) return locator!.click({ timeout: ctx.timeoutMs });
    ctx.gestures.clicks.push(ctx.now());
    await locator!.click({ timeout: ctx.timeoutMs, position: { x: ctx.pointer.x - box.x, y: ctx.pointer.y - box.y } });
  };
  switch (action.kind) {
    case "goto":
      await page.goto(new URL(action.url, ctx.baseUrl).toString(), { waitUntil: "load" });
      await dismissBanners(ctx);
      return;
    case "click":
      await glide();
      await press();
      return;
    case "point":
      await glide();
      return;
    case "type":
      await glide();
      await press();
      if (mode !== "record") {
        await locator!.fill(action.text);
        return;
      }
      {
        const delays = typingDelays(action.text, action.delay ?? pacing.typeDelayMs, ctx.rand);
        const chars = [...action.text];
        for (let i = 0; i < chars.length; i += 1) {
          ctx.gestures.keys.push(ctx.now());
          await page.keyboard.type(chars[i]!);
          await page.waitForTimeout(delays[i]!);
        }
      }
      return;
    case "select":
      await glide();
      if (mode === "record") ctx.gestures.clicks.push(ctx.now());
      await locator!.selectOption(action.value, { timeout: ctx.timeoutMs });
      return;
    case "scroll": {
      const startMs = ctx.now();
      await smoothScroll(page, action.by, locator);
      if (mode === "record") await page.waitForTimeout(800);
      ctx.gestures.scrolls.push({ startMs, endMs: ctx.now() });
      return;
    }
    case "waitFor":
      return;
    case "wait":
      if (mode === "record") await page.waitForTimeout(action.ms);
      return;
  }
}

function targetOf(action: Action): Target | undefined {
  switch (action.kind) {
    case "click":
    case "point":
    case "type":
    case "select":
    case "waitFor":
      return action.target;
    case "scroll":
      return action.to;
    default:
      return undefined;
  }
}

async function smoothScroll(page: Page, by: number | undefined, locator?: Locator): Promise<void> {
  if (locator) {
    await locator.evaluate((el) => el.scrollIntoView({ behavior: "smooth", block: "center" }));
  } else {
    await page.evaluate((dy) => window.scrollBy({ top: dy, behavior: "smooth" }), by ?? 0);
  }
}

/** Closes cookie banners and pop-ups listed in app.setup.dismiss, when they show up. */
async function dismissBanners(ctx: StepContext): Promise<void> {
  for (const target of ctx.dismiss) {
    const locator = locate(ctx.page, target);
    try {
      await locator.waitFor({ state: "visible", timeout: 2500 });
      await locator.click({ timeout: 2000 });
      await ctx.page.waitForTimeout(300);
    } catch {
      // A banner that does not appear is the normal case: nothing to close.
    }
  }
}

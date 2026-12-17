import type { Locator, Page } from "playwright";
import type { Action } from "../scenario/model.js";
import type { Target } from "../scenario/schema.js";
import type { Pacing } from "../scenario/timing.js";
import { locate } from "./target.js";

export type Box = { x: number; y: number; width: number; height: number };
export type Mode = "check" | "record";

export type StepContext = {
  page: Page;
  mode: Mode;
  pacing: Pacing;
  baseUrl: string;
  /** Element-lookup timeout, kept short so a wrong target fails fast. */
  timeoutMs: number;
  dismiss: Target[];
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
  const glide = async () => {
    if (mode !== "record" || !box) return;
    await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
    await page.waitForTimeout(pacing.cursorMs);
  };
  switch (action.kind) {
    case "goto":
      await page.goto(new URL(action.url, ctx.baseUrl).toString(), { waitUntil: "load" });
      await dismissBanners(ctx);
      return;
    case "click":
      await glide();
      await locator!.click({ timeout: ctx.timeoutMs });
      return;
    case "point":
      await glide();
      return;
    case "type":
      await glide();
      await locator!.click({ timeout: ctx.timeoutMs });
      if (mode === "record") await locator!.pressSequentially(action.text, { delay: action.delay ?? pacing.typeDelayMs });
      else await locator!.fill(action.text);
      return;
    case "select":
      await glide();
      await locator!.selectOption(action.value, { timeout: ctx.timeoutMs });
      return;
    case "scroll":
      await smoothScroll(page, action.by, locator);
      if (mode === "record") await page.waitForTimeout(800);
      return;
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

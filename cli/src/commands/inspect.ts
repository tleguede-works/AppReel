import { mkdir } from "node:fs/promises";
import path from "node:path";
import { AppError, ExitCode } from "../ui/errors.js";
import { withBrowser, type Runtime } from "./shared.js";

export type InspectOptions = { width?: string; height?: string; locale?: string; wait?: string; out?: string };

/** Roles a scenario can target usefully: things one clicks, types into, or reads as a title. */
const ROLES = /^\s*- (button|link|searchbox|textbox|combobox|checkbox|radio|switch|tab|option|menuitem|heading|dialog|listbox|slider)\b/;

/** Keeps the lines of a Playwright ARIA snapshot that name a targetable element. Pure. */
export function targetableLines(snapshot: string, max = 150): string[] {
  const lines = snapshot.split("\n").filter((l) => ROLES.test(l));
  return lines.slice(0, max).map((l) => l.replace(/:\s*$/, ""));
}

/** Lists what a scenario can target on a page (role and accessible name), and saves a screenshot. */
export async function inspectCommand(rt: Runtime, url: string, opts: InspectOptions): Promise<void> {
  if (!URL.canParse(url)) throw new AppError(ExitCode.Usage, `Adresse invalide : ${url}.`, "Indiquez une adresse complète, par exemple https://exemple.fr.");
  const viewport = { width: Number(opts.width ?? 1600), height: Number(opts.height ?? 900) };
  const shot = path.resolve(opts.out ?? path.join(".appreel", "inspect.png"));
  await mkdir(path.dirname(shot), { recursive: true });
  rt.out.step(`Inspection de ${url}…`);
  const lines = await withBrowser(rt, undefined, async (browser) => {
    const context = await browser.newContext({ viewport, locale: opts.locale ?? "fr-FR" });
    try {
      const page = await context.newPage();
      await page.goto(url, { waitUntil: "load", timeout: 30_000 }).catch((e: Error) => {
        throw new AppError(ExitCode.StepFailed, `Impossible d'ouvrir ${url} : ${e.message.split("\n")[0]}`, "Vérifiez que l'application tourne et que l'adresse est juste.");
      });
      await page.waitForTimeout(Number(opts.wait ?? 2500));
      await page.screenshot({ path: shot });
      return targetableLines(await page.locator("body").ariaSnapshot());
    } finally {
      await context.close();
    }
  });
  if (rt.global.json) rt.out.json({ url, screenshot: shot, elements: lines.map((l) => l.trim().replace(/^- /, "")) });
  else rt.out.result(lines);
  rt.out.step(`${lines.length} élément(s) ciblable(s). Capture : ${shot}`);
}

import { mkdir } from "node:fs/promises";
import path from "node:path";
import type { Browser } from "playwright";
import { takeScene, type Session, type Take } from "../capture/scene.js";
import { resolveSettings } from "../config.js";
import type { Scenario } from "../scenario/model.js";
import { loadScenario } from "../scenario/load.js";
import { still } from "../render/compositor.js";
import { cardHtml } from "../render/stage.js";
import { renderStoryboard, type Frame } from "../report/storyboard.js";
import { describeAction } from "./describe.js";
import { withBrowser, type Runtime } from "./shared.js";

export type CheckOptions = { only?: string[] };

/** Plays every scene without filming: fails fast on a missing element, else draws the storyboard. */
export async function runCheckPass(rt: Runtime, browser: Browser, scenario: Scenario, workDir: string, only?: string[]): Promise<Frame[]> {
  const frames: Frame[] = [];
  const session: Session = {};
  for (const scene of scenario.scenes) {
    if (only && !only.includes(scene.id)) continue;
    if (scene.type === "card") {
      const file = path.join(workDir, "check", `${scene.id}.png`);
      // Shown once its animations have played.
      await still(browser, await cardHtml(scenario.theme, scene, 4000), { t: 2600 }, file);
      frames.push({ label: `${scene.id} · carton`, file });
      continue;
    }
    const take: Take = await takeScene(browser, scenario, scene, { mode: "check", dir: workDir, phraseMs: () => undefined, signal: rt.signal, session });
    for (const shot of take.screenshots) {
      const step = scene.steps[shot.step]!;
      frames.push({ label: `${scene.id} · ${shot.step + 1}. ${describeAction(step.action)}`, file: shot.file });
    }
    rt.out.step(`Vérifié : ${scene.id} (${scene.steps.length} étape(s)).`);
  }
  return frames;
}

export async function checkCommand(rt: Runtime, file: string, opts: CheckOptions): Promise<void> {
  const scenario = await loadScenario(file);
  const settings = resolveSettings(scenario.dir, {});
  await mkdir(path.join(settings.workDir, "check"), { recursive: true });
  rt.out.step(`Vérification de « ${scenario.video.title} » (${scenario.scenes.length} scène(s)).`);
  const storyboard = path.join(settings.workDir, "storyboard.png");
  const frames = await withBrowser(rt, settings.browserPath, async (browser) => {
    const f = await runCheckPass(rt, browser, scenario, settings.workDir, opts.only);
    await renderStoryboard(browser, scenario.video.title, f, storyboard);
    return f;
  });
  if (rt.global.json) rt.out.json({ ok: true, storyboard, steps: frames.length });
  else rt.out.result(storyboard);
  rt.out.step(`Tout est en place : ${frames.length} image(s) dans la planche. Lancez \`appreel build ${file}\`.`);
}

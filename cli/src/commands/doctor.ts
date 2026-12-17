import { launchBrowser } from "../capture/browser.js";
import { resolveSettings } from "../config.js";
import { ffmpegVersion, resolveFfmpeg } from "../render/ffmpeg.js";
import { AppError, ExitCode } from "../ui/errors.js";
import { EdgeVoiceProvider } from "../voice/edge.js";
import type { Runtime } from "./shared.js";

type Check = { name: string; ok: boolean; detail: string };

/** Checks every external tool a build needs, without producing anything. */
export async function doctorCommand(rt: Runtime): Promise<void> {
  const settings = resolveSettings(process.cwd(), {});
  const checks: Check[] = [];
  const major = Number(process.versions.node.split(".")[0]);
  checks.push({ name: "Node", ok: major >= 22, detail: `${process.version}${major >= 22 ? "" : " (22 ou plus requis)"}` });
  checks.push(await probe("ffmpeg", async () => {
    const bin = await resolveFfmpeg(settings.ffmpegPath);
    return `${bin} · ${await ffmpegVersion(bin)}`;
  }));
  checks.push(await probe("Navigateur", async () => {
    const { browser, label } = await launchBrowser(settings.browserPath);
    await browser.close();
    return label;
  }));
  checks.push(await probe("Voix (Edge)", async () => `${(await new EdgeVoiceProvider().listVoices()).length} voix disponibles`));

  if (rt.global.json) rt.out.json(checks);
  else rt.out.result(checks.map((c) => `${c.ok ? rt.out.c.green("ok ") : rt.out.c.red("non")}  ${c.name.padEnd(12)} ${c.detail}`));
  const failed = checks.filter((c) => !c.ok);
  if (failed.length) {
    throw new AppError(ExitCode.MissingTool, `${failed.length} outil(s) manquant(s) : ${failed.map((c) => c.name).join(", ")}.`, "Le détail de chaque outil est affiché ci-dessus.");
  }
}

async function probe(name: string, run: () => Promise<string>): Promise<Check> {
  try {
    return { name, ok: true, detail: await run() };
  } catch (error) {
    const message = error instanceof AppError ? `${error.message} ${error.hint ?? ""}` : String(error);
    return { name, ok: false, detail: message.trim() };
  }
}

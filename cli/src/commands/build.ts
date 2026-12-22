import { existsSync } from "node:fs";
import { copyFile, mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { recordingArgs } from "../capture/browser.js";
import { takeScene, type Session, type Take } from "../capture/scene.js";
import { resolveSettings } from "../config.js";
import { phrases } from "../scenario/model.js";
import { loadScenario } from "../scenario/load.js";
import { compose, toSrt } from "../render/compose.js";
import { probeDurationMs, resolveFfmpeg } from "../render/ffmpeg.js";
import { detectFreezes, unexpectedFreezes } from "../report/freeze.js";
import { FREEZE_WARN_S, buildReport, stillRanges, voicedRanges } from "../report/report.js";
import { AppError, ExitCode } from "../ui/errors.js";
import { voicePhrases } from "../voice/cache.js";
import { EdgeVoiceProvider } from "../voice/edge.js";
import { runCheckPass } from "./check.js";
import { slug, withBrowser, type Runtime } from "./shared.js";

export type BuildOptions = { only?: string[]; out?: string; check?: boolean };

export async function buildCommand(rt: Runtime, file: string, opts: BuildOptions): Promise<void> {
  const scenario = await loadScenario(file);
  const settings = resolveSettings(scenario.dir, { out: opts.out });
  const ids = new Set(scenario.scenes.map((s) => s.id));
  const unknown = (opts.only ?? []).filter((id) => !ids.has(id));
  if (unknown.length) {
    throw new AppError(ExitCode.Usage, `Scène(s) inconnue(s) : ${unknown.join(", ")}.`, `Scènes du scénario : ${[...ids].join(", ")}.`);
  }
  const ffmpeg = await resolveFfmpeg(settings.ffmpegPath);
  await mkdir(path.join(settings.workDir, "raw"), { recursive: true });
  await mkdir(settings.outDir, { recursive: true });
  rt.out.step(`Production de « ${scenario.video.title} » : ${scenario.scenes.length} scène(s), modèle ${scenario.video.template}.`);

  const voices = await voicePhrases(
    phrases(scenario),
    new EdgeVoiceProvider(),
    { voice: scenario.video.voice, rate: scenario.video.rate },
    settings.cacheDir,
    (f) => probeDurationMs(ffmpeg, f),
    rt.out,
    rt.signal,
  );

  const name = slug(scenario.video.title);
  const video = path.join(settings.outDir, `${name}.mp4`);
  const subtitles = path.join(settings.outDir, `${name}.srt`);
  // Assembled in the work folder, then copied: a video left open in a player does not lose the build.
  const assembled = path.join(settings.workDir, "final.mp4");
  const comp = await withBrowser(rt, settings.browserPath, async (browser) => {
    if (opts.check !== false) await runCheckPass(rt, browser, scenario, settings.workDir, opts.only);
    const takes = new Map<string, Take>();
    const session: Session = {};
    // Recorded in a second browser, launched at the recording's pixel density.
    await withBrowser(rt, settings.browserPath, async (recorder) => {
      for (const scene of scenario.scenes) {
        if (scene.type !== "app") continue;
        if (opts.only && !opts.only.includes(scene.id)) {
          takes.set(scene.id, await previousTake(settings.workDir, scene.id));
          continue;
        }
        rt.out.step(`Tournage : ${scene.id}…`);
        const take = await takeScene(recorder, scenario, scene, {
          mode: "record",
          dir: settings.workDir,
          phraseMs: (key) => voices.get(key)?.durationMs,
          signal: rt.signal,
          session,
        });
        takes.set(scene.id, take);
      }
    }, recordingArgs(scenario.app.scale));
    return compose(scenario, takes, voices, assembled, { browser, ffmpeg, workDir: settings.workDir, out: rt.out, signal: rt.signal });
  });

  await deliver(assembled, video);
  await writeFile(subtitles, toSrt(comp.cues), "utf8");
  const freezes = unexpectedFreezes(await detectFreezes(ffmpeg, assembled, FREEZE_WARN_S), stillRanges(comp), voicedRanges(comp));
  const report = buildReport(scenario.video.title, video, subtitles, comp, freezes);
  const reportFile = path.join(settings.outDir, "report.json");
  await writeFile(reportFile, JSON.stringify(report, null, 2), "utf8");

  for (const w of report.warnings) rt.out.warn(w);
  if (rt.global.json) rt.out.json(report);
  else rt.out.result([video, subtitles, reportFile]);
  rt.out.step(`Vidéo prête : ${report.durationS.toFixed(1)} s, ${report.warnings.length} avertissement(s).`);
}

async function previousTake(workDir: string, sceneId: string): Promise<Take> {
  const file = path.join(workDir, "raw", `${sceneId}.json`);
  if (!existsSync(file)) {
    throw new AppError(ExitCode.Usage, `La scène « ${sceneId} » n'a jamais été filmée.`, "Lancez d'abord `appreel build` sans --only.");
  }
  return JSON.parse(await readFile(file, "utf8")) as Take;
}

async function deliver(from: string, to: string): Promise<void> {
  try {
    await copyFile(from, to);
  } catch (error) {
    const code = (error as NodeJS.ErrnoException).code;
    if (code === "EBUSY" || code === "EPERM" || code === "EACCES") {
      throw new AppError(
        ExitCode.Unexpected,
        `Impossible d'écrire ${to} : le fichier est verrouillé, sans doute ouvert dans un lecteur vidéo.`,
        `La vidéo terminée est conservée dans ${from}. Fermez le lecteur et copiez-la, ou relancez avec --out vers un autre dossier.`,
      );
    }
    throw error;
  }
}

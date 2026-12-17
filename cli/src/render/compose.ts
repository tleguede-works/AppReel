import { mkdir } from "node:fs/promises";
import path from "node:path";
import type { Browser } from "playwright";
import type { Take } from "../capture/scene.js";
import { phraseKey, type Scenario } from "../scenario/model.js";
import { PACING, XFADE_S, cardDurationMs, firstShownStep, sceneWindow } from "../scenario/timing.js";
import { AppError, ExitCode } from "../ui/errors.js";
import type { Output } from "../ui/output.js";
import type { Voiced } from "../voice/cache.js";
import { cardHtml, lowerThirdHtml, renderPng } from "./cards.js";
import { cardClipArgs, clipOffsets, concatArgs, sceneClipArgs, type VoiceAt } from "./filters.js";
import { runFfmpeg } from "./ffmpeg.js";
import { phraseCues, toSrt, type Cue } from "./subtitles.js";

export type PlacedPhrase = { key: string; text: string; atS: number; durS: number };
export type Clip = { sceneId: string; type: "card" | "app"; file: string; durS: number; phrases: PlacedPhrase[] };
export type Composition = { clips: Clip[]; offsets: number[]; durationS: number; cues: Cue[] };

type Deps = { browser: Browser; ffmpeg: string; workDir: string; out: Output; signal?: AbortSignal };

/** Turns every scene into a 1080p clip with its voice, then chains them into the final video. */
export async function compose(
  scenario: Scenario,
  takes: Map<string, Take>,
  voices: Map<string, Voiced>,
  finalFile: string,
  deps: Deps,
): Promise<Composition> {
  const pacing = PACING[scenario.video.template];
  const clipsDir = path.join(deps.workDir, "clips");
  const cardsDir = path.join(deps.workDir, "cards");
  await mkdir(clipsDir, { recursive: true });
  await mkdir(cardsDir, { recursive: true });
  const textOf = new Map<string, string>();
  for (const scene of scenario.scenes) {
    if (scene.type === "card" && scene.say) textOf.set(phraseKey(scene.id), scene.say);
    if (scene.type === "app") for (const st of scene.steps) if (st.say) textOf.set(phraseKey(scene.id, st.index), st.say);
  }
  const place = (key: string, atS: number): { at: VoiceAt; phrase: PlacedPhrase } => {
    const v = voices.get(key);
    if (!v) throw new AppError(ExitCode.Unexpected, `Voix manquante pour ${key}.`);
    return { at: { file: v.file, atS }, phrase: { key, text: textOf.get(key) ?? "", atS, durS: v.durationMs / 1000 } };
  };

  deps.out.step(`Montage de ${scenario.scenes.length} séquence(s)…`);
  const clips: Clip[] = [];
  for (const scene of scenario.scenes) {
    deps.signal?.throwIfAborted();
    const file = path.join(clipsDir, `${scene.id}.mp4`);
    if (scene.type === "card") {
      const image = path.join(cardsDir, `${scene.id}.png`);
      await renderPng(deps.browser, await cardHtml(scenario.theme, scene), image);
      const voiced = scene.say ? place(phraseKey(scene.id), pacing.leadMs / 1000) : undefined;
      const durS = cardDurationMs(pacing, voiced ? voiced.phrase.durS * 1000 : undefined) / 1000;
      await runFfmpeg(deps.ffmpeg, cardClipArgs({ image, durS, voice: voiced?.at, out: file }), deps.signal);
      clips.push({ sceneId: scene.id, type: "card", file, durS, phrases: voiced ? [voiced.phrase] : [] });
    } else {
      const take = takes.get(scene.id);
      if (!take?.video || take.events.length === 0) {
        throw new AppError(ExitCode.Unexpected, `Aucun enregistrement pour la scène « ${scene.id} ».`, "Relancez `appreel build` sans --only.");
      }
      const first = take.events[firstShownStep(take.events)]!;
      const last = take.events.at(-1)!;
      const win = sceneWindow(pacing, first.startMs, last.endMs);
      const durS = (win.endMs - win.startMs) / 1000;
      const placed = take.events.filter((e) => e.phraseKey).map((e) => place(e.phraseKey!, (e.startMs - win.startMs) / 1000));
      let overlay: string | undefined;
      if (scene.chapter) {
        overlay = path.join(cardsDir, `lower-${scene.id}.png`);
        await renderPng(deps.browser, await lowerThirdHtml(scenario.theme, scene.number, scene.chapter), overlay, true);
      }
      await runFfmpeg(
        deps.ffmpeg,
        sceneClipArgs({ raw: take.video, startS: win.startMs / 1000, durS, background: scenario.theme.colors.background, overlay, voices: placed.map((p) => p.at), out: file }),
        deps.signal,
      );
      clips.push({ sceneId: scene.id, type: "app", file, durS, phrases: placed.map((p) => p.phrase) });
    }
    deps.out.detail(`clip ${scene.id} : ${clips.at(-1)!.durS.toFixed(1)} s`);
  }

  deps.out.step("Assemblage final et normalisation du son…");
  await runFfmpeg(deps.ffmpeg, concatArgs(clips.map((c) => ({ file: c.file, durS: c.durS })), XFADE_S, finalFile), deps.signal);
  const offsets = clipOffsets(clips.map((c) => c.durS), XFADE_S);
  const durationS = (offsets.at(-1) ?? 0) + (clips.at(-1)?.durS ?? 0);
  const cues = clips.flatMap((c, i) => c.phrases.flatMap((p) => phraseCues(p.text, offsets[i]! + p.atS, p.durS)));
  return { clips, offsets, durationS, cues };
}

export { toSrt };

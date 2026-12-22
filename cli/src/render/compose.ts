import { existsSync } from "node:fs";
import { mkdir, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Browser } from "playwright";
import type { Take } from "../capture/scene.js";
import { musicTrack, soundsTrack, wav, type SoundEvent } from "../audio/synth.js";
import { phraseKey, type Scenario } from "../scenario/model.js";
import { PACING, XFADE_S, cardDurationMs, firstShownStep, sceneEndMs, sceneWindow } from "../scenario/timing.js";
import { AppError, ExitCode } from "../ui/errors.js";
import type { Output } from "../ui/output.js";
import type { Voiced } from "../voice/cache.js";
import { film } from "./compositor.js";
import { assembleArgs, clipArgs, clipOffsets, type VoiceAt } from "./filters.js";
import { runFfmpeg } from "./ffmpeg.js";
import { appStageHtml, cardHtml, windowLayout } from "./stage.js";
import { FPS, STYLE, XFADE, appFrames, handSounds, transitionInto } from "./style.js";
import { phraseCues, toSrt, type Cue } from "./subtitles.js";

export type PlacedPhrase = { key: string; text: string; atS: number; durS: number };
export type Clip = { sceneId: string; type: "card" | "app"; file: string; durS: number; phrases: PlacedPhrase[] };
export type Composition = { clips: Clip[]; offsets: number[]; durationS: number; cues: Cue[] };

type Deps = { browser: Browser; ffmpeg: string; workDir: string; out: Output; signal?: AbortSignal };

/** Default level of the music under the voice, before ducking, and of the hand sounds. */
const MUSIC_GAIN = 0.16;
const SOUNDS_GAIN = 0.55;

/** Films every scene through the stage into a clip with its voice, then assembles the final video. */
export async function compose(
  scenario: Scenario,
  takes: Map<string, Take>,
  voices: Map<string, Voiced>,
  finalFile: string,
  deps: Deps,
): Promise<Composition> {
  const template = scenario.video.template;
  const pacing = PACING[template];
  const theme = scenario.theme;
  const clipsDir = path.join(deps.workDir, "clips");
  await mkdir(clipsDir, { recursive: true });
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
  const layout = windowLayout(scenario.app.viewport, theme.window);
  const host = new URL(scenario.app.baseUrl).host;

  deps.out.step(`Montage de ${scenario.scenes.length} séquence(s) à ${FPS} images/s…`);
  const clips: Clip[] = [];
  const sounds: { clip: number; events: Omit<SoundEvent, "atS">[]; atS: number[] }[] = [];
  for (const scene of scenario.scenes) {
    deps.signal?.throwIfAborted();
    const file = path.join(clipsDir, `${scene.id}.mp4`);
    const framesDir = path.join(clipsDir, scene.id);
    const progress = (done: number, total: number) => {
      if (done === total || done % 120 === 0) deps.out.detail(`${scene.id} : ${done}/${total} image(s) composée(s)`);
    };
    if (scene.type === "card") {
      const voiced = scene.say ? place(phraseKey(scene.id), pacing.leadMs / 1000) : undefined;
      const durS = cardDurationMs(pacing, voiced ? voiced.phrase.durS * 1000 : undefined) / 1000;
      const count = Math.round(durS * FPS);
      const states = Array.from({ length: count }, (_, i) => ({ t: Math.round((i * 1000) / FPS) }));
      const html = await cardHtml(theme, scene, durS * 1000);
      const list = await film({ browser: deps.browser, html, states, dir: framesDir, fps: FPS, signal: deps.signal, onProgress: progress });
      await runFfmpeg(deps.ffmpeg, clipArgs({ frames: list, durS, voices: voiced ? [voiced.at] : [], out: file }), deps.signal);
      clips.push({ sceneId: scene.id, type: "card", file, durS, phrases: voiced ? [voiced.phrase] : [] });
    } else {
      const take = takes.get(scene.id);
      if (!take?.frames?.length || !take.framesDir || take.events.length === 0) {
        throw new AppError(ExitCode.Unexpected, `Aucun enregistrement pour la scène « ${scene.id} ».`, "Relancez `appreel build` sans --only.");
      }
      const first = take.events[firstShownStep(take.events)]!;
      const last = take.events.at(-1)!;
      const full = sceneWindow(pacing, first.startMs, last.endMs);
      const win = { startMs: full.startMs, endMs: sceneEndMs(full.endMs, last, take.gestures?.clicks.at(-1)) };
      const durMs = win.endMs - win.startMs;
      const durS = durMs / 1000;
      const placed = take.events.filter((e) => e.phraseKey).map((e) => place(e.phraseKey!, (e.startMs - win.startMs) / 1000));
      const chapter = scene.chapter ? { number: scene.number, title: scene.chapter } : undefined;
      const html = await appStageHtml(theme, layout, host, chapter);
      const states = appFrames(take, win.startMs, durMs, layout, template, Boolean(chapter));
      const list = await film({ browser: deps.browser, html, states, dir: framesDir, fps: FPS, rawDir: take.framesDir, signal: deps.signal, onProgress: progress });
      await runFfmpeg(deps.ffmpeg, clipArgs({ frames: list, durS, voices: placed.map((p) => p.at), out: file }), deps.signal);
      clips.push({ sceneId: scene.id, type: "app", file, durS, phrases: placed.map((p) => p.phrase) });
      const hand = handSounds(take, win.startMs, durMs, layout);
      sounds.push({ clip: clips.length - 1, events: hand.map((h) => ({ kind: h.kind, pan: h.pan })), atS: hand.map((h) => h.atS) });
    }
    deps.out.detail(`clip ${scene.id} : ${clips.at(-1)!.durS.toFixed(1)} s`);
  }

  const offsets = clipOffsets(clips.map((c) => c.durS), XFADE_S);
  const durationS = (offsets.at(-1) ?? 0) + (clips.at(-1)?.durS ?? 0);
  const transitions = scenario.scenes.slice(1).map((next, i) => XFADE[transitionInto(scenario.scenes[i]!, next, template)]);

  const audioDir = path.join(deps.workDir, "audio");
  await mkdir(audioDir, { recursive: true });
  let music: { file: string; gain: number } | undefined;
  if (theme.music.track !== "none" && theme.music.volume > 0) {
    let file = theme.music.track;
    if (file === "auto") {
      deps.out.detail("composition de la musique de fond");
      file = path.join(audioDir, "music.wav");
      await writeFile(file, wav(musicTrack(durationS + 0.5, STYLE[template].music, scenario.video.title)));
    } else if (!existsSync(file)) {
      throw new AppError(ExitCode.Usage, `Musique introuvable : ${file}.`, "Corrigez music.track dans le thème, ou mettez « auto » ou « none ».");
    }
    music = { file, gain: MUSIC_GAIN * theme.music.volume };
  }
  let soundsFile: { file: string; gain: number } | undefined;
  if (theme.sounds) {
    const events: SoundEvent[] = sounds.flatMap((s) => s.events.map((e, i) => ({ ...e, atS: offsets[s.clip]! + s.atS[i]! })));
    transitions.forEach((t, i) => {
      if (t !== "fade") events.push({ kind: "whoosh", atS: offsets[i + 1]! + XFADE_S / 2 });
    });
    const file = path.join(audioDir, "sounds.wav");
    await writeFile(file, wav(soundsTrack(durationS + 0.5, events, scenario.video.title)));
    soundsFile = { file, gain: SOUNDS_GAIN };
  }

  deps.out.step("Assemblage final : transitions, musique, normalisation du son…");
  await runFfmpeg(
    deps.ffmpeg,
    assembleArgs({ clips: clips.map((c) => ({ file: c.file, durS: c.durS })), transitions, xfadeS: XFADE_S, music, sounds: soundsFile, out: finalFile }),
    deps.signal,
  );
  const cues = clips.flatMap((c, i) => c.phrases.flatMap((p) => phraseCues(p.text, offsets[i]! + p.atS, p.durS)));
  return { clips, offsets, durationS, cues };
}

export { toSrt };

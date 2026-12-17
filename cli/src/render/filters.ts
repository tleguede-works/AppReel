/**
 * Builds ffmpeg argument lists. Pure functions: nothing runs here, so everything here is unit-tested.
 * Times are in seconds, rounded to milliseconds.
 */
import { FRAME } from "./cards.js";

export const FPS = 30;
const VIDEO_OUT = ["-c:v", "libx264", "-preset", "medium", "-crf", "18", "-pix_fmt", "yuv420p", "-r", String(FPS)];
const AUDIO_OUT = ["-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2"];
/** The lower third shows over the first seconds of a scene. */
const LOWER_IN_S = 0.4;
const LOWER_OUT_S = 3.9;

export type VoiceAt = { file: string; atS: number };

const s = (n: number) => n.toFixed(3);
const ms = (n: number) => Math.max(0, Math.round(n * 1000));

/** Audio graph: every phrase delayed to its time, mixed, padded and cut to the clip length. */
function voiceGraph(firstInput: number, voices: VoiceAt[], durS: number): string {
  if (voices.length === 0) return `anullsrc=r=48000:cl=stereo,atrim=0:${s(durS)}[a]`;
  const delayed = voices.map((v, i) => `[${firstInput + i}:a]aresample=48000,adelay=${ms(v.atS)}:all=1[v${i}]`);
  const labels = voices.map((_, i) => `[v${i}]`).join("");
  return `${delayed.join(";")};${labels}amix=inputs=${voices.length}:normalize=0:dropout_transition=0,apad,atrim=0:${s(durS)},asetpts=PTS-STARTPTS[a]`;
}

export type SceneClip = {
  raw: string;
  startS: number;
  durS: number;
  background: string;
  overlay?: string;
  voices: VoiceAt[];
  out: string;
};

export function sceneClipArgs(c: SceneClip): string[] {
  const inputs = ["-i", c.raw];
  if (c.overlay) inputs.push("-loop", "1", "-framerate", String(FPS), "-t", s(c.durS), "-i", c.overlay);
  const firstVoice = c.overlay ? 2 : 1;
  for (const v of c.voices) inputs.push("-i", v.file);
  const pad = `0x${c.background.slice(1)}`;
  const base =
    `[0:v]trim=start=${s(c.startS)}:end=${s(c.startS + c.durS)},setpts=PTS-STARTPTS,fps=${FPS},` +
    `scale=${FRAME.width}:${FRAME.height}:force_original_aspect_ratio=decrease:flags=lanczos,` +
    `pad=${FRAME.width}:${FRAME.height}:(ow-iw)/2:(oh-ih)/2:color=${pad},setsar=1,` +
    `tpad=stop_mode=clone:stop_duration=2,trim=0:${s(c.durS)}`;
  const video = c.overlay
    ? `${base}[base];[1:v]format=rgba,fade=in:st=${LOWER_IN_S}:d=0.35:alpha=1,fade=out:st=${LOWER_OUT_S}:d=0.5:alpha=1[l];` +
      `[base][l]overlay=0:0:enable='between(t,0,${LOWER_OUT_S + 0.5})'[v]`
    : `${base}[v]`;
  const audio = voiceGraph(firstVoice, c.voices, c.durS);
  return [...inputs, "-filter_complex", `${video};${audio}`, "-map", "[v]", "-map", "[a]", "-t", s(c.durS), ...VIDEO_OUT, ...AUDIO_OUT, c.out];
}

export type CardClip = { image: string; durS: number; voice?: VoiceAt; out: string };

export function cardClipArgs(c: CardClip): string[] {
  const inputs = ["-loop", "1", "-framerate", String(FPS), "-t", s(c.durS), "-i", c.image];
  if (c.voice) inputs.push("-i", c.voice.file);
  const fadeOut = Math.max(0, c.durS - 0.6);
  const video = `[0:v]scale=${FRAME.width}:${FRAME.height},setsar=1,fps=${FPS},fade=in:st=0:d=0.6,fade=out:st=${s(fadeOut)}:d=0.6[v]`;
  const audio = voiceGraph(1, c.voice ? [c.voice] : [], c.durS);
  return [...inputs, "-filter_complex", `${video};${audio}`, "-map", "[v]", "-map", "[a]", "-t", s(c.durS), ...VIDEO_OUT, ...AUDIO_OUT, c.out];
}

/** Start time of each clip in the final video, once cross-fades overlap them. */
export function clipOffsets(durations: number[], xfadeS: number): number[] {
  const offsets: number[] = [];
  let t = 0;
  for (const d of durations) {
    offsets.push(Number(t.toFixed(3)));
    t += d - xfadeS;
  }
  return offsets;
}

/** Chains clips with video and audio cross-fades, then normalises loudness to -16 LUFS. */
export function concatArgs(clips: { file: string; durS: number }[], xfadeS: number, out: string): string[] {
  const inputs = clips.flatMap((c) => ["-i", c.file]);
  const parts: string[] = [];
  let v = "[0:v]";
  let a = "[0:a]";
  const offsets = clipOffsets(clips.map((c) => c.durS), xfadeS);
  for (let i = 1; i < clips.length; i += 1) {
    const last = i === clips.length - 1;
    const nv = last ? "[vout]" : `[v${i}]`;
    const na = last ? "[aout]" : `[a${i}]`;
    parts.push(`${v}[${i}:v]xfade=transition=fade:duration=${xfadeS}:offset=${s(offsets[i]!)}${nv}`);
    parts.push(`${a}[${i}:a]acrossfade=d=${xfadeS}:c1=tri:c2=tri${na}`);
    v = nv;
    a = na;
  }
  if (clips.length === 1) parts.push("[0:v]null[vout]", "[0:a]anull[aout]");
  parts.push("[aout]loudnorm=I=-16:TP=-1.5:LRA=11[anorm]");
  return [...inputs, "-filter_complex", parts.join(";"), "-map", "[vout]", "-map", "[anorm]", ...VIDEO_OUT, ...AUDIO_OUT, "-movflags", "+faststart", out];
}

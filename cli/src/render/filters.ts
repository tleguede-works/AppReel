/**
 * Builds ffmpeg argument lists. Pure functions: nothing runs here, so everything here is unit-tested.
 * Times are in seconds, rounded to milliseconds.
 */
import { FPS } from "./style.js";

export { FPS };
const VIDEO_OUT = ["-c:v", "libx264", "-preset", "medium", "-crf", "17", "-pix_fmt", "yuv420p", "-color_range", "tv", "-colorspace", "bt709", "-color_primaries", "bt709", "-color_trc", "bt709", "-r", String(FPS)];
/** Clips are re-encoded once more at assembly: kept near-lossless and fast. */
const CLIP_OUT = ["-c:v", "libx264", "-preset", "veryfast", "-crf", "10", "-pix_fmt", "yuv420p", "-color_range", "tv", "-r", String(FPS)];
const AUDIO_OUT = ["-c:a", "aac", "-b:a", "192k", "-ar", "48000", "-ac", "2"];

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

/** One clip (card or app scene): the composited frames, held as listed, with its voice. */
export type Clip = { frames: string; durS: number; voices: VoiceAt[]; out: string };

export function clipArgs(c: Clip): string[] {
  const inputs = ["-f", "concat", "-safe", "0", "-i", c.frames];
  for (const v of c.voices) inputs.push("-i", v.file);
  // Captures are full-range JPEG: converted to the video range players expect.
  const video = `[0:v]fps=${FPS},scale=in_range=full:out_range=tv,setsar=1,format=yuv420p,trim=0:${s(c.durS)},setpts=PTS-STARTPTS[v]`;
  const audio = voiceGraph(1, c.voices, c.durS);
  return [...inputs, "-filter_complex", `${video};${audio}`, "-map", "[v]", "-map", "[a]", "-t", s(c.durS), ...CLIP_OUT, ...AUDIO_OUT, c.out];
}

/** Start time of each clip in the final video, once transitions overlap them. */
export function clipOffsets(durations: number[], xfadeS: number): number[] {
  const offsets: number[] = [];
  let t = 0;
  for (const d of durations) {
    offsets.push(Number(t.toFixed(3)));
    t += d - xfadeS;
  }
  return offsets;
}

export type Assembly = {
  clips: { file: string; durS: number }[];
  /** ffmpeg xfade transition into each clip after the first. */
  transitions: string[];
  xfadeS: number;
  /** Background track, at least as long as the video, and its gain. */
  music?: { file: string; gain: number };
  /** Hand and transition sounds, laid on the whole video. */
  sounds?: { file: string; gain: number };
  out: string;
};

/**
 * Chains clips with transitions, lays the music under the voice (lowered whenever someone speaks),
 * adds the sounds, fades in from and out to black, then normalises loudness to -16 LUFS.
 */
export function assembleArgs(a: Assembly): string[] {
  const inputs = a.clips.flatMap((c) => ["-i", c.file]);
  const parts: string[] = [];
  let v = "[0:v]";
  let au = "[0:a]";
  const offsets = clipOffsets(a.clips.map((c) => c.durS), a.xfadeS);
  const total = (offsets.at(-1) ?? 0) + (a.clips.at(-1)?.durS ?? 0);
  for (let i = 1; i < a.clips.length; i += 1) {
    parts.push(`${v}[${i}:v]xfade=transition=${a.transitions[i - 1] ?? "fade"}:duration=${a.xfadeS}:offset=${s(offsets[i]!)}[v${i}]`);
    parts.push(`${au}[${i}:a]acrossfade=d=${a.xfadeS}:c1=tri:c2=tri[a${i}]`);
    v = `[v${i}]`;
    au = `[a${i}]`;
  }
  const fadeOut = Math.max(0, total - 0.8);
  parts.push(`${v}fade=in:st=0:d=0.4,fade=out:st=${s(fadeOut)}:d=0.8[vout]`);
  let next = a.clips.length;
  const beds: string[] = [];
  if (a.music) {
    const m = next++;
    inputs.push("-i", a.music.file);
    parts.push(`${au}asplit=2[voice][key]`);
    parts.push(`[${m}:a]aresample=48000,atrim=0:${s(total)},volume=${a.music.gain.toFixed(3)}[bed]`);
    parts.push(`[bed][key]sidechaincompress=threshold=0.02:ratio=7:attack=25:release=420:makeup=1[duck]`);
    au = "[voice]";
    beds.push("[duck]");
  }
  if (a.sounds) {
    const n = next++;
    inputs.push("-i", a.sounds.file);
    parts.push(`[${n}:a]aresample=48000,atrim=0:${s(total)},volume=${a.sounds.gain.toFixed(3)}[sfx]`);
    beds.push("[sfx]");
  }
  const mixed = beds.length ? `${au}${beds.join("")}amix=inputs=${beds.length + 1}:normalize=0:dropout_transition=0:duration=first,` : `${au}`;
  parts.push(`${mixed}${beds.length ? "" : "anull,"}afade=t=out:st=${s(Math.max(0, total - 1.2))}:d=1.2,loudnorm=I=-16:TP=-1.5:LRA=11[aout]`);
  return [...inputs, "-filter_complex", parts.join(";"), "-map", "[vout]", "-map", "[aout]", "-t", s(total), ...VIDEO_OUT, ...AUDIO_OUT, "-movflags", "+faststart", a.out];
}

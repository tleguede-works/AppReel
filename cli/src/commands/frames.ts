import { existsSync } from "node:fs";
import path from "node:path";
import { probeDurationMs, resolveFfmpeg, runFfmpeg } from "../render/ffmpeg.js";
import { AppError, ExitCode } from "../ui/errors.js";
import type { Runtime } from "./shared.js";

/** Grid side for a contact sheet of `count` images. Pure. */
export function gridFor(count: number): { cols: number; rows: number } {
  const cols = Math.ceil(Math.sqrt(count));
  return { cols, rows: Math.ceil(count / cols) };
}

/** One image with `count` frames taken at even intervals, each stamped with its time: for reviewing a video. */
export async function framesCommand(rt: Runtime, video: string, opts: { count?: string; out?: string }): Promise<void> {
  if (!existsSync(video)) throw new AppError(ExitCode.Usage, `Vidéo introuvable : ${video}.`);
  const count = Math.min(36, Math.max(1, Number(opts.count ?? 12)));
  const ffmpeg = await resolveFfmpeg(process.env.APPREEL_FFMPEG);
  const durS = (await probeDurationMs(ffmpeg, video)) / 1000;
  const { cols, rows } = gridFor(count);
  const out = path.resolve(opts.out ?? video.replace(/\.[^.]+$/, "") + "-planche.png");
  const step = durS / count;
  // One frame every `step` seconds, starting half a step in: exactly `count` frames, none past the end.
  const filter = `select='isnan(prev_selected_t)+gte(t-prev_selected_t\\,${step.toFixed(3)})',scale=640:-2,drawtext=text='%{pts\\:hms}':x=10:y=10:fontsize=22:fontcolor=white:box=1:boxcolor=black@0.6,tile=${cols}x${rows}`;
  rt.out.step(`Extraction de ${count} images sur ${durS.toFixed(1)} s…`);
  await runFfmpeg(ffmpeg, ["-ss", (step / 2).toFixed(3), "-i", video, "-vf", filter, "-fps_mode", "vfr", "-frames:v", "1", out], rt.signal);
  if (rt.global.json) rt.out.json({ video, sheet: out, count, intervalS: Number(step.toFixed(2)) });
  else rt.out.result(out);
}

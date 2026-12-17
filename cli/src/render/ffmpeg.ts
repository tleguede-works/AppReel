import { execa } from "execa";
import ffmpegStatic from "ffmpeg-static";
import { AppError, ExitCode } from "../ui/errors.js";

let resolved: string | undefined;

/** ffmpeg to use: APPREEL_FFMPEG, then ffmpeg on the PATH, then the binary shipped with ffmpeg-static. */
export async function resolveFfmpeg(preferred?: string): Promise<string> {
  if (resolved) return resolved;
  const candidates = [preferred, "ffmpeg", ffmpegStatic as unknown as string | null].filter(
    (c): c is string => typeof c === "string" && c.length > 0,
  );
  for (const candidate of candidates) {
    try {
      await execa(candidate, ["-hide_banner", "-version"], { timeout: 10_000 });
      resolved = candidate;
      return candidate;
    } catch {
      // try the next candidate
    }
  }
  throw new AppError(ExitCode.MissingTool, "ffmpeg est introuvable.", "Installez ffmpeg (https://ffmpeg.org) ou indiquez son chemin dans APPREEL_FFMPEG.");
}

export async function ffmpegVersion(bin: string): Promise<string> {
  const { stdout } = await execa(bin, ["-hide_banner", "-version"]);
  return stdout.split("\n")[0] ?? "";
}

/** Runs ffmpeg; a failure becomes an AppError carrying the last lines ffmpeg printed. */
export async function runFfmpeg(bin: string, args: string[], signal?: AbortSignal): Promise<string> {
  const result = await execa(bin, ["-hide_banner", "-y", "-nostdin", ...args], {
    reject: false,
    cancelSignal: signal,
    all: true,
  });
  if (result.isCanceled) throw Object.assign(new Error("interrompu"), { name: "AbortError" });
  if (result.exitCode !== 0) {
    const tail = (result.all ?? "").split("\n").filter(Boolean).slice(-6).join("\n");
    throw new AppError(ExitCode.Unexpected, `ffmpeg a échoué :\n${tail}`, "Relancez avec --debug pour voir la commande complète.");
  }
  return result.all ?? "";
}

/** Duration of a media file in milliseconds, read from ffmpeg's header dump. */
export async function probeDurationMs(bin: string, file: string): Promise<number> {
  const result = await execa(bin, ["-hide_banner", "-i", file], { reject: false });
  const match = /Duration: (\d+):(\d+):(\d+(?:\.\d+)?)/.exec(result.stderr);
  if (!match) throw new AppError(ExitCode.Unexpected, `Impossible de lire la durée de ${file}.`);
  const [, h, m, s] = match;
  return Math.round((Number(h) * 3600 + Number(m) * 60 + Number(s)) * 1000);
}

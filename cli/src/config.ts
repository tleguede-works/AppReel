import path from "node:path";
import envPaths from "env-paths";

/**
 * Settings that are not in the scenario. Precedence: command-line options > APPREEL_* variables > defaults.
 * The scenario holds everything about the video itself.
 */
export type Settings = {
  /** Working files for one scenario: raw recordings, cards, scene clips. */
  workDir: string;
  /** Cache shared by all projects: synthesised phrases. */
  cacheDir: string;
  outDir: string;
  ffmpegPath?: string;
  browserPath?: string;
};

export function resolveSettings(scenarioDir: string, flags: { out?: string }): Settings {
  const env = process.env;
  const paths = envPaths("appreel", { suffix: "" });
  return {
    workDir: path.join(scenarioDir, ".appreel"),
    cacheDir: env.APPREEL_CACHE_DIR || paths.cache,
    outDir: path.resolve(flags.out ?? env.APPREEL_OUT_DIR ?? path.join(scenarioDir, "out")),
    ffmpegPath: env.APPREEL_FFMPEG || undefined,
    browserPath: env.APPREEL_BROWSER || undefined,
  };
}

import { createHash } from "node:crypto";
import { existsSync } from "node:fs";
import { mkdir, rename, stat } from "node:fs/promises";
import path from "node:path";
import type { Output } from "../ui/output.js";
import type { SynthesisOptions, VoiceProvider } from "./provider.js";

export type Phrase = { key: string; text: string };
export type Voiced = { file: string; durationMs: number };

/**
 * Synthesises every phrase once. Files are named after a hash of provider, voice, rate and text,
 * so re-running reuses what is already right and an interrupted run leaves nothing half-written.
 */
export async function voicePhrases(
  phrases: Phrase[],
  provider: VoiceProvider,
  options: SynthesisOptions,
  cacheDir: string,
  measure: (file: string) => Promise<number>,
  out: Output,
  signal?: AbortSignal,
): Promise<Map<string, Voiced>> {
  const dir = path.join(cacheDir, "voice");
  await mkdir(dir, { recursive: true });
  const result = new Map<string, Voiced>();
  let cached = 0;
  for (const phrase of phrases) {
    signal?.throwIfAborted();
    const file = path.join(dir, `${phraseHash(provider.id, options, phrase.text)}.mp3`);
    if (existsSync(file) && (await stat(file)).size > 0) {
      cached += 1;
    } else {
      const tmp = `${file}.part`;
      out.detail(`voix : ${phrase.text.slice(0, 70)}`);
      await provider.synthesize(phrase.text, tmp, options, signal);
      await rename(tmp, file);
    }
    result.set(phrase.key, { file, durationMs: await measure(file) });
  }
  provider.close();
  out.step(`Voix : ${phrases.length} phrase(s), dont ${cached} déjà en cache.`);
  return result;
}

export function phraseHash(providerId: string, options: SynthesisOptions, text: string): string {
  return createHash("sha256").update(`${providerId}\n${options.voice}\n${options.rate}\n${text}`).digest("hex").slice(0, 24);
}

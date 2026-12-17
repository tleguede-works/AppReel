import { createWriteStream } from "node:fs";
import { pipeline } from "node:stream/promises";
import { MsEdgeTTS, OUTPUT_FORMAT } from "msedge-tts";
import { AppError, ExitCode } from "../ui/errors.js";
import type { SynthesisOptions, VoiceInfo, VoiceProvider } from "./provider.js";

/**
 * Microsoft Edge "Read aloud" voices through msedge-tts. Free, no key, no service agreement:
 * good for drafts; a contracted service is advised for published videos.
 */
export class EdgeVoiceProvider implements VoiceProvider {
  readonly id = "edge";
  private tts: MsEdgeTTS | undefined;
  private voice: string | undefined;

  async synthesize(text: string, outFile: string, options: SynthesisOptions, signal?: AbortSignal): Promise<void> {
    const tts = await this.connect(options.voice);
    const { audioStream } = tts.toStream(escapeXml(text), { rate: options.rate });
    try {
      await pipeline(audioStream, createWriteStream(outFile), { signal });
    } catch (error) {
      if (signal?.aborted) throw error;
      throw new AppError(
        ExitCode.Unexpected,
        `La synthèse vocale a échoué pour « ${text.slice(0, 60)} ».`,
        "Vérifiez la connexion Internet et le nom de la voix (`appreel voices`).",
      );
    }
  }

  async listVoices(): Promise<VoiceInfo[]> {
    const voices = await new MsEdgeTTS().getVoices();
    return voices.map((v) => ({ id: v.ShortName, locale: v.Locale, gender: v.Gender, name: v.FriendlyName }));
  }

  close(): void {
    this.tts?.close();
    this.tts = undefined;
  }

  private async connect(voice: string): Promise<MsEdgeTTS> {
    if (this.tts && this.voice === voice) return this.tts;
    this.close();
    const tts = new MsEdgeTTS();
    try {
      await tts.setMetadata(voice, OUTPUT_FORMAT.AUDIO_24KHZ_96KBITRATE_MONO_MP3);
    } catch {
      throw new AppError(
        ExitCode.MissingTool,
        `Le service de voix d'Edge ne répond pas (voix ${voice}).`,
        "Vérifiez la connexion Internet ; listez les voix avec `appreel voices`.",
      );
    }
    this.tts = tts;
    this.voice = voice;
    return tts;
  }
}

export function escapeXml(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

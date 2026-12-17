export type VoiceInfo = { id: string; locale: string; gender: string; name: string };

export type SynthesisOptions = { voice: string; rate: number };

/** A text-to-speech service. Implementations: edge.ts. Others (Azure, ElevenLabs, Piper) plug in here. */
export interface VoiceProvider {
  readonly id: string;
  synthesize(text: string, outFile: string, options: SynthesisOptions, signal?: AbortSignal): Promise<void>;
  listVoices(): Promise<VoiceInfo[]>;
  close(): void;
}

import { EdgeVoiceProvider } from "../voice/edge.js";
import type { Runtime } from "./shared.js";

export async function voicesCommand(rt: Runtime, opts: { lang?: string }): Promise<void> {
  rt.out.step("Liste des voix d'Edge…");
  const all = await new EdgeVoiceProvider().listVoices();
  const lang = opts.lang?.toLowerCase();
  const voices = lang ? all.filter((v) => v.locale.toLowerCase().startsWith(lang)) : all;
  voices.sort((a, b) => a.id.localeCompare(b.id));
  if (rt.global.json) rt.out.json(voices);
  else rt.out.result(voices.map((v) => `${v.id.padEnd(34)} ${v.gender.padEnd(7)} ${v.locale}`));
  if (voices.length === 0) rt.out.warn(`aucune voix pour « ${opts.lang} ». Essayez par exemple --lang fr.`);
}

import type { Browser } from "playwright";
import { launchBrowser } from "../capture/browser.js";
import type { Output } from "../ui/output.js";

export type GlobalOptions = {
  quiet?: boolean;
  verbose?: boolean;
  debug?: boolean;
  json?: boolean;
  color?: boolean;
  input?: boolean;
};

/** Everything a command needs from the entry point: output and the Ctrl-C signal. */
export type Runtime = { out: Output; signal: AbortSignal; global: GlobalOptions };

/** Opens a browser for the duration of `work`, and always closes it. */
export async function withBrowser<T>(rt: Runtime, path: string | undefined, work: (b: Browser) => Promise<T>, extraArgs: string[] = []): Promise<T> {
  const { browser, label } = await launchBrowser(path, extraArgs);
  rt.out.detail(`navigateur : ${label}`);
  const close = () => void browser.close().catch(() => undefined);
  rt.signal.addEventListener("abort", close, { once: true });
  try {
    return await work(browser);
  } finally {
    rt.signal.removeEventListener("abort", close);
    await browser.close().catch(() => undefined);
  }
}

/** File-name-safe version of a title: « Trouver un logement » → trouver-un-logement. */
export function slug(title: string): string {
  return (
    title
      .normalize("NFD")
      .replace(/[̀-ͯ]/g, "")
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, "-")
      .replace(/^-|-$/g, "")
      .slice(0, 60) || "video"
  );
}

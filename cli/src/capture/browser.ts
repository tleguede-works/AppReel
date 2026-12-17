import { chromium, type Browser } from "playwright";
import { AppError, ExitCode } from "../ui/errors.js";

/**
 * Launches a Chromium-family browser: APPREEL_BROWSER if set, then the installed Chrome, then Edge,
 * then the Chromium that Playwright downloads (`npx playwright install chromium`).
 */
export async function launchBrowser(executablePath?: string): Promise<{ browser: Browser; label: string }> {
  const args = ["--force-color-profile=srgb", "--disable-dev-shm-usage", "--hide-scrollbars"];
  const attempts: { label: string; launch: () => Promise<Browser> }[] = [];
  if (executablePath) attempts.push({ label: executablePath, launch: () => chromium.launch({ executablePath, args }) });
  attempts.push(
    { label: "Google Chrome", launch: () => chromium.launch({ channel: "chrome", args }) },
    { label: "Microsoft Edge", launch: () => chromium.launch({ channel: "msedge", args }) },
    { label: "Chromium (Playwright)", launch: () => chromium.launch({ args }) },
  );
  for (const attempt of attempts) {
    try {
      return { browser: await attempt.launch(), label: attempt.label };
    } catch {
      // try the next browser
    }
  }
  throw new AppError(
    ExitCode.MissingTool,
    "Aucun navigateur Chromium n'a pu être lancé.",
    "Installez Google Chrome, ou lancez `npx playwright install chromium`, ou indiquez un exécutable dans APPREEL_BROWSER.",
  );
}

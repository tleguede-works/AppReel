import { readFile } from "node:fs/promises";
import type { Browser } from "playwright";

export type Frame = { label: string; file: string };

function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;");
}

/** One image with a thumbnail of every step, captioned: what `check` shows before filming. */
export async function renderStoryboard(browser: Browser, title: string, frames: Frame[], file: string): Promise<void> {
  const cells = await Promise.all(
    frames.map(async (f) => {
      const src = `data:image/png;base64,${(await readFile(f.file)).toString("base64")}`;
      return `<figure><img src="${src}" alt=""/><figcaption>${esc(f.label)}</figcaption></figure>`;
    }),
  );
  const html = `<style>
*{box-sizing:border-box;margin:0}body{font-family:'Segoe UI',Roboto,Arial,sans-serif;background:#f4f3ef;color:#1b1a17;padding:32px;width:1600px}
h1{font-size:26px;margin-bottom:24px}main{display:grid;grid-template-columns:repeat(4,1fr);gap:20px}
figure{background:#fff;border-radius:10px;overflow:hidden;box-shadow:0 1px 4px rgba(0,0,0,.12)}
img{display:block;width:100%;aspect-ratio:16/9;object-fit:cover;object-position:top}figcaption{font-size:14px;padding:8px 12px;line-height:1.35}
</style><h1>${esc(title)} · planche de vérification</h1><main>${cells.join("")}</main>`;
  const page = await browser.newPage({ viewport: { width: 1600, height: 900 } });
  try {
    await page.setContent(html, { waitUntil: "load" });
    await page.screenshot({ path: file, fullPage: true });
  } finally {
    await page.close();
  }
}

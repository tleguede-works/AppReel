import { readFile } from "node:fs/promises";
import path from "node:path";
import type { Browser } from "playwright";
import type { CardScene } from "../scenario/model.js";
import type { Theme } from "../scenario/schema.js";

export const FRAME = { width: 1920, height: 1080 } as const;

const MIME: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf" };

async function dataUrl(file: string): Promise<string> {
  const type = MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream";
  return `data:${type};base64,${(await readFile(file)).toString("base64")}`;
}

function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

async function baseCss(theme: Theme): Promise<string> {
  const faces = await Promise.all(
    theme.fonts.files.map(async (f) => `@font-face{font-family:"${f.family}";src:url(${await dataUrl(f.path)});font-weight:${f.weight ?? "100 900"};font-display:block}`),
  );
  const c = theme.colors;
  return `${faces.join("")}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${FRAME.width}px;height:${FRAME.height}px;overflow:hidden}
body{font-family:${theme.fonts.body};color:${c.text};background:${c.background}}
.brand{display:flex;align-items:center;gap:20px;font-family:${theme.fonts.heading};font-weight:700;font-size:44px}
.brand img{height:64px}
.card{position:relative;width:100%;height:100%;padding:120px 150px;display:flex;flex-direction:column;justify-content:space-between}
.card .bar{position:absolute;left:0;top:0;bottom:0;width:22px;background:${c.accent}}
.card h1{font-family:${theme.fonts.heading};font-size:104px;line-height:1.04;letter-spacing:-.02em;max-width:1500px}
.card p{font-size:40px;line-height:1.35;color:${c.muted};max-width:1300px;margin-top:36px}
.card.end h1{font-size:88px}
.lower{position:absolute;left:64px;bottom:60px;display:flex;align-items:center;gap:18px;padding:16px 30px 16px 18px;border-radius:999px;background:${c.surface};box-shadow:0 10px 30px rgba(0,0,0,.18);font-size:30px;font-weight:600;color:${c.text}}
.lower .num{display:inline-flex;align-items:center;justify-content:center;width:48px;height:48px;border-radius:50%;background:${c.accent};color:${c.onAccent};font-size:22px;font-weight:700}`;
}

async function brand(theme: Theme): Promise<string> {
  if (theme.logo) return `<div class="brand"><img src="${await dataUrl(theme.logo)}" alt=""/>${theme.brandName ? esc(theme.brandName) : ""}</div>`;
  return theme.brandName ? `<div class="brand">${esc(theme.brandName)}</div>` : "<div></div>";
}

export async function cardHtml(theme: Theme, scene: CardScene): Promise<string> {
  const sub = scene.subheading ? `<p>${esc(scene.subheading)}</p>` : "";
  return `<style>${await baseCss(theme)}</style><div class="card ${scene.card}"><div class="bar"></div>${await brand(theme)}<div><h1>${esc(scene.heading)}</h1>${sub}</div><div></div></div>`;
}

export async function lowerThirdHtml(theme: Theme, number: number, chapter: string): Promise<string> {
  return `<style>${await baseCss(theme)}html,body{background:transparent}</style><div class="lower"><span class="num">${String(number).padStart(2, "0")}</span><span>${esc(chapter)}</span></div>`;
}

/** Renders HTML to a 1920×1080 PNG; transparent background for overlays. */
export async function renderPng(browser: Browser, html: string, file: string, transparent = false): Promise<void> {
  const page = await browser.newPage({ viewport: FRAME, deviceScaleFactor: 1 });
  try {
    await page.setContent(html, { waitUntil: "load" });
    await page.evaluate(() => document.fonts.ready);
    await page.screenshot({ path: file, omitBackground: transparent });
  } finally {
    await page.close();
  }
}

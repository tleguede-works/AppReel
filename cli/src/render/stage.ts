/**
 * The pages the compositor films: the application in its window on a backdrop, with the cursor and the
 * chapter lower third, and the animated cards. Plain HTML and CSS animations; the compositor sets
 * every animation's time itself, so a frame depends only on its state, never on the clock.
 */
import { readFile } from "node:fs/promises";
import path from "node:path";
import type { CardScene } from "../scenario/model.js";
import type { Theme } from "../scenario/schema.js";

export const FRAME = { width: 1920, height: 1080 } as const;

export type Rect = { x: number; y: number; width: number; height: number };
export type WindowStyle = Theme["window"];
export type Layout = { window: Rect; content: Rect; bar: number; radius: number };

/** Where the window and the page sit on the 1920×1080 stage. Pure. */
export function windowLayout(viewport: { width: number; height: number }, style: WindowStyle, frame = FRAME): Layout {
  const aspect = viewport.width / viewport.height;
  if (style === "none") {
    const width = Math.min(frame.width, frame.height * aspect);
    const height = width / aspect;
    const content = { x: (frame.width - width) / 2, y: (frame.height - height) / 2, width, height };
    return { window: content, content, bar: 0, radius: 0 };
  }
  const bar = style === "browser" ? 44 : 0;
  const maxW = frame.width - 2 * 110;
  const maxH = frame.height - 2 * 66 - bar;
  const width = 2 * Math.round(Math.min(maxW, maxH * aspect) / 2);
  const height = Math.round(width / aspect);
  const x = Math.round((frame.width - width) / 2);
  const y = Math.round((frame.height - height - bar) / 2);
  return { window: { x, y, width, height: height + bar }, content: { x, y: y + bar, width, height }, bar, radius: 14 };
}

/** State of one app frame. Every field is rounded upstream, so equal states give equal frames. */
export type AppFrame = {
  /** Raw frame to show, as served to the compositor page. */
  src: string;
  s: number;
  cx: number;
  cy: number;
  /** Cursor tip on the stage, and its press amount (0 to 1). */
  px: number;
  py: number;
  press: number;
  /** Click ripples: centre, radius and opacity. */
  rip: { x: number; y: number; r: number; o: number }[];
  /** Time for CSS animations (lower third), in ms since the clip start. */
  t: number;
};

export type CardFrame = { t: number };

const MIME: Record<string, string> = { ".png": "image/png", ".jpg": "image/jpeg", ".jpeg": "image/jpeg", ".svg": "image/svg+xml", ".webp": "image/webp", ".woff2": "font/woff2", ".woff": "font/woff", ".ttf": "font/ttf", ".otf": "font/otf" };

async function dataUrl(file: string): Promise<string> {
  const type = MIME[path.extname(file).toLowerCase()] ?? "application/octet-stream";
  return `data:${type};base64,${(await readFile(file)).toString("base64")}`;
}

export function esc(text: string): string {
  return text.replace(/&/g, "&amp;").replace(/</g, "&lt;").replace(/>/g, "&gt;").replace(/"/g, "&quot;");
}

/** #RRGGBB plus an alpha in [0, 1] as an 8-digit hex colour. */
const alpha = (hex: string, a: number) => `${hex}${Math.round(a * 255).toString(16).padStart(2, "0")}`;

async function baseCss(theme: Theme): Promise<string> {
  const faces = await Promise.all(
    theme.fonts.files.map(async (f) => `@font-face{font-family:"${f.family}";src:url(${await dataUrl(f.path)});font-weight:${f.weight ?? "100 900"};font-display:block}`),
  );
  const c = theme.colors;
  return `${faces.join("")}
*{box-sizing:border-box;margin:0;padding:0}
html,body{width:${FRAME.width}px;height:${FRAME.height}px;overflow:hidden;background:${c.background}}
body{font-family:${theme.fonts.body};color:${c.text};-webkit-font-smoothing:antialiased}
*{animation-play-state:paused!important}
.backdrop{position:absolute;inset:0;background:
  radial-gradient(1100px 760px at 12% 8%,${alpha(c.accent, 0.2)},transparent 62%),
  radial-gradient(1000px 720px at 92% 104%,${alpha(c.accent, 0.14)},transparent 60%),
  radial-gradient(1400px 900px at 50% 50%,transparent 55%,${alpha(c.text, 0.06)}),
  ${c.background}}
.brand{display:flex;align-items:center;gap:20px;font-family:${theme.fonts.heading};font-weight:700;font-size:44px;color:${c.text}}
.brand img{height:64px}
@keyframes rise{from{transform:translateY(108%)}to{transform:none}}
@keyframes fadeup{from{opacity:0;transform:translateY(22px)}to{opacity:1;transform:none}}
@keyframes fade{from{opacity:0}to{opacity:1}}
@keyframes grow{from{transform:scaleY(0)}to{transform:none}}
@keyframes widen{from{transform:scaleX(0)}to{transform:none}}
@keyframes pop{0%{opacity:0;transform:scale(.6)}60%{opacity:1;transform:scale(1.06)}100%{opacity:1;transform:none}}
@keyframes push{from{transform:scale(1)}to{transform:scale(1.035)}}
@keyframes drift{from{transform:translate(0,0) scale(1)}to{transform:translate(60px,-40px) scale(1.12)}}`;
}

async function brand(theme: Theme): Promise<string> {
  if (theme.logo) return `<div class="brand"><img src="${await dataUrl(theme.logo)}" alt=""/>${theme.brandName ? esc(theme.brandName) : ""}</div>`;
  return theme.brandName ? `<div class="brand">${esc(theme.brandName)}</div>` : "<div></div>";
}

/** A heading whose words rise one after the other from under a mask. Returns the HTML and its end time. */
function risingWords(text: string, startMs: number, stepMs: number): { html: string; endMs: number } {
  const words = text.split(/\s+/).filter(Boolean);
  const html = words
    .map((w, i) => `<span class="m"><span class="w" style="animation-delay:${startMs + i * stepMs}ms">${esc(w)}</span></span>`)
    .join(" ");
  return { html, endMs: startMs + (words.length - 1) * stepMs + 800 };
}

const CURSOR_SVG = `<svg width="30" height="40" viewBox="0 0 30 40" xmlns="http://www.w3.org/2000/svg"><path d="M2 2 L2 31 L9.2 24.6 L14 36 L19.2 33.8 L14.6 22.8 L24.4 22.8 Z" fill="#fff" stroke="#111" stroke-width="2.2" stroke-linejoin="round"/></svg>`;

/** The page that films one app scene. `host` is shown in the address bar. */
export async function appStageHtml(theme: Theme, layout: Layout, host: string, chapter?: { number: number; title: string }): Promise<string> {
  const c = theme.colors;
  const { window: w, content: p, bar, radius } = layout;
  const framed = theme.window !== "none";
  const chrome =
    theme.window === "browser"
      ? `<div class="bar"><span class="dots"><i></i><i></i><i></i></span><span class="url"><svg width="13" height="15" viewBox="0 0 13 15"><rect x="1" y="6.5" width="11" height="8" rx="2" fill="currentColor"/><path d="M3.5 6.5V4.6a3 3 0 0 1 6 0v1.9" fill="none" stroke="currentColor" stroke-width="1.6"/></svg>${esc(host)}</span></div>`
      : "";
  const lower = chapter
    ? `<div class="lower"><span class="num">${String(chapter.number).padStart(2, "0")}</span><span class="lt">${esc(chapter.title)}</span></div>`
    : "";
  return `<!doctype html><html><head><meta charset="utf-8"><style>${await baseCss(theme)}
#stage{position:absolute;left:0;top:0;width:${FRAME.width}px;height:${FRAME.height}px;transform-origin:0 0}
.win{position:absolute;left:${w.x}px;top:${w.y}px;width:${w.width}px;height:${w.height}px;border-radius:${radius}px;overflow:hidden;background:${c.surface};
  ${framed ? `box-shadow:0 50px 100px -24px ${alpha("#000000", 0.32)},0 18px 40px -18px ${alpha("#000000", 0.25)},0 0 0 1px ${alpha("#000000", 0.08)}` : ""}}
.bar{position:absolute;left:0;top:0;right:0;height:${bar}px;display:flex;align-items:center;justify-content:center;background:linear-gradient(#f6f6f6,#ececec);border-bottom:1px solid #dcdcdc}
.dots{position:absolute;left:18px;top:${bar / 2 - 6}px;display:flex;gap:8px}.dots i{display:block;width:12px;height:12px;border-radius:50%;background:#ff5f57}.dots i+i{background:#febc2e}.dots i+i+i{background:#28c840}
.url{display:flex;align-items:center;gap:8px;min-width:420px;justify-content:center;height:28px;padding:0 18px;border-radius:8px;background:#fff;color:#6b6b6b;font-size:15px;box-shadow:inset 0 0 0 1px #e2e2e2}
#f{position:absolute;left:${p.x - w.x}px;top:${p.y - w.y}px;width:${p.width}px;height:${p.height}px;display:block}
#cur{position:absolute;left:0;top:0;width:30px;height:40px;transform-origin:2px 2px;filter:drop-shadow(0 3px 4px rgba(0,0,0,.32))}
.rip{position:absolute;left:0;top:0;width:100px;height:100px;margin:-50px 0 0 -50px;border-radius:50%;border:3px solid ${c.accent};background:${alpha(c.accent, 0.16)};opacity:0}
.lower{position:absolute;left:64px;bottom:58px;display:flex;align-items:center;gap:18px;padding:16px 32px 16px 18px;border-radius:999px;background:${c.surface};
  box-shadow:0 18px 40px -12px rgba(0,0,0,.28),0 0 0 1px ${alpha(c.text, 0.06)};font-size:30px;font-weight:600;color:${c.text};
  animation:ltin 620ms cubic-bezier(.16,1,.3,1) 380ms both,ltout 420ms cubic-bezier(.4,0,1,1) 3900ms forwards}
.lower .num{display:inline-flex;align-items:center;justify-content:center;width:50px;height:50px;border-radius:50%;background:${c.accent};color:${c.onAccent};font-size:22px;font-weight:700;animation:pop 520ms cubic-bezier(.34,1.56,.64,1) 560ms both}
.lower .lt{animation:fadeup 520ms cubic-bezier(.16,1,.3,1) 660ms both}
@keyframes ltin{from{clip-path:inset(0 100% 0 0 round 999px);transform:translateX(-24px)}to{clip-path:inset(0 0 0 0 round 999px);transform:none}}
@keyframes ltout{to{opacity:0;transform:translateY(14px)}}
</style></head><body>
<div id="stage"><div class="backdrop"></div><div class="win">${chrome}<img id="f" alt=""/></div>
<div class="rip" id="r0"></div><div class="rip" id="r1"></div><div id="cur">${CURSOR_SVG}</div></div>
${lower}
<script>
const W=${FRAME.width},H=${FRAME.height};
const img=document.getElementById("f"),stage=document.getElementById("stage"),cur=document.getElementById("cur");
const rips=[document.getElementById("r0"),document.getElementById("r1")];
window.__apply=async(st)=>{
  if(img.dataset.src!==st.src){img.src=st.src;img.dataset.src=st.src;await img.decode();}
  stage.style.transform="translate("+(W/2-st.cx*st.s)+"px,"+(H/2-st.cy*st.s)+"px) scale("+st.s+")";
  const k=Math.pow(st.s,-0.4)*(1-0.16*st.press);
  cur.style.transform="translate("+(st.px-2)+"px,"+(st.py-2)+"px) scale("+k+")";
  rips.forEach((el,i)=>{const r=st.rip[i];if(!r){el.style.opacity=0;return;}
    el.style.opacity=r.o;el.style.transform="translate("+r.x+"px,"+r.y+"px) scale("+(r.r/50)+")";});
  for(const a of document.getAnimations()){a.pause();a.currentTime=st.t;}
};
</script></body></html>`;
}

/** When the lower third has left: past this, a still page gives identical frames. */
export const LOWER_END_MS = 4400;

/** The page that films a card, and the time after which only the slow push-in still moves. */
export async function cardHtml(theme: Theme, scene: CardScene, durMs: number): Promise<string> {
  const c = theme.colors;
  const sub = (startMs: number) => (scene.subheading ? `<p style="animation-delay:${startMs}ms">${esc(scene.subheading)}</p>` : "");
  let body: string;
  if (scene.card === "end") {
    const h = risingWords(scene.heading, 380, 60);
    body = `<div class="end"><div class="logo">${await brand(theme)}</div><h1>${h.html}</h1>${sub(h.endMs - 450)}</div>`;
  } else if (scene.card === "chapter") {
    const h = risingWords(scene.heading, 330, 60);
    body = `<div class="chap"><div class="big">${String(scene.number).padStart(2, "0")}</div><div><div class="label">Chapitre ${scene.number}</div><h1>${h.html}</h1>${sub(h.endMs - 450)}<div class="rule"></div></div></div>`;
  } else {
    const h = risingWords(scene.heading, 300, 60);
    body = `<div class="bar"></div><div class="top">${await brand(theme)}</div><div class="main"><h1>${h.html}</h1>${sub(h.endMs - 450)}<div class="rule"></div></div>`;
  }
  return `<!doctype html><html><head><meta charset="utf-8"><style>${await baseCss(theme)}
.card{position:absolute;inset:0;overflow:hidden}
.blob{position:absolute;border-radius:50%;animation:drift ${Math.max(6000, durMs)}ms ease-in-out both}
.b1{width:1100px;height:1100px;left:-260px;top:-420px;background:radial-gradient(closest-side,${alpha(c.accent, 0.24)},transparent)}
.b2{width:900px;height:900px;right:-240px;bottom:-380px;background:radial-gradient(closest-side,${alpha(c.accent, 0.16)},transparent);animation-direction:reverse}
.inner{position:absolute;inset:0;padding:120px 150px;display:flex;flex-direction:column;justify-content:space-between;animation:push ${Math.max(4000, durMs)}ms linear both}
.bar{position:absolute;left:0;top:0;bottom:0;width:22px;background:${c.accent};transform-origin:top;animation:grow 800ms cubic-bezier(.16,1,.3,1) both}
.top{animation:fadeup 700ms cubic-bezier(.16,1,.3,1) 120ms both}
h1{font-family:${theme.fonts.heading};font-size:104px;line-height:1.08;letter-spacing:-.02em;max-width:1500px;font-weight:700}
.m{display:inline-block;overflow:hidden;vertical-align:top;padding-bottom:.08em;margin-bottom:-.08em}
.w{display:inline-block;animation:rise 820ms cubic-bezier(.16,1,.3,1) both}
p{font-size:40px;line-height:1.35;color:${c.muted};max-width:1300px;margin-top:34px;animation:fadeup 800ms cubic-bezier(.16,1,.3,1) both}
.rule{height:6px;width:180px;margin-top:44px;border-radius:3px;background:${c.accent};transform-origin:left;animation:widen 900ms cubic-bezier(.16,1,.3,1) 700ms both}
.end{height:100%;display:flex;flex-direction:column;align-items:center;justify-content:center;text-align:center}
.end .logo{margin-bottom:56px;animation:pop 760ms cubic-bezier(.34,1.56,.64,1) 120ms both}.end .logo .brand{font-size:56px}.end .logo img{height:96px}
.end h1{font-size:92px;max-width:1500px}.end p{margin-left:auto;margin-right:auto}
.chap{height:100%;display:flex;align-items:center;gap:90px}
.chap .big{font-family:${theme.fonts.heading};font-size:340px;font-weight:700;line-height:1;color:${c.accent};letter-spacing:-.04em;animation:fadeup 900ms cubic-bezier(.16,1,.3,1) both}
.chap .label{font-size:28px;letter-spacing:.24em;text-transform:uppercase;color:${c.muted};margin-bottom:22px;animation:fade 600ms ease-out 200ms both}
.chap h1{font-size:96px}
</style></head><body><div class="card"><div class="backdrop"></div><div class="blob b1"></div><div class="blob b2"></div><div class="inner">${body}</div></div>
<script>window.__apply=async(st)=>{for(const a of document.getAnimations()){a.pause();a.currentTime=st.t;}};</script></body></html>`;
}

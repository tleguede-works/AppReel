import { describe, expect, it } from "vitest";
import { RATE, musicTrack, soundsTrack, wav } from "../src/audio/synth.js";
import { aimPoint, cursorAt, glideProgress, moveDuration, pointOnMove, seeded, typingDelays, type Move } from "../src/capture/human.js";
import { cameraTrack, clampShot, wishFor } from "../src/render/camera.js";
import { heldList, runsOf } from "../src/render/compositor.js";
import { FRAME, windowLayout } from "../src/render/stage.js";
import { FPS, STYLE, appFrames, handSounds, transitionInto } from "../src/render/style.js";
import type { Take } from "../src/capture/scene.js";
import type { Scene } from "../src/scenario/model.js";

describe("geste humain", () => {
  it("est reproductible pour une même graine", () => {
    const a = seeded("x");
    const b = seeded("x");
    expect([a(), a(), a()]).toEqual([b(), b(), b()]);
    expect(seeded("y")()).not.toBe(seeded("x")());
  });
  it("vise près du centre de l'élément, jamais dehors", () => {
    const rand = seeded("aim");
    const box = { x: 100, y: 200, width: 120, height: 40 };
    for (let i = 0; i < 50; i += 1) {
      const p = aimPoint(box, rand);
      expect(p.x).toBeGreaterThan(box.x + box.width * 0.25);
      expect(p.x).toBeLessThan(box.x + box.width * 0.75);
      expect(p.y).toBeGreaterThan(box.y + box.height * 0.25);
      expect(p.y).toBeLessThan(box.y + box.height * 0.75);
    }
  });
  it("part vite et ralentit à l'arrivée, sur une trajectoire courbe", () => {
    expect(glideProgress(0)).toBe(0);
    expect(glideProgress(1)).toBe(1);
    expect(glideProgress(0.5)).toBeGreaterThan(0.5);
    const m: Move = { startMs: 0, durMs: 500, from: { x: 0, y: 0 }, to: { x: 400, y: 0 }, bend: 0.1 };
    expect(pointOnMove(m, 250).y).not.toBe(0);
    expect(pointOnMove(m, 500)).toEqual(m.to);
    expect(cursorAt({ x: 5, y: 5 }, [m], -10)).toEqual({ x: 5, y: 5 });
    expect(cursorAt({ x: 5, y: 5 }, [m], 900)).toEqual(m.to);
  });
  it("met plus de temps pour aller plus loin", () => {
    expect(moveDuration({ x: 0, y: 0 }, { x: 100, y: 0 }, 600)).toBeLessThan(moveDuration({ x: 0, y: 0 }, { x: 900, y: 0 }, 600));
    expect(moveDuration({ x: 0, y: 0 }, { x: 1, y: 0 }, 600)).toBe(0);
  });
  it("tape à un rythme irrégulier, plus lent après une espace", () => {
    const d = typingDelays("ab cd", 60, seeded("t"));
    expect(d).toHaveLength(5);
    expect(new Set(d).size).toBeGreaterThan(1);
    expect(d[2]!).toBeGreaterThan(60);
  });
});

describe("caméra", () => {
  const layout = windowLayout({ width: 1600, height: 900 }, "browser");
  const base = { viewport: { width: 1600, height: 900 }, content: layout.content, frame: FRAME, maxZoom: 1.9 };
  it("reste large sur un chargement, zoome sur un élément visé", () => {
    expect(wishFor({ kind: "goto", startMs: 0 }, base).s).toBe(1);
    const close = wishFor({ kind: "click", startMs: 0, box: { x: 700, y: 400, width: 120, height: 40 } }, base);
    expect(close.s).toBeGreaterThan(1.5);
    expect(close.s).toBeLessThanOrEqual(1.9);
    expect(wishFor({ kind: "click", startMs: 0, box: { x: 700, y: 400, width: 120, height: 40 }, zoom: false }, base).s).toBe(1);
    expect(wishFor({ kind: "click", startMs: 0, box: { x: 700, y: 400, width: 120, height: 40 }, zoom: 1.3 }, base).s).toBe(1.3);
  });
  it("ne sort jamais du cadre", () => {
    const s = clampShot({ s: 2, cx: 0, cy: 5000 }, FRAME);
    expect(s.cx).toBe(480);
    expect(s.cy).toBe(810);
  });
  it("s'ouvre large puis s'approche en douceur, sans à-coup", () => {
    const track = cameraTrack({
      ...base,
      events: [{ kind: "goto", startMs: 0 }, { kind: "click", startMs: 1000, box: { x: 1300, y: 100, width: 100, height: 40 } }],
      scrolls: [],
      fromMs: 0,
      count: 180,
      fps: 60,
      omega: STYLE.promo.omega,
    });
    expect(track[0]!.s).toBe(1);
    expect(track[59]!.s).toBe(1);
    expect(track[179]!.s).toBeGreaterThan(1.4);
    for (let i = 1; i < track.length; i += 1) expect(Math.abs(track[i]!.s - track[i - 1]!.s)).toBeLessThan(0.05);
  });
});

describe("compositeur et habillage", () => {
  it("ne capture qu'une fois les images identiques qui se suivent", () => {
    const runs = runsOf(["a", "a", "b", "a", "a", "a"]);
    expect(runs).toEqual([{ key: "a", first: 0, count: 2 }, { key: "b", first: 2, count: 1 }, { key: "a", first: 3, count: 3 }]);
    const list = heldList(runs.map((r) => ({ file: `${r.first}.jpg`, count: r.count })), 60);
    expect(list).toContain("file 0.jpg\nduration 0.033333");
    expect(list.trim().endsWith("file 3.jpg")).toBe(true);
  });
  it("pose la fenêtre au centre, aux proportions de la page", () => {
    const l = windowLayout({ width: 1600, height: 900 }, "browser");
    expect(l.content.width / l.content.height).toBeCloseTo(16 / 9, 2);
    expect(l.window.x * 2 + l.window.width).toBe(1920);
    expect(l.bar).toBe(44);
    const full = windowLayout({ width: 1600, height: 900 }, "none");
    expect(full.content).toEqual({ x: 0, y: 0, width: 1920, height: 1080 });
  });
  it("choisit la transition selon le modèle, sauf si la scène en nomme une", () => {
    const card = { type: "card", id: "c", card: "title", number: 0, heading: "h" } as Scene;
    const end = { type: "card", id: "e", card: "end", number: 0, heading: "h" } as Scene;
    const app = { type: "app", id: "a", number: 1, steps: [] } as Scene;
    expect(transitionInto(card, app, "promo")).toBe("zoom");
    expect(transitionInto(app, app, "promo")).toBe("push");
    expect(transitionInto(app, app, "tutorial")).toBe("fade");
    expect(transitionInto(app, end, "tutorial")).toBe("black");
    expect(transitionInto(app, { ...app, transition: "circle" } as Scene, "promo")).toBe("circle");
  });
});

describe("images d'une scène", () => {
  const take: Take = {
    sceneId: "s",
    viewport: { width: 1600, height: 900 },
    framesDir: "raw",
    frames: [{ file: "000000.jpg", atMs: 0 }, { file: "000001.jpg", atMs: 1500 }],
    events: [{ index: 0, kind: "goto", startMs: 0, endMs: 900 }, { index: 1, kind: "click", startMs: 1000, endMs: 2000, box: { x: 700, y: 400, width: 100, height: 40 } }],
    gestures: { start: { x: 100, y: 100 }, moves: [{ startMs: 1000, durMs: 400, from: { x: 100, y: 100 }, to: { x: 750, y: 420 }, bend: 0.1 }], clicks: [1600], keys: [1800], scrolls: [] },
    screenshots: [],
  };
  const layout = windowLayout(take.viewport, "browser");
  const frames = appFrames(take, 0, 2000, layout, "promo", true);
  it("donne une image par 1/60 s, avec l'image brute du moment", () => {
    expect(frames).toHaveLength(2 * FPS);
    expect(frames[0]!.src.endsWith("000000.jpg")).toBe(true);
    expect(frames[100]!.src.endsWith("000001.jpg")).toBe(true);
  });
  it("enfonce le curseur et laisse une onde au clic", () => {
    const at = (ms: number) => frames[Math.round((ms * FPS) / 1000)]!;
    expect(at(1300).press).toBe(0);
    expect(at(1600).press).toBe(1);
    expect(at(1700).rip).toHaveLength(1);
    expect(at(1300).rip).toHaveLength(0);
  });
  it("place clics et frappes dans le temps de la séquence", () => {
    expect(handSounds(take, 500, 2000, layout).map((h) => [h.kind, h.atS])).toEqual([["click", 1.1], ["key", 1.3]]);
  });
});

describe("son", () => {
  it("compose une musique de la durée voulue, reproductible et sans saturation", () => {
    const a = musicTrack(6, STYLE.promo.music, "v");
    const b = musicTrack(6, STYLE.promo.music, "v");
    expect(a.l.length).toBe(6 * RATE);
    expect(a.l).toEqual(b.l);
    let peak = 0;
    let energy = 0;
    for (let i = 0; i < a.l.length; i += 1) {
      peak = Math.max(peak, Math.abs(a.l[i]!));
      energy += a.l[i]! ** 2;
    }
    expect(peak).toBeLessThanOrEqual(0.81);
    expect(Math.sqrt(energy / a.l.length)).toBeGreaterThan(0.05);
    expect(Math.abs(a.l[10]!)).toBeLessThan(0.01);
  });
  it("place clics, frappes et souffles à leur instant", () => {
    const t = soundsTrack(2, [{ kind: "click", atS: 1 }], "s");
    const at = (s: number) => Math.abs(t.l[Math.round(s * RATE)]!) + Math.abs(t.l[Math.round(s * RATE) + 5]!);
    expect(at(0.5)).toBe(0);
    expect(at(1.0001)).toBeGreaterThan(0);
  });
  it("écrit un WAV 16 bits stéréo à 48 kHz", () => {
    const buf = wav({ l: new Float32Array(10), r: new Float32Array(10) });
    expect(buf.subarray(0, 4).toString()).toBe("RIFF");
    expect(buf.readUInt32LE(24)).toBe(48000);
    expect(buf.length).toBe(44 + 40);
  });
});

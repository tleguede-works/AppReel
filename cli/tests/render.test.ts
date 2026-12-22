import { describe, expect, it } from "vitest";
import { gridFor } from "../src/commands/frames.js";
import { targetableLines } from "../src/commands/inspect.js";
import { slug } from "../src/commands/shared.js";
import { toMatcher } from "../src/capture/target.js";
import { FPS, assembleArgs, clipArgs, clipOffsets } from "../src/render/filters.js";
import { phraseCues, toSrt } from "../src/render/subtitles.js";
import { parseFreezes, unexpectedFreezes } from "../src/report/freeze.js";
import { silences } from "../src/report/report.js";
import { CLOSING_CLICK_MS, PACING, cardDurationMs, firstShownStep, remainingHoldMs, sceneEndMs, sceneWindow } from "../src/scenario/timing.js";

const graph = (args: string[]) => args[args.indexOf("-filter_complex") + 1]!;

describe("règle de temps", () => {
  const p = PACING.promo;
  it("tient une étape jusqu'à la fin de sa phrase plus l'écart", () => {
    expect(remainingHoldMs(p, 3000, 1000)).toBe(3000 + p.gapMs - 1000);
  });
  it("ne tient pas une étape plus longue que sa phrase", () => {
    expect(remainingHoldMs(p, 1000, 5000)).toBe(0);
  });
  it("donne une durée minimale aux étapes sans phrase", () => {
    expect(remainingHoldMs(p, undefined, 100)).toBe(p.stepMs - 100);
  });
  it("cale un carton sur sa phrase, avec un minimum de 3 s", () => {
    expect(cardDurationMs(p, 5000)).toBe(p.leadMs + 5000 + p.tailMs + 400);
    expect(cardDurationMs(p, 200)).toBe(3000);
  });
  it("ne montre pas les chargements muets en début de scène", () => {
    expect(firstShownStep([{ kind: "goto" }, { kind: "waitFor" }, { kind: "point" }])).toBe(2);
    expect(firstShownStep([{ kind: "goto", phraseKey: "a#0" }, { kind: "click" }])).toBe(0);
    expect(firstShownStep([{ kind: "goto" }, { kind: "waitFor", phraseKey: "a#1" }])).toBe(1);
    expect(firstShownStep([{ kind: "goto" }])).toBe(0);
  });
  it("coupe une scène juste avant sa première étape, jamais avant 0", () => {
    expect(sceneWindow(p, 2000, 9000)).toEqual({ startMs: 2000 - p.leadMs, endMs: 9000 + p.tailMs });
    expect(sceneWindow(p, 100, 900).startMs).toBe(0);
  });
  it("finit une scène peu après un clic muet final, pour ne pas montrer la page suivante qui charge", () => {
    expect(sceneEndMs(9000, { kind: "click", startMs: 6000 }, 6800)).toBe(6800 + CLOSING_CLICK_MS);
    expect(sceneEndMs(9000, { kind: "click", startMs: 6000, phraseKey: "a#3" }, 6800)).toBe(9000);
    expect(sceneEndMs(9000, { kind: "point", startMs: 6000 }, 5000)).toBe(9000);
  });
});

describe("graphes ffmpeg", () => {
  it("place chaque phrase à son instant et coupe le son à la durée de la séquence", () => {
    const args = clipArgs({ frames: "f.txt", durS: 8, voices: [{ file: "a.mp3", atS: 0.5 }, { file: "b.mp3", atS: 4.25 }], out: "o.mp4" });
    const g = graph(args);
    expect(args.slice(0, 6)).toEqual(["-f", "concat", "-safe", "0", "-i", "f.txt"]);
    expect(g).toContain(`fps=${FPS}`);
    expect(g).toContain("[1:a]aresample=48000,adelay=500:all=1");
    expect(g).toContain("[2:a]aresample=48000,adelay=4250:all=1");
    expect(g).toContain("amix=inputs=2");
    expect(g).toContain("atrim=0:8.000");
    expect(args.at(-1)).toBe("o.mp4");
  });
  it("produit un son muet pour une séquence sans phrase", () => {
    expect(graph(clipArgs({ frames: "f", durS: 3, voices: [], out: "o" }))).toContain("anullsrc");
  });
  it("enchaîne les séquences avec la transition choisie pour chacune", () => {
    expect(clipOffsets([5, 10, 4], 0.5)).toEqual([0, 4.5, 14]);
    const g = graph(assembleArgs({ clips: [{ file: "a", durS: 5 }, { file: "b", durS: 10 }, { file: "c", durS: 4 }], transitions: ["zoomin", "smoothleft"], xfadeS: 0.5, out: "f.mp4" }));
    expect(g).toContain("xfade=transition=zoomin:duration=0.5:offset=4.500[v1]");
    expect(g).toContain("xfade=transition=smoothleft:duration=0.5:offset=14.000[v2]");
    expect(g).toContain("fade=in:st=0:d=0.4,fade=out:st=17.200:d=0.8[vout]");
    expect(g).toContain("loudnorm=I=-16");
  });
  it("baisse la musique quand la voix parle et ajoute les bruitages", () => {
    const args = assembleArgs({ clips: [{ file: "a", durS: 5 }, { file: "b", durS: 5 }], transitions: ["fade"], xfadeS: 0.5, music: { file: "m.wav", gain: 0.2 }, sounds: { file: "s.wav", gain: 0.5 }, out: "f.mp4" });
    const g = graph(args);
    expect(args).toContain("m.wav");
    expect(g).toContain("[2:a]aresample=48000,atrim=0:9.500,volume=0.200[bed]");
    expect(g).toContain("[bed][key]sidechaincompress");
    expect(g).toContain("[3:a]aresample=48000,atrim=0:9.500,volume=0.500[sfx]");
    expect(g).toContain("[voice][duck][sfx]amix=inputs=3");
  });
  it("accepte une vidéo d'une seule séquence", () => {
    const g = graph(assembleArgs({ clips: [{ file: "a", durS: 5 }], transitions: [], xfadeS: 0.5, out: "f.mp4" }));
    expect(g).toContain("[0:v]fade=in");
    expect(g).toContain("[0:a]anull,afade");
  });
});

describe("sous-titres", () => {
  it("garde une phrase courte en une réplique", () => {
    expect(phraseCues("Bonjour à tous.", 1, 2)).toEqual([{ startS: 1, endS: 3, text: "Bonjour à tous." }]);
  });
  it("coupe une longue phrase en répliques de deux lignes au plus, sur toute sa durée", () => {
    const text = "La recherche se fait par transaction, type de bien, quartier et budget, et chaque filtre garde sa place dans l'adresse de la page.";
    const cues = phraseCues(text, 0, 9);
    expect(cues.length).toBeGreaterThan(1);
    for (const c of cues) for (const line of c.text.split("\n")) expect(line.length).toBeLessThanOrEqual(60);
    expect(cues.at(-1)!.endS).toBeCloseTo(9);
  });
  it("écrit un SRT au format attendu", () => {
    expect(toSrt([{ startS: 61.5, endS: 63.25, text: "Salut" }])).toBe("1\n00:01:01,500 --> 00:01:03,250\nSalut\n");
  });
});

describe("rapport", () => {
  const log = "[freezedetect] lavfi.freezedetect.freeze_start: 4.2\n[freezedetect] lavfi.freezedetect.freeze_duration: 2.5\n[freezedetect] lavfi.freezedetect.freeze_end: 6.7\n[freezedetect] lavfi.freezedetect.freeze_start: 20";
  it("lit les images figées détectées par ffmpeg", () => {
    expect(parseFreezes(log)).toEqual([{ startS: 4.2, durS: 2.5 }]);
  });
  it("ignore les cartons et les images fixes sous la voix, garde les silences et les très longues", () => {
    const f = [{ startS: 0.5, durS: 3 }, { startS: 10, durS: 3.5 }, { startS: 20, durS: 3 }, { startS: 30, durS: 9 }];
    const cards = [{ startS: 0, endS: 4 }];
    const voiced = [{ startS: 10, endS: 12 }, { startS: 30, endS: 39 }];
    expect(unexpectedFreezes(f, cards, voiced)).toEqual([{ startS: 20, durS: 3 }, { startS: 30, durS: 9 }]);
  });
  it("signale un long silence entre deux phrases d'une scène", () => {
    const comp = { clips: [{ sceneId: "a", type: "app" as const, file: "", durS: 20, phrases: [{ key: "a#0", text: "", atS: 1, durS: 2 }, { key: "a#2", text: "", atS: 8, durS: 2 }] }], offsets: [10], durationS: 30, cues: [] };
    expect(silences(comp)).toEqual([{ sceneId: "a", atS: 13, durS: 5 }]);
  });
});

describe("divers", () => {
  it("garde de la page les seuls éléments ciblables", () => {
    const snap = '- banner:\n  - link "Accueil":\n  - paragraph: texte\n  - button "Rechercher"\n  - img "logo"\n  - textbox "Destination"';
    expect(targetableLines(snap)).toEqual(['  - link "Accueil"', '  - button "Rechercher"', '  - textbox "Destination"']);
  });
  it("range les images d'une planche en grille presque carrée", () => {
    expect(gridFor(12)).toEqual({ cols: 4, rows: 3 });
    expect(gridFor(1)).toEqual({ cols: 1, rows: 1 });
    expect(gridFor(10)).toEqual({ cols: 4, rows: 3 });
  });
  it("transforme /motif/ en expression régulière", () => {
    expect(toMatcher("/Rech/i")).toEqual(/Rech/i);
    expect(toMatcher("Rechercher")).toBe("Rechercher");
  });
  it("donne un nom de fichier sûr à un titre", () => {
    expect(slug("Séjours Démo : test n°1 !")).toBe("sejours-demo-test-n-1");
    expect(slug("!!!")).toBe("video");
  });
});

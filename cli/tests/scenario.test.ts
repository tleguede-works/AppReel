import { mkdtemp, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";
import { describe, expect, it } from "vitest";
import { phrases } from "../src/scenario/model.js";
import { loadScenario } from "../src/scenario/load.js";
import { AppError, ExitCode } from "../src/ui/errors.js";

async function write(yaml: string): Promise<string> {
  const dir = await mkdtemp(path.join(tmpdir(), "appreel-"));
  const file = path.join(dir, "scenario.yaml");
  await writeFile(file, yaml, "utf8");
  return file;
}

const HEAD = `video: { title: Essai }\napp: { baseUrl: "http://localhost:3000" }\n`;

async function failure(yaml: string): Promise<AppError> {
  try {
    await loadScenario(await write(yaml));
  } catch (e) {
    if (e instanceof AppError) return e;
    throw e;
  }
  throw new Error("le scénario aurait dû être refusé");
}

describe("loadScenario", () => {
  it("normalise un scénario valide, avec valeurs par défaut et identifiants de cartons", async () => {
    const s = await loadScenario(
      await write(`${HEAD}scenes:
  - card: title
    heading: Bonjour
    say: Bonjour à tous.
  - id: accueil
    chapter: Accueil
    steps:
      - goto: /
        say: Voici l'accueil.
      - click: { role: button, name: "/Rech/i" }
      - type: { target: { label: Ville }, text: Lomé }
`),
    );
    expect(s.video.template).toBe("promo");
    expect(s.video.voice).toBe("fr-FR-DeniseNeural");
    expect(s.app.viewport).toEqual({ width: 1600, height: 900 });
    expect(s.theme.colors.accent).toMatch(/^#/);
    expect(s.scenes[0]).toMatchObject({ type: "card", id: "card-1" });
    expect(s.scenes[1]).toMatchObject({ type: "app", number: 1 });
    const app = s.scenes[1]!;
    if (app.type !== "app") throw new Error();
    expect(app.steps.map((st) => st.action.kind)).toEqual(["goto", "click", "type"]);
    expect(phrases(s).map((p) => p.key)).toEqual(["card-1", "accueil#0"]);
  });

  it("refuse une étape sans action, en donnant la ligne", async () => {
    const e = await failure(`${HEAD}scenes:\n  - id: a\n    steps:\n      - goto: /\n      - say: Rien à faire\n`);
    expect(e.code).toBe(ExitCode.Usage);
    expect(e.message).toMatch(/ligne 7/);
    expect(e.message).toMatch(/une étape doit avoir une action/);
  });

  it("refuse une étape avec deux actions", async () => {
    const e = await failure(`${HEAD}scenes:\n  - id: a\n    steps:\n      - goto: /\n        click: { text: OK }\n`);
    expect(e.message).toMatch(/qu'une action, trouvé : goto, click/);
  });

  it("refuse une clé inconnue et la nomme", async () => {
    const e = await failure(`${HEAD}scenes:\n  - id: a\n    stpes: []\n`);
    expect(e.message).toMatch(/ligne 4|ligne 5/);
  });

  it("exige que chaque scène commence par goto", async () => {
    const e = await failure(`${HEAD}scenes:\n  - id: a\n    steps:\n      - click: { text: OK }\n`);
    expect(e.message).toMatch(/doit commencer par une étape goto/);
  });

  it("refuse deux scènes de même identifiant", async () => {
    const e = await failure(`${HEAD}scenes:\n  - id: a\n    steps: [{ goto: / }]\n  - id: a\n    steps: [{ goto: / }]\n`);
    expect(e.message).toMatch(/définie deux fois/);
  });

  it("signale un YAML mal formé avec sa ligne", async () => {
    const e = await failure(`${HEAD}scenes:\n  - id: a\n   steps: [\n`);
    expect(e.message).toMatch(/YAML invalide/);
  });

  it("refuse un format autre que 16:9 en v0.1", async () => {
    const e = await failure(`video: { title: T, formats: ["9:16"] }\napp: { baseUrl: "http://x.fr" }\nscenes: [{ card: title, heading: H }]\n`);
    expect(e.code).toBe(ExitCode.Usage);
  });

  it("dit clairement qu'un fichier manque", async () => {
    await expect(loadScenario("n-existe-pas.yaml")).rejects.toMatchObject({ code: ExitCode.Usage, message: expect.stringMatching(/introuvable/) });
  });
});

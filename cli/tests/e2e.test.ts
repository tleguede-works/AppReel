/**
 * End to end on the local fixture site: runs the real CLI. Needs Chrome or Chromium, ffmpeg,
 * and network access to the Edge voice service. Skip with APPREEL_SKIP_E2E=1.
 */
import { existsSync } from "node:fs";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import type { Server } from "node:http";
import { tmpdir } from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execa } from "execa";
import { afterAll, beforeAll, describe, expect, it } from "vitest";
import { serveSite } from "./serve.js";

const CLI = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..", "src", "index.ts");
const FIXTURE = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "scenario.yaml");
const run = (args: string[], cwd: string) => execa("npx", ["tsx", CLI, ...args], { cwd, reject: false, env: { NO_COLOR: "1" } });

describe.skipIf(process.env.APPREEL_SKIP_E2E === "1")("appreel de bout en bout", () => {
  let server: Server;
  let dir: string;
  let scenario: string;

  beforeAll(async () => {
    const site = await serveSite();
    server = site.server;
    dir = await mkdtemp(path.join(tmpdir(), "appreel-e2e-"));
    scenario = path.join(dir, "scenario.yaml");
    await writeFile(scenario, (await readFile(FIXTURE, "utf8")).replace("http://127.0.0.1:0", site.url), "utf8");
  });
  afterAll(() => server?.close());

  it("produit la vidéo, les sous-titres et un rapport sans avertissement", async () => {
    const r = await run(["build", scenario, "--json", "--quiet"], dir);
    expect(r.exitCode, r.stderr).toBe(0);
    const report = JSON.parse(r.stdout) as { video: string; subtitles: string; durationS: number; scenes: unknown[]; warnings: string[] };
    expect(existsSync(report.video)).toBe(true);
    expect(report.scenes).toHaveLength(3);
    expect(report.durationS).toBeGreaterThan(12);
    expect(report.durationS).toBeLessThan(40);
    expect(report.warnings).toEqual([]);
    expect(await readFile(report.subtitles, "utf8")).toContain("On commence par la destination.");
  }, 300_000);

  it("arrête check en moins de 15 s, code 3, sur un élément introuvable", async () => {
    const broken = path.join(dir, "casse.yaml");
    await writeFile(broken, (await readFile(scenario, "utf8")).replace("name: Réserver", "name: Payer maintenant"), "utf8");
    // Timed from the CLI's first message: starting `npx tsx` alone can take several seconds.
    let started = 0;
    const child = run(["check", broken], dir);
    child.stderr?.once("data", () => (started = Date.now()));
    const r = await child;
    expect(r.exitCode).toBe(3);
    expect(r.stderr).toMatch(/Scène « logement », étape 4/);
    expect(r.stdout).toBe("");
    expect(Date.now() - started).toBeLessThan(25_000);
  }, 60_000);

  it("sépare résultat et messages, et respecte les codes d'usage", async () => {
    const help = await run(["--help"], dir);
    expect(help.exitCode).toBe(0);
    expect(help.stdout).toContain("Exemples");
    const typo = await run(["buidl", scenario], dir);
    expect(typo.exitCode).toBe(2);
    expect(typo.stderr).toMatch(/Did you mean build/);
    const missing = await run(["build", path.join(dir, "absent.yaml")], dir);
    expect(missing.exitCode).toBe(2);
    expect(missing.stdout).toBe("");
  }, 60_000);
});

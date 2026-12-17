#!/usr/bin/env node
/**
 * Launches the appreel CLI from the Claude Code plugin.
 *
 * The plugin ships the CLI's sources only. On first use, and again whenever those sources change
 * (a plugin update), this script copies them to a data folder, installs the dependencies and builds
 * them there. Then it runs the CLI with the remaining arguments.
 *
 *   node scripts/appreel.mjs [--home <dossier>] <commande appreel> [options]
 *
 * --home defaults to APPREEL_HOME, then CLAUDE_PLUGIN_DATA, then ~/.appreel.
 * Only Node built-ins here: nothing is installed yet when this runs.
 */
import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { cpSync, existsSync, mkdirSync, readdirSync, readFileSync, rmSync, statSync, writeFileSync } from "node:fs";
import os from "node:os";
import path from "node:path";
import { fileURLToPath } from "node:url";

const MISSING_TOOL = 4;
const ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const SOURCE = path.join(ROOT, "cli");
const COPIED = ["src", "templates", "package.json", "package-lock.json", "tsconfig.json", "tsup.config.ts"];

function fail(message, hint) {
  process.stderr.write(`Erreur : ${message}\n${hint ? `${hint}\n` : ""}`);
  process.exit(MISSING_TOOL);
}

function filesUnder(entry) {
  const full = path.join(SOURCE, entry);
  if (!existsSync(full)) return [];
  if (statSync(full).isFile()) return [entry];
  return readdirSync(full).flatMap((name) => filesUnder(path.join(entry, name)));
}

/** Fingerprint of the shipped sources: a plugin update changes it and triggers a rebuild. */
function fingerprint() {
  const hash = createHash("sha256");
  for (const file of COPIED.flatMap(filesUnder).sort()) {
    hash.update(file.replaceAll("\\", "/"));
    hash.update(readFileSync(path.join(SOURCE, file)));
  }
  return hash.digest("hex").slice(0, 16);
}

function run(command, args, cwd) {
  // npm is npm.cmd on Windows, which needs a shell. Its output goes to stderr: stdout carries only the CLI result.
  const result = spawnSync(command, args, { cwd, stdio: ["ignore", 2, 2], shell: process.platform === "win32" });
  return result.status === 0;
}

function install(target, stamp) {
  process.stderr.write("Installation de la CLI appreel (première utilisation ou mise à jour, 1 à 3 min)…\n");
  mkdirSync(target, { recursive: true });
  for (const entry of ["src", "templates", "dist"]) rmSync(path.join(target, entry), { recursive: true, force: true });
  for (const entry of COPIED) {
    if (existsSync(path.join(SOURCE, entry))) cpSync(path.join(SOURCE, entry), path.join(target, entry), { recursive: true });
  }
  if (!run("npm", ["ci", "--no-audit", "--no-fund", "--loglevel=error"], target)) {
    fail("l'installation des dépendances a échoué (npm ci).", `Relancez la commande ; si l'erreur persiste, supprimez ${target} et réessayez.`);
  }
  if (!run("npm", ["run", "build", "--silent"], target)) fail("la compilation de la CLI a échoué.", `Dossier : ${target}`);
  writeFileSync(path.join(target, ".installed"), stamp);
  process.stderr.write("CLI appreel installée.\n");
}

const args = process.argv.slice(2);
let home = process.env.APPREEL_HOME || process.env.CLAUDE_PLUGIN_DATA || path.join(os.homedir(), ".appreel");
if (args[0] === "--home") {
  if (!args[1]) fail("--home attend un dossier.");
  home = args[1];
  args.splice(0, 2);
}

const major = Number(process.versions.node.split(".")[0]);
if (major < 22) fail(`appreel demande Node 22 ou plus (trouvé ${process.version}).`, "Installez une version récente depuis https://nodejs.org.");
if (!existsSync(path.join(SOURCE, "package.json"))) fail(`sources de la CLI introuvables dans ${SOURCE}.`);

const target = path.join(home, "cli");
const stamp = fingerprint();
const stampFile = path.join(target, ".installed");
const current = existsSync(stampFile) ? readFileSync(stampFile, "utf8") : "";
if (current !== stamp || !existsSync(path.join(target, "dist", "index.js"))) install(target, stamp);

const result = spawnSync(process.execPath, [path.join(target, "dist", "index.js"), ...args], { stdio: "inherit" });
if (result.signal) process.kill(process.pid, result.signal);
process.exit(result.status ?? 1);

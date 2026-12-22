/**
 * Builds the fixture site's video into .appreel/demo/, to look at the result while working on the
 * renderer: `npm run demo` (or `npm run demo -- path/to/scenario.yaml` for another scenario played
 * on the fixture site). Not a test.
 */
import { mkdir, readFile, writeFile } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { execa } from "execa";
import { serveSite } from "./serve.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const dir = path.resolve(here, "..", ".appreel", "demo");
const source = process.argv[2] ? path.resolve(process.argv[2]) : path.join(here, "fixtures", "scenario.yaml");
await mkdir(dir, { recursive: true });
const site = await serveSite();
try {
  await writeFile(path.join(dir, "scenario.yaml"), (await readFile(source, "utf8")).replace("http://127.0.0.1:0", site.url), "utf8");
  const started = Date.now();
  const r = await execa("npx", ["tsx", path.join(here, "..", "src", "index.ts"), "build", "scenario.yaml", ...process.argv.slice(3)], { cwd: dir, reject: false, stdio: "inherit" });
  console.error(`code ${r.exitCode}, ${((Date.now() - started) / 1000).toFixed(1)} s, dans ${dir}`);
  process.exitCode = r.exitCode ?? 1;
} finally {
  site.server.close();
}

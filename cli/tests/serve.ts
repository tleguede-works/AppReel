import { readFile } from "node:fs/promises";
import { createServer, type Server } from "node:http";
import type { AddressInfo } from "node:net";
import path from "node:path";
import { fileURLToPath } from "node:url";

export const SITE_DIR = path.join(path.dirname(fileURLToPath(import.meta.url)), "fixtures", "site");
const TYPES: Record<string, string> = { ".html": "text/html; charset=utf-8", ".css": "text/css" };

/** Serves tests/fixtures/site on a free local port. */
export async function serveSite(): Promise<{ url: string; server: Server }> {
  const server = createServer(async (req, res) => {
    const pathname = new URL(req.url ?? "/", "http://x").pathname;
    const file = path.join(SITE_DIR, pathname === "/" ? "index.html" : pathname);
    if (!file.startsWith(SITE_DIR)) {
      res.writeHead(403).end();
      return;
    }
    try {
      const body = await readFile(file);
      res.writeHead(200, { "content-type": TYPES[path.extname(file)] ?? "application/octet-stream" }).end(body);
    } catch {
      res.writeHead(404).end("introuvable");
    }
  });
  await new Promise<void>((resolve) => server.listen(0, "127.0.0.1", resolve));
  const { port } = server.address() as AddressInfo;
  return { url: `http://127.0.0.1:${port}`, server };
}

// `npx tsx tests/serve.ts` serves the site until Ctrl-C, for trying scenarios by hand.
if (process.argv[1] && fileURLToPath(import.meta.url) === path.resolve(process.argv[1])) {
  const { url } = await serveSite();
  process.stdout.write(`${url}\n`);
}

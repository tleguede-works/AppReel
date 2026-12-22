import { mkdir, rm, writeFile } from "node:fs/promises";
import path from "node:path";
import type { Page } from "playwright";

/** One image sent by the browser, and when it was painted, in ms since the start of the take. */
export type Frame = { file: string; atMs: number };

export type Screencast = { stop: () => Promise<Frame[]> };

const JPEG_QUALITY = 90;

/**
 * Receives every painted frame from Chrome's DevTools screencast, at its real instant and at the page's
 * device scale, instead of Playwright's recorder (fixed 25 fps, low bitrate). The browser only sends a
 * frame when the page changes: a still page costs nothing, and its last frame simply lasts longer.
 * `size` is the frame size wanted (viewport × scale). `t0Epoch` is the take's start in epoch ms, the clock the browser stamps frames with.
 */
export async function startScreencast(page: Page, dir: string, t0Epoch: number, size: { width: number; height: number }): Promise<Screencast> {
  await rm(dir, { recursive: true, force: true });
  await mkdir(dir, { recursive: true });
  const client = await page.context().newCDPSession(page);
  const frames: Frame[] = [];
  const writes: Promise<void>[] = [];
  client.on("Page.screencastFrame", (event) => {
    // Acknowledge first: the browser sends the next frame only once this one is acknowledged.
    client.send("Page.screencastFrameAck", { sessionId: event.sessionId }).catch(() => undefined);
    const stamp = event.metadata.timestamp;
    const atMs = stamp === undefined ? Date.now() - t0Epoch : stamp * 1000 - t0Epoch;
    const file = `${String(frames.length).padStart(6, "0")}.jpg`;
    frames.push({ file, atMs: Math.round(atMs * 10) / 10 });
    writes.push(writeFile(path.join(dir, file), Buffer.from(event.data, "base64")));
  });
  await client.send("Page.startScreencast", { format: "jpeg", quality: JPEG_QUALITY, maxWidth: size.width, maxHeight: size.height, everyNthFrame: 1 });
  return {
    stop: async () => {
      await client.send("Page.stopScreencast").catch(() => undefined);
      await Promise.all(writes);
      await client.detach().catch(() => undefined);
      return frames;
    },
  };
}

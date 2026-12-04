/**
 * Record the Stretch demo.
 *
 *   npm run build
 *   npx playwright install chromium
 *   npm run record
 *
 * Writes docs/media/: hero.png, flow.png, flush.png, epilogue.png, square.png,
 * stretch-demo.mp4, and stretch-flush.gif when ffmpeg is on PATH.
 * Override the preview port with PORT=.
 */
import { spawn } from "node:child_process";
import { mkdir, stat } from "node:fs/promises";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { chromium } from "playwright";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const media = path.join(root, "docs/media");
const tmp = path.join(root, "tmp/record");
const port = Number(process.env.PORT ?? 4173);
const base = `http://127.0.0.1:${port}`;

async function serverUp() {
  try {
    const res = await fetch(base, { signal: AbortSignal.timeout(400) });
    return res.ok;
  } catch {
    return false;
  }
}

function wait(ms) {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

async function waitUntilUp() {
  for (let i = 0; i < 80; i++) {
    if (await serverUp()) return;
    await wait(250);
  }
  throw new Error(`preview did not answer on ${base}. Run npm run build first.`);
}

function ffmpeg(args) {
  return new Promise((resolve, reject) => {
    const child = spawn("ffmpeg", args, { stdio: "inherit" });
    child.on("error", reject);
    child.on("exit", (code) => (code === 0 ? resolve() : reject(new Error(`ffmpeg ${code}`))));
  });
}

const startedHere = !(await serverUp());
let preview = null;
if (startedHere) {
  preview = spawn("npx", ["vite", "preview", "--host", "127.0.0.1", "--port", String(port), "--strictPort"], {
    cwd: root,
    stdio: ["ignore", "inherit", "inherit"],
  });
  await waitUntilUp();
}

await mkdir(media, { recursive: true });
await mkdir(tmp, { recursive: true });

const browser = await chromium.launch({ headless: true });
const t0 = Date.now();
let flushAt = 0;

try {
  const context = await browser.newContext({
    viewport: { width: 1920, height: 1080 },
    deviceScaleFactor: 1,
    recordVideo: { dir: tmp, size: { width: 1920, height: 1080 } },
  });
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(String(error)));
  await page.goto(`${base}/?demo=1`, { waitUntil: "networkidle" });
  const opts = { timeout: 60000 };
  await page.waitForFunction(() => window.__STRETCH__ && window.__STRETCH__.phase === "flow" && window.__STRETCH__.clocks >= 100, null, opts);
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(media, "flow.png") });
  await page.waitForFunction(() => window.__STRETCH__.phase === "predict", null, opts);
  await page.waitForTimeout(900);
  await page.screenshot({ path: path.join(media, "predict.png") });
  await page.screenshot({ path: path.join(media, "hero.png") });
  await page.waitForFunction(() => window.__STRETCH__.phase === "flush", null, opts);
  flushAt = (Date.now() - t0) / 1000;
  await page.waitForTimeout(1500);
  await page.screenshot({ path: path.join(media, "flush.png") });
  await page.waitForFunction(() => window.__STRETCH__.phase === "epilogue", null, opts);
  await page.waitForTimeout(600);
  await page.screenshot({ path: path.join(media, "epilogue.png") });
  await page.waitForFunction(() => window.__STRETCH__.phase === "end", null, opts);
  await page.waitForTimeout(800);
  if (errors.length) {
    console.error(errors.join("\n"));
    throw new Error("page errors during the demo");
  }
  const video = page.video();
  await context.close();
  const webm = await video.path();
  const mp4 = path.join(media, "stretch-demo.mp4");
  await ffmpeg(["-y", "-i", webm, "-an", "-c:v", "libx264", "-pix_fmt", "yuv420p", "-crf", "22", "-movflags", "+faststart", mp4]);
  const gifStart = Math.max(0, flushAt - 0.6).toFixed(2);
  const gif = path.join(media, "stretch-flush.gif");
  const palette = path.join(tmp, "palette.png");
  await ffmpeg(["-y", "-ss", gifStart, "-t", "7", "-i", mp4, "-vf", "fps=12,scale=960:-1:flags=lanczos,palettegen=stats_mode=diff", palette]);
  await ffmpeg(["-y", "-ss", gifStart, "-t", "7", "-i", mp4, "-i", palette, "-lavfi", "fps=12,scale=960:-1:flags=lanczos [x]; [x][1:v] paletteuse=dither=bayer:bayer_scale=3", gif]);
  const size = await stat(mp4);
  console.log(`wrote ${mp4} (${(size.size / 1e6).toFixed(1)} MB), flush at ${flushAt.toFixed(1)}s`);
} finally {
  const square = await browser.newContext({
    viewport: { width: 1080, height: 1080 },
    deviceScaleFactor: 1,
  });
  const page = await square.newPage();
  await page.goto(`${base}/?demo=1&aspect=square`, { waitUntil: "networkidle" });
  await page.waitForFunction(() => window.__STRETCH__ && window.__STRETCH__.phase === "flow" && window.__STRETCH__.clocks >= 90, null, { timeout: 60000 });
  await page.waitForTimeout(400);
  await page.screenshot({ path: path.join(media, "square.png") });
  await square.close();
  await browser.close();
  if (preview) preview.kill("SIGTERM");
}

// The 2D "satellite" map: the 3D festival scene seen from straight above, in daylight, rendered tile by tile at
// `ss` times the final resolution, scaled down in the browser and posted back as one WebP (see ../render-2d.ts).
// Opened without a job (node scripts/map3d/serve.ts, then /scripts/map3d/preview/render2d.html) it only shows the image.
import { createTopDown, drawDownsampled, log, post } from "./ortho.ts";
import type { RectPx } from "./ortho.ts";

interface Job {
  /** Rectangle of the map image to render, in image pixels (the extended frame). */
  frame?: RectPx;
  /** Rendered pixels per final pixel. */
  ss?: number;
  /** WebP quality, 0..1. */
  quality?: number;
  hour?: number;
  shadow?: number;
  name?: string;
}

const hud = document.getElementById("hud")!;
const fail = (msg: string) => { hud.textContent = msg; log(`[page error] ${msg}`); void post("/__done", JSON.stringify({ ok: false, error: msg })); };
window.addEventListener("error", (e) => fail(`${e.message} (${e.filename}:${e.lineno})`));
window.addEventListener("unhandledrejection", (e) => fail(String(e.reason?.stack ?? e.reason)));

const job = ((await fetch("/__job").then((r) => r.json()).catch(() => null)) ?? {}) as Job;
const t0 = performance.now();
const top = await createTopDown({ hour: job.hour ?? 13, shadow: job.shadow });
const ext = top.data.cadru_extins_px;
const frame: RectPx = job.frame ?? [ext.x0, ext.y0, ext.x1, ext.y1];
const [fx0, fy0, fx1, fy1] = frame;
const W = fx1 - fx0, H = fy1 - fy0;
const ss = job.ss ?? 3;
// Tiles as large as this machine's WebGL allows (at most 4096 rendered pixels on a side).
const tile = Math.max(256, Math.floor(Math.min(top.maxSide, 4096) / ss));

const out = document.createElement("canvas");
out.width = W;
out.height = H;
document.body.prepend(out);
const ctx = out.getContext("2d")!;
let tiles = 0;
for (let y = 0; y < H; y += tile) {
  for (let x = 0; x < W; x += tile) {
    const w = Math.min(tile, W - x), h = Math.min(tile, H - y);
    const gl = top.renderRect([fx0 + x, fy0 + y, fx0 + x + w, fy0 + y + h], ss);
    drawDownsampled(ctx, gl, ss, x, y, w, h);
    tiles++;
    hud.textContent = `bucata ${tiles}`;
    await new Promise((r) => setTimeout(r, 0)); // lets the page breathe between tiles
  }
}
const rendered = performance.now();
const blob = await new Promise<Blob | null>((r) => out.toBlob(r, "image/webp", job.quality ?? 0.88));
if (!blob || blob.type !== "image/webp") fail("this browser could not encode the WebP");
else {
  await post(`/__shot?name=${encodeURIComponent(job.name ?? "nibiru-satelit-2026.webp")}`, blob);
  hud.textContent = `gata: ${W} x ${H}, ${tiles} bucăți, ${blob.size} octeți`;
  await post("/__done", JSON.stringify({
    ok: true, frame, width: W, height: H, ss, tile, tiles, bytes: blob.size,
    objects: top.festival.info.length, errors: top.festival.errors.map((e) => e.id),
    renderMs: Math.round(rendered - t0), encodeMs: Math.round(performance.now() - rendered),
    gpu: top.renderer.getContext().getParameter(top.renderer.getContext().VERSION),
  }));
}

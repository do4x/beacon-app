// Builds the map assets of the staff app into crowd-ops-mobile/assets/map/:
//   day.webp    the 2026 festival map, 3840 x 2016 (same image the web app and the server use)
//   night.webp  the same map, night look (near-black violet ground, readable paths, pink stalls and labels kept)
//   heat.webp   transparent crowd-density overlay covering exactly the full map image (1920 x 1008 = half resolution)
//   heat.json   legend, thresholds, totals and hotspots (in image pixels of the 3840 x 2016 map)
//
// Run from crowd-ops-mobile/:  node scripts/build-map-assets.ts      (npm run map:build)
// Needs: node >= 22 (runs .ts directly), and cwebp + magick (ImageMagick 7) on PATH. No npm dependencies.
//
// The heat overlay reproduces what the web app does in apps/web/src/components/CamerasLayer.tsx (SIMULATED data):
//   1. snapshotFields(snapshot, toMap)  -> the owned field of every camera in map metres
//   2. heatRaster(fields, bounds + 12 m, scale), where each field is painted with the 5 m cell density
//      (snapshot.densitate_celule_m2 by grid cell r * cols + c, falling back to the camera average) -> raster in map metres
//   3. the web puts that raster on the image with Leaflet bounds [toPx(x0, y0), toPx(x1, y1)]; here it is resampled into
//      image-pixel space (map metres -> image px with the same mapToPx: px = ox + x * s, py = oy - y * s).
// The geometry code is imported from packages/shared/cameras/heatmap.ts (pure code). The few georef lines that
// packages/shared/cameras/live.ts (loadPlan) uses are repeated below, because georef.ts / live.ts pull in turf.
import { execFileSync } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync, rmSync } from "node:fs";
import { deflateSync } from "node:zlib";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { densityScale, heatRaster, hotspots, snapshotFields } from "../../packages/shared/cameras/heatmap.ts";
import type { HeatRaster, SnapshotFile } from "../../packages/shared/cameras/heatmap.ts";

const here = dirname(fileURLToPath(import.meta.url));
const mobileRoot = resolve(here, "..");
const repoRoot = resolve(mobileRoot, "..");
const outDir = join(mobileRoot, "assets", "map");
const srcMap = join(repoRoot, "apps", "web", "public", "map", "nibiru-map-2026.webp");
const camDir = join(repoRoot, "data", "cameras");
const tmpDir = join(outDir, ".tmp");

const MAP_W = 3840, MAP_H = 2016;
const HEAT_W = 1920, HEAT_H = 1008; // half resolution, same aspect as the map
const readJson = <T>(f: string): T => JSON.parse(readFileSync(join(camDir, f), "utf8"));
const kb = (f: string) => `${(statSync(f).size / 1024).toFixed(0)} KB`;
const run = (cmd: string, args: string[]) => execFileSync(cmd, args, { stdio: ["ignore", "pipe", "pipe"] }).toString();

mkdirSync(outDir, { recursive: true });
mkdirSync(tmpDir, { recursive: true });

// ---------------------------------------------------------------- day.webp
function buildDay() {
  const dst = join(outDir, "day.webp");
  const src = statSync(srcMap).size;
  // Try a re-encode; keep it only when it is clearly smaller (>= 15 %) and visually equal (PSNR >= 42 dB against the source).
  const cand = join(tmpDir, "day-reencoded.webp");
  run("cwebp", ["-q", "88", "-m", "6", "-sharp_yuv", "-mt", srcMap, "-o", cand]);
  const psnr = Number.parseFloat((() => {
    try { return execFileSync("magick", ["compare", "-metric", "PSNR", srcMap, cand, "null:"], { stdio: ["ignore", "pipe", "pipe"] }).toString(); }
    catch (e) { return (e as { stderr: Buffer }).stderr.toString(); } // compare exits 1 when images differ
  })());
  if (statSync(cand).size < src * 0.85 && psnr >= 42) {
    copyFileSync(cand, dst);
    console.log(`day.webp   re-encoded ${(src / 1024).toFixed(0)} KB -> ${kb(dst)} (PSNR ${psnr.toFixed(1)} dB)`);
  } else {
    copyFileSync(srcMap, dst);
    console.log(`day.webp   copied as is (${kb(dst)}); re-encode was ${kb(cand)} at PSNR ${psnr.toFixed(1)} dB, not worth it`);
  }
}

// ---------------------------------------------------------------- night.webp
function buildNight() {
  const dst = join(outDir, "night.webp");
  const png = join(tmpDir, "night.png");
  run("magick", [srcMap, ...nightArgs(), png]);
  run("cwebp", ["-q", "84", "-m", "6", "-sharp_yuv", "-mt", png, "-o", dst]);
  console.log(`night.webp ${kb(dst)}`);
}

/**
 * Night look, as one ImageMagick pipeline (all steps are per pixel, so it runs at full resolution):
 *  1. ground: luminance, pushed down where the pixel is green (grass, trees) or blue (sea), mapped through a violet
 *     ramp (near-black violet ground -> mid violet paths and plazas);
 *  2. pink: a mask of "pinkness" (red and blue high, green low) brings the original pink/magenta (stall blocks, stage
 *     roofs, badge discs, pins) back on top, slightly more saturated, so it stays legible against the dark ground;
 *  3. text: neutral near-black pixels (titles, street names, legend text, badge letters on dark) are filled with a
 *     pale lavender, otherwise they would vanish on the dark ground.
 */
function nightArgs(): string[] {
  const ramp = ["#03020a", "#080514", "#100b26", "#1c1440", "#2a2056", "#382c6c", "#5a4aa0"].map((c) => `xc:${c}`);
  return [
    "-colorspace", "sRGB",
    // [1] ground
    "(", "+clone", "-fx", "lm=0.3*r+0.59*g+0.11*b; lm*(1-2.2*max(0,g-r)-1.0*max(0,b-r))", "-clamp", "-level", "0%,98%",
    "(", ...ramp, "+append", ")", "-clut", ")",
    // [2] pink colour (the original, a bit more saturated)
    "(", "-clone", "0", "-modulate", "100,118,105", ")",
    // [3] pink mask
    "(", "-clone", "0", "-fx", "min(r,b)-g", "-level", "5%,28%", "-clamp", "-blur", "0x1.4", "-colorspace", "Gray", ")",
    // [4] text mask
    "(", "-clone", "0", "-fx", "lm=0.3*r+0.59*g+0.11*b; (lm<0.28 && max(r,max(g,b))-min(r,min(g,b))<0.09)?1:0", "-blur", "0x1.7", "-level", "10%,90%", "-colorspace", "Gray", ")",
    "-delete", "0",
    // [4'] ground + pink, then [5] + lavender text
    "(", "-clone", "0,1,2", "-composite", ")",
    "(", "-size", `${MAP_W}x${MAP_H}`, "xc:#ece6ff", ")",
    "(", "-clone", "4,5,3", "-composite", ")",
    "-delete", "0-5",
  ];
}

// ---------------------------------------------------------------- heat
const CRC_TABLE = (() => {
  const t = new Uint32Array(256);
  for (let n = 0; n < 256; n++) { let c = n; for (let k = 0; k < 8; k++) c = c & 1 ? 0xedb88320 ^ (c >>> 1) : c >>> 1; t[n] = c >>> 0; }
  return t;
})();
const crc32 = (buf: Uint8Array) => { let c = 0xffffffff; for (const b of buf) c = CRC_TABLE[(c ^ b) & 0xff] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0; };
function chunk(type: string, data: Uint8Array): Buffer {
  const out = Buffer.alloc(12 + data.length);
  out.writeUInt32BE(data.length, 0);
  out.write(type, 4, "ascii");
  out.set(data, 8);
  out.writeUInt32BE(crc32(out.subarray(4, 8 + data.length)), 8 + data.length);
  return out;
}
/** 8-bit RGBA PNG, no interlace, filter 0 on every row. */
function encodePng(w: number, h: number, rgba: Uint8Array): Buffer {
  const raw = Buffer.alloc((w * 4 + 1) * h);
  for (let y = 0; y < h; y++) { raw[y * (w * 4 + 1)] = 0; raw.set(rgba.subarray(y * w * 4, (y + 1) * w * 4), y * (w * 4 + 1) + 1); }
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(w, 0); ihdr.writeUInt32BE(h, 4); ihdr[8] = 8; ihdr[9] = 6; // 8 bit, colour type 6 = RGBA
  return Buffer.concat([Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]), chunk("IHDR", ihdr), chunk("IDAT", deflateSync(raw, { level: 9 })), chunk("IEND", new Uint8Array(0))]);
}

/** Resamples a raster in map metres into image-pixel space (bilinear, premultiplied alpha) at HEAT_W x HEAT_H. */
function rasterToImageSpace(r: HeatRaster, toMapXY: (px: number, py: number) => [number, number]): Uint8Array {
  const out = new Uint8Array(HEAT_W * HEAT_H * 4);
  const res = (r.x1 - r.x0) / r.width;
  const sx = MAP_W / HEAT_W, sy = MAP_H / HEAT_H;
  const at = (i: number, j: number, c: number) => (i < 0 || j < 0 || i >= r.width || j >= r.height ? 0 : r.rgba[(j * r.width + i) * 4 + c]);
  for (let v = 0; v < HEAT_H; v++) for (let u = 0; u < HEAT_W; u++) {
    // Centre of this output pixel in image px -> map metres -> fractional raster position (column i covers x0 + [i, i+1)·res, row j covers y1 − [j, j+1)·res).
    const [x, y] = toMapXY((u + 0.5) * sx, (v + 0.5) * sy);
    const fi = (x - r.x0) / res - 0.5, fj = (r.y1 - y) / res - 0.5;
    const i0 = Math.floor(fi), j0 = Math.floor(fj), ti = fi - i0, tj = fj - j0;
    let pr = 0, pg = 0, pb = 0, pa = 0;
    for (let dj = 0; dj < 2; dj++) for (let di = 0; di < 2; di++) {
      const w = (di ? ti : 1 - ti) * (dj ? tj : 1 - tj);
      if (!w) continue;
      const a = at(i0 + di, j0 + dj, 3) / 255;
      pa += w * a; pr += w * a * at(i0 + di, j0 + dj, 0); pg += w * a * at(i0 + di, j0 + dj, 1); pb += w * a * at(i0 + di, j0 + dj, 2);
    }
    const o = (v * HEAT_W + u) * 4;
    if (pa < 1 / 512) continue; // stays fully transparent (and black), which keeps the webp small
    out[o] = Math.round(pr / pa); out[o + 1] = Math.round(pg / pa); out[o + 2] = Math.round(pb / pa); out[o + 3] = Math.round(pa * 255);
  }
  return out;
}

function buildHeat() {
  const snap = readJson<SnapshotFile>("snapshot.json");
  const sceneJson = readJson<{ harta: { px_pe_m: number; origine_px: [number, number] }; georef: { origine: { lat: number; lon: number }; rotatie_nord_deg: number }; contur: number[][][][] }>("scene.json");
  const grid = readJson<{ coloane: number; randuri: number; celula_m: number; celule: { id: string; r: number; c: number }[] }>("grid.json");

  // Same georeference as loadPlan() in packages/shared/cameras/live.ts.
  const DEG = Math.PI / 180;
  const { lat: lat0, lon: lon0 } = sceneJson.georef.origine;
  const rho = sceneJson.georef.rotatie_nord_deg * DEG, cr = Math.cos(rho), sr = Math.sin(rho);
  const kLat = 111320, kLon = 111320 * Math.cos(lat0 * DEG);
  const toMap = (lat: number, lon: number): [number, number] => {
    const east = (lon - lon0) * kLon, north = (lat - lat0) * kLat;
    return [east * cr - north * sr, east * sr + north * cr];
  };
  const s = sceneJson.harta.px_pe_m, [ox, oy] = sceneJson.harta.origine_px;
  const toPx = (x: number, y: number): [number, number] => [ox + x * s, oy - y * s];
  const pxToMap = (px: number, py: number): [number, number] => [(px - ox) / s, (oy - py) / s];

  const scale = densityScale(snap);
  const crowd = snapshotFields(snap, toMap);
  const { coloane: cols, randuri: rows, celula_m: cm } = grid;
  const cellDens = new Float32Array(cols * rows).fill(NaN);
  for (const c of grid.celule) { const d = snap.densitate_celule_m2[c.id]; if (d !== undefined) cellDens[c.r * cols + c.c] = d; }

  // festivalBounds(plan) in CamerasLayer.tsx: bounding box of the festival contour, map metres.
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const p of sceneJson.contur) for (const [x, y] of p[0]) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }

  const raster = heatRaster(crowd.map((f) => ({
    poly: f.poly,
    d: (x: number, y: number) => { const v = cellDens[Math.floor(y / cm) * cols + Math.floor(x / cm)]; return Number.isNaN(v) ? f.cam.densitate_m2 : v; },
  })), [a - 12, b - 12, c + 12, d + 12], scale);
  const [rx0, ry0] = toPx(raster.x0, raster.y0), [rx1, ry1] = toPx(raster.x1, raster.y1);
  console.log(`heat raster ${raster.width}x${raster.height} @0.5 m, covers image px x ${rx0.toFixed(0)}..${rx1.toFixed(0)}, y ${ry1.toFixed(0)}..${ry0.toFixed(0)}`);

  const rgba = rasterToImageSpace(raster, pxToMap);
  const png = join(tmpDir, "heat.png"), dst = join(outDir, "heat.webp");
  writeFileSync(png, encodePng(HEAT_W, HEAT_H, rgba));
  run("cwebp", ["-q", "85", "-alpha_q", "100", "-exact", "-m", "6", "-mt", png, "-o", dst]);
  if (statSync(dst).size > 400 * 1024) run("cwebp", ["-q", "70", "-alpha_q", "100", "-exact", "-m", "6", "-mt", png, "-o", dst]);
  console.log(`heat.webp  ${kb(dst)}`);

  // Hotspots: groups of 5 m cells at or above a limit, same hotspots() as the web's hot list (default gap). On this
  // snapshot the alert (5) and watch (3.5) thresholds both give just the main-stage crowd, so the limit is lowered
  // step by step until there is a handful (>= 3) of real crowds (>= MIN_CELLS cells = 250 m²); the limit used goes
  // into heat.json as hotspot_limit.
  const MIN_CELLS = 10;
  let limit = scale.alert, spots = hotspots(cellDens, cols, rows, cm, limit).filter((h) => h.cells.length >= MIN_CELLS);
  for (const l of [scale.watch, 3, 2.5, 2.25]) {
    if (spots.length >= 3) break;
    limit = l;
    spots = hotspots(cellDens, cols, rows, cm, limit).filter((h) => h.cells.length >= MIN_CELLS);
  }
  spots = spots.slice(0, 12); // hotspots() sorts by max density, strongest first
  const round1 = (n: number) => Math.round(n * 10) / 10;
  const meta = {
    ts: snap.ts,
    simulated: true,
    note: "Densitate de aglomerare SIMULATĂ (snapshot de camere, celule de 5 × 5 m). Nu sunt date reale; Beacon doar estimează densitatea mulțimii.",
    scale: scale.classes.map((k) => ({ id: k.id, label: k.label, color: k.color, upTo: Number.isFinite(k.sub) ? k.sub : null })),
    alert: scale.alert,
    watch: scale.watch,
    people: snap.total_persoane_camere,
    covered_m2: snap.suprafata_acoperita_m2,
    hotspot_limit: limit,
    hotspots: spots.map((h) => {
      const [x, y] = toPx(h.at[0], h.at[1]);
      return { x: Math.round(x), y: Math.round(y), max: round1(h.max), cells: h.cells.length };
    }),
  };
  writeFileSync(join(outDir, "heat.json"), JSON.stringify(meta, null, 2) + "\n");
  console.log(`heat.json  ${meta.hotspots.length} hotspots (limit ${limit} pers/m²), ${meta.people} people, ${meta.covered_m2} m² covered`);
  return { meta, png };
}

if (!existsSync(srcMap)) throw new Error(`missing ${srcMap}`);
buildDay();
buildNight();
buildHeat();
rmSync(tmpDir, { recursive: true, force: true });

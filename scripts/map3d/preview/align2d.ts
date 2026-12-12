// Alignment check of the 2D satellite map (driven by ../check-2d.ts). For a few official places it measures, in image pixels:
//  A. the render pipeline alone: a flat white slab with the official footprint, rendered by the same camera code as the
//     map, against the same polygon converted with toPx (offset of the centres of mass; both are the same data);
//  B. the real 3D model: the model's top-down silhouette (shadows off, found by hiding the object) against its footprint;
//  C. the saved image: a crop of apps/web/public/map/nibiru-satelit-2026.webp against a fresh render of the same crop
//     (search for the shift that matches best, ±3 px, refined to a fraction of a pixel);
//  D. the CCTV grid and the app's own georeference (the formulas of packages/shared/cameras/georef.ts, copied here because
//     that module pulls in @turf, which a bare browser page cannot resolve) against the official transform.
// It also draws the review crops (footprint outline + the 5 m CCTV grid over the saved image) and posts them as PNGs.
import * as THREE from "three";
import { createTopDown, drawDownsampled, log, post } from "./ortho.ts";
import type { RectPx, TopDown } from "./ortho.ts";
import { toPx } from "../../../apps/web/src/map3d/frame.ts";
import type { Building, MapAlign, Ring } from "../../../apps/web/src/map3d/types.ts";

interface Job {
  ids: string[];
  /** URL of the saved satellite image. */
  image: string;
  hour?: number;
  shadow?: number;
  /** Rendered pixels per image pixel for the flat slab / the model silhouette / the fresh crop. */
  ssFlat?: number;
  ssModel?: number;
  ssFresh?: number;
  /** Margin around the footprint in the review crops, metres. */
  marginM?: number;
  /** Also post a diagnostic image of every silhouette. */
  diag?: boolean;
}

const hud = document.getElementById("hud")!;
const fail = (msg: string) => { hud.textContent = msg; log(`[page error] ${msg}`); void post("/__done", JSON.stringify({ ok: false, error: msg })); };
window.addEventListener("error", (e) => fail(`${e.message} (${e.filename}:${e.lineno})`));
window.addEventListener("unhandledrejection", (e) => fail(String(e.reason?.stack ?? e.reason)));

const job = (await fetch("/__job").then((r) => r.json())) as Job;
log("[align] page started");
const topN = await createTopDown({ hour: 13, shadow: 0 }); // no shadows: silhouettes of the models only
const topS = await createTopDown({ hour: job.hour ?? 13, shadow: job.shadow }); // as in the map
log("[align] scenes built");
const data = topN.data;
const harta: MapAlign = data.harta;
const ext = data.cadru_extins_px;
const S = harta.px_pe_m;
const byId = new Map(data.cladiri.map((b) => [b.id, b]));

type P2 = [number, number];
const ringPx = (r: Ring): P2[] => r.map(([e, n]) => toPx(harta, e, n) as P2);
const round3 = (v: number) => Math.round(v * 1000) / 1000;

function polyStats(p: P2[]) {
  let a = 0, cx = 0, cy = 0;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const f = p[j][0] * p[i][1] - p[i][0] * p[j][1];
    a += f; cx += (p[j][0] + p[i][0]) * f; cy += (p[j][1] + p[i][1]) * f;
  }
  a /= 2;
  return { area: Math.abs(a), cx: cx / (6 * a), cy: cy / (6 * a) };
}
function inPoly(p: P2[], x: number, y: number) {
  let inside = false;
  for (let i = 0, j = p.length - 1; i < p.length; j = i++) {
    const [xi, yi] = p[i], [xj, yj] = p[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
function bboxOf(p: P2[], margin: number): RectPx {
  const xs = p.map((q) => q[0]), ys = p.map((q) => q[1]);
  return [Math.floor(Math.min(...xs) - margin), Math.floor(Math.min(...ys) - margin), Math.ceil(Math.max(...xs) + margin), Math.ceil(Math.max(...ys) + margin)];
}
function readPx(c: HTMLCanvasElement): ImageData {
  const t = document.createElement("canvas");
  t.width = c.width; t.height = c.height;
  const g = t.getContext("2d", { willReadFrequently: true })!;
  g.drawImage(c, 0, 0);
  return g.getImageData(0, 0, c.width, c.height);
}

/** Centre of mass, area and bounding box (image pixels) of the pixels whose weight is > 0. `weight` returns 0..1. */
function maskStats(img: ImageData, rect: RectPx, ss: number, weight: (i: number) => number) {
  let sw = 0, sx = 0, sy = 0, x0 = 1e9, y0 = 1e9, x1 = -1e9, y1 = -1e9;
  for (let y = 0; y < img.height; y++) for (let x = 0; x < img.width; x++) {
    const w = weight((y * img.width + x) * 4);
    if (w <= 0) continue;
    const px = rect[0] + (x + 0.5) / ss, py = rect[1] + (y + 0.5) / ss;
    sw += w; sx += w * px; sy += w * py;
    x0 = Math.min(x0, px - 0.5 / ss); x1 = Math.max(x1, px + 0.5 / ss); y0 = Math.min(y0, py - 0.5 / ss); y1 = Math.max(y1, py + 0.5 / ss);
  }
  return { area: sw / (ss * ss), cx: sx / sw, cy: sy / sw, bbox: [x0, y0, x1, y1] as RectPx, empty: sw === 0 };
}

// ---------- the review items ----------
interface Result {
  id: string; nume: string;
  footprint: { area_px2: number; centre_px: P2; area_m2: number };
  flat: { dx: number; dy: number; area_ratio: number };
  model: { dx: number; dy: number; bbox_dx: number; bbox_dy: number; iou: number; footprint_covered: number; outside_of_footprint: number; area_ratio: number; bbox_px: RectPx; empty: boolean };
  saved: { sx: number; sy: number; mad_at_0: number; mad_best: number; flat_crop: boolean };
}
const results: Result[] = [];
const crops: { id: string; nume: string; rect: RectPx; ring: P2[] }[] = [];

const bmp = await createImageBitmap(await fetch(job.image).then((r) => r.blob()));
const imageSize = { width: bmp.width, height: bmp.height };
const frameOk = bmp.width === ext.x1 - ext.x0 && bmp.height === ext.y1 - ext.y0;

const slabScene = (top: TopDown, ring: Ring) => {
  const shape = new THREE.Shape(ring.map(([e, n]) => new THREE.Vector2(e, n)));
  const mesh = new THREE.Mesh(new THREE.ShapeGeometry(shape), new THREE.MeshBasicMaterial({ color: 0xffffff, side: THREE.DoubleSide }));
  mesh.rotation.x = -Math.PI / 2; // (east, north) -> (east, 0, -north), like P() in frame.ts
  mesh.position.y = 1;
  return top.markerScene(mesh);
};

const gray = (img: ImageData) => {
  const g = new Float32Array(img.width * img.height);
  for (let i = 0; i < g.length; i++) g[i] = 0.299 * img.data[i * 4] + 0.587 * img.data[i * 4 + 1] + 0.114 * img.data[i * 4 + 2];
  return g;
};

for (const id of job.ids) {
  const b = byId.get(id) as Building | undefined;
  if (!b) { log(`[align] unknown id ${id}`); continue; }
  hud.textContent = `verific ${id} ${b.nume ?? ""}`;
  log(`[align] ${id}`);
  const ring = ringPx(b.poligon);
  const fp = polyStats(ring);

  // A. flat slab
  const ssF = job.ssFlat ?? 8;
  const rectA = bboxOf(ring, 4);
  const slab = slabScene(topN, b.poligon);
  const imgA = readPx(topN.renderRect(rectA, ssF, slab));
  const sa = maskStats(imgA, rectA, ssF, (i) => imgA.data[i] / 255);

  // B. the model's silhouette
  const ssM = job.ssModel ?? 4;
  const rectB = bboxOf(ring, Math.round(12 * S));
  const obj = topN.festival.objects.get(id);
  let model: Result["model"];
  let diagCanvas: HTMLCanvasElement | null = null;
  if (!obj) model = { dx: NaN, dy: NaN, bbox_dx: NaN, bbox_dy: NaN, iou: NaN, footprint_covered: NaN, outside_of_footprint: NaN, area_ratio: NaN, bbox_px: [0, 0, 0, 0], empty: true };
  else {
    const withIt = readPx(topN.renderRect(rectB, ssM));
    obj.visible = false;
    const without = readPx(topN.renderRect(rectB, ssM));
    obj.visible = true;
    const weight = (i: number) => (Math.max(Math.abs(withIt.data[i] - without.data[i]), Math.abs(withIt.data[i + 1] - without.data[i + 1]), Math.abs(withIt.data[i + 2] - without.data[i + 2])) > 10 ? 1 : 0);
    const sm = maskStats(withIt, rectB, ssM, weight);
    let inter = 0, uni = 0, inFp = 0, outFp = 0;
    for (let y = 0; y < withIt.height; y++) for (let x = 0; x < withIt.width; x++) {
      const m = weight((y * withIt.width + x) * 4) > 0;
      const f = inPoly(ring, rectB[0] + (x + 0.5) / ssM, rectB[1] + (y + 0.5) / ssM);
      if (m && f) inter++;
      if (m && !f) outFp++;
      if (m || f) uni++;
      if (f) inFp++;
    }
    model = {
      dx: sm.cx - fp.cx, dy: sm.cy - fp.cy,
      bbox_dx: (sm.bbox[0] + sm.bbox[2]) / 2 - (Math.min(...ring.map((q) => q[0])) + Math.max(...ring.map((q) => q[0]))) / 2,
      bbox_dy: (sm.bbox[1] + sm.bbox[3]) / 2 - (Math.min(...ring.map((q) => q[1])) + Math.max(...ring.map((q) => q[1]))) / 2,
      iou: inter / uni, footprint_covered: inter / inFp, outside_of_footprint: outFp / inFp, area_ratio: sm.area / fp.area, bbox_px: sm.bbox.map(round3) as RectPx, empty: sm.empty,
    };
    if (job.diag) {
      diagCanvas = document.createElement("canvas");
      diagCanvas.width = withIt.width; diagCanvas.height = withIt.height;
      const g = diagCanvas.getContext("2d")!;
      g.putImageData(withIt, 0, 0);
      const mk = g.createImageData(withIt.width, withIt.height);
      for (let i = 0; i < mk.data.length; i += 4) if (weight(i)) { mk.data[i] = 255; mk.data[i + 3] = 110; }
      const lay = document.createElement("canvas"); lay.width = mk.width; lay.height = mk.height;
      lay.getContext("2d")!.putImageData(mk, 0, 0);
      g.drawImage(lay, 0, 0);
      g.strokeStyle = "#00ffff"; g.lineWidth = 2; g.beginPath();
      ring.forEach(([x, y], i) => { const X = (x - rectB[0]) * ssM, Y = (y - rectB[1]) * ssM; i ? g.lineTo(X, Y) : g.moveTo(X, Y); });
      g.closePath(); g.stroke();
    }
  }

  // C. the saved image against a fresh render of the same rectangle
  const ssC = job.ssFresh ?? 3;
  const rectC = bboxOf(ring, 30);
  const w = rectC[2] - rectC[0], h = rectC[3] - rectC[1];
  const fresh = document.createElement("canvas");
  fresh.width = w; fresh.height = h;
  const fctx = fresh.getContext("2d", { willReadFrequently: true })!;
  drawDownsampled(fctx, topS.renderRect(rectC, ssC), ssC, 0, 0, w, h);
  const saved = document.createElement("canvas");
  saved.width = w; saved.height = h;
  const sctx = saved.getContext("2d", { willReadFrequently: true })!;
  sctx.drawImage(bmp, rectC[0] - ext.x0, rectC[1] - ext.y0, w, h, 0, 0, w, h);
  const gF = gray(fctx.getImageData(0, 0, w, h)), gS = gray(sctx.getImageData(0, 0, w, h));
  const R = 3, edge = R + 2;
  const mad = (sx: number, sy: number) => {
    let s = 0, n = 0;
    for (let y = edge; y < h - edge; y++) for (let x = edge; x < w - edge; x++) { s += Math.abs(gS[(y + sy) * w + x + sx] - gF[y * w + x]); n++; }
    return s / n;
  };
  const grid: number[][] = [];
  let best = { sx: 0, sy: 0, v: Infinity };
  for (let sy = -R; sy <= R; sy++) { grid.push([]); for (let sx = -R; sx <= R; sx++) { const v = mad(sx, sy); grid[sy + R].push(v); if (v < best.v) best = { sx, sy, v }; } }
  // parabola through the best cell and its two neighbours, per axis
  const par = (m: number, c: number, p: number) => { const d = m - 2 * c + p; return Math.abs(d) < 1e-12 ? 0 : (0.5 * (m - p)) / d; };
  const at = (sx: number, sy: number) => grid[sy + R]?.[sx + R] ?? best.v;
  const subx = best.sx > -R && best.sx < R ? par(at(best.sx - 1, best.sy), best.v, at(best.sx + 1, best.sy)) : 0;
  const suby = best.sy > -R && best.sy < R ? par(at(best.sx, best.sy - 1), best.v, at(best.sx, best.sy + 1)) : 0;
  // A crop with (almost) no structure cannot show a shift: flag it instead of trusting the number.
  let grad = 0;
  for (let y = 1; y < h - 1; y++) for (let x = 1; x < w - 1; x++) grad += Math.abs(gF[y * w + x + 1] - gF[y * w + x - 1]) + Math.abs(gF[(y + 1) * w + x] - gF[(y - 1) * w + x]);
  const flat = grad / (w * h) < 1.5;

  results.push({
    id, nume: b.nume ?? id,
    footprint: { area_px2: round3(fp.area), centre_px: [round3(fp.cx), round3(fp.cy)], area_m2: round3(fp.area / (S * S)) },
    flat: { dx: round3(sa.cx - fp.cx), dy: round3(sa.cy - fp.cy), area_ratio: round3(sa.area / fp.area) },
    model: Object.fromEntries(Object.entries(model).map(([k, v]) => [k, typeof v === "number" ? round3(v) : v])) as Result["model"],
    saved: { sx: round3(best.sx + subx), sy: round3(best.sy + suby), mad_at_0: round3(at(0, 0)), mad_best: round3(best.v), flat_crop: flat },
  });
  crops.push({ id, nume: b.nume ?? id, rect: bboxOf(ring, Math.round((job.marginM ?? 25) * S)), ring });
  if (diagCanvas) await post(`/__shot?name=${encodeURIComponent(`diag-${id}.png`)}`, await new Promise<Blob>((r) => diagCanvas!.toBlob((x) => r(x!), "image/png")));
  await new Promise((r) => setTimeout(r, 0));
}

// ---------- D. the CCTV grid and the app's georeference ----------
const cfg = await fetch("/data/cameras/config.json").then((r) => r.json());
const gridJson = await fetch("/data/cameras/grid.json").then((r) => r.json()) as { celula_m: number; coloane: number; randuri: number };
const cell = gridJson.celula_m, cols = gridJson.coloane, rows = gridJson.randuri;
const [ox, oy] = cfg.harta.origine_px as P2;
// Same maths as makeGeoref() in packages/shared/cameras/georef.ts: official metres -> map metres -> image pixels.
const th = cfg.harta.rotatie_fata_de_nord_deg * Math.PI / 180, cth = Math.cos(th), sth = Math.sin(th);
const X0 = (cfg.harta.tx - ox) / S, Y0 = (oy - cfg.harta.ty) / S;
const geo = {
  officialToMap: (e: number, n: number): P2 => [cth * e - sth * n + X0, sth * e + cth * n + Y0],
  mapToPx: (x: number, y: number): P2 => [ox + x * S, oy - y * S],
};
let georefMax = 0, georefN = 0;
for (const b of data.cladiri) for (const [e, n] of b.poligon) {
  const [x, y] = geo.mapToPx(...geo.officialToMap(e, n));
  const [x2, y2] = toPx(harta, e, n);
  georefMax = Math.max(georefMax, Math.hypot(x - x2, y - y2));
  georefN++;
}
const configSame = ["px_pe_m", "rotatie_fata_de_nord_deg", "tx", "ty"].every((k) => (cfg.harta as Record<string, number>)[k] === (harta as unknown as Record<string, number>)[k]);

// ---------- review crops ----------
const png = (c: HTMLCanvasElement) => new Promise<Blob>((r) => c.toBlob((x) => r(x!), "image/png"));
const gx = (c: number) => ox + c * cell * S; // image pixel of grid column line c
const gy = (r: number) => oy - r * cell * S; // image pixel of grid row line r (rows grow to the north = up the image)

function drawGrid(g: CanvasRenderingContext2D, rect: RectPx, zoom: number, labels: boolean) {
  const X = (x: number) => (x - rect[0]) * zoom, Y = (y: number) => (y - rect[1]) * zoom;
  g.lineWidth = 1;
  g.strokeStyle = "rgba(34,211,238,.75)";
  g.fillStyle = "rgba(255,255,255,.95)";
  g.font = "12px system-ui, sans-serif";
  const top = gy(rows), bottom = gy(0), left = gx(0), right = gx(cols);
  for (let c = 0; c <= cols; c++) {
    const x = gx(c);
    if (x < rect[0] || x > rect[2]) continue;
    g.beginPath(); g.moveTo(X(x), Y(Math.max(top, rect[1]))); g.lineTo(X(x), Y(Math.min(bottom, rect[3]))); g.stroke();
    if (labels && c < cols) { g.strokeStyle = "rgba(0,0,0,.7)"; g.lineWidth = 3; g.strokeText(`c${c}`, X(x) + 3, 14); g.lineWidth = 1; g.strokeStyle = "rgba(34,211,238,.75)"; g.fillText(`c${c}`, X(x) + 3, 14); }
  }
  for (let r = 0; r <= rows; r++) {
    const y = gy(r);
    if (y < rect[1] || y > rect[3]) continue;
    g.beginPath(); g.moveTo(X(Math.max(left, rect[0])), Y(y)); g.lineTo(X(Math.min(right, rect[2])), Y(y)); g.stroke();
    if (labels && r < rows) { g.strokeStyle = "rgba(0,0,0,.7)"; g.lineWidth = 3; g.strokeText(`r${r}`, 4, Y(y) - 4); g.lineWidth = 1; g.strokeStyle = "rgba(34,211,238,.75)"; g.fillText(`r${r}`, 4, Y(y) - 4); }
  }
}
function drawRing(g: CanvasRenderingContext2D, ring: P2[], rect: RectPx, zoom: number, color: string, width: number, dots = true) {
  g.strokeStyle = color; g.fillStyle = color; g.lineWidth = width; g.beginPath();
  ring.forEach(([x, y], i) => { const X = (x - rect[0]) * zoom, Y = (y - rect[1]) * zoom; i ? g.lineTo(X, Y) : g.moveTo(X, Y); });
  g.closePath(); g.stroke();
  if (dots) for (const [x, y] of ring) { g.beginPath(); g.arc((x - rect[0]) * zoom, (y - rect[1]) * zoom, 3, 0, Math.PI * 2); g.fill(); }
}
function caption(g: CanvasRenderingContext2D, lines: string[], y0: number) {
  g.font = "13px system-ui, sans-serif";
  const wd = Math.max(...lines.map((l) => g.measureText(l).width)) + 14;
  g.fillStyle = "rgba(10,10,20,.78)"; g.fillRect(6, y0, wd, lines.length * 17 + 8);
  g.fillStyle = "#fff";
  lines.forEach((l, i) => g.fillText(l, 13, y0 + 20 + i * 17));
}

for (const c of crops) {
  const r = results.find((q) => q.id === c.id)!;
  const rect: RectPx = [Math.max(c.rect[0], ext.x0), Math.max(c.rect[1], ext.y0), Math.min(c.rect[2], ext.x1), Math.min(c.rect[3], ext.y1)];
  const w = rect[2] - rect[0], h = rect[3] - rect[1];
  const zoom = Math.max(2, Math.round(1100 / Math.max(w, h)));
  const out = document.createElement("canvas");
  out.width = w * zoom; out.height = h * zoom;
  const g = out.getContext("2d")!;
  g.imageSmoothingEnabled = true; g.imageSmoothingQuality = "high";
  g.drawImage(bmp, rect[0] - ext.x0, rect[1] - ext.y0, w, h, 0, 0, out.width, out.height);
  drawGrid(g, rect, zoom, true);
  drawRing(g, c.ring, rect, zoom, "#ff2ea6", 2);
  // 10 m scale bar
  const bar = 10 * S * zoom;
  g.fillStyle = "#fff"; g.fillRect(out.width - bar - 16, out.height - 22, bar, 6);
  g.font = "12px system-ui, sans-serif"; g.strokeStyle = "rgba(0,0,0,.8)"; g.lineWidth = 3; g.strokeText("10 m", out.width - bar - 16, out.height - 28); g.fillText("10 m", out.width - bar - 16, out.height - 28);
  const m = r.model, f = r.flat, s = r.saved;
  caption(g, [
    `${c.id}  ${c.nume}   (x ${rect[0]}…${rect[2]}, y ${rect[1]}…${rect[3]} px, zoom ${zoom}x)`,
    `contur oficial (roz) + grila CCTV 5 m (cian) peste imaginea salvată`,
    `A conducta de randare: dx ${f.dx.toFixed(3)}  dy ${f.dy.toFixed(3)} px`,
    `B siluetă model vs contur: centru ${m.dx.toFixed(2)}, ${m.dy.toFixed(2)} px; acoperă ${(m.footprint_covered * 100).toFixed(0)}% din contur, depășește cu ${(m.outside_of_footprint * 100).toFixed(0)}% din arie`,
    `C imaginea salvată vs randare nouă: ${s.sx.toFixed(2)}, ${s.sy.toFixed(2)} px`,
  ], 22);
  await post(`/__shot?name=${encodeURIComponent(`aliniere-2d-${c.id}.png`)}`, await png(out));
}

// overview: the whole image, the grid's outline, every official footprint (thin) and the checked places
{
  const W = 1700, zoom = W / bmp.width;
  const out = document.createElement("canvas");
  out.width = W; out.height = Math.round(bmp.height * zoom);
  const g = out.getContext("2d")!;
  g.imageSmoothingQuality = "high";
  g.drawImage(bmp, 0, 0, out.width, out.height);
  const rect: RectPx = [ext.x0, ext.y0, ext.x1, ext.y1];
  for (const b of data.cladiri) drawRing(g, ringPx(b.poligon), rect, zoom, "rgba(255,46,166,.75)", 1, false);
  g.strokeStyle = "rgba(34,211,238,.95)"; g.lineWidth = 2;
  g.strokeRect((gx(0) - ext.x0) * zoom, (gy(rows) - ext.y0) * zoom, cols * cell * S * zoom, rows * cell * S * zoom);
  g.font = "bold 14px system-ui, sans-serif";
  for (const c of crops) {
    g.strokeStyle = "#ffe14d"; g.lineWidth = 2;
    g.strokeRect((c.rect[0] - ext.x0) * zoom, (c.rect[1] - ext.y0) * zoom, (c.rect[2] - c.rect[0]) * zoom, (c.rect[3] - c.rect[1]) * zoom);
    g.fillStyle = "#ffe14d"; g.strokeStyle = "rgba(0,0,0,.8)"; g.lineWidth = 3;
    g.strokeText(c.id, (c.rect[0] - ext.x0) * zoom, (c.rect[1] - ext.y0) * zoom - 4); g.fillText(c.id, (c.rect[0] - ext.x0) * zoom, (c.rect[1] - ext.y0) * zoom - 4);
  }
  caption(g, [`imaginea satelit ${bmp.width} x ${bmp.height} px (x ${ext.x0}…${ext.x1}, y ${ext.y0}…${ext.y1}); roz: contururile oficiale; cian: grila CCTV 5 m (${cols} x ${rows}); galben: decupajele`], 6);
  await post(`/__shot?name=${encodeURIComponent("aliniere-2d-privire-de-ansamblu.png")}`, await png(out));
}

await post("/__done", JSON.stringify({
  ok: true, imageSize, frame: ext, frameOk,
  grid: { cell_m: cell, cols, rows, origin_px: [ox, oy], extent_px: [gx(0), gy(rows), gx(cols), gy(0)] },
  georef: { max_diff_px: round3(georefMax), points: georefN, same_transform_as_scene: configSame },
  results,
}));
hud.textContent = "gata";

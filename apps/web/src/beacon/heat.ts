// The crowd on the map: the densities the cameras report now (simulated, /api/cameras), as a picture in map pixels,
// the crowded spots and how many people are seen. Until it loads, or without the server, the recorded evening.
import { densityScale, heatRaster, hotspots, snapshotFields, type SnapshotCamera, type SnapshotFile } from "../../../../packages/shared/cameras/heatmap.ts";
import { loadPlan, type CamerasFile, type GridFile, type Plan, type ReportFile, type SceneFile } from "../../../../packages/shared/cameras/live.ts";
import { MAP_IMAGE } from "../../../../packages/shared/geo.ts";
import { api } from "../lib/api.ts";
import type { Heat } from "./types.ts";

const REFRESH_MS = 30_000;
/** Crowded spots are listed from this density up (persons/m²). */
const SPOT_LIMIT = 2.5;

/** The evening recorded for the prototype (simulated), design/beacon-redesign/assets/heat.json. */
export const SAMPLE_HEAT: Heat = {
  scale: [
    { label: "liber", upTo: 1 },
    { label: "aerisit", upTo: 2 },
    { label: "plin", upTo: 3.5 },
    { label: "de monitorizat", upTo: 5 },
    { label: "risc de aglomerare", upTo: null },
  ],
  watch: 3.5,
  limit: SPOT_LIMIT,
  people: 81277,
  hotspots: [
    { x: 3114, y: 726, max: 6.2 }, { x: 1945, y: 558, max: 3.3 }, { x: 2389, y: 1291, max: 3.2 },
    { x: 2537, y: 1646, max: 3.2 }, { x: 1794, y: 751, max: 3.1 }, { x: 2769, y: 1540, max: 3.1 },
    { x: 3051, y: 1172, max: 3.1 }, { x: 3173, y: 1642, max: 3 }, { x: 2713, y: 927, max: 2.9 },
  ],
  image: { url: "/beacon/heat.webp", x: 0, y: 0, w: MAP_IMAGE.width, h: MAP_IMAGE.height },
};

/** Forecasts come without the camera polygons, which do not change: they are taken from the snapshot file. */
type Forecast = Omit<SnapshotFile, "camere"> & { camere: Omit<SnapshotCamera, "camp_vizual_detinut" | "camp_vizual_detinut_complet">[] };
function withPolygons(base: SnapshotFile, now: Forecast): SnapshotFile {
  const by = new Map(base.camere.map((c) => [c.camera_id, c]));
  return { ...now, camere: now.camere.flatMap((c) => { const b = by.get(c.camera_id); return b ? [{ ...c, camp_vizual_detinut: b.camp_vizual_detinut, camp_vizual_detinut_complet: b.camp_vizual_detinut_complet }] : []; }) };
}

export function drawHeat(plan: Plan, snap: SnapshotFile): Heat {
  const { coloane: cols, randuri: rows, celula_m: cell, celule } = plan.grid;
  const scale = densityScale(snap);
  const density = new Float32Array(cols * rows).fill(NaN);
  for (const c of celule) { const d = snap.densitate_celule_m2[c.id]; if (d !== undefined) density[c.r * cols + c.c] = d; }

  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const p of plan.scene.contur) for (const [x, y] of p[0]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  const fields = snapshotFields(snap, plan.toMap).map(({ poly, cam }) => ({
    poly,
    d: (x: number, y: number) => { const v = density[Math.floor(y / cell) * cols + Math.floor(x / cell)]; return Number.isNaN(v) ? cam.densitate_m2 : v; },
  }));
  const r = heatRaster(fields, [x0 - 12, y0 - 12, x1 + 12, y1 + 12], scale);
  const canvas = document.createElement("canvas");
  canvas.width = r.width;
  canvas.height = r.height;
  canvas.getContext("2d")!.putImageData(new ImageData(r.rgba as Uint8ClampedArray<ArrayBuffer>, r.width, r.height), 0, 0);
  const [left, top] = plan.toPx(r.x0, r.y1), [right, bottom] = plan.toPx(r.x1, r.y0);

  return {
    scale: SAMPLE_HEAT.scale.map((c, i) => ({ ...c, upTo: scale.classes[i] && Number.isFinite(scale.classes[i].sub) ? scale.classes[i].sub : null })),
    watch: SAMPLE_HEAT.watch,
    limit: SPOT_LIMIT,
    people: snap.camere.reduce((n, c) => n + c.persoane, 0),
    hotspots: hotspots(density, cols, rows, cell, SPOT_LIMIT).map((h) => { const [x, y] = plan.toPx(...h.at); return { x, y, max: h.max }; }),
    image: { url: canvas.toDataURL(), x: left, y: top, w: right - left, h: bottom - top },
  };
}

/** A moment without data: the scale stays, the crowd goes. */
export const emptyHeat = (h: Heat): Heat => ({ ...h, people: 0, hotspots: [], image: null });

export interface Crowd { plan: Plan; base: SnapshotFile }
let crowd: Promise<Crowd> | null = null;
/** The cameras' plan and the recorded snapshot (~3 MB), loaded once. */
export function loadCrowd(): Promise<Crowd> {
  crowd ??= Promise.all([
    api<SceneFile>("/api/cameras/scene"), api<CamerasFile>("/api/cameras/cameras"), api<GridFile>("/api/cameras/grid"),
    api<ReportFile>("/api/cameras/report"), api<SnapshotFile>("/api/cameras/snapshot"),
  ]).then(([scene, cameras, grid, report, base]) => ({ plan: loadPlan(scene, cameras, grid, report), base }));
  crowd.catch(() => { crowd = null; });
  return crowd;
}

/** Keeps the crowd up to date; returns what stops it. Any failure keeps what is on the map. */
export function loadHeat(onHeat: (h: Heat) => void) {
  let stopped = false, last = "", timer: ReturnType<typeof setInterval> | undefined;
  (async () => {
    const { plan, base } = await loadCrowd();
    const update = async () => {
      if (document.hidden && last) return;
      const snap = await api<Forecast>("/api/cameras/forecast?plus=0").then((f) => withPolygons(base, f), () => base);
      const text = JSON.stringify(snap.densitate_celule_m2);
      if (stopped || text === last) return;
      last = text;
      onHeat(drawHeat(plan, snap));
    };
    await update();
    if (!stopped) timer = setInterval(() => { update().catch(() => {}); }, REFRESH_MS);
  })().catch(() => { /* the cameras' files are optional */ });
  return () => { stopped = true; clearInterval(timer); };
}

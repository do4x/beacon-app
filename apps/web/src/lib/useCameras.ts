// The cameras (SIMULATED CCTV plan on the official map): where they are mounted, what each one sees, which camera owns each
// grid cell, the blind zones, what happens when one goes down, and the crowd density heatmap. All state and logic, no
// drawing: the phone screens draw it in beacon/ops, the app's map in components/CamerasLayer.tsx, the 3D view in
// components/Cameras3D.ts. Data: data/cameras/*.json (npm run cameras:build / :snapshot).
import { useCallback, useEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import type { MultiPoly, Pt } from "../../../../packages/shared/cameras/types.ts";
import { loadPlan, simulateOutage, type CamerasFile, type GridFile, type Outage, type Plan, type PlanCamera, type ReportFile, type SceneFile } from "../../../../packages/shared/cameras/live.ts";
import { differenceMP, unionAll } from "../../../../packages/shared/cameras/geometry.ts";
import { densityScale, heatRaster, hotspots, snapshotFields, type HeatRaster, type Hotspot, type SnapshotFile } from "../../../../packages/shared/cameras/heatmap.ts";
import type { Cameras3D, Cameras3DState } from "../components/Cameras3D.ts";
import type { Overlay3D } from "../components/Map3D.tsx";
import { api } from "./api.ts";
import { useHeatMotion } from "./heatMotion.ts";
import { useForecast } from "./useForecast.ts";

export type GridMode = "off" | "rezerva" | "proprietar" | "calitate" | "redundanta";
export type CamTab = "camere" | "zone" | "sugestii" | "date";
export type CrowdField = ReturnType<typeof snapshotFields>[number];
/** A group of cells above the alert threshold, with the camera that owns its densest cell. */
export type CrowdSpot = Hotspot & { owner: string | null; field: CrowdField | null };
export const ZONE_LABEL: Record<string, string> = {
  main_stage: "Central Stage", arena: "Nibiru Arena", scena_promenada: "Scena 01", bar_main: "bar lângă Central Stage", bar_arena: "bar lângă Arena",
  food_court: "food court", promenada: "promenadă", atractii: "atracții", poarta: "poartă", piata_intrare: "piața de la intrare", plaja: "spre plajă",
  toalete: "toalete", vip: "VIP", medical: "medical",
};
export interface Layers { cams: boolean; grid: GridMode; heat: boolean; fov: boolean; blind: boolean; obstacles: boolean; mounts: boolean; suggestions: boolean; frustums: boolean }
/** The question the map answers. Each one is a set of layers; The layers menu changes single layers on top of it. */
export type CamView = "crowd" | "coverage" | "faults";
export const VIEWS: Record<CamView, { label: string; icon: "flame" | "camera" | "alert"; title: string; layers: Partial<Layers> }> = {
  crowd: { label: "Aglomerație", icon: "flame", title: "Unde e aglomerat (date simulate)", layers: { heat: true } },
  coverage: { label: "Acoperire", icon: "camera", title: "Ce văd și ce nu văd camerele (plan simulat)", layers: { cams: true, fov: true, blind: true } },
  faults: { label: "Defecțiuni", icon: "alert", title: "Camere căzute și zone fără cameră de rezervă", layers: { cams: true, grid: "rezerva" } },
};
export const NO_LAYERS: Layers = { cams: false, grid: "off", heat: false, fov: false, blind: false, obstacles: false, mounts: false, suggestions: false, frustums: false };
export const layersOf = (v: CamView | null): Layers => ({ ...NO_LAYERS, ...(v ? VIEWS[v].layers : {}) });
/** The camera under the pointer, shared by the list and the map. Kept outside React state so that moving the mouse
 *  redraws only the map layer and the two rows involved, not the whole dashboard. */
export type Hover = { id: string; from: "map" | "list" } | null;
export function createHover() {
  let value: Hover = null;
  const subs = new Set<() => void>();
  const set = (next: Hover) => { if (next?.id !== value?.id) { value = next; subs.forEach((f) => f()); } };
  return {
    get: () => value,
    set,
    /** Clears it only if this camera is still the one hovered (leave events can come after the next enter). */
    leave: (id: string) => { if (value?.id === id) set(null); },
    subscribe: (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; },
  };
}
export type HoverStore = ReturnType<typeof createHover>;
/** Where the map should look (map metres). auto = it follows a camera selection, which the 3D layer frames by itself. */
export type Focus = { x: number; y: number; r: number; key: number; auto?: boolean };
export const MOUNT_LABEL: Record<string, string> = {
  colt_cladire: "colț de clădire", scena: "structura scenei", intrare: "poartă de acces", turn: "turn / clădire înaltă",
  gard_incinta: "gardul incintei", gard_perimetru: "gardul perimetral", totem: "totem", stalp_nou: "stâlp nou",
};
/** Map colours, one meaning each: red = needs action now, grey pattern = not covered, muted cyan = covered, white = selected. */
export const COL = { covered: "#4fb3c6", camera: "#8fdbe8", bad: "#ef4444", selected: "#ffffff", edge: "#0b0b12" };
/** Blind zones: grey lines where no camera points, grey dots behind an obstacle. `css` is the same pattern for swatches. */
export const REASON: Record<string, { label: string; pattern: string; css: CSSProperties }> = {
  neacoperit: { label: "neacoperit", pattern: "cam-hatch", css: { background: "repeating-linear-gradient(45deg,#a1a1b0 0 1.5px,#4b4b57 1.5px 4px)" } },
  in_spatele_obstacolului: { label: "în spatele unui obstacol", pattern: "cam-dots", css: { background: "radial-gradient(#c9c9d4 1px,#4b4b57 1.2px) 0 0/4px 4px" } },
};
export const NO_POLY: MultiPoly = [];
export const camColor = (i: number) => `hsl(${(i * 137.508) % 360} 80% 58%)`;
export const fmt = (n: number, d = 0) => n.toLocaleString("ro-RO", { maximumFractionDigits: d, minimumFractionDigits: d });
export const pct = (x: number) => `${fmt(x * 100, 1)}%`;
export const qualityColor = (q: number) => `hsl(${Math.round(q * 120)} 85% 50%)`; // red -> green
export const cellIndex = (plan: Plan, x: number, y: number) => {
  const s = plan.grid.celula_m, c = Math.floor(x / s), r = Math.floor(y / s);
  return c < 0 || r < 0 || c >= plan.grid.coloane || r >= plan.grid.randuri ? -1 : plan.cellAt[r * plan.grid.coloane + c];
};
/** Two image-pixel corners for MapView's `focus`. MapView pads the box by 35 % per side, so it gets a smaller one. */
export function boxPx(plan: Plan, x0: number, y0: number, x1: number, y1: number) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = (x1 - x0) / 2 / 1.7, hh = (y1 - y0) / 2 / 1.7;
  return [plan.toPx(cx - hw, cy - hh), plan.toPx(cx + hw, cy + hh)].map(([x, y]) => ({ x, y }));
}
/** Festival contour bounding box, map metres: [x0, y0, x1, y1]. */
export function festivalBounds(plan: Plan): [number, number, number, number] {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const p of plan.scene.contur) for (const [x, y] of p[0]) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
  return [a, b, c, d];
}
/** Marker position: 1.5 m along the camera's direction, so two cameras on the same mount do not hide each other. */
export const camSpot = (c: PlanCamera): Pt => [c.x + Math.sin((c.yaw * Math.PI) / 180) * 1.5, c.y + Math.cos((c.yaw * Math.PI) / 180) * 1.5];
export const spotName = (h: CrowdSpot) => (h.field ? ZONE_LABEL[h.field.cam.tip_zona] ?? h.field.cam.tip_zona : "zonă aglomerată");
/** The grid as one small image (a pixel block per cell), so 6 000 cells cost nothing to draw. */
export function gridCanvas(plan: Plan, outage: Outage, mode: GridMode, selected: string | null, camIndex: Map<string, number>) {
  const { coloane: cols, randuri: rows, celule } = plan.grid;
  const k = 8;
  const canvas = document.createElement("canvas");
  canvas.width = cols * k;
  canvas.height = rows * k;
  const g = canvas.getContext("2d")!;
  celule.forEach((cell, i) => {
    const owner = outage.owners[i];
    let color: string;
    if (mode === "rezerva") {
      // Only the weak spots: ground that a single failure would leave unseen.
      if (outage.count[i] !== 1) return;
      color = "#f59e0b";
    } else if (!owner) color = cell.proprietar ? "rgba(239,68,68,0.8)" : "rgba(148,148,163,0.45)"; // lost just now vs. never covered
    else if (mode === "calitate") color = qualityColor(cell.camere.find((c) => c.camera_id === owner)?.calitate ?? 0);
    else if (mode === "redundanta") color = outage.count[i] >= 3 ? "#16a34a" : outage.count[i] === 2 ? "#84cc16" : "#f59e0b";
    else color = camColor(camIndex.get(owner) ?? 0);
    g.globalAlpha = 1;
    if (mode === "proprietar" && selected && owner) {
      // The selected camera's own cells in white, the ones it only backs up in pale white, the rest faded.
      if (owner === selected) color = COL.selected;
      else if (cell.camere.some((c) => c.camera_id === selected)) { color = COL.selected; g.globalAlpha = 0.55; }
      else g.globalAlpha = 0.4;
    }
    g.fillStyle = color;
    g.fillRect(cell.c * k, (rows - 1 - cell.r) * k, k - 1, k - 1);
  });
  return canvas;
}
export const gridOpacity = (mode: GridMode) => (mode === "rezerva" ? 0.4 : 0.75);
/** Everyone the working cameras see, and the area they see them on. */
export function crowdTotals({ crowd, down }: CamerasCtl) {
  const live = (crowd ?? []).filter((f) => !down.has(f.cam.camera_aplicatie));
  return { people: live.reduce((n, f) => n + f.cam.persoane, 0), area: live.reduce((n, f) => n + f.cam.suprafata_detinuta_m2, 0), peak: live.reduce((m, f) => Math.max(m, f.cam.densitate_max_m2), 0) };
}
/** Who takes over this camera's ground if it fails: share of its cells per backup camera, and what nobody else sees. */
export function backupsOf(plan: Plan, id: string, down: Set<string>) {
  const by = new Map<string, number>();
  let own = 0, none = 0;
  for (const cell of plan.grid.celule) {
    if (cell.proprietar !== id) continue;
    own++;
    const next = cell.rezerve.find((r) => !down.has(r));
    if (next) by.set(next, (by.get(next) ?? 0) + 1); else none++;
  }
  return { list: [...by].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([cam, n]) => ({ cam, share: n / own })), none: own ? none / own : 0 };
}
export type CamerasCtl = ReturnType<typeof useCameras>;
/** `heatFirst`: start with the crowd view; otherwise with the coverage view. `keepHeat`: the phone screens, where the heat is there
    whatever the view and moves from one moment to the next (`motion`). */
export function useCameras(enabled: boolean, heatFirst = true, keepHeat = false) {
  const [plan, setPlan] = useState<Plan | null>(null);
  const [err, setErr] = useState<string | null>(null);
  const [down, setDown] = useState<Set<string>>(() => new Set());
  const [selected, setSelected] = useState<string | null>(null);
  const [cell, setCell] = useState<number | null>(null);
  const [tab, setTab] = useState<CamTab>("camere");
  const [layers, setLayers] = useState<Layers>(() => layersOf(heatFirst ? "crowd" : "coverage"));
  const [view, setViewState] = useState<CamView | null>(heatFirst ? "crowd" : "coverage");
  const setView = useCallback((v: CamView | null) => { setViewState(v); setLayers(layersOf(v)); }, []);
  // Failures are only simulated. The switches exist only in this mode; leaving it brings every camera back.
  const [sim, setSimState] = useState(false);
  const setSim = useCallback((on: boolean) => { setSimState(on); if (!on) setDown(new Set()); }, []);
  const [hover] = useState(createHover);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [query, setQuery] = useState("");
  const [file, setFile] = useState<SnapshotFile | null>(null);
  // Now, +10 / +20 / +30 min or another night, from the prediction server; without it, the snapshot file.
  const forecast = useForecast(enabled, file);
  // The phone screens (keepHeat) leave the map empty when the chosen moment has no forecast.
  const snap = forecast.snap ?? (keepHeat && forecast.missing ? null : file);
  const motion = useHeatMotion(keepHeat, plan, file, forecast, down);
  const loading = useRef(false);

  // The plan files are large (~3 MB): load them the first time the camera layer is switched on.
  useEffect(() => {
    if (!enabled || loading.current) return;
    loading.current = true;
    Promise.all([api<SceneFile>("/api/cameras/scene"), api<CamerasFile>("/api/cameras/cameras"), api<GridFile>("/api/cameras/grid"), api<ReportFile>("/api/cameras/report")])
      .then(([s, c, g, r]) => setPlan(loadPlan(s, c, g, r)))
      .catch((e) => { setErr(String(e.message)); loading.current = false; });
    // The crowd snapshot is optional: without it everything works, only the heatmap is off.
    api<SnapshotFile>("/api/cameras/snapshot").then(setFile).catch(() => setFile(null));
  }, [enabled]);

  const outage = useMemo(() => (plan ? simulateOutage(plan, down) : null), [plan, down]);
  // Everything the working cameras see, as one shape. The full union (~0.2 s) is made once; an outage only subtracts from it.
  const allCovered = useMemo(() => (plan && layers.fov ? unionAll(plan.cameras.map((c) => c.vizibil)) : null), [plan, layers.fov]);
  const covered = useMemo<MultiPoly>(() => (allCovered && outage ? differenceMP(allCovered, outage.lost) : NO_POLY), [allCovered, outage]);
  const camIndex = useMemo(() => new Map((plan?.cameras ?? []).map((c, i) => [c.id, i])), [plan]);
  // Owned fields of the snapshot in map metres; the heatmap leaves out the cameras that are down (no data there).
  const crowd = useMemo(() => (plan && snap ? snapshotFields(snap, plan.toMap) : null), [plan, snap]);
  const crowdBy = useMemo(() => new Map((crowd ?? []).map((f) => [f.cam.camera_aplicatie, f])), [crowd]);
  const scale = useMemo(() => densityScale(snap), [snap]);
  // Local density: one value per 5 m cell (by r·cols + c), NaN where there is no data. Cells of the cameras that are
  // down lose their data (no count there), which is what the heatmap and the hotspots show.
  const cellDens = useMemo(() => {
    if (!plan || !snap) return null;
    const a = new Float32Array(plan.grid.coloane * plan.grid.randuri).fill(NaN);
    for (const c of plan.grid.celule) { const d = snap.densitate_celule_m2[c.id]; if (d !== undefined) a[c.r * plan.grid.coloane + c.c] = d; }
    return a;
  }, [plan, snap]);
  const liveDens = useMemo(() => {
    if (!plan || !cellDens || !down.size) return cellDens;
    const a = Float32Array.from(cellDens);
    for (const c of plan.grid.celule) if (c.proprietar && down.has(c.proprietar)) a[c.r * plan.grid.coloane + c.c] = NaN;
    return a;
  }, [plan, cellDens, down]);
  const hot = useMemo<CrowdSpot[]>(() => {
    if (!plan || !liveDens) return [];
    return hotspots(liveDens, plan.grid.coloane, plan.grid.randuri, plan.grid.celula_m, scale.alert).map((h) => {
      const owner = plan.grid.celule[plan.cellAt[h.maxCell]]?.proprietar ?? null;
      return { ...h, owner, field: owner ? crowdBy.get(owner) ?? null : null };
    });
  }, [plan, liveDens, scale, crowdBy]);
  // Markers worth showing even when the others are hidden: the cameras on the crowded spots and the failed ones.
  const key = useMemo(() => new Set([...down, ...(layers.heat ? hot.flatMap((h) => h.owner ?? []) : [])]), [down, hot, layers.heat]);
  const grid = useMemo(() => (plan && outage && layers.grid !== "off" ? gridCanvas(plan, outage, layers.grid, selected, camIndex) : null), [plan, outage, layers.grid, selected, camIndex]);
  const heat = useMemo(() => {
    if (!plan || !crowd || !cellDens || !layers.heat || keepHeat) return null;
    const [a, b, c, d] = festivalBounds(plan);
    const { coloane: cols, celula_m: cm } = plan.grid;
    return heatRaster(crowd.filter((f) => !down.has(f.cam.camera_aplicatie)).map((f) => ({
      poly: f.poly,
      d: (x: number, y: number) => { const v = cellDens[Math.floor(y / cm) * cols + Math.floor(x / cm)]; return Number.isNaN(v) ? f.cam.densitate_m2 : v; },
    })), [a - 12, b - 12, c + 12, d + 12], scale);
  }, [plan, crowd, cellDens, layers.heat, keepHeat, down, scale]);

  const goTo = useCallback((x: number, y: number, r = 45, auto = false) => setFocus({ x, y, r, key: Date.now(), auto }), []);
  const select = useCallback((id: string | null) => {
    setSelected(id);
    if (id) setTab("camere");
  }, []);
  const toggle = useCallback((id: string) => setDown((prev) => { const n = new Set(prev); if (n.has(id)) n.delete(id); else n.add(id); return n; }), []);

  // Selecting a camera frames its field on the 2D map (the 3D layer flies there itself).
  useEffect(() => {
    const c = selected && plan?.byId.get(selected);
    if (c) goTo((c.bbox[0] + c.bbox[2]) / 2, (c.bbox[1] + c.bbox[3]) / 2, 40, true);
  }, [selected, plan, goTo]);
  useEffect(() => { if (selected) document.getElementById(`cam-${selected}`)?.scrollIntoView({ block: "nearest" }); }, [selected]);

  // ---------- 3D layer ----------
  const api3d = useRef<Cameras3D | null>(null);
  const state3d = useRef<Cameras3DState | null>(null);
  const selectRef = useRef(select);
  selectRef.current = select;
  const overlay = useCallback((ctx: Overlay3D) => {
    if (!plan) return;
    let off = false, layer: Cameras3D | null = null;
    void import("../components/Cameras3D.ts").then(({ buildCameras3D }) => { // with three.js: only when the 3D view opens
      if (off) return;
      layer = buildCameras3D(ctx, plan, (id) => selectRef.current(id), (id) => hover.set(id ? { id, from: "map" } : null));
      api3d.current = layer;
      if (state3d.current) layer.update(state3d.current);
    });
    return () => { off = true; layer?.dispose(); if (api3d.current === layer) api3d.current = null; };
  }, [plan, hover]);
  // Hover goes straight to the 3D scene, without a React render.
  useEffect(() => hover.subscribe(() => {
    if (!state3d.current) return;
    state3d.current = { ...state3d.current, hover: hover.get()?.id ?? null };
    api3d.current?.update(state3d.current);
  }), [hover]);
  useEffect(() => {
    if (!outage) return;
    state3d.current = { down, selected, hover: hover.get()?.id ?? null, key, lost: outage.lost, covered, heat: layers.heat ? motion ?? heat : null, grid: grid && { canvas: grid, opacity: gridOpacity(layers.grid) }, show: { cams: layers.cams, fov: layers.fov, frustums: layers.frustums, blind: layers.blind, buildings: false } }; // the 3D view brings the real models
    api3d.current?.update(state3d.current);
  }, [down, selected, outage, covered, layers, heat, motion, grid, key, hover]);
  useEffect(() => { if (focus && !focus.auto) api3d.current?.focus(focus.x, focus.y, focus.r); }, [focus]);

  /** Image-pixel corners for MapView's `focus`, or null when nothing asked to move the map. */
  const focusPts = plan && focus ? boxPx(plan, focus.x - focus.r, focus.y - focus.r, focus.x + focus.r, focus.y + focus.r) : null;
  /** Map tap in image pixels -> the grid cell under it (only when the grid layer is shown). Returns true if handled. */
  const cellClick = useCallback((p: { x: number; y: number }) => {
    if (!plan || layers.grid === "off" || layers.grid === "rezerva") return false;
    const [x, y] = plan.pxToMap(p.x, p.y);
    const i = cellIndex(plan, x, y);
    setCell(i >= 0 ? i : null);
    return i >= 0;
  }, [plan, layers.grid]);

  return {
    plan, err, snap, outage, covered, camIndex, crowd, crowdBy, scale, hot, density: liveDens, heat, motion, down, setDown, selected, select, toggle, cell, setCell,
    forecast, layers, setLayers, view, setView, sim, setSim, hover, key, grid, focus, focusPts, goTo, query, setQuery, tab, setTab, overlay, cellClick,
  };
}

/** The heatmap's RGBA buffer as a canvas (row 0 = north). */
export function rasterCanvas(r: HeatRaster) {
  const c = document.createElement("canvas");
  c.width = r.width;
  c.height = r.height;
  c.getContext("2d")!.putImageData(new ImageData(r.rgba, r.width, r.height), 0, 0);
  return c;
}

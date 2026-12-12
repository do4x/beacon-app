// SIMULATED CCTV plan on the official map, as a layer of the staff dashboard (/ and the app's /embed/ops):
// where the cameras are mounted, what each one sees, which camera owns each grid cell, the blind zones, what happens
// when a camera goes down, and the crowd density heatmap. Data: data/cameras/*.json (npm run cameras:build / :snapshot).
//   useCameras()          all state + logic (loads the plan only once enabled)
//   <CamerasLayers2D/>    react-leaflet layers, rendered inside the ops MapView
//   <CamerasViews/>       the three views: aglomerație (where is it crowded), acoperire (what is not seen), defecțiuni (failures)
//   <CamerasTime/>        time control of the heatmap; <LayersMenu/> the layers button; <CamerasLegend/>; <CamerasPanel/> KPIs + tabs (camere, zone, sugestii, date)
//   cams.overlay          Map3D overlay for the 3D view (official buildings + cameras + frustums + heatmap)
import { memo, useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from "react";
import L from "leaflet";
import { CircleMarker, ImageOverlay, Marker, Pane, Polygon, Polyline, Rectangle, Tooltip, useMap, useMapEvents } from "react-leaflet";
import type { MultiPoly, Pt } from "../../../../packages/shared/cameras/types.ts";
import { loadPlan, simulateOutage, type CamerasFile, type GridFile, type Outage, type Plan, type PlanCamera, type ReportFile, type SceneFile } from "../../../../packages/shared/cameras/live.ts";
import { differenceMP, unionAll } from "../../../../packages/shared/cameras/geometry.ts";
import { api } from "../lib/api.ts";
import { Icon, type IconName } from "./Icon.tsx";
import { Button, Chip, IconButton, Fig, KindBadge, Pills, Search, Switch, Tag, type Kind } from "./ui.tsx";
import { ForecastBar, snapSource, useForecast } from "./ForecastBar.tsx";
import { IMAGE_BOUNDS, SATELLITE_BOUNDS, useMapStyle } from "../lib/map.ts";
import type { Overlay3D } from "./Map3D.tsx";
import { buildCameras3D, rasterCanvas, type Cameras3D, type Cameras3DState } from "./Cameras3D.ts";
import { densityClass, densityScale, heatRaster, hotspots, snapshotFields, type DensityScale, type HeatRaster, type Hotspot, type SnapshotCamera, type SnapshotFile } from "../../../../packages/shared/cameras/heatmap.ts";

type GridMode = "off" | "rezerva" | "proprietar" | "calitate" | "redundanta";
export type CamTab = "camere" | "zone" | "sugestii" | "date";
type CrowdField = ReturnType<typeof snapshotFields>[number];
/** A group of cells above the alert threshold, with the camera that owns its densest cell. */
type CrowdSpot = Hotspot & { owner: string | null; field: CrowdField | null };
const ZONE_LABEL: Record<string, string> = {
  main_stage: "Central Stage", arena: "Nibiru Arena", scena_promenada: "Scena 01", bar_main: "bar lângă Central Stage", bar_arena: "bar lângă Arena",
  food_court: "food court", promenada: "promenadă", atractii: "atracții", poarta: "poartă", piata_intrare: "piața de la intrare", plaja: "spre plajă",
  toalete: "toalete", vip: "VIP", medical: "medical",
};
interface Layers { cams: boolean; grid: GridMode; heat: boolean; fov: boolean; blind: boolean; obstacles: boolean; mounts: boolean; suggestions: boolean; frustums: boolean }
/** The question the map answers. Each one is a set of layers; The layers menu changes single layers on top of it. */
export type CamView = "crowd" | "coverage" | "faults";
const VIEWS: Record<CamView, { label: string; icon: "flame" | "camera" | "alert"; title: string; layers: Partial<Layers> }> = {
  crowd: { label: "Aglomerație", icon: "flame", title: "Unde e aglomerat (date simulate)", layers: { heat: true } },
  coverage: { label: "Acoperire", icon: "camera", title: "Ce văd și ce nu văd camerele (plan simulat)", layers: { cams: true, fov: true, blind: true } },
  faults: { label: "Defecțiuni", icon: "alert", title: "Camere căzute și zone fără cameră de rezervă", layers: { cams: true, grid: "rezerva" } },
};
const NO_LAYERS: Layers = { cams: false, grid: "off", heat: false, fov: false, blind: false, obstacles: false, mounts: false, suggestions: false, frustums: false };
const layersOf = (v: CamView | null): Layers => ({ ...NO_LAYERS, ...(v ? VIEWS[v].layers : {}) });

/** The camera under the pointer, shared by the list and the map. Kept outside React state so that moving the mouse
 *  redraws only the map layer and the two rows involved, not the whole dashboard. */
type Hover = { id: string; from: "map" | "list" } | null;
function createHover() {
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
type HoverStore = ReturnType<typeof createHover>;

/** Where the map should look (map metres). auto = it follows a camera selection, which the 3D layer frames by itself. */
type Focus = { x: number; y: number; r: number; key: number; auto?: boolean };

const MOUNT_LABEL: Record<string, string> = {
  colt_cladire: "colț de clădire", scena: "structura scenei", intrare: "poartă de acces", turn: "turn / clădire înaltă",
  gard_incinta: "gardul incintei", gard_perimetru: "gardul perimetral", totem: "totem", stalp_nou: "stâlp nou",
};
/** Map colours, one meaning each: red = needs action now, grey pattern = not covered, muted cyan = covered, white = selected. */
const COL = { covered: "#4fb3c6", camera: "#8fdbe8", bad: "#ef4444", selected: "#ffffff", edge: "#0b0b12" };
/** Blind zones: grey lines where no camera points, grey dots behind an obstacle. `css` is the same pattern for swatches. */
const REASON: Record<string, { label: string; pattern: string; css: React.CSSProperties }> = {
  neacoperit: { label: "neacoperit", pattern: "cam-hatch", css: { background: "repeating-linear-gradient(45deg,#a1a1b0 0 1.5px,#4b4b57 1.5px 4px)" } },
  in_spatele_obstacolului: { label: "în spatele unui obstacol", pattern: "cam-dots", css: { background: "radial-gradient(#c9c9d4 1px,#4b4b57 1.2px) 0 0/4px 4px" } },
};
const NO_POLY: MultiPoly = [];
const camColor = (i: number) => `hsl(${(i * 137.508) % 360} 80% 58%)`;
const fmt = (n: number, d = 0) => n.toLocaleString("ro-RO", { maximumFractionDigits: d, minimumFractionDigits: d });
const pct = (x: number) => `${fmt(x * 100, 1)}%`;
const qualityColor = (q: number) => `hsl(${Math.round(q * 120)} 85% 50%)`; // red -> green

// ---------------------------------------------------------------- state + logic
export type CamerasCtl = ReturnType<typeof useCameras>;

/** `heatFirst`: start with the crowd view; otherwise with the coverage view. */
export function useCameras(enabled: boolean, heatFirst = true) {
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
  const snap = forecast.snap ?? file;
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
    if (!plan || !crowd || !cellDens || !layers.heat) return null;
    const [a, b, c, d] = festivalBounds(plan);
    const { coloane: cols, celula_m: cm } = plan.grid;
    return heatRaster(crowd.filter((f) => !down.has(f.cam.camera_aplicatie)).map((f) => ({
      poly: f.poly,
      d: (x: number, y: number) => { const v = cellDens[Math.floor(y / cm) * cols + Math.floor(x / cm)]; return Number.isNaN(v) ? f.cam.densitate_m2 : v; },
    })), [a - 12, b - 12, c + 12, d + 12], scale);
  }, [plan, crowd, cellDens, layers.heat, down, scale]);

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
    const layer = buildCameras3D(ctx, plan, (id) => selectRef.current(id), (id) => hover.set(id ? { id, from: "map" } : null));
    api3d.current = layer;
    if (state3d.current) layer.update(state3d.current);
    return () => { layer.dispose(); api3d.current = null; };
  }, [plan, hover]);
  // Hover goes straight to the 3D scene, without a React render.
  useEffect(() => hover.subscribe(() => {
    if (!state3d.current) return;
    state3d.current = { ...state3d.current, hover: hover.get()?.id ?? null };
    api3d.current?.update(state3d.current);
  }), [hover]);
  useEffect(() => {
    if (!outage) return;
    state3d.current = { down, selected, hover: hover.get()?.id ?? null, key, lost: outage.lost, covered, heat, grid: grid && { canvas: grid, opacity: gridOpacity(layers.grid) }, show: { cams: layers.cams, fov: layers.fov, frustums: layers.frustums, blind: layers.blind, buildings: false } }; // the 3D view brings the real models
    api3d.current?.update(state3d.current);
  }, [down, selected, outage, covered, layers, heat, grid, key, hover]);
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
    plan, err, snap, outage, covered, camIndex, crowd, crowdBy, scale, hot, heat, down, setDown, selected, select, toggle, cell, setCell,
    forecast, layers, setLayers, view, setView, sim, setSim, hover, key, grid, focus, focusPts, goTo, query, setQuery, tab, setTab, overlay, cellClick,
  };
}

// ---------------------------------------------------------------- pieces for the dashboard
export function CamerasLayers2D({ cams }: { cams: CamerasCtl }) {
  if (!cams.plan || !cams.outage) return null;
  return (
      <Layers2D plan={cams.plan} outage={cams.outage} covered={cams.covered} down={cams.down} selected={cams.selected} layers={cams.layers} cell={cams.cell}
        onSelect={cams.select} hoverStore={cams.hover} keyCams={cams.key} grid={cams.grid} heat={cams.heat} crowd={cams.crowd} hot={cams.hot} />
  );
}

/** The three views as one switch. Pressing the active one turns the camera layer off (`onChange(null)`). */
export function CamerasViews({ view, onChange }: { view: CamView | null; onChange: (v: CamView | null) => void }) {
  return (
    <div role="group" aria-label="Ce arată harta" className="flex items-center gap-0.5">
      {(Object.keys(VIEWS) as CamView[]).map((v) => <Chip key={v} on={view === v} onClick={() => onChange(view === v ? null : v)} icon={VIEWS[v].icon} title={VIEWS[v].title}><span className={view === v ? "" : "max-sm:sr-only"}>{VIEWS[v].label}</span></Chip>)}
    </div>
  );
}

/** Time control of the heatmap, in its own bar. On a phone it would cover half the map: there it opens from a chip with the time. */
export function CamerasTime({ cams }: { cams: CamerasCtl }) {
  const [open, setOpen] = useState(false);
  if (!cams.plan) return <p className="glass pointer-events-auto rounded-full px-3.5 py-2 text-[13px] text-fg3">{cams.err ? `Planul de camere nu s-a încărcat: ${cams.err}` : "Se încarcă planul de camere…"}</p>;
  if (!cams.snap || !cams.layers.heat) return null;
  return (
    <div className="glass pointer-events-auto rounded-[20px] p-1">
      <span className="sm:hidden"><Chip on={open} onClick={() => setOpen(!open)} icon="clock" title="Alege ora hărții">{cams.snap.ts.slice(11, 16)}</Chip></span>
      <div className={open ? "max-sm:mt-1" : "max-sm:hidden"}><ForecastBar f={cams.forecast} /></div>
    </div>
  );
}

export interface LayerSwitch { label: string; sub?: string; icon: IconName; kind: Kind; on: boolean; onToggle: () => void }
/** The layers button: the page's own switches on top, then (while the camera plan is on the map) its separate layers. */
export function LayersMenu({ cams, mode, own, camsOn }: { cams: CamerasCtl; mode: "2d" | "3d"; own: LayerSwitch[]; camsOn: boolean }) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (!open) return;
    const away = (e: PointerEvent) => { if (!root.current?.contains(e.target as Node)) setOpen(false); };
    const esc = (e: KeyboardEvent) => { if (e.key === "Escape") setOpen(false); };
    // Capture: Leaflet stops the map's own pointer events.
    window.addEventListener("pointerdown", away, true);
    window.addEventListener("keydown", esc);
    return () => { window.removeEventListener("pointerdown", away, true); window.removeEventListener("keydown", esc); };
  }, [open]);
  const { layers, setLayers } = cams;
  const single: [Exclude<keyof Layers, "grid">, string][] = [["cams", "Toate camerele"], ["fov", "Teren acoperit"], ["blind", "Zone oarbe"],
    ...(mode === "2d" ? [["suggestions", "Sugestii de camere"], ["obstacles", "Obstacole"], ["mounts", "Puncte de montare"]] as [Exclude<keyof Layers, "grid">, string][] : [["frustums", "Câmpul fiecărei camere"]] as [Exclude<keyof Layers, "grid">, string][])];
  return (
    <div ref={root} className="pointer-events-auto relative">
      <IconButton name="layers" label="Straturi" aria-expanded={open} onClick={() => setOpen(!open)} className={open ? "!bg-ink !text-on-ink" : "glass"} />
      {open && (
        <div role="group" aria-label="Straturi" className="glass rise absolute right-0 top-12 max-h-[min(26rem,60vh)] w-72 overflow-y-auto rounded-card p-4">
          <div className="space-y-3">
            {own.map((x) => (
              <div key={x.label} className="flex items-center gap-3">
                <KindBadge kind={x.kind} icon={x.icon} size={34} />
                <span className="min-w-0 flex-1"><span className="block text-[14px] font-semibold">{x.label}</span>{x.sub && <span className="t-foot text-fg3">{x.sub}</span>}</span>
                <Switch checked={x.on} onChange={x.onToggle} label={x.label} />
              </div>
            ))}
          </div>
          {camsOn && cams.plan && (
            <div className={`space-y-2.5 text-[13.5px] font-medium ${own.length ? "mt-4 border-t border-line pt-4" : ""}`}>
              <p className="t-foot text-fg3">Planul de camere (simulat)</p>
              {single.map(([k, label]) => (
                <div key={k} className="flex items-center justify-between gap-3">{label}<Switch checked={layers[k]} onChange={() => setLayers((l) => ({ ...l, [k]: !l[k] }))} label={label} /></div>
              ))}
              <label className="flex items-center justify-between gap-3">
                Grid
                <select value={layers.grid} onChange={(e) => setLayers((l) => ({ ...l, grid: e.target.value as GridMode }))} className="h-8 rounded-full bg-sunk px-3 text-[13px]">
                  <option value="off">ascuns</option>
                  <option value="rezerva">fără rezervă</option>
                  <option value="proprietar">proprietar</option>
                  <option value="calitate">calitate</option>
                  <option value="redundanta">nr. camere</option>
                </select>
              </label>
            </div>
          )}
        </div>
      )}
    </div>
  );
}

/** Everyone the working cameras see, and the area they see them on. */
function crowdTotals({ crowd, down }: CamerasCtl) {
  const live = (crowd ?? []).filter((f) => !down.has(f.cam.camera_aplicatie));
  return { people: live.reduce((n, f) => n + f.cam.persoane, 0), area: live.reduce((n, f) => n + f.cam.suprafata_detinuta_m2, 0), peak: live.reduce((m, f) => Math.max(m, f.cam.densitate_max_m2), 0) };
}

export function CamerasLegend({ cams, mode }: { cams: CamerasCtl; mode: "2d" | "3d" }) {
  if (!cams.outage) return null;
  return <Legend layers={cams.layers} mode={mode} lost={cams.outage.lostArea > 0} anyDown={cams.down.size > 0} selected={cams.selected != null} sim={cams.sim} snap={cams.snap} scale={cams.scale} totals={crowdTotals(cams)} peakAt={cams.hot[0] ? spotName(cams.hot[0]) : null} />;
}

/** KPIs of the current view, the simulation box and the tabs (cameras, blind zones, suggestions, data). Fills its parent (flex column). */
export function CamerasPanel({ cams, mode }: { cams: CamerasCtl; mode: "2d" | "3d" }) {
  const { plan, outage, down, selected, select, toggle, tab, setTab, crowdBy, scale, cell, setCell, goTo, sim } = cams;
  // A new view or tab starts from the top of its list.
  const scroller = useRef<HTMLDivElement>(null);
  useEffect(() => { scroller.current?.scrollTo(0, 0); }, [cams.view, tab, sim]);
  if (cams.err) return <p className="p-4 text-critical-text">Nu pot încărca planul de camere: {cams.err}. Rulează <code>npm run cameras:build</code>.</p>;
  if (!plan || !outage) return <p className="p-4 text-center text-fg3">Se încarcă planul de camere…</p>;
  const sel = selected ? plan.byId.get(selected) ?? null : null;
  /** Closes the camera card and gives the keyboard focus back to its row. */
  const close = () => { if (selected) focusRow(document.getElementById(`cam-${selected}`)); select(null); };
  return (
    <div className="flex min-h-0 flex-1 flex-col" onKeyDown={(e) => { if (e.key === "Escape" && selected && !(e.target instanceof HTMLInputElement)) { e.stopPropagation(); close(); } }}>
      <ViewKpis cams={cams} plan={plan} outage={outage} />
      {(sim || cams.view === "faults") && <SimulationBox cams={cams} plan={plan} outage={outage} />}

      <div className="px-4 pb-1">
        <Pills label="Ce arată panoul" value={tab} onChange={(id) => { setTab(id); cams.setLayers((l) => ({ ...l, suggestions: id === "sugestii" })); }}
          options={[{ value: "camere", label: "Camere" }, { value: "zone", label: "Zone oarbe" }, { value: "sugestii", label: "Sugestii" }, { value: "date", label: "Date" }]} />
      </div>

      <div ref={scroller} className="min-h-0 flex-1 overflow-y-auto px-4 pb-4 pt-2 text-sm">
        {cell != null && mode === "2d" && <CellCard plan={plan} index={cell} outage={outage} down={down} onSelect={select} onClose={() => setCell(null)} />}

        {tab === "camere" && <CameraList cams={cams} plan={plan} />}

        {tab === "zone" && (
          <>
            <p className="mb-3 px-1 text-[13px] leading-snug text-fg3">
              Zonă oarbă = teren liber din festival pe care nu-l vede nicio cameră: <b className="text-fg">{fmt(plan.report.suprafata_neacoperita_m2 / 10000, 2)} ha neacoperit</b> (nicio cameră îndreptată acolo) și <b className="text-fg">{fmt(plan.report.suprafata_in_spatele_obstacolelor_m2 / 10000, 2)} ha în spatele obstacolelor</b>. Sunt listate cele de peste 10 m².
            </p>
            <ul className="card overflow-hidden">
              {plan.zones.map((z) => (
                <li key={z.id} className="border-t border-line first:border-t-0">
                  <button onClick={() => goTo(z.centru[0], z.centru[1], Math.max(25, Math.sqrt(z.arie)))} className="flex w-full items-center gap-2.5 px-4 py-2.5 text-left hover:bg-soft">
                    <span className="h-2.5 w-2.5 shrink-0 rounded-sm" style={(REASON[z.motiv] ?? REASON.neacoperit).css} />
                    <span className="w-12 shrink-0 tabular-nums text-xs text-fg3">{z.id}</span>
                    <span className="min-w-0 flex-1 truncate text-xs">{REASON[z.motiv]?.label ?? z.motiv}{z.obstacol ? ` (${z.obstacol})` : ""}</span>
                    <span className="shrink-0 text-xs font-semibold">{fmt(z.arie)} m²</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        {tab === "sugestii" && (
          <>
            <p className="mb-3 px-1 text-[13px] leading-snug text-fg3">Unde ar aduce cel mai mult o cameră în plus. „Stâlp nou” = loc unde nu există azi nicio structură pe hartă și ar trebui montat un stâlp.</p>
            <ul className="card overflow-hidden">
              {plan.suggestions.map((g, i) => (
                <li key={i} className="border-t border-line first:border-t-0">
                  <button onClick={() => goTo(g.x, g.y, 45)} className="flex w-full items-center gap-3 px-4 py-2.5 text-left hover:bg-soft">
                    <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-[#a4f590] text-xs font-bold text-[#0b0b12]">{i + 1}</span>
                    <span className="min-w-0 flex-1">
                      <span className="block truncate text-xs font-semibold">{g.json.stalp_nou ? `Stâlp nou de ${g.json.inaltime_m} m` : `${MOUNT_LABEL[g.json.tip_montaj] ?? g.json.tip_montaj}: ${g.json.loc}`}</span>
                      <span className="block t-foot tabular-nums text-fg3">{g.json.lat.toFixed(6)}, {g.json.lon.toFixed(6)} · yaw {g.json.yaw_deg}°</span>
                    </span>
                    <span className="shrink-0 text-xs font-semibold text-ok-text">+{fmt(g.castig)} m²</span>
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}

        {tab === "date" && <DataTab plan={plan} />}
      </div>
      {sel && tab === "camere" && <CameraDetail key={sel.id} c={sel} plan={plan} outage={outage} down={down} sim={sim} onToggle={() => toggle(sel.id)} onSelect={select} onClose={close} crowd={crowdBy.get(sel.id)?.cam ?? null} scale={scale} />}
    </div>
  );
}

// ---------- helpers ----------

const cellIndex = (plan: Plan, x: number, y: number) => {
  const s = plan.grid.celula_m, c = Math.floor(x / s), r = Math.floor(y / s);
  return c < 0 || r < 0 || c >= plan.grid.coloane || r >= plan.grid.randuri ? -1 : plan.cellAt[r * plan.grid.coloane + c];
};

/** Two image-pixel corners for MapView's `focus`. MapView pads the box by 35 % per side, so it gets a smaller one. */
function boxPx(plan: Plan, x0: number, y0: number, x1: number, y1: number) {
  const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2, hw = (x1 - x0) / 2 / 1.7, hh = (y1 - y0) / 2 / 1.7;
  return [plan.toPx(cx - hw, cy - hh), plan.toPx(cx + hw, cy + hh)].map(([x, y]) => ({ x, y }));
}
/** Festival contour bounding box, map metres: [x0, y0, x1, y1]. */
function festivalBounds(plan: Plan): [number, number, number, number] {
  let a = Infinity, b = Infinity, c = -Infinity, d = -Infinity;
  for (const p of plan.scene.contur) for (const [x, y] of p[0]) { a = Math.min(a, x); b = Math.min(b, y); c = Math.max(c, x); d = Math.max(d, y); }
  return [a, b, c, d];
}
function festivalBox(plan: Plan) {
  return boxPx(plan, ...festivalBounds(plan));
}


function Kpi({ label, value, delta, bad }: { label: string; value: string; delta: string; bad: boolean }) {
  return (
    <div className={`card px-4 py-3 ${bad ? "k-crit card-signal" : ""}`}>
      <p className={`t-metric ${bad ? "text-critical-text" : ""}`}>{value}</p>
      <p className="t-foot text-fg3">{label}</p>
      <p className={`t-foot truncate ${bad ? "text-critical-text" : "text-fg3"}`} title={delta}>{delta}</p>
    </div>
  );
}

function Legend({ layers, mode, lost, anyDown, selected, sim, snap, scale, totals, peakAt }: { layers: Layers; mode: "2d" | "3d"; lost: boolean; anyDown: boolean; selected: boolean; sim: boolean; snap: SnapshotFile | null; scale: DensityScale; totals: ReturnType<typeof crowdTotals>; peakAt: string | null }) {
  const [open, setOpen] = useState(true);
  const Sw = ({ c, css, children }: { c?: string; css?: React.CSSProperties; children: React.ReactNode }) => <span className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-2.5 shrink-0 rounded-sm" style={css ?? { background: c }} />{children}</span>;
  const heat = layers.heat && !!snap;
  const grid = layers.grid;
  // Only what is on the map right now.
  const items = [
    (layers.cams || layers.heat) && <Sw key="cam" css={{ background: COL.camera, borderRadius: 99, boxShadow: `0 0 0 1.5px ${COL.edge}` }}>cameră</Sw>,
    selected && <Sw key="sel" css={{ background: COL.selected, boxShadow: `0 0 0 1.5px ${COL.edge}` }}>camera selectată</Sw>,
    anyDown && <Sw key="down" css={{ background: COL.bad, borderRadius: 99 }}>cameră căzută</Sw>,
    lost && <Sw key="lost" c={COL.bad}>acoperire pierdută</Sw>,
    layers.fov && <Sw key="fov" c={COL.covered}>acoperit</Sw>,
    ...(layers.blind ? Object.values(REASON).map((r) => <Sw key={r.label} css={r.css}>{r.label}</Sw>) : []),
    mode === "2d" && layers.suggestions && <Sw key="sug" c="#a4f590">sugestie de cameră nouă</Sw>,
    grid === "rezerva" && <Sw key="single" c="#f59e0b">o singură cameră, fără rezervă</Sw>,
    grid === "calitate" && <span key="q" className="inline-flex items-center gap-1.5"><span className="inline-block h-2.5 w-14 rounded-sm" style={{ background: "linear-gradient(90deg,hsl(0 85% 50%),hsl(60 85% 50%),hsl(120 85% 50%))" }} />calitate slabă → bună</span>,
    ...(grid === "redundanta" ? [<Sw key="r0" c="#9494a3">0 camere</Sw>, <Sw key="r1" c="#f59e0b">1</Sw>, <Sw key="r2" c="#84cc16">2</Sw>, <Sw key="r3" c="#16a34a">3+</Sw>] : []),
    grid === "proprietar" && <span key="own">o culoare per cameră proprietar</span>,
  ].filter(Boolean);
  return (
    <>
      <button type="button" onClick={() => setOpen(!open)} aria-expanded={open} className="pointer-events-auto flex w-full items-center gap-2 text-left active:!transform-none">
        {heat ? <span className="t-section text-fg"><Fig v={`~${fmt(totals.people)}`} /> <span className="t-foot text-fg3">oameni</span></span> : <span className="t-heading text-fg">Legendă</span>}
        {sim && <Tag tone="critical">Simulare defecțiuni</Tag>}
        <span className={`ml-auto text-fg3 transition ${open ? "" : "rotate-180"}`}><Icon name="down" size={15} /></span>
      </button>
      {open && heat && (
        <div className="w-80 max-w-full">
          <p className="t-foot text-fg3">vârf <b className="font-semibold text-fg">{fmt(totals.peak, 1)}</b> pers/m²{peakAt ? ` la ${peakAt}` : ""}</p>
          <ul className="mt-2.5 flex gap-1">
            {scale.classes.map((c, i) => (
              <li key={c.id} className="min-w-0 flex-auto">
                <span className="block h-1.5 rounded-full" style={{ background: c.color }} />
                <span className="mt-1 block whitespace-nowrap text-[11.5px] font-medium text-fg2">{c.sub === Infinity ? "risc" : c.label}</span>
                <span className="block whitespace-nowrap text-[11.5px] tabular-nums text-fg3">{c.sub === Infinity ? `${fmt(scale.classes[i - 1].sub, 1)}+` : `${i === 0 ? 0 : fmt(scale.classes[i - 1].sub, 1)}–${fmt(c.sub, 1)}`}</span>
              </li>
            ))}
          </ul>
          <p className="t-foot mt-2 text-fg3">Ora {snap.ts.slice(11, 16)} · {snapSource(snap)} · simulat</p>
        </div>
      )}
      {open && items.length > 0 && <div className={`mt-2 flex max-w-[22rem] flex-wrap gap-x-3 gap-y-1 ${heat ? "border-t border-line pt-2" : ""}`}>{items}</div>}
      {open && mode === "3d" && <p className="mt-1.5 text-fg3">click pe un punct = selectezi camera · drag = rotești</p>}
    </>
  );
}

// ---------- 2D layers ----------

const ll = (plan: Plan, [x, y]: Pt): L.LatLngTuple => { const [px, py] = plan.toPx(x, y); return [-py, px]; };
const polyLL = (plan: Plan, m: MultiPoly) => m.map((p) => p.map((r) => r.map((q) => ll(plan, q))));

/** Marker position: 1.5 m along the camera's direction, so two cameras on the same mount do not hide each other. */
const camSpot = (c: PlanCamera): Pt => [c.x + Math.sin((c.yaw * Math.PI) / 180) * 1.5, c.y + Math.cos((c.yaw * Math.PI) / 180) * 1.5];
/** How much a camera marker shows at each zoom: a plain dot, a dot with its direction, or also its name. */
type Detail = "dot" | "arrow" | "name";
const detailAt = (zoom: number): Detail => (zoom < -0.75 ? "dot" : zoom < 0.75 ? "arrow" : "name");
/** Edge blur in px: 10 close up, less when zoomed out, so neighbouring shapes do not melt together. */
const blurAt = (zoom: number) => Math.round(Math.min(10, Math.max(3.5, 10 * 2 ** (zoom - 0.25))) * 10) / 10;
/** Where the name goes: under the marker, or to the sides when cameras share a mount (their names would overlap). */
type Side = "under" | "left" | "right";
function labelSides(cams: PlanCamera[]) {
  const near = (a: PlanCamera, b: PlanCamera) => Math.hypot(a.x - b.x, a.y - b.y) < 8;
  return new Map(cams.map((c): [string, Side] => {
    const group = cams.filter((o) => near(c, o)).sort((a, b) => camSpot(a)[0] - camSpot(b)[0] || a.id.localeCompare(b.id));
    const i = group.indexOf(c);
    return [c.id, group.length < 2 ? "under" : i === 0 ? "left" : i === group.length - 1 ? "right" : "under"];
  }));
}
const iconCache = new Map<string, L.DivIcon>();
function camIcon(yaw: number, state: "on" | "off" | "sel" | "hover", label: string, detail: Detail, broken: boolean, side: Side) {
  const named = detail === "name" || state !== "on";
  const key = `${Math.round(yaw)}|${state}|${detail}|${broken}|${named ? label + side : ""}`;
  let icon = iconCache.get(key);
  if (!icon) {
    const color = broken ? COL.bad : state === "sel" ? COL.selected : COL.camera;
    const dot = state === "on" && detail === "dot";
    const s = state === "sel" ? 20 : state !== "on" ? 16 : dot ? 7 : 12;
    const arrow = dot ? "" : `<div style="position:absolute;left:50%;top:${-s * 0.55}px;margin-left:${-s * 0.3}px;border-left:${s * 0.3}px solid transparent;border-right:${s * 0.3}px solid transparent;border-bottom:${s * 0.7}px solid ${color}"></div>`;
    const ring = dot ? `box-shadow:0 0 0 1.5px ${COL.edge}` : `border:2px solid ${COL.edge};box-shadow:0 0 0 1.5px rgba(255,255,255,${state === "on" ? 0.55 : 0.95})`;
    const place = side === "under" ? `left:50%;top:${s + 5}px;transform:translateX(-50%)` : `top:50%;${side === "left" ? "right" : "left"}:${s + 5}px;transform:translateY(-50%)`;
    const name = named ? `<div style="position:absolute;${place};padding:1px 6px;border-radius:9999px;background:${broken ? "#b42318" : state === "sel" ? COL.selected : "rgba(11,11,18,.78)"};color:${state === "sel" && !broken ? COL.edge : "#fff"};font:600 10.5px/1.4 inherit;white-space:nowrap;pointer-events:none">${label}</div>` : "";
    // The hit area stays 20 px even when the dot is small.
    const hit = Math.max(s, 20), pad = (hit - s) / 2;
    icon = L.divIcon({
      className: "",
      iconSize: [hit, hit],
      iconAnchor: [hit / 2, hit / 2],
      html: `<div style="position:absolute;left:${pad}px;top:${pad}px;width:${s}px;height:${s}px"><div style="position:absolute;inset:0;transform:rotate(${yaw}deg)">${arrow}<div style="position:absolute;inset:0;border-radius:9999px;background:${color};${ring}"></div></div>${name}</div>`,
    });
    iconCache.set(key, icon);
  }
  return icon;
}
const spotName = (h: CrowdSpot) => (h.field ? ZONE_LABEL[h.field.cam.tip_zona] ?? h.field.cam.tip_zona : "zonă aglomerată");
const hotspotIcon = (text: string) => L.divIcon({
  className: "", iconSize: [0, 0], iconAnchor: [0, 0],
  html: `<div style="width:max-content;transform:translate(-50%,-50%);white-space:nowrap;padding:3px 8px;border-radius:9999px;background:#d92d20;color:#fff;border:2px solid #fff;box-shadow:0 2px 10px rgba(0,0,0,.4);font:700 11.5px/1.2 inherit">${text}</div>`,
});
const suggestionIcon = (n: number) => L.divIcon({
  className: "", iconSize: [22, 22], iconAnchor: [11, 11],
  html: `<div style="width:22px;height:22px;border-radius:5px;background:#a4f590;color:#0b0b12;border:2px solid #0b0b12;box-shadow:0 0 0 1.5px #fff;display:flex;align-items:center;justify-content:center;font:700 12px/1 inherit">${n}</div>`,
});

const gridOpacity = (mode: GridMode) => (mode === "rezerva" ? 0.4 : 0.75);
/** The grid as one small image (a pixel block per cell), so 6 000 cells cost nothing to draw. */
function gridCanvas(plan: Plan, outage: Outage, mode: GridMode, selected: string | null, camIndex: Map<string, number>) {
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

const StaticLayers = memo(function StaticLayers({ plan, layers }: { plan: Plan; layers: Layers }) {
  return (
    <>
      {plan.scene.contur.map((p, i) => <Polyline key={i} positions={[...p[0], p[0][0]].map((q) => ll(plan, q as Pt))} pathOptions={{ color: "#ffffff", weight: 2, opacity: 0.9, dashArray: "6 5" }} interactive={false} />)}
      {/* Leaflet hands fillColor straight to the SVG fill, so a pattern works as a colour. */}
      <Pane name="cam-blind" style={{ zIndex: 412, pointerEvents: "none" }}>
        <svg width="0" height="0" style={{ position: "absolute" }} aria-hidden="true">
          <defs>
            <pattern id="cam-hatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="7" height="7" fill="#6b6b78" fillOpacity="0.3" /><rect width="1.5" height="7" fill="#d4d4de" fillOpacity="0.4" /></pattern>
            <pattern id="cam-dots" width="5" height="5" patternUnits="userSpaceOnUse"><rect width="5" height="5" fill="#6b6b78" fillOpacity="0.4" /><circle cx="2.5" cy="2.5" r="0.9" fill="#e4e4ec" fillOpacity="0.6" /></pattern>
          </defs>
        </svg>
        {layers.blind && plan.zones.map((z) => (
          <Polygon key={z.id} positions={z.poly.map((r) => r.map((q) => ll(plan, q)))} pathOptions={{ stroke: false, fillColor: `url(#${(REASON[z.motiv] ?? REASON.neacoperit).pattern})`, fillOpacity: layers.grid !== "off" ? 0.4 : 1 }} interactive={false} />
        ))}
      </Pane>
      {layers.obstacles && plan.scene.obstacole.map((o) => (
        <Polygon key={o.id} positions={(o.contur as Pt[]).map((q) => ll(plan, q))} interactive={false}
          pathOptions={o.tip === "copac" ? { color: "#15803d", weight: 1, fillOpacity: 0.15 } : { color: "#ffffff", weight: 1.5, fillColor: "#1e1e27", fillOpacity: 0.55 }} />
      ))}
      {layers.mounts && plan.scene.puncte_montare.filter((m) => !m.stalp_nou).map((m) => (
        <CircleMarker key={m.id} center={ll(plan, [m.x, m.y])} radius={m.camere.length ? 3.5 : 2.5} pathOptions={{ color: "#0b0b12", weight: 1, fillColor: m.camere.length ? COL.camera : "#ffffff", fillOpacity: 0.95 }}>
          <Tooltip className="cam-tip">{m.loc} · {MOUNT_LABEL[m.tip] ?? m.tip} · {m.inaltime_m} m{m.camere.length ? ` · ${m.camere.join(", ")}` : " · liber"}</Tooltip>
        </CircleMarker>
      ))}
    </>
  );
});

const BLURRED = ["cam-covered", "cam-lost", "cam-field"];
function PaneBlur({ names, px }: { names: string[]; px: number }) {
  const map = useMap();
  useEffect(() => { for (const n of names) { const el = map.getPane(n); if (el) el.style.filter = `blur(${px * (n === "cam-field" ? 0.6 : 1)}px)`; } }, [map, names, px]);
  return null;
}

function Layers2D({ plan, outage, covered, down, selected, layers, cell, onSelect, heat, crowd, hot, hoverStore, keyCams, grid }: { grid: HTMLCanvasElement | null; hoverStore: HoverStore; keyCams: ReadonlySet<string>; plan: Plan; outage: Outage; covered: MultiPoly; down: Set<string>; selected: string | null; layers: Layers; cell: number | null; onSelect: (id: string | null) => void; heat: HeatRaster | null; crowd: CrowdField[] | null; hot: CrowdSpot[] }) {
  const fields = useMemo(() => new Map(plan.cameras.map((c) => [c.id, { viz: polyLL(plan, c.vizibil), teo: polyLL(plan, c.teoretic) }])), [plan]);
  const map = useMap();
  const [zoom, setZoom] = useState(() => map.getZoom());
  useMapEvents({ zoomend: () => setZoom(map.getZoom()) });
  const detail = detailAt(zoom), blur = blurAt(zoom);
  const hover = useSyncExternalStore(hoverStore.subscribe, hoverStore.get, () => null)?.id ?? null;
  const sides = useMemo(() => labelSides(plan.cameras), [plan]);
  const coveredLL = useMemo(() => polyLL(plan, covered), [plan, covered]);
  const gridUrl = useMemo(() => grid?.toDataURL() ?? null, [grid]);
  const gridBounds = useMemo<L.LatLngBoundsExpression>(() => [ll(plan, [0, 0]), ll(plan, [plan.grid.coloane * plan.grid.celula_m, plan.grid.randuri * plan.grid.celula_m])], [plan]);
  const lost = useMemo(() => polyLL(plan, outage.lost), [plan, outage.lost]);
  const heatUrl = useMemo(() => (heat ? rasterCanvas(heat).toDataURL() : null), [heat]);
  const heatBounds = useMemo<L.LatLngBoundsExpression | null>(() => (heat ? [ll(plan, [heat.x0, heat.y0]), ll(plan, [heat.x1, heat.y1])] : null), [plan, heat]);
  const owned = useMemo(() => {
    const f = selected && layers.heat ? crowd?.find((q) => q.cam.camera_aplicatie === selected) : null;
    return f ? polyLL(plan, f.poly) : null;
  }, [plan, crowd, selected, layers.heat]);
  const busy = layers.grid !== "off" || layers.heat;
  const sel = selected ? plan.byId.get(selected) : null;
  // One field at a time: the selected camera, plus the one under the pointer.
  const shown = [...new Set([selected, hover])].filter((id): id is string => !!id && fields.has(id) && !down.has(id));
  const c = cell != null ? plan.grid.celule[cell] : null;
  const s = plan.grid.celula_m;
  const [mapStyle] = useMapStyle();
  return (
    <>
      {/* The illustration is very bright: dim it so the layers on top stay readable. */}
      <Rectangle key={mapStyle} bounds={mapStyle === "satelit" ? SATELLITE_BOUNDS : IMAGE_BOUNDS} interactive={false} pathOptions={{ stroke: false, fillColor: "#0b0b12", fillOpacity: !layers.cams ? 0 : mapStyle === "satelit" ? 0.4 : 0.6 }} />
      <Pane name="cam-heat" style={{ zIndex: 405 }}>
        {heatUrl && heatBounds && <ImageOverlay url={heatUrl} bounds={heatBounds} opacity={1} />}
      </Pane>
      <Pane name="cam-grid" style={{ zIndex: 410 }}>
        {gridUrl && <ImageOverlay url={gridUrl} bounds={gridBounds} opacity={gridOpacity(layers.grid)} />}
      </Pane>
      {/* Pane reads `style` only when it is created, so later zooms change the blur on the pane elements themselves. */}
      <PaneBlur names={BLURRED} px={blur} />
      {/* All the ground the cameras see, as one even tint with a soft edge. */}
      <Pane name="cam-covered" style={{ zIndex: 415, filter: `blur(${blur}px)`, pointerEvents: "none" }}>
        {layers.fov && coveredLL.length > 0 && <Polygon positions={coveredLL} interactive={false} pathOptions={{ color: COL.covered, weight: blur, opacity: busy ? 0.35 : 0.55, fillColor: COL.covered, fillOpacity: busy ? 0.08 : 0.32 }} />}
      </Pane>
      <Pane name="cam-lost" style={{ zIndex: 416, filter: `blur(${blur}px)`, pointerEvents: "none" }}>
        {lost.length > 0 && <Polygon positions={lost} interactive={false} pathOptions={{ color: COL.bad, weight: blur, opacity: 0.7, fillColor: COL.bad, fillOpacity: 0.6 }} />}
      </Pane>
      {/* Selected / hovered field: white with a dark halo, readable on any heatmap colour. */}
      <Pane name="cam-field" style={{ zIndex: 418, filter: `blur(${blur * 0.6}px)`, pointerEvents: "none" }}>
        {shown.map((id) => <Polygon key={`${id}-edge`} positions={fields.get(id)!.viz} interactive={false} pathOptions={{ color: COL.edge, weight: blur * 2, opacity: id === selected ? 0.6 : 0.4, fill: false }} />)}
        {shown.map((id) => <Polygon key={id} positions={fields.get(id)!.viz} interactive={false} pathOptions={{ color: COL.selected, weight: blur * 0.8, opacity: id === selected ? 1 : 0.7, fillColor: COL.selected, fillOpacity: id === selected ? 0.16 : 0.1 }} />)}
      </Pane>
      <Pane name="cam-vectors" style={{ zIndex: 420 }}>
      <StaticLayers plan={plan} layers={layers} />
      {sel && <Polygon positions={fields.get(sel.id)!.teo} interactive={false} pathOptions={{ color: down.has(sel.id) ? COL.bad : COL.selected, weight: 1, opacity: 0.6, dashArray: "3 6", fill: false }} />}
      {owned && <Polygon positions={owned} interactive={false} pathOptions={{ color: "#ffffff", weight: 1.5, dashArray: "6 4", fill: false }} />}
      {c && <Rectangle bounds={[ll(plan, [c.c * s, c.r * s]), ll(plan, [(c.c + 1) * s, (c.r + 1) * s])]} interactive={false} pathOptions={{ color: "#ffffff", weight: 3, fill: false }} />}
      </Pane>
      {layers.heat && hot.map((h) => (
        <Marker key={`h${h.maxCell}`} position={ll(plan, h.at)} icon={hotspotIcon(`${spotName(h)} · până la ${fmt(h.max, 1)} pers/m²`)} zIndexOffset={800}
          eventHandlers={{ click: () => h.owner && onSelect(h.owner) }} />
      ))}
      {layers.suggestions && plan.suggestions.map((g, i) => (
        <Marker key={`s${i}`} position={ll(plan, [g.x, g.y])} icon={suggestionIcon(i + 1)}>
          <Tooltip className="cam-tip">Sugestia {i + 1}: {g.json.stalp_nou ? `stâlp nou de ${g.json.inaltime_m} m` : g.json.loc} · +{fmt(g.castig)} m²</Tooltip>
        </Marker>
      ))}
      {plan.cameras.filter((cam) => layers.cams || keyCams.has(cam.id) || cam.id === selected || cam.id === hover).map((cam) => {
        const off = down.has(cam.id), state = cam.id === selected ? "sel" : off ? "off" : cam.id === hover ? "hover" : "on";
        return (
          <Marker key={cam.id} position={ll(plan, camSpot(cam))} icon={camIcon(cam.yaw, state, cam.id, detail, off, sides.get(cam.id) ?? "under")} zIndexOffset={state === "sel" ? 1000 : state === "on" ? 0 : 500} keyboard={false}
            eventHandlers={{ click: () => onSelect(cam.id === selected ? null : cam.id), mouseover: () => hoverStore.set({ id: cam.id, from: "map" }), mouseout: () => hoverStore.leave(cam.id) }}>
            <Tooltip className="cam-tip" direction="top" offset={[0, -8]}>{cam.id} · {cam.loc}{off ? " · CĂZUTĂ" : ""}</Tooltip>
          </Marker>
        );
      })}
    </>
  );
}

// ---------- side panel pieces ----------

/** The numbers that matter for the current view. */
function ViewKpis({ cams, plan, outage }: { cams: CamerasCtl; plan: Plan; outage: Outage }) {
  const { down, crowd, snap, scale, hot, view } = cams;
  const total = plan.cameras.length, base = plan.report.procent_acoperit;
  const active = <Kpi label="Camere active" value={`${total - down.size} / ${total}`} delta={down.size ? `${down.size} ${down.size === 1 ? "căzută" : "căzute"}` : "toate funcționează"} bad={down.size > 0} />;
  if (view === "crowd" && crowd && snap) {
    const { people, area } = crowdTotals(cams);
    return (
      <div className="grid shrink-0 grid-cols-2 gap-2.5 px-4 pb-3 pt-1">
        <Kpi label={`Zone peste ${fmt(scale.alert, 1)} pers/m²`} value={fmt(hot.length)} delta={hot.length ? hot.slice(0, 2).map(spotName).join(", ") : "nicio zonă cu risc"} bad={hot.length > 0} />
        <Kpi label="Persoane văzute" value={fmt(people)} delta={`în medie ${fmt(area ? people / area : 0, 2)} pers/m²`} bad={false} />
      </div>
    );
  }
  if (view === "faults") {
    const single = outage.count.reduce((n, k) => n + (k === 1 ? 1 : 0), 0);
    return (
      <div className="grid shrink-0 grid-cols-2 gap-2.5 px-4 pb-3 pt-1">
        {active}
        {down.size
          ? <Kpi label="Teren pierdut" value={`${fmt(outage.lostArea)} m²`} delta={`${fmt(outage.reassigned)} celule preluate de rezerve`} bad={outage.lostArea > 0} />
          : <Kpi label="Văzut de o singură cameră" value={pct(single / plan.grid.celule.length)} delta="din festival, fără rezervă" bad={false} />}
      </div>
    );
  }
  return (
    <div className="grid shrink-0 grid-cols-2 gap-2.5 px-4 pb-3 pt-1">
      <Kpi label="Suprafață acoperită" value={pct(outage.procent)} delta={down.size ? `${fmt((outage.procent - base) * 100, 1)} pp` : `${fmt(plan.coveredArea / 10000, 2)} ha din ${fmt(plan.freeArea / 10000, 2)}`} bad={outage.procent < base - 1e-6} />
      {active}
    </div>
  );
}

/** Simulated failures, kept apart from the normal controls so that nobody takes them for real switches. */
function SimulationBox({ cams, plan, outage }: { cams: CamerasCtl; plan: Plan; outage: Outage }) {
  const { sim, setSim, down, setDown, toggle, select } = cams;
  if (!sim) {
    return (
      <div className="card mx-4 mb-3 flex shrink-0 items-center gap-3 p-4 text-[13px] leading-snug text-fg2">
        <span className="min-w-0 flex-1">Vezi ce se pierde dacă o cameră cade. Nu oprește nicio cameră reală.</span>
        <Button variant="soft" onClick={() => setSim(true)} className="shrink-0">Simulează</Button>
      </div>
    );
  }
  return (
    <div className="card k-crit card-signal mx-4 mb-3 shrink-0 p-4 text-[13px] leading-snug">
      <div className="flex items-center justify-between gap-2">
        <p className="t-heading text-critical-text">Simulare defecțiuni</p>
        <button onClick={() => setSim(false)} className="rounded-full px-2 py-1 font-semibold text-fg2 hover:bg-sunk hover:text-fg">Închide simularea</button>
      </div>
      <p role="status" className="mt-0.5">{down.size ? <><b>{[...down].sort().slice(0, 4).join(", ")}{down.size > 4 ? ` +${down.size - 4}` : ""}</b> {down.size === 1 ? "căzută" : "căzute"}: {fmt(outage.lostArea)} m² nu se mai văd.</> : "Oprește camere din comutatoarele listei. Nicio cameră reală nu e afectată."}</p>
      <div className="mt-2 flex flex-wrap gap-2">
        <Button variant="soft" onClick={() => { const live = plan.cameras.filter((c) => !down.has(c.id)); const c = live[Math.floor(Math.random() * live.length)]; if (c) { toggle(c.id); select(c.id); } }}>Oprește una la întâmplare</Button>
        {down.size > 0 && <Button variant="soft" onClick={() => setDown(new Set())}>Repornește tot</Button>}
      </div>
    </div>
  );
}

const focusRow = (li: Element | null | undefined) => li?.querySelector<HTMLButtonElement>("button")?.focus();
type ListFilter = "all" | "crowded" | "down";
/** Failed cameras first, then the most crowded ones. */
function CameraList({ cams, plan }: { cams: CamerasCtl; plan: Plan }) {
  const { down, crowdBy, scale, selected, select, toggle, query, setQuery, hover, sim, layers, camIndex, snap } = cams;
  const [filter, setFilter] = useState<ListFilter>("all");
  const { rows, crowded } = useMemo(() => {
    const all = plan.cameras.map((c) => {
      const off = down.has(c.id);
      return { c, off, peak: off ? -1 : crowdBy.get(c.id)?.cam.densitate_max_m2 ?? -1 };
    });
    return {
      rows: all.sort((a, b) => Number(b.off) - Number(a.off) || b.peak - a.peak || a.c.id.localeCompare(b.c.id)),
      crowded: all.filter((r) => r.peak >= scale.watch).length,
    };
  }, [plan, crowdBy, down, scale]);
  // The list is one Tab stop; the arrows move inside it. `at` is the row that Tab lands on.
  const [at, setAt] = useState<string | null>(null);
  const ul = useRef<HTMLUListElement>(null);
  const q = query.trim().toLowerCase();
  const list = rows.filter(({ c, off, peak }) => (filter === "all" || (filter === "down" ? off : peak >= scale.watch))
    && (!q || `${c.id} ${c.loc} ${MOUNT_LABEL[c.tip] ?? ""} ${ZONE_LABEL[crowdBy.get(c.id)?.cam.tip_zona ?? ""] ?? ""}`.toLowerCase().includes(q)));
  const stop = [at, selected].find((id) => id && list.some((r) => r.c.id === id)) ?? list[0]?.c.id;
  const chips: [ListFilter, string][] = [["all", `Toate ${plan.cameras.length}`], ...(snap ? [["crowded", `Aglomerate ${crowded}`] as [ListFilter, string]] : []), ["down", `Căzute ${down.size}`]];
  return (
    <>
      <div className="flex"><Search value={query} onChange={setQuery} placeholder="Caută o cameră, un bar, o scenă" label="Caută o cameră"
        onKeyDown={(e) => { if (e.key === "ArrowDown") { e.preventDefault(); focusRow(ul.current?.firstElementChild); } else if (e.key === "Escape" && query) setQuery(""); }} /></div>
      <div className="my-2 flex gap-1" role="group" aria-label="Filtrează camerele">
        {chips.map(([id, label]) => <Chip key={id} on={filter === id} onClick={() => setFilter(id)}>{label}</Chip>)}
      </div>
      {list.length === 0 && <p className="py-4 text-center text-xs text-fg3">{q ? "Nicio cameră nu se potrivește căutării." : filter === "down" ? "Nicio cameră căzută." : "Nicio cameră într-o zonă aglomerată."}</p>}
      <ul ref={ul} aria-label="Camere: săgețile sus și jos schimbă rândul, Enter deschide, Esc închide" className={list.length ? "card overflow-hidden" : ""} onKeyDown={(e) => {
        const li = (e.target as HTMLElement).closest("li");
        const to = e.key === "ArrowDown" ? li?.nextElementSibling : e.key === "ArrowUp" ? li?.previousElementSibling
          : e.key === "Home" ? ul.current?.firstElementChild : e.key === "End" ? ul.current?.lastElementChild : undefined;
        if (to === undefined) return;
        e.preventDefault();
        focusRow(to);
      }}>
        {list.map(({ c, off }) => (
          <CameraRow key={c.id} c={c} off={off} selected={selected === c.id} tabStop={c.id === stop} onFocus={() => setAt(c.id)} crowd={crowdBy.get(c.id)?.cam ?? null} scale={scale} hover={hover} sim={sim}
            color={layers.grid === "proprietar" ? camColor(camIndex.get(c.id) ?? 0) : null} onSelect={() => select(selected === c.id ? null : c.id)} onToggle={() => toggle(c.id)} />
        ))}
      </ul>
    </>
  );
}

function CameraRow({ c, color, off, selected, tabStop, onFocus, crowd, scale, hover, sim, onSelect, onToggle }: { c: PlanCamera; color: string | null; off: boolean; selected: boolean; tabStop: boolean; onFocus: () => void; crowd: SnapshotCamera | null; scale: DensityScale; hover: HoverStore; sim: boolean; onSelect: () => void; onToggle: () => void }) {
  const from = useSyncExternalStore(hover.subscribe, () => { const h = hover.get(); return h?.id === c.id ? h.from : null; }, () => null);
  const el = useRef<HTMLLIElement>(null);
  // Pointing at a camera on the map brings its row into view.
  useEffect(() => { if (from === "map") el.current?.scrollIntoView({ block: "nearest" }); }, [from]);
  // A row can disappear under the pointer (filter, tab): do not leave its field lit on the map.
  useEffect(() => () => hover.leave(c.id), [hover, c.id]);
  return (
    <li ref={el} id={`cam-${c.id}`} onMouseEnter={() => hover.set({ id: c.id, from: "list" })} onMouseLeave={() => hover.leave(c.id)}
      className={`flex items-center gap-2 border-t border-line px-4 py-2.5 first:border-t-0 ${selected ? "bg-sunk" : from ? "bg-soft" : ""}`}>
      <button onClick={onSelect} tabIndex={tabStop ? 0 : -1} onFocus={() => { onFocus(); hover.set({ id: c.id, from: "list" }); }} onBlur={() => hover.leave(c.id)} aria-pressed={selected} className="flex min-w-0 flex-1 items-center gap-2 text-left">
        {color && <span className="h-2.5 w-2.5 shrink-0 rounded-full" style={{ background: color }} />}
        <span className="min-w-0 flex-1">
          <span className="block truncate text-[14px] font-semibold">{c.loc}</span>
          <span className="t-foot block truncate text-fg3">{c.id}{crowd ? ` · ${ZONE_LABEL[crowd.tip_zona] ?? crowd.tip_zona}` : ""}{crowd && !off ? ` · ${fmt(crowd.persoane)} pers` : ""}</span>
        </span>
        {off ? <Tag tone="critical">Căzută</Tag> : crowd && (
          <span className="flex shrink-0 items-center gap-1.5 text-[14px] font-semibold tabular-nums" title="Densitatea maximă, persoane pe m²">
            <span className="h-2.5 w-2.5 rounded-sm" style={{ background: densityClass(scale, crowd.densitate_max_m2).color }} />{fmt(crowd.densitate_max_m2, 1)}<span className="font-normal text-fg3">/m²</span>
          </span>
        )}
      </button>
      {sim && (
        <Switch checked={!off} onChange={onToggle} tabIndex={tabStop ? 0 : -1} label={`${off ? "Repornește" : "Oprește"} ${c.id} în simulare`} title={off ? "Repornește în simulare" : "Oprește în simulare"} />
      )}
    </li>
  );
}

/** Who takes over this camera's ground if it fails: share of its cells per backup camera, and what nobody else sees. */
function backupsOf(plan: Plan, id: string, down: Set<string>) {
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

function CameraDetail({ c, plan, outage, down, sim, onToggle, onSelect, onClose, crowd, scale }: { onClose: () => void; c: PlanCamera; plan: Plan; outage: Outage; down: Set<string>; sim: boolean; onToggle: () => void; onSelect: (id: string | null) => void; crowd: SnapshotCamera | null; scale: DensityScale }) {
  const j = c.json, off = down.has(c.id);
  const [copied, setCopied] = useState(false);
  // Following a link to a backup camera replaces this card: keep the keyboard focus in the new one.
  const card = useRef<HTMLElement>(null);
  useEffect(() => { if (document.activeElement === document.body) card.current?.focus({ preventScroll: true }); }, []);
  const backups = useMemo(() => backupsOf(plan, c.id, down), [plan, c.id, down]);
  const owned = useMemo(() => outage.owners.reduce((n, o) => n + (o === c.id ? 1 : 0), 0), [outage, c.id]);
  const row = (k: string, v: React.ReactNode) => <><dt className="text-fg3">{k}</dt><dd className="text-right tabular-nums">{v}</dd></>;
  return (
    <section ref={card} tabIndex={-1} aria-label={`Camera ${c.id}`} className="outline-none max-h-[55%] shrink-0 overflow-y-auto rounded-t-[26px] bg-surface p-4 text-[13px] shadow-(--shadow-float)">
      <div className="mb-3 flex items-start gap-2">
        <div className="min-w-0 flex-1">
          <p className="t-section truncate">{c.loc}</p>
          <p className="t-foot text-fg3">{c.id}{crowd ? ` · ${ZONE_LABEL[crowd.tip_zona] ?? crowd.tip_zona}` : ""}</p>
        </div>
        <Tag tone={off ? "critical" : "ok"}>{off ? "Căzută" : "Activă"}</Tag>
        <button onClick={onClose} aria-label="Închide" title="Închide" className="grid h-6 w-6 shrink-0 place-items-center rounded-full text-fg3 hover:bg-sunk hover:text-fg"><Icon name="close" size={14} /></button>
      </div>
      {off ? <p className="mb-3 rounded-2xl bg-critical-soft px-3.5 py-2.5 text-critical-text">Fără date cât timp camera e căzută: oamenii din zona ei nu sunt numărați.</p> : crowd && (
        <div className="mb-3 grid grid-cols-2 gap-2">
          <div className="rounded-2xl bg-soft px-3.5 py-2.5">
            <p className="text-[11px] text-fg3">Persoane</p>
            <p className="t-metric">{fmt(crowd.persoane)}</p>
            <p className="text-[11px] text-fg3">{crowd.interval_persoane ? `probabil ${fmt(crowd.interval_persoane[0])}–${fmt(crowd.interval_persoane[1])}` : `pe ${fmt(crowd.suprafata_detinuta_m2)} m²`}</p>
          </div>
          <div className="rounded-2xl bg-soft px-3.5 py-2.5">
            <p className="text-[11px] text-fg3">Densitate maximă</p>
            <p className="flex items-center gap-1.5 t-metric"><span className="h-2.5 w-2.5 rounded-sm" style={{ background: densityClass(scale, crowd.densitate_max_m2).color }} />{fmt(crowd.densitate_max_m2, 1)} <span className="text-[11px] font-normal text-fg3">pers/m²</span></p>
            <p className="text-[11px] text-fg3">medie {fmt(crowd.densitate_m2, 1)}</p>
          </div>
        </div>
      )}
      <p className="mb-1 font-semibold">{off ? "Zona ei e preluată de" : "Dacă pică, zona ei e preluată de"}</p>
      <ul className="space-y-0.5">
        {backups.list.map((b) => (
          <li key={b.cam}><button onClick={() => onSelect(b.cam)} className="flex w-full justify-between gap-2 rounded-md px-1.5 py-1 text-left hover:bg-sunk"><span className="min-w-0 truncate"><span className="tabular-nums">{b.cam}</span> <span className="text-fg3">{plan.byId.get(b.cam)?.loc}</span></span><span className="shrink-0 tabular-nums">{fmt(b.share * 100)}%</span></button></li>
        ))}
        {backups.none > 0 && <li className="flex justify-between px-1.5 py-1 text-warn-text"><span>nicio altă cameră</span><span className="tabular-nums">{fmt(backups.none * 100)}%</span></li>}
      </ul>
      {sim && <Button variant={off ? "soft" : "danger"} onClick={onToggle} className="mt-3 w-full">{off ? "Repornește în simulare" : "Oprește în simulare"}</Button>}
      <details className="mt-3 border-t border-line pt-2">
        <summary className="cursor-pointer text-fg3 hover:text-fg">Date tehnice</summary>
        <dl className="mt-2 grid grid-cols-[auto_1fr] gap-x-3 gap-y-0.5">
          {row("montaj", `${MOUNT_LABEL[c.tip] ?? c.tip} · ${j.pozitie.inaltime_m} m`)}
          {row("poziție (lat, lon)", `${j.pozitie.lat.toFixed(6)}, ${j.pozitie.lon.toFixed(6)}`)}
          {row("poziție locală", `x ${j.pozitie.x_m} m · y ${j.pozitie.y_m} m`)}
          {row("orientare", `yaw ${j.yaw_deg}° · tilt ${j.tilt_deg}°`)}
          {row("obiectiv", `${j.fov_h_deg}° × ${j.fov_v_deg}° · ${j.rezolutie_px.join("×")} px`)}
          {row("distanță utilă", `${j.distanta_max_m} m`)}
          {row("suprafață utilă", `${fmt(j.suprafata_utila_m2)} m²`)}
          {row("celule deținute", `${owned} acum · ${j.celule_proprietar} în plan`)}
          {crowd && row("id în snapshot", crowd.camera_id)}
        </dl>
        <p className="mt-3 font-semibold">Omografie imagine → hartă</p>
        <p className="mt-1 text-fg3">[lon, lat, w] = H · [u, v, 1], apoi se împarte la w. Pixelul (0, 0) e colțul stânga-sus.</p>
        <pre className="mt-1 overflow-x-auto rounded bg-sunk p-2 text-[10px] leading-snug">{j.omografie.map((r) => r.map((v) => v.toPrecision(10)).join("  ")).join("\n")}</pre>
        <p className="mt-1 text-fg3">Varianta în metri locali (x, y):</p>
        <pre className="mt-1 overflow-x-auto rounded bg-sunk p-2 text-[10px] leading-snug">{j.omografie_m.map((r) => r.map((v) => v.toPrecision(8)).join("  ")).join("\n")}</pre>
        <button onClick={() => { void navigator.clipboard.writeText(JSON.stringify({ camera_id: j.camera_id, omografie: j.omografie, omografie_m: j.omografie_m })); setCopied(true); setTimeout(() => setCopied(false), 1500); }}
          className="mt-1.5 rounded-full bg-sunk px-3 py-1.5 font-semibold hover:bg-press">{copied ? "Copiat" : "Copiază JSON"}</button>
        <p className="mt-2 text-[11px] text-fg3">Cameră simulată: {plan.scene.camera.model}.</p>
      </details>
    </section>
  );
}

function CellCard({ plan, index, outage, down, onSelect, onClose }: { plan: Plan; index: number; outage: Outage; down: Set<string>; onSelect: (id: string) => void; onClose: () => void }) {
  const cell = plan.grid.celule[index];
  const owner = outage.owners[index];
  return (
    <div className="card mb-3 p-4 text-xs">
      <div className="mb-1 flex items-center justify-between">
        <p className="text-sm font-semibold">Celula <span className="tabular-nums">{cell.id}</span></p>
        <button onClick={onClose} className="grid h-7 w-7 place-items-center rounded-full text-fg3 hover:bg-sunk hover:text-fg" aria-label="Închide"><Icon name="close" size={14} /></button>
      </div>
      <p className="text-fg3">{fmt(cell.suprafata_m2, 1)} m² liberi · pondere {cell.pondere} · centru {cell.centru[0].toFixed(6)}, {cell.centru[1].toFixed(6)}</p>
      {cell.camere.length === 0 ? <p className="mt-2 font-semibold text-critical-text">Nicio cameră nu vede această celulă.</p> : (
        <table className="mt-2 w-full">
          <thead><tr className="text-left text-fg3"><th className="font-normal">cameră</th><th className="font-normal">vede</th><th className="font-normal">calitate</th><th className="font-normal">zonă</th><th className="font-normal">rol acum</th></tr></thead>
          <tbody>
            {cell.camere.map((c) => {
              const off = down.has(c.camera_id);
              return (
                <tr key={c.camera_id} className={off ? "text-fg3 line-through" : ""}>
                  <td><button onClick={() => onSelect(c.camera_id)} className="underline decoration-dotted hover:text-warn-text">{c.camera_id}</button></td>
                  <td>{fmt(c.procent * 100)}%</td>
                  <td>{c.calitate.toFixed(2)}</td>
                  <td>{c.rol === "principala" ? "principală" : "secundară"}</td>
                  <td className="no-underline">{off ? "căzută" : c.camera_id === owner ? <b className="text-ok-text">proprietar</b> : "rezervă"}</td>
                </tr>
              );
            })}
          </tbody>
        </table>
      )}
      {cell.camere.length > 0 && !owner && <p className="mt-2 font-semibold text-critical-text">Toate camerele celulei sunt căzute.</p>}
    </div>
  );
}

function DataTab({ plan }: { plan: Plan }) {
  const r = plan.report;
  const files: [string, string, string][] = [
    ["cameras.json", "/api/cameras/cameras", "poziție, orientare, câmp vizual, omografie pentru fiecare cameră"],
    ["grid.json", "/api/cameras/grid", "celulele cu camerele lor: proprietar și rezerve"],
    ["coverage_report.json", "/api/cameras/report", "procent acoperit, zone oarbe, sugestii"],
    ["snapshot.json", "/api/cameras/snapshot", "aglomerația pe camere (snapshot simulat) pentru heatmap"],
  ];
  return (
    <div className="space-y-3 text-xs">
      <p className="k-warn rounded-2xl bg-k-tint px-3.5 py-2.5 text-k-ink">Totul este <b>simulat</b>: camerele nu există, pozițiile sunt propuse de algoritm pe structurile din harta oficială, iar coordonatele GPS pornesc de la o origine fictivă ({plan.scene.georef.origine.lat}, {plan.scene.georef.origine.lon}).</p>
      <dl className="grid grid-cols-[1fr_auto] gap-x-3 gap-y-1">
        <dt className="text-fg3">Suprafața festivalului (fără clădiri)</dt><dd className="text-right font-medium tabular-nums">{fmt(r.suprafata_libera_m2 / 10000, 2)} ha</dd>
        <dt className="text-fg3">Acoperită de cel puțin o cameră</dt><dd className="text-right font-medium tabular-nums">{pct(r.procent_acoperit)}</dd>
        <dt className="text-fg3">Acoperire ponderată (alei, scene, intrări contează mai mult)</dt><dd className="text-right font-medium tabular-nums">{pct(r.procent_acoperit_ponderat)}</dd>
        <dt className="text-fg3">Celule ({plan.grid.celula_m} × {plan.grid.celula_m} m)</dt><dd className="text-right font-medium tabular-nums">{fmt(r.celule_total)}</dd>
        <dt className="text-fg3">… cu proprietar</dt><dd className="text-right font-medium tabular-nums">{fmt(r.celule_cu_proprietar)}</dd>
        <dt className="text-fg3">… în zona principală a unei camere</dt><dd className="text-right font-medium tabular-nums">{fmt(r.celule_in_zona_principala)}</dd>
        <dt className="text-fg3">Optimizarea s-a oprit la</dt><dd className="text-right font-medium tabular-nums">{r.motiv_oprire === "max_camere" ? "numărul maxim de camere" : r.motiv_oprire === "tinta_acoperire" ? "ținta de acoperire" : "câștig prea mic"}</dd>
      </dl>
      <div>
        <p className="mb-1 font-semibold">Camere pe tip de montaj</p>
        <ul className="grid grid-cols-2 gap-x-3 gap-y-0.5">
          {Object.entries(r.camere_pe_tip_montaj).sort((a, b) => b[1] - a[1]).map(([k, v]) => <li key={k} className="flex justify-between"><span className="text-fg3">{MOUNT_LABEL[k] ?? k}</span><span className="tabular-nums">{v}</span></li>)}
        </ul>
      </div>
      <div>
        <p className="mb-1 font-semibold">Fișierele pentru echipă <span className="font-normal text-fg3">(data/cameras/)</span></p>
        <ul className="space-y-1">
          {files.map(([name, href, what]) => (
            <li key={name}><a href={href} target="_blank" rel="noreferrer" className="card block px-4 py-2.5 hover:bg-soft"><span className="font-mono font-semibold">{name}</span><span className="block text-fg3">{what}</span></a></li>
          ))}
        </ul>
      </div>
      <p className="text-fg3">Generat la {new Date(r.generat_la).toLocaleString("ro-RO")}. Parametrii sunt în data/cameras/config.json; după modificări rulează <code>npm run cameras:build</code>.</p>
    </div>
  );
}


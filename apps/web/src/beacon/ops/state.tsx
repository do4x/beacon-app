"use client";
// Operations: everything the four phones share. The live data (alerts, incidents, fan messages, the team's tasks, the
// cameras' plan, the programme) and what is open on each phone.
import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { hotspots } from "../../../../../packages/shared/cameras/heatmap.ts";
import { buildLineup, type StageLineup } from "../../../../../packages/shared/lineup.ts";
import { centroid } from "../../../../../packages/shared/geo.ts";
import { zonePressure, type ZonePressure } from "../../../../../packages/shared/pressure.ts";
import type { Alert, Incident, IncidentType } from "../../../../../packages/shared/types.ts";
import { API_URL } from "../../lib/api.ts";
import { TYPE_META, WINDOW_MIN } from "../../lib/opsLabels.ts";
import { crowdTotals, useCameras, type CamerasCtl } from "../../lib/useCameras.ts";
import { timeControl } from "../../lib/useForecast.ts";
import { useOpsData } from "../../lib/useOpsData.ts";
import { serverNow } from "../clock.ts";
import { SAMPLE_HEAT, emptyHeat } from "../heat.ts";
import { momentMs, useProgram, type Program } from "../program.ts";
import { kindMeta, kindOf } from "../labels.ts";
import { actions, useStore } from "../store.ts";
import type { Heat, OpsTab, Ops as StaffOps, Point, Task } from "../types.ts";
import { useTick } from "../ui.tsx";

export type MapTab = Exclude<OpsTab, "signals">;
export const isMapTab = (t: OpsTab): t is MapTab => t !== "signals";

/** An incident with the task made from it, or a staff task that has no incident here. */
export interface Case {
  id: string;
  incident: Incident | null;
  task: Task | null;
  kind: string;
  icon: string;
  label: string;
  type: string;
  zone: string;
  x: number | null;
  y: number | null;
  severity: 1 | 2 | 3;
  resolved: boolean;
  description: string;
  /** Names of whoever works on it. */
  workers: { id: string | null; name: string }[];
  missing: number;
  /** Just reported: the dispatcher is still looking for someone. */
  assigning: boolean;
}

export type SheetKind = "profile" | "alert" | "alerts" | "case" | "cases" | "new" | "layers" | "cameras" | "camera" | "stage" | "demo";
/** What one map shows. `item`: the alert or case in front; `frame` changes on every "look there". */
export interface MapUi { item: string | null; zone: string | null; mate: string | null; all: boolean; frame: number; heat: boolean; team: boolean; stages: boolean; zones: boolean; point: Point | null }
interface Ui {
  tab: OpsTab;
  sheet: { name: SheetKind; id?: string; tab: OpsTab } | null;
  maps: Record<MapTab, MapUi>;
  /** The phone with the 3D view (one at a time: it is heavy). */
  mode3d: MapTab | null;
  satellite: boolean;
  /** Where a new incident will be reported. */
  draft: Point | null;
  pulse: { tab: OpsTab; n: number } | null;
}
const map = (over: Partial<MapUi>): MapUi => ({ item: null, zone: null, mate: null, all: false, frame: 0, heat: true, team: false, stages: false, zones: false, point: null, ...over });

const AUTO_ASSIGN_MS = 10_000; // a new incident without a task yet: the dispatcher is still working on it
const SPOT_LIMIT = 2.5; // crowded spots are listed from this density up (persons/m²)

function casesOf(incidents: Incident[], tasks: Task[], zoneName: (id: string | null) => string): Case[] {
  const byIncident = new Map(tasks.flatMap((t) => (t.incident_id ? [[t.incident_id, t] as const] : [])));
  const known = new Set(incidents.map((i) => i.id));
  const workersOf = (t: Task) => t.assignees.filter((a) => a.role === "worker").map((a) => ({ id: a.staff_id, name: a.name }));
  const list: Case[] = incidents.map((i) => {
    const t = byIncident.get(i.id) ?? null;
    const meta = TYPE_META[i.type];
    // No task (the server restarted): the names saved with the incident are all we know.
    const workers = t ? workersOf(t) : (i.assigned_to ?? "").split(",").map((n) => n.trim()).filter(Boolean).map((name) => ({ id: null, name }));
    return {
      id: i.id, incident: i, task: t, kind: meta.kind, icon: meta.icon, label: meta.label, type: i.type, zone: zoneName(i.zone_id), x: i.x, y: i.y, severity: i.severity,
      resolved: i.status === "resolved", description: i.description, workers, missing: t && workers.length ? t.staff_still_needed : 0,
      assigning: !workers.length && (t ? t.status === "in_coada" && !t.queued_at : Date.now() - Date.parse(i.created_at) < AUTO_ASSIGN_MS),
    };
  });
  for (const t of tasks) {
    if (t.incident_id && known.has(t.incident_id)) continue;
    const meta = kindMeta(t.type), workers = workersOf(t);
    list.push({
      id: t.id, incident: null, task: t, kind: kindOf(t.type), icon: meta.icon, label: meta.label, type: t.type, zone: t.zone_name, x: t.x, y: t.y, severity: t.priority === "urgent" ? 3 : t.severity,
      resolved: t.status === "rezolvat", description: t.description, workers, missing: workers.length ? t.staff_still_needed : 0, assigning: t.status === "in_coada" && !t.queued_at,
    });
  }
  // What needs a person first, then the urgent ones, then the newest.
  const at = (c: Case) => Date.parse(c.incident?.created_at ?? c.task!.created_at);
  return list.sort((a, b) => Number(a.resolved) - Number(b.resolved) || Number(!!a.workers.length) - Number(!!b.workers.length) || b.severity - a.severity || at(b) - at(a));
}

/** The crowd as the phone map and its legend want it, from the cameras' plan at the chosen time. */
function heatOf(cams: CamerasCtl): Heat | null {
  const { plan, density, scale } = cams;
  if (!plan || !density) return null;
  const { coloane, randuri, celula_m } = plan.grid;
  return {
    scale: SAMPLE_HEAT.scale.map((c, i) => ({ ...c, upTo: scale.classes[i] && Number.isFinite(scale.classes[i].sub) ? scale.classes[i].sub : null })),
    watch: scale.watch,
    limit: SPOT_LIMIT,
    people: crowdTotals(cams).people,
    hotspots: hotspots(density, coloane, randuri, celula_m, SPOT_LIMIT).map((h) => { const [px, py] = plan.toPx(...h.at); return { x: px, y: py, max: h.max }; }),
    image: null,
  };
}

/** A request to the API server; its error text is what went wrong. */
export async function post(path: string) {
  const r = await fetch(API_URL + path, { method: "POST" });
  if (!r.ok) throw new Error(((await r.json().catch(() => null)) as { error?: string } | null)?.error ?? `${r.status} ${r.statusText}`);
}

export interface OpsCtx {
  data: ReturnType<typeof useOpsData>;
  staff: StaffOps;
  meId: string;
  alerts: Alert[];
  cases: Case[];
  /** Fan messages of the last WINDOW_MIN minutes. */
  perMin: number;
  pressure: Record<string, ZonePressure>;
  zoneName: (id: string | null) => string;
  /** Where an alert is drawn. */
  alertAt: (a: Alert) => Point | null;
  cams: CamerasCtl;
  heat: Heat;
  /** The stages at the moment shown on the map in use. */
  lineup: StageLineup[];
  program: Program | null;
  /** The moment a map shows: the chosen hour while its heat is on, else now. */
  momentOf: (tab: OpsTab) => number;
  demo: boolean;
  ui: Ui;
  setTab: (tab: OpsTab) => void;
  use: (tab: OpsTab) => void;
  open: (name: SheetKind, tab: OpsTab, id?: string) => void;
  close: () => void;
  setMap: (tab: MapTab, patch: Partial<MapUi>) => void;
  /** Bring something to the front of a map, and the map to it. */
  look: (tab: MapTab, patch: Partial<MapUi>) => void;
  setUi: (patch: Partial<Ui>) => void;
  set3d: (tab: MapTab | null) => void;
  /** After something changed on the server. */
  reload: () => Promise<unknown>;
  chat: (channelId: string) => void;
}
const Ctx = createContext<OpsCtx | null>(null);
export const useOps = () => useContext(Ctx)!;

const OLD_TABS: Record<string, OpsTab> = { alerts: "alerts", incidents: "incidents", tasks: "incidents", chat: "incidents", cameras: "cameras", signals: "signals" };
const query = () => new URLSearchParams(window.location.search);

export function OpsProvider({ children }: { children: ReactNode }) {
  useTick(5000);
  const data = useOpsData();
  const { staff, meId, liveHeat } = useStore((s) => ({ staff: s.ops, meId: s.meId, liveHeat: s.heat }));
  const cams = useCameras(true, false, true);
  const program = useProgram();
  const [ui, setState] = useState<Ui>(() => ({
    tab: OLD_TABS[query().get("tab") ?? ""] ?? "alerts",
    sheet: null,
    maps: { alerts: map({ stages: true }), incidents: map({ team: true }), cameras: map({ all: true }) },
    mode3d: null, satellite: false, draft: null, pulse: null,
  }));
  const [demo] = useState(() => query().has("demo"));
  const setUi = useCallback((patch: Partial<Ui>) => setState((s) => ({ ...s, ...patch })), []);
  const setMap = useCallback((tab: MapTab, patch: Partial<MapUi>) => setState((s) => ({ ...s, maps: { ...s.maps, [tab]: { ...s.maps[tab], ...patch } } })), []);
  const setTab = useCallback((tab: OpsTab) => setState((s) => ({ ...s, tab, pulse: s.tab === tab ? s.pulse : { tab, n: (s.pulse?.n ?? 0) + 1 } })), []);
  const look = useCallback((tab: MapTab, patch: Partial<MapUi>) => setState((s) => ({ ...s, maps: { ...s.maps, [tab]: { ...s.maps[tab], all: false, point: null, zone: null, mate: null, ...patch, frame: s.maps[tab].frame + 1 } } })), []);

  const { zones, incidents, messages } = data;
  const zoneName = useCallback((id: string | null) => zones.find((z) => z.id === id)?.name ?? "Fără zonă", [zones]);
  const alertAt = useCallback((a: Alert) => {
    if (a.evidence?.anchor) return a.evidence.anchor;
    const z = zones.find((x) => x.id === a.zone_id);
    return z && z.polygon.length >= 3 ? centroid(z.polygon) : null;
  }, [zones]);
  const recent = messages.filter((m) => Date.now() - Date.parse(m.created_at) < WINDOW_MIN * 60_000);
  const pressure = useMemo(() => Object.fromEntries(zones.map((z) => [z.id, zonePressure(z.id, recent, incidents)])), [zones, messages, recent.length, incidents]); // eslint-disable-line react-hooks/exhaustive-deps
  const alerts = useMemo(() => data.alerts.filter((a) => a.status !== "resolved"), [data.alerts]);
  const slow = Math.floor(Date.now() / 5000); // a new incident stops "assigning" by the clock
  const cases = useMemo(() => casesOf(incidents, staff.tasks, zoneName), [incidents, staff.tasks, zoneName, slow]);
  const heat = useMemo(() => heatOf(cams), [cams.plan, cams.density, cams.scale, cams.crowd, cams.down]) ?? (cams.forecast.missing ? emptyHeat(liveHeat) : liveHeat); // eslint-disable-line react-hooks/exhaustive-deps
  const step = Math.floor(serverNow() / 15_000);
  const shown = cams.forecast.moved ? timeControl(cams.forecast).ts : null;
  const momentOf = (tab: OpsTab) => (shown && isMapTab(tab) && (tab === "cameras" ? cams.layers.heat : ui.maps[tab].heat) ? momentMs(shown) : serverNow());
  const at = momentOf(ui.sheet?.tab ?? ui.tab);
  const lineup = useMemo(() => (program ? buildLineup(program.events, program.pois, program.artists, at) : []), [program, step, shown, Math.floor(at / 60_000)]); // eslint-disable-line react-hooks/exhaustive-deps

  // The camera panel moves its map: a camera, a blind zone, a suggestion.
  const { focus, plan } = cams;
  useEffect(() => { if (focus && plan) look("cameras", {}); }, [focus?.key]); // eslint-disable-line react-hooks/exhaustive-deps

  const value: OpsCtx = {
    data, staff, meId, alerts, cases, perMin: recent.length / WINDOW_MIN, pressure, zoneName, alertAt, cams, heat, lineup, program, momentOf, demo, ui, setTab, setMap, look, setUi,
    use: (tab) => setUi({ tab }),
    open: (name, tab, id) => setUi({ sheet: { name, tab, id } }),
    close: () => setUi({ sheet: null }),
    set3d: (tab) => { if (tab && tab !== "cameras") { const { heat: on } = ui.maps[tab]; cams.setView("crowd"); cams.setLayers((l) => ({ ...l, heat: on })); } setUi({ mode3d: tab }); },
    reload: () => Promise.all([data.reload(), actions.refresh()]),
    chat: (id) => { setUi({ sheet: null }); void actions.lookInto(id); },
  };
  return <Ctx.Provider value={value}>{children}</Ctx.Provider>;
}

export const INCIDENT_KINDS = Object.keys(TYPE_META) as IncidentType[];

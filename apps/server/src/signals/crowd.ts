// Crowd watch: turns the camera heatmap and its forecast into work for the staff.
//   now      cameras count >= the alert threshold (5 people/m²)  -> incident, auto-assigned by staff/dispatch.ts
//   forecast the threshold is predicted in 10 / 20 / 30 min      -> alert with a "Trimite echipa" button: a person decides,
//            because the model also raises false alarms
// One open incident per place and one open forecast alert per zone. Does nothing while the prediction server is off.
import { randomUUID } from "node:crypto";
import { readFileSync } from "node:fs";
import path from "node:path";
import type { Alert, Incident } from "../../../../packages/shared/types.ts";
import { centroid, distancePx, zoneForPoint } from "../../../../packages/shared/geo.ts";
import { hotspots } from "../../../../packages/shared/cameras/heatmap.ts";
import { cache } from "../data.ts";
import { db } from "../db.ts";
import { DATA_DIR, env } from "../env.ts";
import { ForecastError, getForecast, type Forecast } from "../forecast.ts";
import { insertIncident, memory } from "../store.ts";
import { alertsMemory } from "./engine.ts";

export const FORECAST_KIND = "crowd_forecast";
const HORIZONS = [10, 20, 30];
const MIN_CELLS = 4; // 100 m²: smaller spots are noise
const SAME_PLACE_M = 60;
const COOLDOWN_MIN = 10; // after someone resolves it, before it may be raised again
const TEAM = 3;
const EXPIRED = "nu mai e prezisă";

export interface Spot { x: number; y: number; density: number; area_m2: number; zone_id: string; zone: string }
let running = false;
let lastRun: { at: string; now: Spot[]; forecast: (Spot & { minutes: number })[]; error: string | null } | null = null;
export const crowdStatus = () => lastRun;

let plan: { cols: number; rows: number; cell: number; toPx: (x: number, y: number) => { x: number; y: number } } | null = null;
function loadPlan() {
  if (plan) return plan;
  const read = (f: string) => JSON.parse(readFileSync(path.join(DATA_DIR, "cameras", f), "utf8"));
  const grid = read("grid.json"), { px_pe_m: s, origine_px: [ox, oy] } = read("scene.json").harta;
  return (plan = { cols: grid.coloane, rows: grid.randuri, cell: grid.celula_m, toPx: (x, y) => ({ x: Math.round(ox + x * s), y: Math.round(oy - y * s) }) });
}

/** Places at or above the alert threshold, densest first. Positions are image pixels, at the densest cell. */
export function findSpots(snap: Forecast): Spot[] {
  const { cols, rows, cell, toPx } = loadPlan();
  const d = new Float32Array(cols * rows).fill(NaN);
  for (const [id, v] of Object.entries(snap.densitate_celule_m2)) {
    const m = /^r(\d+)c(\d+)$/.exec(id);
    if (m) d[Number(m[1]) * cols + Number(m[2])] = v;
  }
  return hotspots(d, cols, rows, cell, snap.prag_alerta_pers_m2).filter((h) => h.cells.length >= MIN_CELLS).flatMap((h) => {
    const p = toPx(((h.maxCell % cols) + 0.5) * cell, (Math.floor(h.maxCell / cols) + 0.5) * cell);
    // Far from every zone: still a danger, so it is named after the nearest one.
    const zone = zoneForPoint(p.x, p.y, cache.zones) ??
      cache.zones.filter((z) => z.polygon.length).sort((a, b) => distancePx(p, centroid(a.polygon)) - distancePx(p, centroid(b.polygon)))[0];
    return zone ? [{ ...p, density: h.max, area_m2: h.cells.length * cell * cell, zone_id: zone.id, zone: zone.name }] : [];
  });
}

const near = (a: { x: number; y: number }, b: { x?: number | null; y?: number | null }) =>
  b.x != null && b.y != null && distancePx(a, { x: b.x, y: b.y }) * env.pxToM <= SAME_PLACE_M;
const ro = (n: number) => n.toLocaleString("ro-RO", { maximumFractionDigits: 1 });

/** Open rows, plus the ones resolved within the cooldown. */
async function recentRows() {
  const since = Date.now() - COOLDOWN_MIN * 60_000;
  const keep = (r: { status: string; updated_at?: string | null }) => r.status !== "resolved" || Date.parse(r.updated_at ?? "") >= since;
  if (!db) {
    return {
      incidents: (memory.incidents as (Incident & { updated_at?: string })[]).filter((i) => i.type === "crowd" && keep(i)) as Incident[],
      alerts: alertsMemory.filter((a) => a.kind === FORECAST_KIND && keep(a)),
    };
  }
  const or = `status.neq.resolved,updated_at.gte.${new Date(since).toISOString()}`;
  const [i, a] = await Promise.all([
    db.from("incidents").select("*").eq("type", "crowd").or(or),
    db.from("alerts").select("*").eq("kind", FORECAST_KIND).or(or),
  ]);
  if (i.error || a.error) throw i.error ?? a.error;
  return { incidents: i.data as Incident[], alerts: a.data as Alert[] };
}

async function patchAlert(a: Alert, patch: Partial<Alert>) {
  const update = { ...patch, updated_at: new Date().toISOString() };
  if (db) {
    const r = await db.from("alerts").update(update).eq("id", a.id).neq("status", "resolved");
    if (r.error) throw r.error;
  } else if (a.status !== "resolved") Object.assign(a, update);
}

export async function runCrowdWatch(): Promise<void> {
  if (running) return;
  running = true;
  try {
    const at = new Date().toISOString();
    let current: Forecast;
    const ahead: { minutes: number; snap: Forecast }[] = [];
    let complete = true;
    try {
      current = await getForecast({ plus: 0 });
    } catch (err) {
      if (!(err instanceof ForecastError)) throw err;
      lastRun = { at, now: [], forecast: [], error: err.message };
      return;
    }
    for (const minutes of HORIZONS) {
      try { ahead.push({ minutes, snap: await getForecast({ plus: minutes }) }); } catch (err) {
        if (!(err instanceof ForecastError)) throw err;
        if (err.status !== 400) complete = false; // 400 = the festival is closed by then
      }
    }
    // Only a camera reading may send people by itself. Without a fresh one, "now" is also just a forecast.
    const nowSpots = current.predictie?.sursa === "live" ? findSpots(current) : [];
    const { incidents, alerts } = await recentRows();

    for (const s of nowSpots) {
      if (incidents.some((i) => near(s, i))) continue;
      const inc = await insertIncident({
        type: "crowd", severity: 3, source: "ai_alert", simulated: current.simulat, reporter_id: "ai", x: s.x, y: s.y,
        description: `Aglomerație periculoasă în ${s.zone}: ${ro(s.density)} pers/m² pe ~${s.area_m2} m², din camere${current.simulat ? " (date simulate)" : ""}.`,
      });
      incidents.push(inc);
      console.log(`[crowd] INCIDENT @ ${s.zone_id}: ${ro(s.density)} pers/m²`);
    }

    // First horizon that crosses the threshold, one per zone, skipping places that already have people on the way.
    const predicted = new Map<string, Spot & { minutes: number }>();
    for (const { minutes, snap } of ahead) {
      for (const s of findSpots(snap)) {
        if (!predicted.has(s.zone_id) && !incidents.some((i) => near(s, i))) predicted.set(s.zone_id, { ...s, minutes });
      }
    }
    if (complete) {
      for (const a of alerts) if (a.status !== "resolved" && !predicted.has(a.zone_id)) await patchAlert(a, { status: "resolved", assigned_to: EXPIRED });
    }
    for (const s of predicted.values()) {
      const message = `În ~${s.minutes} min: risc de aglomerare în ${s.zone} (până la ${ro(s.density)} pers/m²).`;
      const evidence = {
        window_min: s.minutes, counts: {}, message_ids: [], anchor: { x: s.x, y: s.y },
        summary: `Predicție LightGBM, nu măsurătoare: ~${s.area_m2} m² peste ${ro(current.prag_alerta_pers_m2)} pers/m²${current.simulat ? " · antrenat pe date simulate" : ""}`,
      };
      const open = alerts.find((a) => a.zone_id === s.zone_id && a.status !== "resolved");
      if (open) { await patchAlert(open, { message, evidence }); continue; }
      if (alerts.some((a) => a.zone_id === s.zone_id && a.assigned_to !== EXPIRED)) continue; // just handled by someone
      const row = {
        zone_id: s.zone_id, kind: FORECAST_KIND, message, evidence, status: "open" as const, simulated: current.simulat,
        suggested_action: `Trimite ${TEAM} oameni de la securitate în ${s.zone} înainte să se aglomereze.`,
      };
      if (db) {
        const r = await db.from("alerts").insert(row);
        if (r.error && r.error.code !== "23505") throw r.error; // 23505 = already open
      } else alertsMemory.unshift({ ...row, id: randomUUID(), created_at: at, assigned_to: null });
      console.log(`[crowd] FORECAST @ ${s.zone_id}: ${message}`);
    }
    lastRun = { at, now: nowSpots, forecast: [...predicted.values()], error: null };
  } finally {
    running = false;
  }
}

/** "Trimite echipa" on a forecast alert: closes the alert and opens an incident, which is auto-assigned. Null = already handled. */
export async function dispatchForecastAlert(id: string): Promise<Incident | null> {
  const claim = { status: "resolved" as const, assigned_to: "echipă trimisă", updated_at: new Date().toISOString() };
  let alert: (Alert & { simulated?: boolean }) | undefined;
  if (db) {
    // Conditional update, so two coordinators pressing at once send one team.
    const r = await db.from("alerts").update(claim).eq("id", id).eq("kind", FORECAST_KIND).neq("status", "resolved").select();
    if (r.error) throw r.error;
    alert = r.data[0];
  } else {
    alert = alertsMemory.find((a) => a.id === id && a.kind === FORECAST_KIND && a.status !== "resolved");
    if (alert) Object.assign(alert, claim);
  }
  if (!alert) return null;
  try {
    return await insertIncident({
      type: "crowd", severity: 2, source: "ai_alert", simulated: alert.simulated, reporter_id: "ai", staff_required: TEAM,
      x: alert.evidence.anchor?.x, y: alert.evidence.anchor?.y, description: `Preventiv. ${alert.message}`,
    });
  } catch (err) { // no incident: give the alert back
    const undo = { status: "open" as const, assigned_to: null };
    if (db) await db.from("alerts").update(undo).eq("id", id);
    else Object.assign(alert, undo);
    throw err;
  }
}

export function startCrowdWatch() {
  const tick = () => runCrowdWatch().catch((err) => console.error("[crowd] run failed:", (err as Error).message ?? err));
  setTimeout(tick, 10_000).unref(); // the prediction server needs a few seconds to load its models
  setInterval(tick, env.signalIntervalSec * 1000).unref();
  console.log(`[crowd] every ${env.signalIntervalSec}s, predictions from ${env.forecastUrl}`);
}

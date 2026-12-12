// Loads the walk grid once and answers walking routes / distances (cached).
import { existsSync, readFileSync } from "node:fs";
import path from "node:path";
import { distancePx } from "../../../packages/shared/geo.ts";
import { findRoute, type Route, type WalkGrid } from "../../../packages/shared/route.ts";
import { DATA_DIR, env } from "./env.ts";

let grid: WalkGrid | null | undefined;

function loadGrid(): WalkGrid | null {
  if (grid !== undefined) return grid;
  const bin = path.join(DATA_DIR, "walkgrid.bin");
  const meta = path.join(DATA_DIR, "walkgrid.json");
  if (!existsSync(bin) || !existsSync(meta)) {
    console.warn("[route] data/walkgrid.bin missing (node scripts/map3d/build-walkgrid.ts): using straight lines");
    return (grid = null);
  }
  const m = JSON.parse(readFileSync(meta, "utf8")) as { cell: number; width: number; height: number; x0?: number; y0?: number };
  grid = { cell: m.cell, width: m.width, height: m.height, x0: m.x0 ?? 0, y0: m.y0 ?? 0, data: new Uint8Array(readFileSync(bin)) };
  return grid;
}

const cache = new Map<string, Route | null>();

export function walkingRoute(from: { x: number; y: number }, to: { x: number; y: number }): Route | null {
  const g = loadGrid();
  if (!g) return null;
  const key = `${Math.round(from.x / g.cell)},${Math.round(from.y / g.cell)}>${Math.round(to.x / g.cell)},${Math.round(to.y / g.cell)}`;
  if (cache.has(key)) return cache.get(key)!;
  const r = findRoute(g, from, to);
  if (cache.size > 2000) cache.clear();
  cache.set(key, r);
  return r;
}

/** Walking distance in metres (route length), falling back to the straight line. */
export function walkingMeters(from: { x: number; y: number }, to: { x: number; y: number }): number {
  const r = walkingRoute(from, to);
  return Math.round((r ? r.lengthPx : distancePx(from, to)) * env.pxToM);
}

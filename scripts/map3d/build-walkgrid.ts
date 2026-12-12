// Builds the walking grid used for routes (data/walkgrid.bin + data/walkgrid.json) from the official NIBIRU map
// geometry (data/cameras/official-map.json), not from the colours of the illustration (the older
// scripts/build-walkgrid.py did that). One byte per CELL x CELL block of map pixels:
//   0 = blocked (buildings, stages, rides, planets, the railway, ground outside the mapped surfaces)
//   1 = walkway (paths, plazas, terraces, concrete, the floor of the Arena / Beer Garden, the gates)   -> preferred
//   4 = lawn (grass, sand, sport courts)                                                               -> walkable, costlier
// The grid covers the extended map frame (the old 3840 x 2016 image plus the real parking, bus stop and camping
// to the north and west), so its origin is negative: see `x0`, `y0` in walkgrid.json.
//
// Ground that no official surface covers is blocked: the official surfaces cover the whole festival ground (only
// ~120 cells of slivers between neighbouring surfaces are left over, and those are filled in as lawn), so whatever
// is uncovered lies outside the festival (fields between the access roads, the sea side, the town).
// Not in the official data, so not modelled: fences and the exact gate lines. The one thing added by hand is the
// link between the Camping field and the plaza in front of Poarta Acces 1 (see APPROX_LINKS).
//
//   node scripts/map3d/build-walkgrid.ts            write data/walkgrid.bin + data/walkgrid.json
//   node scripts/map3d/build-walkgrid.ts --check    also check that every placed POI reaches the grid and print test routes
//   node scripts/map3d/build-walkgrid.ts --dry      build and report, write nothing
import fs from "node:fs";
import path from "node:path";
import { findRoute, type WalkGrid } from "../../packages/shared/route.ts";

const ROOT = path.resolve(import.meta.dirname, "../..");
const readJson = (p: string) => JSON.parse(fs.readFileSync(path.join(ROOT, p), "utf8"));

type Pt = [number, number];
interface Official {
  cladiri: { id: string; nume: string | null; model: string | null; inaltime_m: number | null; poligon: Pt[] }[];
  sfere: { id: string; x: number; y: number; tip: string; inaltime_m: number | null }[];
  suprafete: { id: string; tip: string; poligon: Pt[][] }[];
}
const official = readJson("data/cameras/official-map.json") as Official;
const harta = readJson("data/cameras/config.json").harta as { px_pe_m: number; rotatie_fata_de_nord_deg: number; tx: number; ty: number };

// ---------- frame ----------
/** Extended map frame in image pixels (old frame: 0..3840 x 0..2016). */
const FRAME = { x0: -864, y0: -1344, x1: 3840, y1: 2016 };
const CELL = 6; // px per cell (~1.6 m)
const SUB = 3; // sub-samples per cell side (2 px each)
const GW = (FRAME.x1 - FRAME.x0) / CELL, GH = (FRAME.y1 - FRAME.y0) / CELL;
const SW = GW * SUB, SH = GH * SUB, STEP = CELL / SUB;

const s = harta.px_pe_m, th = (harta.rotatie_fata_de_nord_deg * Math.PI) / 180, co = Math.cos(th), sn = Math.sin(th);
/** Official metres (east, north) -> image pixels. */
const toPx = ([e, n]: Pt): Pt => [harta.tx + s * (co * e - sn * n), harta.ty - s * (sn * e + co * n)];

// ---------- rasteriser (even-odd scanline fill on the sub-sample grid) ----------
const newMask = () => new Uint8Array(SW * SH);
function fill(mask: Uint8Array, ringsPx: Pt[][], value = 1) {
  let yMin = Infinity, yMax = -Infinity;
  for (const r of ringsPx) for (const p of r) { yMin = Math.min(yMin, p[1]); yMax = Math.max(yMax, p[1]); }
  const j0 = Math.max(0, Math.floor((yMin - FRAME.y0) / STEP)), j1 = Math.min(SH - 1, Math.ceil((yMax - FRAME.y0) / STEP));
  const xs: number[] = [];
  for (let j = j0; j <= j1; j++) {
    const y = FRAME.y0 + (j + 0.5) * STEP;
    xs.length = 0;
    for (const r of ringsPx) {
      for (let i = 0, k = r.length - 1; i < r.length; k = i++) {
        const [xa, ya] = r[k], [xb, yb] = r[i];
        if (ya > y !== yb > y) xs.push(xa + ((y - ya) * (xb - xa)) / (yb - ya));
      }
    }
    xs.sort((a, b) => a - b);
    for (let q = 0; q + 1 < xs.length; q += 2) {
      const i0 = Math.max(0, Math.ceil((xs[q] - FRAME.x0) / STEP - 0.5)), i1 = Math.min(SW - 1, Math.floor((xs[q + 1] - FRAME.x0) / STEP - 0.5));
      for (let i = i0; i <= i1; i++) mask[j * SW + i] = value;
    }
  }
}
const ringPx = (r: Pt[]) => r.map(toPx);
const circle = (cx: number, cy: number, rPx: number, n = 20): Pt[] => Array.from({ length: n }, (_, i) => [cx + rPx * Math.cos((i / n) * 2 * Math.PI), cy + rPx * Math.sin((i / n) * 2 * Math.PI)] as Pt);
const rect = (x0: number, y0: number, x1: number, y1: number): Pt[] => [[x0, y0], [x1, y0], [x1, y1], [x0, y1]];

// ---------- what each official thing means for walking ----------
const WALK_SURFACES = new Set(["alee", "piațetă", "terasă", "beton"]);
const LAWN_SURFACES = new Set(["iarbă", "nisip"]);
/** Fenced areas you walk inside (the fence itself is not modelled: the official data has no gate positions). */
const FLOOR_MODELS = new Set(["perimeter", "dedicat"]);
/** Courts and the roller rink: reachable, but routes should go around them. */
const COURT_MODELS = new Set(["court_b", "court_p", "skate"]);
/** Structures you walk through or under: the two gates (arch, canopies) and the shade sails of Mina Square. */
const PASS_THROUGH = new Set(["nib-156", "nib-008", "nib-004"]);
/** Camping is a field, not a building (its footprint is also a grass surface). */
const OPEN_FIELDS = new Set(["nib-351"]);
/**
 * Level crossings over the railway, in image pixels. The first is the one the illustration draws (same rectangle as
 * scripts/build-walkgrid.py); wherever an official path surface lies across the rails is a crossing too.
 * A crossing only opens the rails: it does not turn the ground beside them into a walkway.
 */
const CROSSINGS: [number, number, number, number][] = [[1344, 490, 1533, 550]];
/**
 * Approximate links (image pixels, lawn cost): connections the official data does not have but people do walk.
 * Camping: the official map has the field but no path to it; the illustration draws the camping as open grass that
 * reaches the plaza in front of Poarta Acces 1, so the field is joined to that plaza with a straight strip.
 */
const APPROX_LINKS: { name: string; from: Pt; to: Pt; widthPx: number }[] = [
  { name: "Camping - Poarta Acces 1", from: [1750, -185], to: [1750, 462], widthPx: 30 },
];
/** Uncovered pockets enclosed by surfaces, up to this many cells (~130 m2), are slivers between surfaces: lawn. */
const MAX_GAP_CELLS = 50;

const walk = newMask(), lawn = newMask(), rail = newMask(), blocked = newMask(), floor = newMask(), court = newMask();
for (const sf of official.suprafete) {
  const rings = sf.poligon.map(ringPx);
  if (WALK_SURFACES.has(sf.tip)) fill(walk, rings);
  else if (LAWN_SURFACES.has(sf.tip)) fill(lawn, rings);
  else if (sf.tip === "sine") fill(rail, rings);
}
for (const b of official.cladiri) {
  const ring = [ringPx(b.poligon)];
  if (PASS_THROUGH.has(b.id)) fill(floor, ring);
  else if (OPEN_FIELDS.has(b.id)) continue;
  else if (b.model && FLOOR_MODELS.has(b.model)) fill(floor, ring);
  else if (b.model && COURT_MODELS.has(b.model)) fill(court, ring);
  else fill(blocked, ring);
}
for (const sp of official.sfere) {
  // planets and domes: `inaltime_m` is the diameter of a planet, the height (= radius) of a dome
  const r = sp.tip === "dome" ? (sp.inaltime_m ?? 6) : (sp.inaltime_m ?? 3) / 2;
  const [cx, cy] = toPx([sp.x, sp.y]);
  fill(blocked, [circle(cx, cy, r * s)]);
}
const crossing = newMask();
for (const [x0, y0, x1, y1] of CROSSINGS) fill(crossing, [rect(x0, y0, x1, y1)]);
const link = newMask();
for (const l of APPROX_LINKS) {
  const dx = l.to[0] - l.from[0], dy = l.to[1] - l.from[1], len = Math.hypot(dx, dy) || 1;
  const nx = (-dy / len) * (l.widthPx / 2), ny = (dx / len) * (l.widthPx / 2);
  fill(link, [[[l.from[0] + nx, l.from[1] + ny], [l.to[0] + nx, l.to[1] + ny], [l.to[0] - nx, l.to[1] - ny], [l.from[0] - nx, l.from[1] - ny]]]);
}

// ---------- cells ----------
const grid = new Uint8Array(GW * GH);
/** Cells that nothing covers: no surface, no building, no rails. */
const bare = new Uint8Array(GW * GH);
const N = SUB * SUB;
for (let cy = 0; cy < GH; cy++) {
  for (let cx = 0; cx < GW; cx++) {
    let nWalk = 0, nLawn = 0, nBlocked = 0, nRail = 0, nFloor = 0, nCourt = 0, nCross = 0, nLink = 0;
    for (let dy = 0; dy < SUB; dy++) {
      for (let dx = 0; dx < SUB; dx++) {
        const k = (cy * SUB + dy) * SW + cx * SUB + dx;
        nWalk += walk[k]; nLawn += lawn[k]; nBlocked += blocked[k]; nRail += rail[k]; nFloor += floor[k]; nCourt += court[k]; nCross += crossing[k]; nLink += link[k];
      }
    }
    let v = 0;
    if (nBlocked * 2 > N) v = 0; // a building wins over the terrace it stands on
    else if (nRail * 2 > N) v = nWalk * 2 > N || nCross * 2 > N ? 1 : 0; // rails: only where a path or a crossing lies across them
    else if (nCourt * 2 > N) v = 4;
    else if (nFloor * 2 > N) v = 1;
    else if (nWalk * 2 >= N) v = 1;
    else if ((nWalk + nLawn) * 5 >= N * 3) v = 4;
    else if (nLink * 2 > N) v = 4;
    else bare[cy * GW + cx] = 1;
    grid[cy * GW + cx] = v;
  }
}

// ---------- slivers between surfaces: small enclosed pockets of uncovered ground become lawn ----------
let gapCells = 0, gapCount = 0;
{
  const seen = new Uint8Array(grid.length);
  const stack: number[] = [];
  for (let i = 0; i < grid.length; i++) {
    if (!bare[i] || seen[i]) continue;
    const cells: number[] = [];
    seen[i] = 1;
    stack.push(i);
    while (stack.length) {
      const c = stack.pop()!;
      cells.push(c);
      const x = c % GW, y = (c / GW) | 0;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        const ni = ny * GW + nx;
        if (bare[ni] && !seen[ni]) { seen[ni] = 1; stack.push(ni); }
      }
    }
    if (cells.length > MAX_GAP_CELLS) continue;
    for (const c of cells) grid[c] = 4;
    gapCells += cells.length;
    gapCount++;
  }
}

// ---------- keep only the largest connected region (8-connected, no corner cutting), like the old script ----------
function largestComponent(g: Uint8Array) {
  const lab = new Int32Array(g.length);
  const sizes = [0];
  const stack: number[] = [];
  for (let i = 0; i < g.length; i++) {
    if (!g[i] || lab[i]) continue;
    const id = sizes.length;
    let n = 0;
    lab[i] = id;
    stack.push(i);
    while (stack.length) {
      const c = stack.pop()!;
      n++;
      const x = c % GW, y = (c / GW) | 0;
      for (let dy = -1; dy <= 1; dy++) for (let dx = -1; dx <= 1; dx++) {
        if (!dx && !dy) continue;
        const nx = x + dx, ny = y + dy;
        if (nx < 0 || ny < 0 || nx >= GW || ny >= GH) continue;
        const ni = ny * GW + nx;
        if (!g[ni] || lab[ni]) continue;
        if (dx && dy && (!g[y * GW + nx] || !g[ny * GW + x])) continue; // same rule as findRoute
        lab[ni] = id;
        stack.push(ni);
      }
    }
    sizes.push(n);
  }
  let keep = 1;
  for (let k = 2; k < sizes.length; k++) if (sizes[k] > sizes[keep]) keep = k;
  let dropped = 0;
  for (let i = 0; i < g.length; i++) if (g[i] && lab[i] !== keep) { g[i] = 0; dropped++; }
  return { kept: sizes[keep] ?? 0, dropped, regions: sizes.length - 1 };
}
const comp = largestComponent(grid);

let nW = 0, nL = 0;
for (const v of grid) { if (v === 1) nW++; else if (v === 4) nL++; }
const pct = (n: number) => `${((100 * n) / grid.length).toFixed(1)}%`;
console.log(`grid ${GW}x${GH} (origin ${FRAME.x0}, ${FRAME.y0}; cell ${CELL} px): walkway ${pct(nW)}, lawn ${pct(nL)}, blocked ${pct(grid.length - nW - nL)}`);
console.log(`  uncovered slivers filled as lawn: ${gapCells} cells in ${gapCount} pockets; kept the largest of ${comp.regions} regions (${comp.kept} cells, dropped ${comp.dropped})`);

const meta = {
  cell: CELL, width: GW, height: GH, x0: FRAME.x0, y0: FRAME.y0, costs: { blocked: 0, walkway: 1, lawn: 4 },
  sursa: "data/cameras/official-map.json (scripts/map3d/build-walkgrid.ts)",
  legaturi_aproximative: APPROX_LINKS.map((l) => ({ nume: l.name, de_la: l.from, la: l.to, latime_px: l.widthPx })),
};
const args = new Set(process.argv.slice(2));
const dump = process.argv.indexOf("--dump");
if (dump > 0) fs.writeFileSync(process.argv[dump + 1], grid); // raw copy for previews
if (!args.has("--dry")) {
  fs.writeFileSync(path.join(ROOT, "data/walkgrid.bin"), grid);
  fs.writeFileSync(path.join(ROOT, "data/walkgrid.json"), JSON.stringify(meta, null, 1) + "\n");
  console.log("wrote data/walkgrid.bin, data/walkgrid.json");
}

// ---------- checks ----------
if (args.has("--check")) {
  const g: WalkGrid = { cell: CELL, width: GW, height: GH, x0: FRAME.x0, y0: FRAME.y0, data: grid };
  const pois = (readJson("data/pois.json") as { id: string; name: string; x: number | null; y: number | null }[]).filter((p) => p.x != null && p.y != null) as { id: string; name: string; x: number; y: number }[];
  const cellOf = (x: number, y: number) => [Math.floor((x - FRAME.x0) / CELL), Math.floor((y - FRAME.y0) / CELL)];
  /** Distance in metres from a point to the nearest walkable cell (Chebyshev rings, like snap()). */
  const reach = (x: number, y: number) => {
    const [cx, cy] = cellOf(x, y);
    for (let r = 0; r <= 60; r++) {
      for (let dy = -r; dy <= r; dy++) for (let dx = -r; dx <= r; dx++) {
        if (Math.max(Math.abs(dx), Math.abs(dy)) !== r) continue;
        const nx = cx + dx, ny = cy + dy;
        if (nx >= 0 && ny >= 0 && nx < GW && ny < GH && grid[ny * GW + nx]) return (r * CELL) / s;
      }
    }
    return Infinity;
  };
  const far = pois.map((p) => ({ p, d: reach(p.x, p.y) })).filter((q) => q.d > 25).sort((a, b) => b.d - a.d);
  console.log(`POIs: ${pois.length} placed; ${far.length} are more than 25 m from a walkable cell`);
  for (const q of far) console.log(`  ${q.p.id} (${q.p.name}) [${q.p.x}, ${q.p.y}]: ${Number.isFinite(q.d) ? q.d.toFixed(0) + " m" : "none within 60 cells"}`);
  const gate1 = pois.find((p) => p.id === "entry-vest");
  let unreachable = 0;
  if (gate1) for (const p of pois) if (!findRoute(g, gate1, p)) { unreachable++; console.log(`  no route: ${gate1.id} -> ${p.id} (${p.name})`); }
  console.log(`routes from ${gate1?.id ?? "?"} to every POI: ${pois.length - unreachable} ok, ${unreachable} missing`);
  const pairs: [string, string][] = [
    ["entry-vest", "loc-b"], ["transport-bus", "entry-vest"], ["entry-est", "loc-scena-02"], ["parking-1", "loc-a"],
    ["parking-2", "entry-vest"], ["parking-2", "loc-b"], ["exp-camping", "loc-a"], ["transport-gara", "loc-a"], ["entry-est", "entry-vest"],
  ];
  for (const [a, b] of pairs) {
    const pa = pois.find((p) => p.id === a), pb = pois.find((p) => p.id === b);
    if (!pa || !pb) { console.log(`  route ${a} -> ${b}: POI missing`); continue; }
    const r = findRoute(g, pa, pb);
    const straight = Math.hypot(pa.x - pb.x, pa.y - pb.y) / s;
    console.log(`  route ${a} -> ${b}: ${r ? `${(r.lengthPx / s).toFixed(0)} m on foot (${straight.toFixed(0)} m in a straight line), ${r.points.length} points` : "NO ROUTE"}`);
  }
}

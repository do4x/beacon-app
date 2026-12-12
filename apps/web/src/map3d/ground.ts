// The ground of the festival: a base of dry fields out to the horizon, the flat surroundings (sea, beach, roads,
// fields, the railway beyond the official strip; see env-flat.ts) and the 159 official ground surfaces with
// procedural textures in metre tiling.
//
// Everything flat lies at y = 0 and is drawn painter-style: no depth writes, a negative renderOrder per layer, so
// coplanar layers never flicker and the models drawn afterwards always cover the ground. The official surfaces
// overlap each other both ways (path over grass and grass over path), so they are drawn in the order of the
// official data, like the official map: each surface gets layer = 1 + the highest layer of the earlier surfaces it
// overlaps, and the surfaces of one layer and one texture are merged into one mesh (few draw calls).
import * as THREE from "three";
import { buildFlatSurroundings } from "./env-flat.ts";
import {
  FlatBuilder, clipRing, createHaze, disposeWithGeometry, groundMaterial, hazeUpdater, metreUV, pxLeftOf,
  texAsphalt, texBrick, texConcrete, texDeck, texDryGrass, texGrass, texGravel, texMacro, texPavers, texPlaza, texSand,
  texTracks, texBallast,
} from "./env-kit.ts";
import type { GroundTex, HazeUniforms } from "./env-kit.ts";
import { orientedBox, pointInRing } from "./frame.ts";
import type { BuildCtx, Ring, Surface, SurfaceType } from "./types.ts";

/** Average colour of each official surface type as drawn (for legends), and the official stacking hint. */
export const SURFACE_STYLE: Record<SurfaceType, { color: string; order: number }> = {
  "nisip": { color: "#e2d1a6", order: 1 },
  "iarbă": { color: "#71994a", order: 2 },
  "beton": { color: "#c6c3bb", order: 3 },
  "alee": { color: "#bcb7ae", order: 4 },
  "piațetă": { color: "#c9c3b7", order: 5 },
  "terasă": { color: "#9c958c", order: 6 },
  "sine": { color: "#76706a", order: 7 },
};

/** Render orders of the ground (all negative: drawn before every model, also in the preview tools). */
export const ORDER = { base: -200, decorFlat: -190, official: -150, officialMax: -20 } as const;

type Cls = "grass" | "drygrass" | "pavers" | "plaza" | "brick" | "asphalt" | "gravel" | "sand" | "deck" | "concrete" | "ballast";
const CLS_ORDER: Cls[] = ["drygrass", "grass", "sand", "gravel", "concrete", "asphalt", "pavers", "plaza", "brick", "deck", "ballast"];

/** Ids drawn as asphalt: the access roads and the paths noted "Asfalt", the Arena floor. */
const ASPHALT = new Set(["surf-108", "surf-162", "surf-163", "surf-164", "surf-165", "surf-166", "surf-168", "surf-169"]);
/** Brick-red paving at Poarta Acces 1. */
const BRICK = new Set(["surf-049"]);
/** Dry grass of the camping field. */
const DRY = new Set(["surf-152"]);
/** surf-095 is gravel under the amusement park (west of this image x) and a strip of sand further east. */
const GRAVEL_SPLIT = { id: "surf-095", px: 2150 };

function classOf(s: Surface): Cls {
  if (ASPHALT.has(s.id) || /asfalt/i.test(s.nota ?? "")) return "asphalt";
  if (BRICK.has(s.id)) return "brick";
  if (DRY.has(s.id)) return "drygrass";
  switch (s.tip) {
    case "iarbă": return "grass";
    case "alee": return "pavers";
    case "piațetă": return "plaza";
    case "terasă": return "deck";
    case "beton": return "concrete";
    case "nisip": return "sand";
    case "sine": return "ballast";
    default: return "concrete";
  }
}

const TEX: Record<Cls, () => GroundTex> = {
  grass: texGrass, drygrass: texDryGrass, pavers: texPavers, plaza: texPlaza, brick: texBrick, asphalt: texAsphalt,
  gravel: texGravel, sand: texSand, deck: texDeck, concrete: texConcrete, ballast: texBallast,
};
/** Large-scale variation per texture (lawns and fields vary much more than paving). */
const MACRO: Record<Cls, number> = {
  grass: 0.14, drygrass: 0.2, pavers: 0.05, plaza: 0.05, brick: 0.06, asphalt: 0.07, gravel: 0.06, sand: 0.08, deck: 0.04, concrete: 0.07, ballast: 0.06,
};
/** Textures laid along the surface's long axis (paving follows the path). */
const ALONG = new Set<Cls>(["pavers", "plaza", "brick", "deck", "concrete"]);

// ---------- overlap of two official outlines (interiors sharing area; touching edges do not count) ----------

type Box = [number, number, number, number];
const bbox = (r: Ring): Box => {
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const [x, y] of r) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
  return [x0, y0, x1, y1];
};
const signedArea = (r: Ring) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };
function distToRing(r: Ring, x: number, y: number): number {
  let d = Infinity;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [ax, ay] = r[j], [bx, by] = r[i], dx = bx - ax, dy = by - ay, l2 = dx * dx + dy * dy || 1e-12;
    const t = Math.max(0, Math.min(1, ((x - ax) * dx + (y - ay) * dy) / l2));
    d = Math.min(d, Math.hypot(ax + dx * t - x, ay + dy * t - y));
  }
  return d;
}
/** Points just inside a ring: the middle of each edge moved inwards a little. */
function innerPoints(r: Ring): [number, number][] {
  const sgn = signedArea(r) >= 0 ? 1 : -1, out: [number, number][] = [];
  for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[(i + 1) % r.length], dx = q[0] - p[0], dy = q[1] - p[1], l = Math.hypot(dx, dy);
    if (l < 1e-3) continue;
    const k = Math.min(0.08, l * 0.25);
    // the inside of a counter-clockwise ring is to the left of each edge
    out.push([(p[0] + q[0]) / 2 - (dy / l) * k * sgn, (p[1] + q[1]) / 2 + (dx / l) * k * sgn]);
  }
  return out;
}
function overlaps(a: Ring, b: Ring, ba: Box, bb: Box): boolean {
  if (ba[2] <= bb[0] || bb[2] <= ba[0] || ba[3] <= bb[1] || bb[3] <= ba[1]) return false;
  const eps = 1e-6;
  for (let i = 0; i < a.length; i++) {
    const p = a[i], q = a[(i + 1) % a.length];
    for (let j = 0; j < b.length; j++) {
      const r = b[j], s = b[(j + 1) % b.length];
      const d = (q[0] - p[0]) * (s[1] - r[1]) - (q[1] - p[1]) * (s[0] - r[0]);
      if (Math.abs(d) < 1e-12) continue;
      const t = ((r[0] - p[0]) * (s[1] - r[1]) - (r[1] - p[1]) * (s[0] - r[0])) / d;
      const u = ((r[0] - p[0]) * (q[1] - p[1]) - (r[1] - p[1]) * (q[0] - p[0])) / d;
      if (t > eps && t < 1 - eps && u > eps && u < 1 - eps) return true;
    }
  }
  for (const [x, y] of innerPoints(a)) if (pointInRing(b, x, y) && distToRing(b, x, y) > 0.01) return true;
  for (const [x, y] of innerPoints(b)) if (pointInRing(a, x, y) && distToRing(a, x, y) > 0.01) return true;
  return false;
}

// ---------- build ----------

interface Piece { ring: Ring; holes: Ring[]; cls: Cls; id: string; tip: SurfaceType }

export function buildGround(ctx: BuildCtx): THREE.Object3D {
  const g = new THREE.Group();
  g.name = "sol";
  const al = ctx.data.harta;
  const haze: HazeUniforms = createHaze();
  g.userData.mediuHaze = haze;
  const macro = texMacro();
  const onBefore = hazeUpdater(haze);
  const imageAngle = (-al.rotatie_fata_de_nord_deg * Math.PI) / 180; // image x axis, counter-clockwise from east

  const addMesh = (b: FlatBuilder, m: THREE.Material, order: number, name: string) => {
    const geo = b.build();
    if (!geo) { m.dispose(); return null; }
    const mesh = new THREE.Mesh(geo, m);
    mesh.name = name;
    mesh.renderOrder = order;
    mesh.userData.noCast = true;
    mesh.onBeforeRender = onBefore;
    disposeWithGeometry(mesh);
    g.add(mesh);
    return mesh;
  };

  // 1. The base: dry fields 30 km across, centred on the festival, out to the horizon.
  {
    const t = texDryGrass();
    const b = new FlatBuilder();
    const c: [number, number] = [-20, -20], H = 15000;
    b.poly([[c[0] - H, c[1] - H], [c[0] + H, c[1] - H], [c[0] + H, c[1] + H], [c[0] - H, c[1] + H]], [], metreUV(t.tile * 1.4, imageAngle), 0);
    addMesh(b, groundMaterial(haze, macro, { map: t.tex, color: "#c4b48e", macro: 0.22, macroSize: 260 }), ORDER.base, "baza");
  }

  // 2. Flat surroundings (decor): fields, sea, beach, roads, the railway beyond the official strip.
  for (const part of buildFlatSurroundings(ctx, haze, macro)) {
    part.mesh.renderOrder = ORDER.decorFlat + part.layer;
    part.mesh.userData.noCast = true;
    part.mesh.onBeforeRender = onBefore;
    g.add(part.mesh);
  }

  // 3. The official surfaces, in the order of the official data.
  const pieces: Piece[] = [];
  const split = pxLeftOf(al, GRAVEL_SPLIT.px);
  for (const s of ctx.data.suprafete) {
    const outer = s.poligon[0];
    if (!outer || outer.length < 3) continue;
    const holes = s.poligon.slice(1).filter((h) => h.length >= 3);
    const cls = classOf(s);
    if (s.id === GRAVEL_SPLIT.id) {
      const west = clipRing(outer, split[0], split[1], split[2]);
      const east = clipRing(outer, -split[0], -split[1], -split[2]);
      if (west.length >= 3) pieces.push({ ring: west, holes: [], cls: "gravel", id: s.id, tip: s.tip });
      if (east.length >= 3) pieces.push({ ring: east, holes: [], cls, id: s.id, tip: s.tip });
      continue;
    }
    pieces.push({ ring: outer, holes, cls, id: s.id, tip: s.tip });
  }
  // layer of each piece: above every earlier piece it overlaps (pieces of one surface never overlap each other)
  const boxes = pieces.map((p) => bbox(p.ring));
  const layer: number[] = [];
  for (let i = 0; i < pieces.length; i++) {
    let L = 0;
    for (let j = 0; j < i; j++) {
      if (layer[j] + 1 <= L || pieces[j].id === pieces[i].id) continue;
      if (overlaps(pieces[i].ring, pieces[j].ring, boxes[i], boxes[j])) L = layer[j] + 1;
    }
    layer.push(L);
  }
  const maxLayer = Math.max(0, ...layer);
  const span = ORDER.officialMax - ORDER.official;
  const orderOf = (L: number) => ORDER.official + (maxLayer <= span ? L : Math.round((L / maxLayer) * span));

  // the rails strip gets its own geometry (tracks along the strip); everything else is a textured polygon
  const tracks: Piece[] = [];
  const groups = new Map<string, { L: number; cls: Cls; b: FlatBuilder }>();
  pieces.forEach((p, i) => {
    if (p.cls === "ballast" && p.tip === "sine" && p.ring.length >= 4 && p.ring.length % 2 === 0) { tracks.push(p); return; }
    const key = `${layer[i]}|${p.cls}`;
    let grp = groups.get(key);
    if (!grp) groups.set(key, (grp = { L: layer[i], cls: p.cls, b: new FlatBuilder() }));
    const tile = TEX[p.cls]().tile;
    const ang = ALONG.has(p.cls) ? orientedBox(p.ring).ang : imageAngle;
    grp.b.poly(p.ring, p.holes, metreUV(tile, ang), 0);
  });
  const sorted = [...groups.values()].sort((a, b) => a.L - b.L || CLS_ORDER.indexOf(a.cls) - CLS_ORDER.indexOf(b.cls));
  for (const grp of sorted) {
    const t = TEX[grp.cls]();
    addMesh(grp.b, groundMaterial(haze, macro, { map: t.tex, macro: MACRO[grp.cls], rough: grp.cls === "asphalt" ? 0.85 : 0.95 }), orderOf(grp.L), `suprafete-${grp.L}-${grp.cls}`);
  }
  for (const p of tracks) {
    const n = p.ring.length / 2;
    const left = p.ring.slice(0, n), right = p.ring.slice(n).reverse();
    let width = 0;
    for (let i = 0; i < n; i++) width += Math.hypot(left[i][0] - right[i][0], left[i][1] - right[i][1]) / n;
    const t = texTracks(width);
    const v: number[] = [];
    let along = 0;
    for (let i = 0; i < n; i++) {
      if (i > 0) along += Math.hypot((left[i][0] + right[i][0] - left[i - 1][0] - right[i - 1][0]) / 2, (left[i][1] + right[i][1] - left[i - 1][1] - right[i - 1][1]) / 2);
      v.push(along / t.tile);
    }
    const b = new FlatBuilder();
    b.quads(left, right, v, 0);
    addMesh(b, groundMaterial(haze, macro, { map: t.tex, macro: 0.04 }), orderOf(layer[pieces.indexOf(p)]), `sine-${p.id}`);
  }
  g.userData.layers = maxLayer + 1;
  return g;
}

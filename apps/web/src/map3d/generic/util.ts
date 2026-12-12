// Geometry helpers of the generic building models. Everything here works in the building's *front frame*
// (see frame.ts frontGroup): u = along the front edge (to the right seen from outside), y = up, z = out of the front.
// The footprint stays exactly the official one, only expressed in (u, z).
import * as THREE from "three";
import { beam, box } from "../kit.ts";
import { buildingFrame, frontGroup, pointInRing } from "../frame.ts";
import type { Front } from "../frame.ts";
import type { Building, BuildCtx, Ring } from "../types.ts";

export type V2 = [number, number];

/** A building seen in its own front frame. */
export interface Fr {
  b: Building;
  ctx: BuildCtx;
  /** Root group in the festival frame (what the builder returns). */
  root: THREE.Group;
  /** Front-frame group inside root: add everything here, in (u, y, z). */
  g: THREE.Group;
  front: Front;
  /** Footprint in (u, z). */
  lr: V2[];
  /** Floors (upper containers) in (u, z) with their top height. */
  floors: { id: string | null; lr: V2[]; top: number }[];
  /** Width along the front, depth behind it, official height. */
  w: number;
  d: number;
  h: number;
  /** Length of the official front edge (u from -len/2 to len/2 at z = 0). */
  len: number;
  /** Extent of the footprint along u. */
  u0: number;
  u1: number;
}

export function localize(front: Front, ring: Ring): V2[] {
  return ring.map(([e, n]) => [(e - front.mx) * front.ex + (n - front.my) * front.ey, (e - front.mx) * front.nx + (n - front.my) * front.ny] as V2);
}

/** Local (u, z) -> official (east, north). */
export function toOfficial(front: Front, u: number, z: number): V2 {
  return [front.mx + u * front.ex + z * front.nx, front.my + u * front.ey + z * front.ny];
}

export function makeFr(b: Building, ctx: BuildCtx): Fr {
  const f = buildingFrame(b);
  const root = new THREE.Group();
  const fg = frontGroup(f.front);
  root.add(fg);
  const lr = localize(f.front, b.poligon);
  let u0 = 1e9, u1 = -1e9;
  for (const p of lr) { u0 = Math.min(u0, p[0]); u1 = Math.max(u1, p[0]); }
  const floors = b.etaje.map((e) => ({ id: e.id, lr: localize(f.front, e.poligon), top: e.inaltime_m ?? 6.4 }));
  return { b, ctx, root, g: fg, front: f.front, lr, floors, w: f.width, d: f.depth, h: f.height, len: f.front.len, u0, u1 };
}

// ---------- polygon clipping (a polygon against a half-plane) ----------

/** Keeps the part of the ring with ring[axis] <= val (keepLess) or >= val. axis 0 = u, 1 = z. */
export function clip(r: V2[], axis: 0 | 1, val: number, keepLess: boolean): V2[] {
  const out: V2[] = [];
  const inside = (p: V2) => (keepLess ? p[axis] <= val : p[axis] >= val);
  for (let i = 0; i < r.length; i++) {
    const a = r[i], c = r[(i + 1) % r.length];
    const ia = inside(a), ic = inside(c);
    if (ia) out.push(a);
    if (ia !== ic) {
      const t = (val - a[axis]) / (c[axis] - a[axis]);
      out.push([a[0] + (c[0] - a[0]) * t, a[1] + (c[1] - a[1]) * t]);
    }
  }
  return out;
}
export const band = (r: V2[], axis: 0 | 1, lo: number, hi: number) => clip(clip(r, axis, lo, false), axis, hi, true);

export function area(r: V2[]): number {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return Math.abs(a) / 2;
}

/** True when the local point lies inside a local ring. */
export function inRing(r: V2[], u: number, z: number): boolean {
  return pointInRing(r, u, z);
}

// ---------- meshes ----------

/** Box from coordinate ranges, with UVs in metres (so a corrugated texture keeps 4 ribs per metre on every face). */
export function bx(p: THREE.Object3D, x0: number, x1: number, y0: number, y1: number, z0: number, z1: number, m: THREE.Material): THREE.Mesh {
  const g = new THREE.BoxGeometry(Math.max(0.001, x1 - x0), Math.max(0.001, y1 - y0), Math.max(0.001, z1 - z0));
  g.translate((x0 + x1) / 2, (y0 + y1) / 2, (z0 + z1) / 2);
  const pos = g.attributes.position, nor = g.attributes.normal, uv = g.attributes.uv;
  for (let i = 0; i < uv.count; i++) {
    const x = pos.getX(i), y = pos.getY(i), z = pos.getZ(i);
    if (Math.abs(nor.getX(i)) > 0.5) uv.setXY(i, z, y);
    else if (Math.abs(nor.getY(i)) > 0.5) uv.setXY(i, x, z);
    else uv.setXY(i, x, y);
  }
  const mesh = new THREE.Mesh(g, m);
  p.add(mesh);
  return mesh;
}

/** A footprint (local ring) extruded from y0 to y1. UVs are in metres. */
export function lprism(p: THREE.Object3D, ring: V2[], y0: number, y1: number, m: THREE.Material): THREE.Mesh | null {
  if (ring.length < 3 || area(ring) < 0.02) return null;
  const sh = new THREE.Shape(ring.map(([u, z]) => new THREE.Vector2(u, -z)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: Math.max(0.02, y1 - y0), bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.translate(0, y0, 0);
  const mesh = new THREE.Mesh(g, m);
  p.add(mesh);
  return mesh;
}

/** A flat horizontal face of a local ring at height y. */
export function lslab(p: THREE.Object3D, ring: V2[], y: number, m: THREE.Material): THREE.Mesh | null {
  if (ring.length < 3 || area(ring) < 0.02) return null;
  const g = new THREE.ShapeGeometry(new THREE.Shape(ring.map(([u, z]) => new THREE.Vector2(u, -z))));
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  const mesh = new THREE.Mesh(g, m);
  p.add(mesh);
  return mesh;
}

/** A vertical flat plane (w x h) centred at (x, y, z) facing +Z, optionally turned about Y. */
export function pane(p: THREE.Object3D, w: number, h: number, x: number, y: number, z: number, m: THREE.Material, rotY = 0): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  mesh.position.set(x, y, z);
  mesh.rotation.y = rotY;
  mesh.userData.noShadow = true;
  p.add(mesh);
  return mesh;
}

/** A thin box between two local points (x, z) at heights y0..y1 (railings, fences, ledges). */
export function seg(p: THREE.Object3D, a: V2, c: V2, y0: number, y1: number, thick: number, m: THREE.Material): THREE.Mesh | null {
  const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
  if (len < 0.03) return null;
  const s = box(len, Math.max(0.005, y1 - y0), thick, m);
  s.position.set((a[0] + c[0]) / 2, y0, (a[1] + c[1]) / 2);
  s.rotation.y = -Math.atan2(c[1] - a[1], c[0] - a[0]);
  p.add(s);
  return s;
}

/** A box tilted about the X axis (awnings, roof signs): centre (x, y, z), size w x t x l (l along the tilt), angle in rad. */
export function tilted(p: THREE.Object3D, w: number, t: number, l: number, x: number, y: number, z: number, angX: number, m: THREE.Material): THREE.Mesh {
  const s = new THREE.Mesh(new THREE.BoxGeometry(w, t, l), m);
  s.position.set(x, y, z);
  s.rotation.x = angX;
  p.add(s);
  return s;
}

// ---------- railings and stairs ----------

/** Railing along a local polyline: posts, rails or a panel. style 0 = bars, 1 = solid panel, 2 = glass panel. */
export function railing(p: THREE.Object3D, pts: V2[], y: number, hgt: number, style: number, color: THREE.Material, glassM: THREE.Material): void {
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], c = pts[i + 1];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 0.05) continue;
    seg(p, a, c, y + hgt - 0.05, y + hgt, 0.06, color);
    if (style === 1) seg(p, a, c, y + 0.05, y + hgt - 0.05, 0.04, color);
    else if (style === 2) seg(p, a, c, y + 0.1, y + hgt - 0.05, 0.02, glassM);
    else {
      seg(p, a, c, y + hgt * 0.5, y + hgt * 0.5 + 0.03, 0.03, color);
      seg(p, a, c, y + 0.1, y + 0.13, 0.03, color);
    }
    const n = Math.max(1, Math.round(len / 1.6));
    for (let k = 0; k <= n; k++) {
      const t = k / n, x = a[0] + (c[0] - a[0]) * t, z = a[1] + (c[1] - a[1]) * t;
      bx(p, x - 0.025, x + 0.025, y, y + hgt, z - 0.025, z + 0.025, color);
    }
  }
}

/**
 * A straight stair flight climbing from (x, z) in direction (dx, dz) (unit, local plane) up `rise` metres.
 * Returns its run length. Solid stepped stringers on both sides read as an open steel stair from a distance.
 */
export function stairs(p: THREE.Object3D, x: number, z: number, dx: number, dz: number, rise: number, width: number, m: THREE.Material, rail: THREE.Material): number {
  const n = Math.max(2, Math.round(rise / 0.19)), tread = 0.27, run = n * tread, step = rise / n;
  const pts: THREE.Vector2[] = [new THREE.Vector2(0, 0)];
  for (let i = 0; i < n; i++) {
    pts.push(new THREE.Vector2(i * tread, (i + 1) * step), new THREE.Vector2((i + 1) * tread, (i + 1) * step));
  }
  pts.push(new THREE.Vector2(run, 0));
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts), { depth: width, bevelEnabled: false });
  g.translate(0, 0, -width / 2);
  const grp = new THREE.Group();
  grp.position.set(x, 0, z);
  grp.rotation.y = Math.atan2(-dz, dx);
  grp.add(new THREE.Mesh(g, m));
  for (const s of [-1, 1]) {
    const r = beam(new THREE.Vector3(0, 0.95, s * (width / 2 - 0.03)), new THREE.Vector3(run, rise + 0.95, s * (width / 2 - 0.03)), 0.025, rail, 4);
    grp.add(r);
  }
  p.add(grp);
  return run;
}

/** True when a local point is free of every other official building (and its upper floors). */
export function freeSpot(fr: Fr, u: number, z: number, margin = 0.3): boolean {
  const [e, n] = toOfficial(fr.front, u, z);
  for (const o of fr.ctx.data.cladiri) {
    if (o.id === fr.b.id) continue;
    if (o.cutie && Math.hypot(o.cutie.cx - e, o.cutie.cy - n) > o.cutie.lung + 6) continue;
    if (pointInRing(o.poligon, e, n)) return false;
    if (margin > 0) for (const [dx, dz] of [[margin, 0], [-margin, 0], [0, margin], [0, -margin]]) if (pointInRing(o.poligon, e + dx, n + dz)) return false;
  }
  return true;
}

/** True when the straight strip from a to c (local, half-width hw) is free of other buildings. */
export function freeStrip(fr: Fr, a: V2, c: V2, hw: number): boolean {
  const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
  if (len < 0.01) return true;
  const ux = (c[0] - a[0]) / len, uz = (c[1] - a[1]) / len;
  const steps = Math.max(2, Math.ceil(len / 0.5));
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * len;
    for (const s of [-hw, 0, hw]) {
      if (!freeSpot(fr, a[0] + ux * t - uz * s, a[1] + uz * t + ux * s, 0.15)) return false;
      if (inRing(fr.lr, a[0] + ux * t - uz * s, a[1] + uz * t + ux * s)) return false;
    }
  }
  return true;
}

/**
 * Looks for a place for an exterior stair of height `rise` along one of the footprint's side or back edges.
 * Returns its start (bottom), direction and the index of the edge it serves, or null when every side is blocked.
 */
export function findStair(fr: Fr, rise: number, seed: number, skipEdges: number[] = []): { x: number; z: number; dx: number; dz: number; edge: number; run: number } | null {
  const n = Math.max(2, Math.round(rise / 0.19)), run = n * 0.27;
  const lr = fr.lr;
  const cands: { x: number; z: number; dx: number; dz: number; edge: number; score: number }[] = [];
  for (let i = 0; i < lr.length; i++) {
    if (skipEdges.includes(i)) continue;
    const a = lr[i], c = lr[(i + 1) % lr.length];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (len < 1.4) continue;
    const ex = (c[0] - a[0]) / len, ez = (c[1] - a[1]) / len;
    // outward normal: pick the side that is not inside the footprint
    const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
    let nx = -ez, nz = ex;
    if (inRing(lr, mx + nx * 0.2, mz + nz * 0.2)) { nx = -nx; nz = -nz; }
    if (nz > 0.5) continue; // never along the front
    for (const dir of [1, -1]) {
      // the stair top is at the end of the edge, the bottom is `run` further along the edge line
      const topP: V2 = dir === 1 ? c : a;
      const sx = ex * -dir, sz = ez * -dir; // direction the stair descends
      const off = 0.55;
      const top: V2 = [topP[0] + nx * off, topP[1] + nz * off];
      const bottom: V2 = [top[0] + sx * run, top[1] + sz * run];
      if (!freeStrip(fr, bottom, top, 0.45)) continue;
      // prefer a bottom nearer the front (z larger) and side edges
      cands.push({ x: bottom[0], z: bottom[1], dx: -sx, dz: -sz, edge: i, score: bottom[1] * 0.5 + len * 0.2 + ((seed + i + dir) % 3) * 0.3 });
    }
  }
  if (!cands.length) return null;
  cands.sort((p, q) => q.score - p.score);
  return { ...cands[0], run };
}

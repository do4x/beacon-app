// Coordinates of the 3D festival scene.
//
// Everything is modelled in the *festival frame*: metres, x = east, y = up, z = south (so north is -z). An official
// point (east, north) at height h is P(east, north, h). Positions, orientation and footprints come from the official
// map and are never adjusted by hand. placeFestival() then lays the whole frame over the app's map image, so the
// scene lines up with the image pixels used by the rest of the app (POIs, routes, the CCTV grid and heatmap).
import * as THREE from "three";
import type { Building, Face, MapAlign, Pt, Ring } from "./types.ts";

export const DEG = Math.PI / 180;

/** Official metres (east, north) + height above ground -> position in the festival frame. */
export const P = (e: number, n: number, h = 0) => new THREE.Vector3(e, h, -n);

/** Official metres -> pixel on the app's map image. */
export function toPx(a: MapAlign, e: number, n: number): Pt {
  const th = a.rotatie_fata_de_nord_deg * DEG, c = Math.cos(th), s = Math.sin(th);
  return [a.tx + a.px_pe_m * (c * e - s * n), a.ty - a.px_pe_m * (s * e + c * n)];
}
/** Pixel on the app's map image -> official metres. */
export function fromPx(a: MapAlign, x: number, y: number): Pt {
  const th = a.rotatie_fata_de_nord_deg * DEG, c = Math.cos(th), s = Math.sin(th);
  const u = (x - a.tx) / a.px_pe_m, v = (a.ty - y) / a.px_pe_m; // u = c e - s n, v = s e + c n
  return [c * u + s * v, -s * u + c * v];
}

/**
 * Lays the festival frame over the map image in a world where image pixel (px, py) sits at
 * ((px - originPx[0]) * unitsPerPx, 0, (py - originPx[1]) * unitsPerPx). Returns world units per metre.
 */
export function placeFestival(root: THREE.Object3D, a: MapAlign, unitsPerPx: number, originPx: Pt = [0, 0]): number {
  const u = unitsPerPx * a.px_pe_m;
  root.position.set((a.tx - originPx[0]) * unitsPerPx, 0, (a.ty - originPx[1]) * unitsPerPx);
  root.rotation.set(0, a.rotatie_fata_de_nord_deg * DEG, 0);
  root.scale.setScalar(u);
  root.updateMatrixWorld(true);
  return u;
}

// ---------- footprints ----------

export function ringArea(r: Ring): number {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1];
  return a / 2;
}
export function ringCentroid(r: Ring): Pt {
  let x = 0, y = 0;
  for (const p of r) { x += p[0]; y += p[1]; }
  return [x / r.length, y / r.length];
}
export function pointInRing(r: Ring, x: number, y: number): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) {
    const [xi, yi] = r[i], [xj, yj] = r[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}
/** Footprint as a THREE.Shape in (east, north). Extrude it with prism() from kit.ts, which stands it up correctly. */
export function ringShape(r: Ring, holes: Ring[] = []): THREE.Shape {
  const sh = new THREE.Shape(r.map(([x, y]) => new THREE.Vector2(x, y)));
  for (const h of holes) sh.holes.push(new THREE.Path(h.map(([x, y]) => new THREE.Vector2(x, y))));
  return sh;
}

/** Oriented box of a footprint: centre, angle of the long axis (radians, counter-clockwise from east), extents. */
export interface OBox { cx: number; cy: number; ang: number; lenLong: number; lenShort: number }

/** The official map's oriented box of a building, with its rotation applied to the angle (exactly like the widget). */
export function buildingBox(b: Building): OBox {
  return { cx: b.cutie.cx, cy: b.cutie.cy, ang: (b.cutie.unghi_deg + b.rotire_deg) * DEG, lenLong: b.cutie.lung, lenShort: b.cutie.lat };
}

/** Oriented box of any ring (for upper floors and extras; for buildings use buildingBox). */
export function orientedBox(r: Ring): OBox {
  const [n, i] = ringCentroid(r);
  let best = 0, ang = 0;
  for (let e = 0; e < r.length; e++) {
    const q = r[(e + 1) % r.length], dx = q[0] - r[e][0], dy = q[1] - r[e][1], len = Math.hypot(dx, dy);
    if (len > best) { best = len; ang = Math.atan2(dy, dx); }
  }
  const c = Math.cos(ang), s = Math.sin(ang);
  let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
  for (const p of r) {
    const u = (p[0] - n) * c + (p[1] - i) * s, v = -(p[0] - n) * s + (p[1] - i) * c;
    a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, v); b1 = Math.max(b1, v);
  }
  const d = (a0 + a1) / 2, u = (b0 + b1) / 2;
  return { cx: n + d * c - u * s, cy: i + d * s + u * c, ang, lenLong: a1 - a0, lenShort: b1 - b0 };
}

/**
 * The front edge of a footprint: from (ax, ay) to (bx, by), unit direction (ex, ey), outward normal (nx, ny),
 * length, midpoint (mx, my) and angle `rot` of the edge (radians, counter-clockwise from east).
 */
export interface Front { ax: number; ay: number; bx: number; by: number; ex: number; ey: number; nx: number; ny: number; len: number; mx: number; my: number; rot: number }

/** Unit vector [east, north] a building faces: its face letter or vector, else the perpendicular of its long axis. */
export function facing(ang: number, face: Face): Pt {
  if (Array.isArray(face)) return [face[0], face[1]];
  if (face === "N") return [0, 1];
  if (face === "S") return [0, -1];
  if (face === "E") return [1, 0];
  if (face === "W") return [-1, 0];
  return [Math.sin(ang), -Math.cos(ang)];
}

/**
 * The official map's rule for the front edge: the edge whose outward normal best matches the facing direction,
 * longer edges preferred (score = cos * sqrt(length)); edges under 0.6 m are ignored.
 */
export function frontEdge(ring: Ring, ang: number, face: Face): Front {
  const [fx, fy] = facing(ang, face);
  let best = -1e9;
  let out: Front | null = null;
  for (let t = 0; t < ring.length; t++) {
    const a = ring[t], b = ring[(t + 1) % ring.length];
    const dx = b[0] - a[0], dy = b[1] - a[1], len = Math.hypot(dx, dy);
    if (len < 0.6) continue;
    const nx = dy / len, ny = -dx / len; // outward for a counter-clockwise ring
    const score = (nx * fx + ny * fy) * Math.sqrt(len);
    if (score > best) {
      best = score;
      out = { ax: a[0], ay: a[1], bx: b[0], by: b[1], ex: dx / len, ey: dy / len, nx, ny, len, mx: (a[0] + b[0]) / 2, my: (a[1] + b[1]) / 2, rot: Math.atan2(dy, dx) };
    }
  }
  return out ?? { ax: ring[0][0], ay: ring[0][1], bx: ring[1][0], by: ring[1][1], ex: 1, ey: 0, nx: 0, ny: -1, len: 2, mx: ring[0][0], my: ring[0][1], rot: 0 };
}

export interface BuildingFrame {
  box: OBox;
  front: Front;
  /** Width along the front edge and depth behind it (metres), measured on the footprint. */
  width: number;
  depth: number;
  height: number;
}

/** Box, front edge and size of an official building. */
export function buildingFrame(b: Building): BuildingFrame {
  const box = buildingBox(b);
  const front = frontEdge(b.poligon, box.ang, b.fata);
  let u0 = 1e9, u1 = -1e9, d = 0;
  for (const p of b.poligon) {
    const u = (p[0] - front.mx) * front.ex + (p[1] - front.my) * front.ey;
    const w = -((p[0] - front.mx) * front.nx + (p[1] - front.my) * front.ny);
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); d = Math.max(d, w);
  }
  return { box, front, width: u1 - u0, depth: d, height: b.inaltime_m ?? 3.6 };
}

/**
 * A group whose axes follow a building's front: origin at the middle of the front edge on the ground,
 * +X along the front (to your right when you stand outside and look at the building),
 * +Y up, +Z out of the front. Model the facade at z = 0 and the body towards -z.
 */
export function frontGroup(front: Front): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(P(front.mx, front.my));
  g.rotation.y = front.rot;
  return g;
}

/** Same axes as frontGroup, origin at the centre of the oriented box. */
export function centreGroup(box: OBox, front: Front): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(P(box.cx, box.cy));
  g.rotation.y = front.rot;
  return g;
}

/** A group at an official point, turned so its +Z looks along a compass bearing (0 = north, 90 = east). */
export function bearingGroup(e: number, n: number, bearingDeg: number): THREE.Group {
  const g = new THREE.Group();
  g.position.copy(P(e, n));
  g.rotation.y = Math.PI - bearingDeg * DEG; // +Z (south) turned to the bearing
  return g;
}

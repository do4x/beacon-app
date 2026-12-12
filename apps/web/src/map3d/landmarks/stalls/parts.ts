// Shared helpers of the stall models. Everything is modelled in a building's front frame (see ../../frame.ts):
// +X to the right when you look at the front from outside, +Y up, +Z out of the front, the body towards -Z.
// All materials come from the cached mat() / glow() of kit.ts, so a stall merges into a handful of meshes.
import * as THREE from "three";
import { buildingFrame, frontGroup } from "../../frame.ts";
import type { BuildingFrame } from "../../frame.ts";
import { canvasTexture, corrugated, glow, mat, shade, sign, stripes } from "../../kit.ts";
import type { Building, BuildCtx } from "../../types.ts";

export type Rng = [number, number];
const DS = THREE.DoubleSide;

/** The group of a building's front frame and its official frame data. */
export function start(b: Building): { g: THREE.Group; f: BuildingFrame } {
  const f = buildingFrame(b);
  return { g: frontGroup(f.front), f };
}

// ---------- geometry ----------

/** Axis-aligned block from ranges (x, y, z). */
export function blk(g: THREE.Object3D, m: THREE.Material, X: Rng, Y: Rng, Z: Rng): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(X[1] - X[0], Y[1] - Y[0], Z[1] - Z[0]), m);
  mesh.position.set((X[0] + X[1]) / 2, (Y[0] + Y[1]) / 2, (Z[0] + Z[1]) / 2);
  g.add(mesh);
  return mesh;
}

/** Container / corrugated-sheet block: vertical ribs, one tile per `tile` metres, on every side wall. */
export function rib(g: THREE.Object3D, color: THREE.ColorRepresentation, X: Rng, Y: Rng, Z: Rng, tile = 1): THREE.Mesh {
  const w = X[1] - X[0], h = Y[1] - Y[0], d = Z[1] - Z[0];
  const geo = new THREE.BoxGeometry(w, h, d);
  const uv = geo.attributes.uv;
  const span = [d, d, 0, 0, w, w]; // +x, -x, +y, -y, +z, -z faces
  for (let f = 0; f < 6; f++) for (let v = 0; v < 4; v++) uv.setX(f * 4 + v, (uv.getX(f * 4 + v) * span[f]) / tile);
  const mesh = new THREE.Mesh(geo, mat("#ffffff", { map: corrugated(color), rough: 0.55, metal: 0.25 }));
  mesh.position.set((X[0] + X[1]) / 2, (Y[0] + Y[1]) / 2, (Z[0] + Z[1]) / 2);
  g.add(mesh);
  return mesh;
}

type V3 = [number, number, number];

/** A quad from four points (bottom-left, bottom-right, top-right, top-left as seen by the viewer), u in 0..uRep. */
export function face(g: THREE.Object3D, m: THREE.Material, p: [V3, V3, V3, V3], uRep = 1, vRep = 1): THREE.Mesh {
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(p.flat(), 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, uRep, 0, uRep, vRep, 0, vRep], 2));
  geo.setIndex([0, 1, 2, 0, 2, 3]);
  geo.computeVertexNormals();
  const mesh = new THREE.Mesh(geo, m);
  g.add(mesh);
  return mesh;
}

/** A vertical plane from (ax, az) to (bx, bz), given left to right as seen from outside (normal = (-dz, dx)). */
export function wallQ(g: THREE.Object3D, m: THREE.Material, ax: number, az: number, bx: number, bz: number, y0: number, y1: number, uRep = 1, vRep = 1): THREE.Mesh {
  return face(g, m, [[ax, y0, az], [bx, y0, bz], [bx, y1, bz], [ax, y1, az]], uRep, vRep);
}

/** A horizontal plane at height y over x0..x1, z0..z1. */
export function flat(g: THREE.Object3D, m: THREE.Material, X: Rng, Z: Rng, y: number, uRep = 1, vRep = 1): THREE.Mesh {
  return face(g, m, [[X[0], y, Z[1]], [X[1], y, Z[1]], [X[1], y, Z[0]], [X[0], y, Z[0]]], uRep, vRep);
}

/** Steps rising along +z or -z (axis "z") or along x (axis "x"), from a low end to a high end. */
export function stairs(g: THREE.Object3D, m: THREE.Material, axis: "x" | "z", across: Rng, from: number, to: number, y0: number, y1: number, rise = 0.18): void {
  const n = Math.max(2, Math.round((y1 - y0) / rise));
  const run = (to - from) / n;
  for (let i = 0; i < n; i++) {
    const a = from + run * i, b = to;
    const top = y0 + ((y1 - y0) * (i + 1)) / n;
    if (axis === "z") blk(g, m, across, [y0, top], [Math.min(a, b), Math.max(a, b)]);
    else blk(g, m, [Math.min(a, b), Math.max(a, b)], [y0, top], across);
  }
}

// ---------- textures and materials ----------

export const C = {
  white: "#f2f2f0", grey: "#9aa0a6", dark: "#1f2024", black: "#17171a", steel: "#2b2d33", glass: "#a8d3de",
  timber: "#c9a06a", timberDark: "#8d6a3e", concrete: "#c9c6bf",
};

/** Vertical slats (balustrades, screens): colour with a darker gap; one tile = 0.12 m. */
export function slatMat(color: string, gap = -0.45): THREE.MeshStandardMaterial {
  const tex = canvasTexture(`slat|${color}|${gap}`, 32, 32, (g, w, h) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    g.fillStyle = shade(color, gap);
    g.fillRect(w - 6, 0, 6, h);
  });
  return mat("#ffffff", { map: tex, side: DS, rough: 0.75 });
}
export const SLAT_TILE = 0.12;

/** Perforated / expanded-metal panel: a grid of dark holes. One tile = 0.2 m. */
export function meshMat(color: string, hole = "#3b3e44", diamond = true): THREE.MeshStandardMaterial {
  const tex = canvasTexture(`mesh|${color}|${hole}|${diamond}`, 32, 32, (g, w, h) => {
    g.fillStyle = color;
    g.fillRect(0, 0, w, h);
    g.fillStyle = hole;
    for (const [cx, cy] of [[w / 4, h / 4], [(3 * w) / 4, (3 * h) / 4]]) {
      g.beginPath();
      if (diamond) { g.moveTo(cx, cy - 7); g.lineTo(cx + 7, cy); g.lineTo(cx, cy + 7); g.lineTo(cx - 7, cy); g.closePath(); }
      else g.arc(cx, cy, 5, 0, Math.PI * 2);
      g.fill();
    }
  });
  return mat("#ffffff", { map: tex, side: DS, rough: 0.5, metal: 0.3 });
}
export const MESH_TILE = 0.2;

/** Timber slat ceiling / pergola, slats running along v; one tile = 0.3 m. */
export function timberMat(light = C.timber, dark = C.timberDark): THREE.MeshStandardMaterial {
  const tex = canvasTexture(`timber|${light}|${dark}`, 32, 32, (g, w, h) => {
    g.fillStyle = light;
    g.fillRect(0, 0, w, h);
    g.fillStyle = dark;
    g.fillRect(0, 0, 8, h);
  });
  return mat("#ffffff", { map: tex, side: DS, rough: 0.8 });
}
export const TIMBER_TILE = 0.3;

/** Awning stripes (two colours, tile = 0.7 m wide). */
export function awnMat(a: string, b: string): THREE.MeshStandardMaterial {
  return mat("#ffffff", { map: stripes(a, b, true), side: DS, rough: 0.9 });
}
export const AWN_TILE = 0.7;

export const solid = (c: string, o: { rough?: number; metal?: number; side?: THREE.Side } = {}) => mat(c, { rough: 0.7, ...o });
export const glassMat = (c = C.glass, op = 0.28) => mat(c, { opacity: op, rough: 0.1, metal: 0.1, side: DS });

// ---------- composite parts ----------

export interface AwningOpts { yWall: number; yOut: number; depth: number; val?: number; a?: string; b?: string; valColor?: string; text?: string; textColor?: string }

/** Striped awning on a wall from (ax, az) to (bx, bz) (left to right seen from outside): sloped top plus a valance. */
export function awning(g: THREE.Object3D, ax: number, az: number, bx: number, bz: number, o: AwningOpts): void {
  const dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
  const nx = -dz / len, nz = dx / len;
  const val = o.val ?? 0.3;
  const ox = nx * o.depth, oz = nz * o.depth;
  const slope = awnMat(o.a ?? "#f4b63a", o.b ?? "#ffffff");
  face(g, slope, [[ax + ox, o.yOut, az + oz], [bx + ox, o.yOut, bz + oz], [bx, o.yWall, bz], [ax, o.yWall, az]], len / AWN_TILE, 1);
  const vc = o.valColor ?? o.a ?? "#f4b63a";
  wallQ(g, solid(vc, { side: DS }), ax + ox, az + oz, bx + ox, bz + oz, o.yOut - val, o.yOut);
  if (o.text) {
    const t = sign(o.text, Math.min(len * 0.7, 3.2), val * 0.7, { bg: null, fg: o.textColor ?? "#ffffff" });
    placeOn(g, t, (ax + bx) / 2 + ox + nx * 0.02, o.yOut - val / 2, (az + bz) / 2 + oz + nz * 0.02, Math.atan2(nx, nz));
  }
}

/** Puts a plane (sign, logo) at a point, facing a direction given as the y rotation (0 = +z, PI/2 = +x, PI = -z). */
export function placeOn<T extends THREE.Object3D>(g: THREE.Object3D, obj: T, x: number, y: number, z: number, ry = 0): T {
  obj.position.set(x, y, z);
  obj.rotation.y = ry;
  g.add(obj);
  return obj;
}
export const FACE = { front: 0, right: Math.PI / 2, back: Math.PI, left: -Math.PI / 2 };

/** Plain lettering (no background) as a plane. */
export function txt(g: THREE.Object3D, text: string, w: number, h: number, x: number, y: number, z: number, o: { ry?: number; fg?: string; bg?: string | null; lit?: boolean; weight?: number } = {}): THREE.Mesh {
  const s = sign(text, w, h, { bg: o.bg === undefined ? null : o.bg, fg: o.fg ?? "#ffffff", lit: o.lit, weight: o.weight });
  return placeOn(g, s, x, y, z, o.ry ?? 0);
}

/** The official logo of a building (or upper floor) as a plane; nothing when the logo is missing. */
export function logo(g: THREE.Object3D, ctx: BuildCtx, id: string, w: number, h: number, x: number, y: number, z: number, ry = 0): THREE.Mesh | null {
  const m = ctx.logos.plane(id, w, h);
  if (!m) return null;
  return placeOn(g, m, x, y, z, ry);
}

/** A posts-and-beams steel or timber frame: posts at the given (x, z) points and a ring beam at each height. */
export function posts(g: THREE.Object3D, m: THREE.Material, pts: [number, number][], y0: number, y1: number, s = 0.14): void {
  for (const [x, z] of pts) blk(g, m, [x - s / 2, x + s / 2], [y0, y1], [z - s / 2, z + s / 2]);
}
/** Beam along x or z at height y (a horizontal bar of section s). */
export function bar(g: THREE.Object3D, m: THREE.Material, a: [number, number], b: [number, number], y: number, s = 0.12, sy = s): void {
  blk(g, m, [Math.min(a[0], b[0]) - s / 2, Math.max(a[0], b[0]) + s / 2], [y - sy / 2, y + sy / 2], [Math.min(a[1], b[1]) - s / 2, Math.max(a[1], b[1]) + s / 2]);
}

/** A ring beam around a rectangle (x0..x1, z0..z1) at height y. */
export function ring(g: THREE.Object3D, m: THREE.Material, X: Rng, Z: Rng, y: number, s = 0.12, sy = s): void {
  bar(g, m, [X[0], Z[0]], [X[1], Z[0]], y, s, sy);
  bar(g, m, [X[0], Z[1]], [X[1], Z[1]], y, s, sy);
  bar(g, m, [X[0], Z[0]], [X[0], Z[1]], y, s, sy);
  bar(g, m, [X[1], Z[0]], [X[1], Z[1]], y, s, sy);
}

/** Slatted balustrade (or screen) from a to b. */
export function balustrade(g: THREE.Object3D, color: string, ax: number, az: number, bx: number, bz: number, y0: number, y1: number): THREE.Mesh {
  const len = Math.hypot(bx - ax, bz - az);
  return wallQ(g, slatMat(color), ax, az, bx, bz, y0, y1, len / SLAT_TILE, 1);
}

/** Glass or wire railing: a thin handrail on a translucent pane. */
export function glassRail(g: THREE.Object3D, ax: number, az: number, bx: number, bz: number, y0: number, h = 1.1, rail = C.steel): void {
  wallQ(g, glassMat("#bfe3ea", 0.25), ax, az, bx, bz, y0, y0 + h);
  const len = Math.hypot(bx - ax, bz - az);
  const m = solid(rail);
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(len, 0.05, 0.05), m);
  mesh.position.set((ax + bx) / 2, y0 + h, (az + bz) / 2);
  mesh.rotation.y = -Math.atan2(bz - az, bx - ax);
  g.add(mesh);
}

/** A ceiling or roof of timber slats over a rectangle, slats running along z (or x when alongX). */
export function slatRoof(g: THREE.Object3D, X: Rng, Z: Rng, y: number, alongX = false, light = C.timber, dark = C.timberDark): void {
  const m = timberMat(light, dark);
  const w = X[1] - X[0], d = Z[1] - Z[0];
  if (alongX) {
    // u across the slats must run along z: swap by building the quad with the corners rotated
    face(g, m, [[X[0], y, Z[1]], [X[0], y, Z[0]], [X[1], y, Z[0]], [X[1], y, Z[1]]], d / TIMBER_TILE, 1);
  } else {
    face(g, m, [[X[0], y, Z[1]], [X[1], y, Z[1]], [X[1], y, Z[0]], [X[0], y, Z[0]]], w / TIMBER_TILE, 1);
  }
}

/** A small round lamp that lights up at night. */
export function lamp(g: THREE.Object3D, x: number, y: number, z: number, r = 0.12, color = "#ffe2a8", intensity = 1.3): void {
  const s = new THREE.Mesh(new THREE.SphereGeometry(r, 8, 6), glow(color, intensity));
  s.position.set(x, y, z);
  s.userData.noShadow = true;
  g.add(s);
}

/** Counter bay: a base wall, an opening with a lit back wall and a shelf, and a fascia above. */
export function bay(g: THREE.Object3D, o: { x0: number; x1: number; z: number; base: number; top: number; baseColor: string; interior: string; depth?: number }): void {
  const d = o.depth ?? 1.2;
  blk(g, solid(o.baseColor), [o.x0, o.x1], [0, o.base], [o.z - 0.3, o.z]);
  blk(g, solid(o.interior), [o.x0, o.x1], [0, o.top], [o.z - d - 0.1, o.z - d]);
  blk(g, solid("#e9e6df"), [o.x0 + 0.05, o.x1 - 0.05], [o.base, o.base + 0.05], [o.z - 0.55, o.z + 0.05]);
}

/** A small tree in a planter (olive / shrub): trunk and a lumpy crown. */
export function planterTree(g: THREE.Object3D, x: number, z: number, h = 2.5, size = 0.9): void {
  blk(g, solid("#8c9096"), [x - size / 2, x + size / 2], [0, 0.8], [z - size / 2, z + size / 2]);
  const trunk = new THREE.Mesh(new THREE.CylinderGeometry(0.05, 0.07, h * 0.6, 5), solid("#6b4f33"));
  trunk.position.set(x, 0.8 + h * 0.3, z);
  g.add(trunk);
  const crown = new THREE.Mesh(new THREE.IcosahedronGeometry(h * 0.28, 0), solid("#5b7a3a", { rough: 1 }));
  crown.position.set(x, 0.8 + h * 0.7, z);
  crown.scale.set(1, 1.15, 1);
  g.add(crown);
}

/** A round sign: a coloured disc with a ring, facing the direction ry. */
export function disc(g: THREE.Object3D, r: number, fill: string, edge: string, x: number, y: number, z: number, ry = 0): void {
  const ringM = new THREE.Mesh(new THREE.CircleGeometry(r, 28), solid(edge, { side: DS }));
  const inner = new THREE.Mesh(new THREE.CircleGeometry(r * 0.86, 28), solid(fill, { side: DS }));
  inner.position.z = 0.012;
  const grp = new THREE.Group();
  grp.add(ringM, inner);
  grp.position.set(x, y, z);
  grp.rotation.y = ry;
  g.add(grp);
}

/** A round logo (the official logo image clipped to a circle) with a coloured ring behind it. */
export function roundLogo(g: THREE.Object3D, ctx: BuildCtx, id: string, r: number, ring: string, x: number, y: number, z: number, ry = 0): void {
  const m = ctx.logos.plane(id, 2 * r, 2 * r);
  if (!m) return;
  m.geometry = new THREE.CircleGeometry(r, 32);
  disc(g, r * 1.12, ring, ring, x, y, z, ry);
  const off = 0.025;
  placeOn(g, m, x + Math.sin(ry) * off, y, z + Math.cos(ry) * off, ry);
}

/** A faceted geodesic canopy (white frame, beige panels) on short white posts: the umbrella roofs of the terraces. */
export function umbrella(g: THREE.Object3D, x: number, z: number, y0: number, r: number, post = 1.1, rise = 1.7): void {
  const white = solid("#f4f4f2", { metal: 0.2 });
  const n = 6;
  for (let i = 0; i < n; i++) {
    const a = (i / n) * Math.PI * 2 + 0.3;
    const p = new THREE.Mesh(new THREE.CylinderGeometry(0.06, 0.06, post, 6), white);
    p.position.set(x + Math.cos(a) * r * 0.82, y0 + post / 2, z + Math.sin(a) * r * 0.82);
    g.add(p);
  }
  // a low-poly dome (flat shaded so every facet reads as a panel), flattened to the canopy's rise
  const dome = new THREE.Mesh(new THREE.SphereGeometry(r, 10, 3, 0, Math.PI * 2, 0, Math.PI / 2), mat("#cbb99f", { flat: true, side: DS, rough: 0.8 }));
  dome.scale.y = rise / r;
  dome.position.set(x, y0 + post, z);
  g.add(dome);
  // white ribs from the crown to the rim
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2;
    const a1 = new THREE.Vector3(x, y0 + post + rise + 0.02, z);
    const a2 = new THREE.Vector3(x + Math.cos(a) * r * 0.97, y0 + post + 0.02, z + Math.sin(a) * r * 0.97);
    const rib = new THREE.Mesh(new THREE.CylinderGeometry(0.035, 0.035, a1.distanceTo(a2), 4), white);
    rib.position.copy(a1).lerp(a2, 0.5);
    rib.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), a2.clone().sub(a1).normalize());
    g.add(rib);
  }
  const rim = new THREE.Mesh(new THREE.TorusGeometry(r * 0.98, 0.05, 4, 20), white);
  rim.rotation.x = Math.PI / 2;
  rim.position.set(x, y0 + post + 0.03, z);
  g.add(rim);
}

/** A line triangle ("play" symbol) in a colour, as a cut-out plane facing ry. */
export function playTri(g: THREE.Object3D, size: number, color: string, x: number, y: number, z: number, ry = 0): void {
  const tex = canvasTexture(`tri|${color}`, 64, 64, (c, w, h) => {
    c.strokeStyle = color;
    c.lineWidth = 7;
    c.lineJoin = "round";
    c.beginPath();
    c.moveTo(w * 0.2, h * 0.12);
    c.lineTo(w * 0.88, h * 0.5);
    c.lineTo(w * 0.2, h * 0.88);
    c.closePath();
    c.stroke();
  });
  const m = new THREE.Mesh(new THREE.PlaneGeometry(size, size), mat("#ffffff", { map: tex, alphaTest: 0.4, side: DS }));
  m.userData.noShadow = true;
  placeOn(g, m, x, y, z, ry);
}

/** A tilted billboard (thin box leaning back by `lean` radians) with a lettered face, bottom edge at (x, y, z). */
export function billboard(g: THREE.Object3D, text: string, w: number, h: number, x: number, y: number, z: number, lean: number, bg: string, fg = "#ffffff"): void {
  const grp = new THREE.Group();
  const face1 = sign(text, w, h, { bg, fg });
  face1.position.set(0, h / 2, 0.05);
  const back = new THREE.Mesh(new THREE.BoxGeometry(w, h, 0.07), solid(bg));
  back.position.set(0, h / 2, 0);
  grp.add(back, face1);
  grp.position.set(x, y, z);
  grp.rotation.x = -lean;
  g.add(grp);
}

/** A prism over a 2D outline in the front frame (points are [x, z]), from y0 to y1. */
export function ext(g: THREE.Object3D, m: THREE.Material, pts: [number, number][], y0: number, y1: number): THREE.Mesh {
  const shape = new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z)));
  const geo = new THREE.ExtrudeGeometry(shape, { depth: y1 - y0, bevelEnabled: false });
  geo.rotateX(-Math.PI / 2);
  geo.translate(0, y0, 0);
  const mesh = new THREE.Mesh(geo, m);
  g.add(mesh);
  return mesh;
}

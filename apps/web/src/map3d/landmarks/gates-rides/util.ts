// Helpers shared by the gate and ride models (gates-rides.ts): arc strips with UVs along the arc, curved surfaces,
// 3D stroke lettering and small placement helpers. Sizes are metres.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildingFrame, centreGroup, frontGroup } from "../../frame.ts";
import type { BuildingFrame } from "../../frame.ts";
import type { Building } from "../../types.ts";

/** Adds `o` to `parent` at (x, y, z) with an optional rotation (radians, XYZ order). Returns `o`. */
export function put<T extends THREE.Object3D>(parent: THREE.Object3D, o: T, x = 0, y = 0, z = 0, rx = 0, ry = 0, rz = 0): T {
  o.position.set(x, y, z);
  o.rotation.set(rx, ry, rz);
  parent.add(o);
  return o;
}

/** Group centred on the official box of a building, axes as frontGroup (+X along the front, +Z out of the front). */
export function centred(b: Building): { g: THREE.Group; f: BuildingFrame } {
  const f = buildingFrame(b);
  return { g: centreGroup(f.box, f.front), f };
}

/** Group on the middle of a building's front edge (see frontGroup). */
export function fronted(b: Building): { g: THREE.Group; f: BuildingFrame } {
  const f = buildingFrame(b);
  return { g: frontGroup(f.front), f };
}

/**
 * Flat annular sector in the XY plane facing +Z, angles in radians counter-clockwise from +X.
 * UV: u runs along the arc (0 … uRepeat), v across it (0 = inner edge, 1 = outer edge).
 */
export function arcStrip(rIn: number, rOut: number, a0: number, a1: number, seg = 48, uRepeat = 1): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], idx: number[] = [];
  for (let i = 0; i <= seg; i++) {
    const a = a0 + ((a1 - a0) * i) / seg, c = Math.cos(a), s = Math.sin(a);
    pos.push(rIn * c, rIn * s, 0, rOut * c, rOut * s, 0);
    uv.push((uRepeat * i) / seg, 0, (uRepeat * i) / seg, 1);
    if (i < seg) {
      const k = i * 2;
      // counter-clockwise seen from +Z whatever the direction of the arc
      if (a1 > a0) idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
      else idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(new Array((seg + 1) * 2).fill(0).flatMap(() => [0, 0, 1]), 3));
  g.setIndex(idx);
  return g;
}

/**
 * Part of a cylinder around the Z axis (radius r, from z0 to z1, angles a0 … a1), facing outward or inward.
 * UV: u along the arc (0 … uRepeat), v along Z (0 … vRepeat).
 */
export function cylStrip(r: number, a0: number, a1: number, z0: number, z1: number, inward: boolean, seg = 48, uRepeat = 1, vRepeat = 1): THREE.BufferGeometry {
  const pos: number[] = [], uv: number[] = [], nor: number[] = [], idx: number[] = [];
  const sgn = inward ? -1 : 1;
  for (let i = 0; i <= seg; i++) {
    const a = a0 + ((a1 - a0) * i) / seg, c = Math.cos(a), s = Math.sin(a);
    pos.push(r * c, r * s, z0, r * c, r * s, z1);
    nor.push(sgn * c, sgn * s, 0, sgn * c, sgn * s, 0);
    uv.push((uRepeat * i) / seg, 0, (uRepeat * i) / seg, vRepeat);
    if (i < seg) {
      const k = i * 2;
      // outward with a1 > a0: (k, k+2, k+1) faces out
      const out = (a1 > a0) !== inward;
      if (out) idx.push(k, k + 2, k + 1, k + 1, k + 2, k + 3);
      else idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  g.setIndex(idx);
  return g;
}

/** Solid annular sector (an arch segment) in the XY plane, from z0 to z1. */
export function arcSolid(rIn: number, rOut: number, a0: number, a1: number, z0: number, z1: number, seg = 48): THREE.BufferGeometry {
  const sh = new THREE.Shape();
  sh.absarc(0, 0, rOut, a0, a1, false);
  sh.absarc(0, 0, rIn, a1, a0, true);
  const g = new THREE.ExtrudeGeometry(sh, { depth: z1 - z0, bevelEnabled: false, curveSegments: seg });
  g.translate(0, 0, z0);
  return g;
}

/** A polygon (XY points) extruded along Z from z0 to z1. */
export function plate(points: [number, number][], z0: number, z1: number): THREE.BufferGeometry {
  const sh = new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y)));
  const g = new THREE.ExtrudeGeometry(sh, { depth: z1 - z0, bevelEnabled: false });
  g.translate(0, 0, z0);
  return g;
}

/** Flat polygon (XY points) facing +Z, with UVs stretched over its bounding box (0…1), for sign boards. */
export function shapeGeo(points: [number, number][]): THREE.BufferGeometry {
  const g = new THREE.ShapeGeometry(new THREE.Shape(points.map(([x, y]) => new THREE.Vector2(x, y))));
  let x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9;
  for (const [x, y] of points) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); }
  const pos = g.attributes.position, uv = g.attributes.uv;
  for (let i = 0; i < pos.count; i++) uv.setXY(i, (pos.getX(i) - x0) / (x1 - x0), (pos.getY(i) - y0) / (y1 - y0));
  uv.needsUpdate = true;
  return g;
}

/** Box bar from a to b with a square-ish section w x d (flat faces, unlike kit.beam). */
export function bar(a: THREE.Vector3, b: THREE.Vector3, w: number, d: number, m: THREE.Material): THREE.Mesh {
  const dir = b.clone().sub(a), len = dir.length() || 0.001;
  const mesh = new THREE.Mesh(new THREE.BoxGeometry(w, len, d), m);
  mesh.position.copy(a).lerp(b, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

/** One mesh from several geometries (all with the same material). The inputs are disposed. */
export function merged(geos: THREE.BufferGeometry[], m: THREE.Material): THREE.Mesh {
  const clean = geos.map((g) => {
    const n = g.index ? g.toNonIndexed() : g;
    for (const name of Object.keys(n.attributes)) if (!["position", "normal", "uv"].includes(name)) n.deleteAttribute(name);
    if (!n.attributes.uv) n.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(n.attributes.position.count * 2), 2));
    if (!n.attributes.normal) n.computeVertexNormals();
    if (n !== g) g.dispose();
    return n;
  });
  const geo = mergeGeometries(clean)!;
  clean.forEach((g) => g.dispose());
  return new THREE.Mesh(geo, m);
}

/** Geometry of a box placed at (x, y, z) (centre) with a rotation, for merging. */
export function boxAt(w: number, h: number, d: number, x: number, y: number, z: number, rx = 0, ry = 0, rz = 0): THREE.BufferGeometry {
  const g = new THREE.BoxGeometry(w, h, d);
  if (rx || ry || rz) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(rx, ry, rz)));
  g.translate(x, y, z);
  return g;
}

/** Geometry of a bar from a to b with section w x d, for merging. */
export function barGeo(a: THREE.Vector3, b: THREE.Vector3, w: number, d: number): THREE.BufferGeometry {
  const dir = b.clone().sub(a), len = dir.length() || 0.001;
  const g = new THREE.BoxGeometry(w, len, d);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  const c = a.clone().lerp(b, 0.5);
  g.translate(c.x, c.y, c.z);
  return g;
}

/** Geometry of a round tube from a to b, for merging. */
export function tubeGeo(a: THREE.Vector3, b: THREE.Vector3, r: number, seg = 6): THREE.BufferGeometry {
  const dir = b.clone().sub(a), len = dir.length() || 0.001;
  const g = new THREE.CylinderGeometry(r, r, len, seg, 1, true);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize()));
  const c = a.clone().lerp(b, 0.5);
  g.translate(c.x, c.y, c.z);
  return g;
}

// ---------- 3D stroke lettering (free-standing neon / channel letters) ----------

type Stroke = [number, number][];
const arcPts = (cx: number, cy: number, r: number, a0: number, a1: number, n = 8): Stroke => {
  const out: Stroke = [];
  for (let i = 0; i <= n; i++) {
    const a = ((a0 + ((a1 - a0) * i) / n) * Math.PI) / 180;
    out.push([cx + r * Math.cos(a), cy + r * Math.sin(a)]);
  }
  return out;
};
/** Glyphs in a cell of cap height 1: [advance width, strokes]. Rounded sans shapes like the festival's lettering. */
const GLYPHS: Record<string, [number, Stroke[]]> = {
  N: [0.78, [[[0, 0], [0, 1], [0.78, 0], [0.78, 1]]]],
  I: [0, [[[0, 0], [0, 1]]]],
  B: [0.68, [[[0, 0], [0, 1], [0.42, 1], ...arcPts(0.42, 0.765, 0.235, 90, -90), [0, 0.53], [0.44, 0.53], ...arcPts(0.44, 0.265, 0.265, 90, -90), [0, 0]]]],
  R: [0.7, [[[0, 0], [0, 1], [0.44, 1], ...arcPts(0.44, 0.75, 0.25, 90, -90), [0, 0.5]], [[0.36, 0.5], [0.7, 0]]]],
  U: [0.76, [[[0, 1], ...arcPts(0.38, 0.38, 0.38, 180, 360, 10), [0.76, 1]]]],
  X: [0.76, [[[0, 0], [0.76, 1]], [[0, 1], [0.76, 0]]]],
  L: [0.6, [[[0, 1], [0, 0], [0.6, 0]]]],
};

/**
 * Letters as 3D strokes, one merged geometry, baseline at y = 0, centred on x = 0, front face at z = +depth/2.
 * `h` = cap height, `t` = stroke width, `gap` = space between letters (fraction of h). Returns the geometry and width.
 */
export function strokeText(text: string, h: number, t: number, depth: number, gap = 0.28): { geo: THREE.BufferGeometry; width: number; centres: number[] } {
  const geos: THREE.BufferGeometry[] = [];
  const centres: number[] = [];
  let x = 0;
  const chars = [...text.toUpperCase()];
  for (const ch of chars) {
    const gl = GLYPHS[ch];
    if (!gl) { x += 0.5 * h; continue; }
    const [adv, strokes] = gl;
    for (const s of strokes) {
      for (let i = 0; i < s.length - 1; i++) {
        const a = new THREE.Vector3(x + s[i][0] * h, s[i][1] * h, 0), b = new THREE.Vector3(x + s[i + 1][0] * h, s[i + 1][1] * h, 0);
        // extend each segment by half the stroke width so the joints close
        const d = b.clone().sub(a).normalize().multiplyScalar(t / 2);
        geos.push(barGeo(a.clone().sub(d), b.clone().add(d), t, depth));
      }
    }
    centres.push(x + (adv * h) / 2);
    x += adv * h + gap * h;
  }
  const width = x - gap * h;
  const geo = mergeGeometries(geos.map((g) => g.index ? g.toNonIndexed() : g))!;
  geos.forEach((g) => g.dispose());
  geo.translate(-width / 2, 0, 0);
  return { geo, width, centres: centres.map((c) => c - width / 2) };
}

/** Text drawn on a canvas, for lit sign boards. */
export function drawText(g: CanvasRenderingContext2D, text: string, x: number, y: number, size: number, color: string, opts: { weight?: number; font?: string; glow?: string; blur?: number; maxW?: number; align?: CanvasTextAlign } = {}) {
  g.save();
  g.textAlign = opts.align ?? "center";
  g.textBaseline = "middle";
  let s = size;
  const font = (v: number) => `${opts.weight ?? 800} ${v}px ${opts.font ?? "Arial, Helvetica, sans-serif"}`;
  g.font = font(s);
  if (opts.maxW) { const w = g.measureText(text).width; if (w > opts.maxW) { s *= opts.maxW / w; g.font = font(s); } }
  if (opts.glow) { g.shadowColor = opts.glow; g.shadowBlur = opts.blur ?? s * 0.35; }
  g.fillStyle = color;
  g.fillText(text, x, y);
  if (opts.glow) g.fillText(text, x, y);
  g.restore();
}

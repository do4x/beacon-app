// Small geometry helpers for the attraction models (kept here so the shared kit.ts stays untouched).
import * as THREE from "three";

type V3 = [number, number, number];

/** A flat quad a-b-c-d (counter-clockwise seen from its front), UVs (0,0) (1,0) (1,1) (0,1). */
export function quad(a: V3, b: V3, c: V3, d: V3, m: THREE.Material, uv: [number, number, number, number] = [0, 0, 1, 1]): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...b, ...c, ...a, ...c, ...d], 3));
  const [u0, v0, u1, v1] = uv;
  g.setAttribute("uv", new THREE.Float32BufferAttribute([u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1], 2));
  g.computeVertexNormals();
  return new THREE.Mesh(g, m);
}

/** A triangle (double-sided material recommended), UVs spread over the unit square. */
export function triangle(a: V3, b: V3, c: V3, m: THREE.Material): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([...a, ...b, ...c], 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 0.5, 1], 2));
  g.computeVertexNormals();
  return new THREE.Mesh(g, m);
}

/**
 * Sides of a tapered box (a frustum with rectangular sections) centred on x = 0, z = zc: bottom half-sizes
 * (w0, d0) at y0, top half-sizes (w1, d1) at y1. Returns the four faces in the order front (+Z), right (+X),
 * back (-Z), left (-X), each with its own material and UVs 0..1 (u left to right seen from outside, v upwards).
 */
export function frustumSides(w0: number, d0: number, w1: number, d1: number, y0: number, y1: number, zc: number, mats: THREE.Material[]): THREE.Mesh[] {
  const c = (w: number, d: number, y: number): V3[] => [[-w, y, zc + d], [w, y, zc + d], [w, y, zc - d], [-w, y, zc - d]]; // FL FR BR BL
  const lo = c(w0, d0, y0), hi = c(w1, d1, y1);
  const out: THREE.Mesh[] = [];
  for (let f = 0; f < 4; f++) {
    const i = f, j = (f + 1) % 4;
    out.push(quad(lo[i], lo[j], hi[j], hi[i], mats[f % mats.length]));
  }
  return out;
}

/** A thin tube through the given points (cables, ropes). */
export function cable(points: THREE.Vector3[], r: number, m: THREE.Material, seg = 48): THREE.Mesh {
  const curve = new THREE.CatmullRomCurve3(points);
  const mesh = new THREE.Mesh(new THREE.TubeGeometry(curve, seg, r, 5, false), m);
  mesh.userData.noShadow = true;
  return mesh;
}

/** Points of a hanging cable from a to b with a sag of `sag` metres at mid-span (parabola). */
export function sagPoints(a: THREE.Vector3, b: THREE.Vector3, sag: number, n = 24): THREE.Vector3[] {
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = a.clone().lerp(b, t);
    p.y -= 4 * sag * t * (1 - t);
    pts.push(p);
  }
  return pts;
}

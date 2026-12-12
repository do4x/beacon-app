// Trees at their official positions (instanced), looking like the photos: the festival's trees are young, planted
// this year: a thin straight trunk and a narrow, airy crown, 5.5-7.5 m in all ("Imagine roata", "Imagine tiroliana
// LIdl"); the second official kind (tree2) is the round shrubs and small trees of the planters, 2.6-3.6 m.
// treeGeometry() is shared with the decor trees of the surroundings (environment.ts).
import * as THREE from "three";
import { mergeGeometries, mergeVertices } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { disposeWithGeometry } from "./env-kit.ts";
import { P } from "./frame.ts";
import { rand } from "./kit.ts";
import type { BuildCtx } from "./types.ts";

/**
 * young   = the festival's young trees (narrow, airy crown);
 * shrub   = round planter shrubs / small trees;
 * mature  = big round deciduous trees of the town and the windbreaks;
 * poplar  = tall columnar trees along roads and fields.
 * Unit height: the geometry is 1 m tall (scale it by the tree's height), base at y = 0.
 */
export type TreeKind = "young" | "shrub" | "mature" | "poplar";

const TRUNK = new THREE.Color("#5b4634");

/** A blob of foliage: a jittered icosphere with vertex colours (darker underneath). */
function blobGeo(r: number, sy: number, x: number, y: number, z: number, green: THREE.Color, seed: number, detail = 1): THREE.BufferGeometry {
  let g: THREE.BufferGeometry = new THREE.IcosahedronGeometry(1, detail);
  g.deleteAttribute("uv");
  g.deleteAttribute("normal");
  g = mergeVertices(g);
  const p = g.attributes.position as THREE.BufferAttribute, rr = rand(seed);
  const col = new Float32Array(p.count * 3), c = new THREE.Color();
  for (let i = 0; i < p.count; i++) {
    const k = 0.82 + rr() * 0.32;
    const vx = p.getX(i) * k * r, vy = p.getY(i) * k * r * sy, vz = p.getZ(i) * k * r;
    p.setXYZ(i, vx + x, vy + y, vz + z);
    const shade = 0.72 + 0.28 * (p.getY(i) - y + r * sy) / (2 * r * sy) + (rr() - 0.5) * 0.12;
    c.copy(green).multiplyScalar(shade);
    col[i * 3] = c.r; col[i * 3 + 1] = c.g; col[i * 3 + 2] = c.b;
  }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g.toNonIndexed();
}

function trunk(r: number, h: number): THREE.BufferGeometry {
  const g = new THREE.CylinderGeometry(r * 0.7, r, h, 5, 1, true);
  g.translate(0, h / 2, 0);
  g.deleteAttribute("uv");
  const n = g.attributes.position.count, col = new Float32Array(n * 3);
  for (let i = 0; i < n; i++) { col[i * 3] = TRUNK.r; col[i * 3 + 1] = TRUNK.g; col[i * 3 + 2] = TRUNK.b; }
  g.setAttribute("color", new THREE.BufferAttribute(col, 3));
  return g.toNonIndexed();
}

/** One tree of `kind`, 1 m tall (see TreeKind). */
export function treeGeometry(kind: TreeKind, seed = 1, detail = 1): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const blob = (r: number, sy: number, x: number, y: number, z: number, g: THREE.Color, sd: number) => blobGeo(r, sy, x, y, z, g, sd, detail);
  const s = seed * 13;
  if (kind === "young") {
    // thin trunk to 1/3, three small blobs stacked into a narrow airy crown
    const g = new THREE.Color("#5f8a3a");
    parts.push(trunk(0.012, 0.62));
    parts.push(blob(0.11, 1.3, 0.01, 0.42, 0.0, g, s + 1));
    parts.push(blob(0.12, 1.2, -0.03, 0.62, 0.02, g, s + 2));
    parts.push(blob(0.085, 1.3, 0.025, 0.82, -0.015, g, s + 3));
  } else if (kind === "shrub") {
    const g = new THREE.Color("#4f7f35");
    parts.push(trunk(0.03, 0.35));
    parts.push(blob(0.3, 0.85, 0, 0.55, 0, g, s + 1));
    parts.push(blob(0.2, 0.9, 0.12, 0.72, 0.06, g, s + 2));
  } else if (kind === "mature") {
    const g = new THREE.Color("#4c7a34");
    parts.push(trunk(0.035, 0.45));
    parts.push(blob(0.3, 0.8, 0, 0.6, 0, g, s + 1));
    parts.push(blob(0.22, 0.85, 0.16, 0.7, 0.08, g, s + 2));
    parts.push(blob(0.2, 0.85, -0.14, 0.68, -0.1, g, s + 3));
  } else {
    const g = new THREE.Color("#55803a");
    parts.push(trunk(0.018, 0.3));
    parts.push(blob(0.11, 3.6, 0, 0.6, 0, g, s + 1));
  }
  const geo = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  geo.computeBoundingSphere();
  return geo;
}

/** Instanced trees: `items` = [east, north, height, seed] in official metres. */
export function instancedTrees(kind: TreeKind, items: [number, number, number, number][], name: string, detail = 1): THREE.InstancedMesh | null {
  if (!items.length) return null;
  const geo = treeGeometry(kind, kind.length, detail);
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.92, metalness: 0 });
  const mesh = new THREE.InstancedMesh(geo, m, items.length);
  mesh.name = name;
  const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), sc = new THREE.Vector3(), c = new THREE.Color();
  items.forEach(([e, n, h, seed], i) => {
    const r = rand(seed * 7919 + 17);
    q.setFromAxisAngle(up, r() * Math.PI * 2);
    const w = h * (0.85 + r() * 0.3);
    sc.set(w, h, w * (0.85 + r() * 0.3));
    mx.compose(P(e, n, 0), q, sc);
    mesh.setMatrixAt(i, mx);
    // near-white tints: the colours live in the geometry; this only varies hue and brightness a little
    c.setRGB(0.88 + r() * 0.2, 0.9 + r() * 0.18, 0.82 + r() * 0.18);
    mesh.setColorAt(i, c);
  });
  mesh.instanceMatrix.needsUpdate = true;
  if (mesh.instanceColor) mesh.instanceColor.needsUpdate = true;
  mesh.computeBoundingSphere();
  disposeWithGeometry(mesh);
  return mesh;
}

export function buildTrees(ctx: BuildCtx): THREE.Object3D {
  const g = new THREE.Group();
  g.name = "copaci";
  const young: [number, number, number, number][] = [], shrubs: [number, number, number, number][] = [];
  const r = rand(7);
  ctx.data.copaci.forEach((t, i) => {
    if (t.tip === "tree2") shrubs.push([t.x, t.y, 2.6 + r() * 1.0, i]);
    else young.push([t.x, t.y, 5.5 + r() * 2.0, i]);
  });
  for (const m of [instancedTrees("young", young, "copaci-tineri"), instancedTrees("shrub", shrubs, "arbusti")]) if (m) g.add(m);
  return g;
}

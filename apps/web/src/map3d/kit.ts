// Shared building blocks of the 3D festival scene: cached materials and textures, primitives with a sensible
// origin, footprint extrusions, truss beams, text signs. Sizes are metres in the festival frame (see frame.ts).
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { ringShape } from "./frame.ts";
import type { Ring } from "./types.ts";

// ---------- materials ----------

export interface MatOpts {
  rough?: number;
  metal?: number;
  opacity?: number;
  side?: THREE.Side;
  flat?: boolean;
  map?: THREE.Texture | null;
  /** Cut-out transparency from the map's alpha (fences, trusses drawn as textures). */
  alphaTest?: number;
}

const materials = new Map<string, THREE.Material>();
const textures = new Map<string, THREE.Texture>();
const glows: { m: THREE.MeshStandardMaterial; base: number }[] = [];
let glowLevel = 0;

const hex = (c: THREE.ColorRepresentation) => "#" + new THREE.Color(c).getHexString();

/** Cached standard material. Same colour + options = same material, so meshes can be merged later. */
export function mat(color: THREE.ColorRepresentation, o: MatOpts = {}): THREE.MeshStandardMaterial {
  const key = `s|${hex(color)}|${o.rough ?? 0.85}|${o.metal ?? 0}|${o.opacity ?? 1}|${o.side ?? THREE.FrontSide}|${o.flat ? 1 : 0}|${o.map?.uuid ?? ""}|${o.alphaTest ?? 0}`;
  let m = materials.get(key) as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({
      color, roughness: o.rough ?? 0.85, metalness: o.metal ?? 0, side: o.side ?? THREE.FrontSide, flatShading: !!o.flat,
      map: o.map ?? null, transparent: (o.opacity ?? 1) < 1, opacity: o.opacity ?? 1, alphaTest: o.alphaTest ?? 0,
    });
    materials.set(key, m);
  }
  return m;
}

/**
 * Cached light-emitting material (LED screens, neon, lamps, lit signs). It glows fully at night and only faintly by
 * day: the lighting calls setGlow() when the hour changes. `intensity` is the night-time emissive strength.
 */
export function glow(color: THREE.ColorRepresentation, intensity = 1.2, o: { map?: THREE.Texture | null; side?: THREE.Side } = {}): THREE.MeshStandardMaterial {
  const key = `g|${hex(color)}|${intensity}|${o.map?.uuid ?? ""}|${o.side ?? THREE.FrontSide}`;
  let m = materials.get(key) as THREE.MeshStandardMaterial | undefined;
  if (!m) {
    m = new THREE.MeshStandardMaterial({ color, emissive: color, emissiveMap: o.map ?? null, map: o.map ?? null, roughness: 0.6, side: o.side ?? THREE.FrontSide });
    m.emissiveIntensity = intensity * (0.18 + 0.82 * glowLevel);
    materials.set(key, m);
    glows.push({ m, base: intensity });
  }
  return m;
}

/** 0 = day, 1 = night. */
export function setGlow(level: number) {
  glowLevel = Math.min(1, Math.max(0, level));
  for (const g of glows) g.m.emissiveIntensity = g.base * (0.18 + 0.82 * glowLevel);
}

/** Cached canvas texture. `draw` runs once per key. Repeats by default (set tex.repeat on a clone if needed). */
export function canvasTexture(key: string, w: number, h: number, draw: (g: CanvasRenderingContext2D, w: number, h: number) => void): THREE.CanvasTexture {
  let t = textures.get(key) as THREE.CanvasTexture | undefined;
  if (!t) {
    const c = document.createElement("canvas");
    c.width = w;
    c.height = h;
    draw(c.getContext("2d")!, w, h);
    t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.anisotropy = 4;
    textures.set(key, t);
  }
  return t;
}

/** Vertical ribs of a shipping container / corrugated sheet, one tile ~ 1 m wide. Use with texture repeat. */
export function corrugated(color: THREE.ColorRepresentation): THREE.CanvasTexture {
  const base = new THREE.Color(color);
  return canvasTexture(`corr|${base.getHexString()}`, 64, 64, (g, w, h) => {
    for (let x = 0; x < w; x++) {
      const k = 0.86 + 0.14 * Math.sin((x / w) * Math.PI * 2 * 4);
      g.fillStyle = "#" + base.clone().multiplyScalar(k).getHexString();
      g.fillRect(x, 0, 1, h);
    }
  });
}

/** Two-colour stripes (awnings, barriers). `vertical` = stripes run top to bottom. */
export function stripes(a: THREE.ColorRepresentation, b: THREE.ColorRepresentation, vertical = true): THREE.CanvasTexture {
  return canvasTexture(`str|${hex(a)}|${hex(b)}|${vertical}`, 64, 64, (g, w, h) => {
    g.fillStyle = hex(a);
    g.fillRect(0, 0, w, h);
    g.fillStyle = hex(b);
    if (vertical) g.fillRect(0, 0, w / 2, h);
    else g.fillRect(0, 0, w, h / 2);
  });
}

/** A copy of a cached texture with its own repeat (the copy shares the image). */
export function tiled(t: THREE.Texture, rx: number, ry: number): THREE.Texture {
  const key = `tile|${t.uuid}|${rx}|${ry}`;
  let c = textures.get(key);
  if (!c) {
    c = t.clone();
    c.repeat.set(rx, ry);
    c.needsUpdate = true;
    textures.set(key, c);
  }
  return c;
}

// ---------- primitives (origin at the bottom centre unless noted) ----------

export function box(w: number, h: number, d: number, m: THREE.Material): THREE.Mesh {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(0, h / 2, 0);
  return new THREE.Mesh(g, m);
}

export function cyl(r: number, h: number, m: THREE.Material, seg = 14, rTop = r): THREE.Mesh {
  const g = new THREE.CylinderGeometry(rTop, r, h, seg);
  g.translate(0, h / 2, 0);
  return new THREE.Mesh(g, m);
}

/** Round bar from a to b (pipes, cables, poles at an angle). */
export function beam(a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material, seg = 6): THREE.Mesh {
  const d = b.clone().sub(a), len = d.length() || 0.001;
  const mesh = new THREE.Mesh(new THREE.CylinderGeometry(r, r, len, seg), m);
  mesh.position.copy(a).lerp(b, 0.5);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
  return mesh;
}

/** A footprint (official metres) extruded from height y0 to y1, standing in the festival frame. */
export function prism(ring: Ring, y0: number, y1: number, m: THREE.Material, holes: Ring[] = []): THREE.Mesh {
  const g = new THREE.ExtrudeGeometry(ringShape(ring, holes), { depth: Math.max(0.02, y1 - y0), bevelEnabled: false });
  g.rotateX(-Math.PI / 2); // shape (east, north) + depth -> (east, up, -north)
  g.translate(0, y0, 0);
  return new THREE.Mesh(g, m);
}

/** A footprint (official metres) as a flat horizontal face at height y (ground patches, roofs, decks). */
export function slab(ring: Ring, y: number, m: THREE.Material, holes: Ring[] = []): THREE.Mesh {
  const g = new THREE.ShapeGeometry(ringShape(ring, holes));
  g.rotateX(-Math.PI / 2);
  g.translate(0, y, 0);
  return new THREE.Mesh(g, m);
}

/** A wall of height h along a polyline of festival-frame points (fences, banners, screens): thin box per segment. */
export function wall(points: THREE.Vector3[], h: number, thick: number, m: THREE.Material, closed = false): THREE.Group {
  const g = new THREE.Group();
  const n = points.length;
  for (let i = 0; i < (closed ? n : n - 1); i++) {
    const a = points[i], b = points[(i + 1) % n];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (len < 0.05) continue;
    const seg = box(len, h, thick, m);
    seg.position.set((a.x + b.x) / 2, Math.min(a.y, b.y), (a.z + b.z) / 2);
    seg.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
    g.add(seg);
  }
  return g;
}

/**
 * Stage / tower truss from a to b: four chords with zig-zag bracing, as one mesh. `size` = side of its square
 * section (0.3 – 0.5 m for stage truss, ~1 m for big towers).
 */
export function truss(a: THREE.Vector3, b: THREE.Vector3, size: number, m: THREE.Material): THREE.Mesh {
  const dir = b.clone().sub(a), len = dir.length() || 0.001;
  const r = Math.max(0.015, size * 0.055), h = size / 2;
  const parts: THREE.BufferGeometry[] = [];
  const bar = (p: THREE.Vector3, q: THREE.Vector3, rad: number) => {
    const d = q.clone().sub(p), l = d.length();
    const g = new THREE.CylinderGeometry(rad, rad, l, 4, 1, true);
    g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize()));
    g.translate((p.x + q.x) / 2, (p.y + q.y) / 2, (p.z + q.z) / 2);
    parts.push(g);
  };
  const corners: [number, number][] = [[-h, -h], [h, -h], [h, h], [-h, h]];
  for (const [x, z] of corners) bar(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, len, z), r);
  const steps = Math.max(1, Math.round(len / size));
  for (let s = 0; s < steps; s++) {
    const y0 = (s / steps) * len, y1 = ((s + 1) / steps) * len;
    for (let f = 0; f < 4; f++) {
      const [x0, z0] = corners[f], [x1, z1] = corners[(f + 1) % 4];
      const up = (s + f) % 2 === 0;
      bar(new THREE.Vector3(x0, up ? y0 : y1, z0), new THREE.Vector3(x1, up ? y1 : y0, z1), r * 0.7);
    }
  }
  const geo = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  const mesh = new THREE.Mesh(geo, m);
  mesh.position.copy(a);
  mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), dir.normalize());
  return mesh;
}

// ---------- signs ----------

export interface SignOpts {
  bg?: string | null;
  fg?: string;
  /** CSS font weight, default 800. */
  weight?: number;
  /** true = the sign lights up at night. */
  lit?: boolean;
  font?: string;
}

/** A flat sign with a text, centred on its origin, facing +Z, w x h metres. Plain lettering, not a brand logo. */
export function sign(text: string, w: number, h: number, o: SignOpts = {}): THREE.Mesh {
  const fg = o.fg ?? "#ffffff", bg = o.bg === undefined ? "#1b1b22" : o.bg;
  const ratio = Math.max(0.2, Math.min(12, w / h));
  const ch = 128, cw = Math.round(ch * ratio);
  const tex = canvasTexture(`sign|${text}|${cw}|${fg}|${bg}|${o.weight ?? 800}|${o.font ?? ""}`, cw, ch, (g) => {
    if (bg) { g.fillStyle = bg; g.fillRect(0, 0, cw, ch); }
    g.fillStyle = fg;
    g.textAlign = "center";
    g.textBaseline = "middle";
    let size = ch * 0.62;
    const font = (s: number) => `${o.weight ?? 800} ${s}px ${o.font ?? "Arial, Helvetica, sans-serif"}`;
    g.font = font(size);
    const tw = g.measureText(text).width;
    if (tw > cw * 0.9) { size *= (cw * 0.9) / tw; g.font = font(size); }
    g.fillText(text, cw / 2, ch / 2 + size * 0.04);
  });
  const m = o.lit ? glow("#ffffff", 0.9, { map: tex }) : mat("#ffffff", { map: tex, rough: 0.7, alphaTest: bg ? 0 : 0.4 });
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  mesh.userData.noShadow = true;
  return mesh;
}

// ---------- helpers ----------

/** Deterministic pseudo-random numbers in [0, 1) from a seed (same scene on every load). */
export function rand(seed: number): () => number {
  let s = (seed | 0) || 1;
  return () => {
    s = Math.imul(s ^ (s >>> 15), 0x2c1b3c6d);
    s = Math.imul(s ^ (s >>> 12), 0x297a2d39);
    s ^= s >>> 15;
    return (s >>> 0) / 4294967296;
  };
}
export const hashId = (id: string) => { let h = 2166136261; for (let i = 0; i < id.length; i++) h = Math.imul(h ^ id.charCodeAt(i), 16777619); return h >>> 0; };

/** Lighter (k > 0) or darker (k < 0) version of a colour, as "#rrggbb". */
export function shade(color: THREE.ColorRepresentation, k: number): string {
  const c = new THREE.Color(color);
  return "#" + (k >= 0 ? c.lerp(new THREE.Color("#ffffff"), k) : c.multiplyScalar(1 + k)).getHexString();
}

/**
 * Merges the static meshes of an object that share a material into one mesh per material (fewer draw calls).
 * Children marked userData.keep (animated parts, pickable parts) and everything under them stay as they are.
 * Returns a new group; the original geometries are disposed.
 */
export function mergeStatic(root: THREE.Object3D): THREE.Group {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const out = new THREE.Group();
  out.position.copy(root.position);
  out.quaternion.copy(root.quaternion);
  out.scale.copy(root.scale);
  out.userData = root.userData;
  const buckets = new Map<string, { m: THREE.Material; noShadow: boolean; geos: THREE.BufferGeometry[] }>();
  const keep: THREE.Object3D[] = [];
  const walk = (o: THREE.Object3D) => {
    if (o !== root && (o.userData.keep || o.userData.tick)) { keep.push(o); return; }
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh && !Array.isArray(mesh.material) && !(mesh as unknown as THREE.InstancedMesh).isInstancedMesh && !mesh.userData.tick) {
      let g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
      g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld));
      for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
      if (!g.attributes.normal) g.computeVertexNormals();
      if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array((g.attributes.position.count) * 2), 2));
      g.morphAttributes = {};
      const noShadow = !!mesh.userData.noShadow;
      const key = mesh.material.uuid + (noShadow ? "|n" : "");
      const b = buckets.get(key) ?? buckets.set(key, { m: mesh.material, noShadow, geos: [] }).get(key)!;
      b.geos.push(g);
      mesh.geometry.dispose();
    } else if (mesh.isMesh || (o as THREE.Line).isLine || (o as THREE.Sprite).isSprite || (o as THREE.Light).isLight) {
      keep.push(o);
      return;
    }
    for (const c of [...o.children]) walk(c);
  };
  walk(root);
  for (const b of buckets.values()) {
    const geo = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos);
    if (!geo) continue;
    if (b.geos.length > 1) b.geos.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(geo, b.m);
    if (b.noShadow) mesh.userData.noShadow = true;
    out.add(mesh);
  }
  for (const o of keep) {
    // keep the object's place relative to the root
    const m = new THREE.Matrix4().multiplyMatrices(inv, o.matrixWorld);
    o.removeFromParent();
    m.decompose(o.position, o.quaternion, o.scale);
    out.add(o);
  }
  return out;
}

/** Frees the cached materials and textures (they are recreated on demand). */
export function disposeKit() {
  materials.forEach((m) => m.dispose());
  textures.forEach((t) => t.dispose());
  materials.clear();
  textures.clear();
  glows.length = 0;
}

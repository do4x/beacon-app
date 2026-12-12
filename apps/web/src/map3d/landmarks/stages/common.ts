// Shared parts of the stage and venue models: merged bar frames, scaffold towers, lattice towers, line arrays,
// light dots and the canvas textures of LED surfaces. Sizes in metres; see ../../README.md for the conventions.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { canvasTexture, glow, mat, rand } from "../../kit.ts";

export const V = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
export type Seg = [THREE.Vector3, THREE.Vector3];

/** Moves (and optionally turns) an object, then returns it. */
export function put<T extends THREE.Object3D>(o: T, x: number, y: number, z: number, ry = 0): T {
  o.position.set(x, y, z);
  if (ry) o.rotation.y = ry;
  return o;
}

/** Many thin straight bars as one mesh (scaffolds, frames, railings). */
export function bars(segs: Seg[], r: number, m: THREE.Material, sides = 4): THREE.Mesh {
  const up = new THREE.Vector3(0, 1, 0), q = new THREE.Quaternion();
  const parts: THREE.BufferGeometry[] = [];
  for (const [a, b] of segs) {
    const d = b.clone().sub(a), len = d.length();
    if (len < 1e-3) continue;
    const g = new THREE.CylinderGeometry(r, r, len, sides, 1, true);
    g.applyQuaternion(q.setFromUnitVectors(up, d.normalize()));
    g.translate((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    parts.push(g);
  }
  const geo = parts.length ? mergeGeometries(parts)! : new THREE.BufferGeometry();
  parts.forEach((p) => p.dispose());
  return new THREE.Mesh(geo, m);
}

/** Bars of a scaffold tower: origin at the bottom centre, w along x, d along z. Perimeter frames only. */
export function scaffoldSegs(w: number, d: number, h: number, bay = 2.2, lift = 2, y0 = 0): Seg[] {
  const nx = Math.max(1, Math.round(w / bay)), nz = Math.max(1, Math.round(d / bay)), ny = Math.max(1, Math.round(h / lift));
  const X = (i: number) => -w / 2 + (i / nx) * w, Z = (k: number) => -d / 2 + (k / nz) * d, Y = (j: number) => y0 + (j / ny) * h;
  const segs: Seg[] = [];
  for (let i = 0; i <= nx; i++) for (let k = 0; k <= nz; k++) {
    if (i !== 0 && i !== nx && k !== 0 && k !== nz) continue;
    segs.push([V(X(i), y0, Z(k)), V(X(i), y0 + h, Z(k))]);
  }
  for (let j = 1; j <= ny; j++) {
    const y = Y(j), yb = Y(j - 1);
    segs.push([V(X(0), y, Z(0)), V(X(nx), y, Z(0))], [V(X(0), y, Z(nz)), V(X(nx), y, Z(nz))]);
    segs.push([V(X(0), y, Z(0)), V(X(0), y, Z(nz))], [V(X(nx), y, Z(0)), V(X(nx), y, Z(nz))]);
    for (let i = 0; i < nx; i++) {
      if ((i + j) % 2) continue;
      segs.push([V(X(i), yb, Z(0)), V(X(i + 1), y, Z(0))], [V(X(i + 1), yb, Z(nz)), V(X(i), y, Z(nz))]);
    }
    for (let k = 0; k < nz; k++) {
      if ((k + j) % 2) continue;
      segs.push([V(X(0), yb, Z(k + 1)), V(X(0), y, Z(k))], [V(X(nx), yb, Z(k)), V(X(nx), y, Z(k + 1))]);
    }
  }
  return segs;
}

/** Scaffold tower as one mesh (galvanised steel by default). */
export function scaffold(w: number, d: number, h: number, m: THREE.Material = mat("#8d9299", { rough: 0.5, metal: 0.5 }), bay = 2.2, lift = 2): THREE.Mesh {
  return bars(scaffoldSegs(w, d, h, bay, lift), 0.035, m);
}

/**
 * Square lattice tower (delay towers, light towers): four legs, rings and one diagonal per face and level.
 * Origin at the bottom centre; `base` and `top` are the side lengths at the ground and at the top.
 */
export function latticeTower(h: number, base: number, top: number, m: THREE.Material, levels = Math.max(2, Math.round(h / 2.5)), legR = 0.06): THREE.Mesh {
  const segs: Seg[] = [];
  const half = (j: number) => (base + (top - base) * (j / levels)) / 2;
  const corner = (j: number, c: number) => { const s = half(j); return V(c === 0 || c === 3 ? -s : s, (j / levels) * h, c < 2 ? -s : s); };
  for (let c = 0; c < 4; c++) segs.push([corner(0, c), corner(levels, c)]);
  for (let j = 1; j <= levels; j++) for (let c = 0; c < 4; c++) {
    segs.push([corner(j, c), corner(j, (c + 1) % 4)]);
    segs.push((j + c) % 2 ? [corner(j - 1, c), corner(j, (c + 1) % 4)] : [corner(j - 1, (c + 1) % 4), corner(j, c)]);
  }
  return bars(segs, legR, m);
}

/**
 * A hanging line array: `n` black boxes in a gentle J curve. Origin at the top centre (rigging point);
 * the boxes face +Z and hang towards -Y.
 */
export function lineArray(n: number, w = 1.3, boxH = 0.42, d = 0.75): THREE.Group {
  const g = new THREE.Group();
  const body = mat("#101114", { rough: 0.6 }), grill = mat("#2b2d33", { rough: 0.9 });
  let y = 0, z = 0, tilt = 0;
  for (let i = 0; i < n; i++) {
    tilt = (i * i * 0.0035);
    const cab = new THREE.Mesh(new THREE.BoxGeometry(w, boxH * 0.93, d), body);
    cab.position.set(0, y - boxH / 2, z);
    cab.rotation.x = tilt;
    g.add(cab);
    const fr = new THREE.Mesh(new THREE.PlaneGeometry(w * 0.9, boxH * 0.72), grill);
    fr.position.set(0, 0, d / 2 + 0.01);
    cab.add(fr);
    y -= boxH * Math.cos(tilt);
    z -= boxH * Math.sin(tilt) * 0.9;
  }
  const bumper = new THREE.Mesh(new THREE.BoxGeometry(w * 0.9, 0.12, d * 1.1), mat("#3a3c42", { metal: 0.4, rough: 0.5 }));
  bumper.position.y = 0.08;
  g.add(bumper);
  return g;
}

/** Small light points (festoon bulbs, edge lights) as one mesh that glows at night. */
export function dots(points: THREE.Vector3[], r: number, color: THREE.ColorRepresentation, intensity = 2.2): THREE.Mesh {
  const base = new THREE.OctahedronGeometry(r, 0);
  const parts = points.map((p) => base.clone().translate(p.x, p.y, p.z));
  const geo = parts.length ? mergeGeometries(parts)! : new THREE.BufferGeometry();
  parts.forEach((p) => p.dispose());
  base.dispose();
  const mesh = new THREE.Mesh(geo, glow(color, intensity));
  mesh.userData.noShadow = true;
  return mesh;
}

/** Points every `step` metres along a polyline (ends included). */
export function along(line: THREE.Vector3[], step: number): THREE.Vector3[] {
  const out: THREE.Vector3[] = [];
  for (let i = 0; i < line.length - 1; i++) {
    const a = line[i], b = line[i + 1], n = Math.max(1, Math.round(a.distanceTo(b) / step));
    for (let k = i === 0 ? 0 : 1; k <= n; k++) out.push(a.clone().lerp(b, k / n));
  }
  return out;
}

/** A polygon in the local XY plane extruded from z0 to z1 (flat facets). Points are [x, y]. */
export function extrudeXY(pts: [number, number][], z0: number, z1: number, m: THREE.Material): THREE.Mesh {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, y]) => new THREE.Vector2(x, y))), { depth: Math.abs(z1 - z0), bevelEnabled: false });
  g.translate(0, 0, Math.min(z0, z1));
  return new THREE.Mesh(g, m);
}

/** A polygon in the local XZ plane (seen from above) extruded from y0 to y1. Points are [x, z]. */
export function extrudeXZ(pts: [number, number][], y0: number, y1: number, m: THREE.Material): THREE.Mesh {
  const g = new THREE.ExtrudeGeometry(new THREE.Shape(pts.map(([x, z]) => new THREE.Vector2(x, -z))), { depth: Math.abs(y1 - y0), bevelEnabled: false });
  g.rotateX(-Math.PI / 2);
  g.translate(0, Math.min(y0, y1), 0);
  return new THREE.Mesh(g, m);
}

/** A flat panel w x h facing +Z, centred on its origin (LED screens, banners). */
export function panel(w: number, h: number, m: THREE.Material, shadow = false): THREE.Mesh {
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(w, h), m);
  if (!shadow) mesh.userData.noShadow = true;
  return mesh;
}

/** A quad through four corners (counter-clockwise seen from its front), with full-range UVs. */
export function quad(a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3, m: THREE.Material): THREE.Mesh {
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute([a, b, c, a, c, d].flatMap((p) => [p.x, p.y, p.z]), 3));
  g.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
  g.computeVertexNormals();
  return new THREE.Mesh(g, m);
}

// ---------- textures ----------

/** LED strip of the Center Stage towers: two columns of amber bars on black. */
export function amberBarsTexture(): THREE.CanvasTexture {
  return canvasTexture("stages|amber-bars", 96, 1024, (g, w, h) => {
    g.fillStyle = "#0c0906";
    g.fillRect(0, 0, w, h);
    for (const x0 of [8, 54]) {
      for (let y = 6; y < h - 6; y += 7) {
        g.fillStyle = y % 14 < 7 ? "#ffb24a" : "#ff9a2e";
        g.fillRect(x0, y, 34, 4);
        g.fillStyle = "#ffd89a";
        g.fillRect(x0 + 3, y + 1, 28, 1);
      }
    }
  });
}

/** Generic LED content: a soft colour gradient with blocky "pixels". `colors` run top to bottom. */
export function ledTexture(key: string, colors: string[], seed = 7, blocks = 60): THREE.CanvasTexture {
  return canvasTexture(`stages|led|${key}`, 256, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    colors.forEach((c, i) => grad.addColorStop(colors.length === 1 ? 0 : i / (colors.length - 1), c));
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    const r = rand(seed);
    for (let i = 0; i < blocks; i++) {
      g.fillStyle = `rgba(255,255,255,${(0.05 + r() * 0.18).toFixed(3)})`;
      const s = 8 + Math.floor(r() * 5) * 8;
      g.fillRect(Math.floor(r() * 32) * 8, Math.floor(r() * 32) * 8, s, s * (0.5 + r()));
    }
  });
}

/** Tall LED column showing stacked glowing letter tiles (the "MARIO" columns of the Center Stage photo). */
export function tilesTexture(key: string, a: string, b: string, text = ""): THREE.CanvasTexture {
  return canvasTexture(`stages|tiles|${key}|${text}`, 96, 512, (g, w, h) => {
    g.fillStyle = "#1a0714";
    g.fillRect(0, 0, w, h);
    const n = Math.max(5, text.length || 5), th = h / n;
    for (let i = 0; i < n; i++) {
      const grad = g.createLinearGradient(0, i * th, 0, (i + 1) * th);
      grad.addColorStop(0, a);
      grad.addColorStop(1, b);
      g.fillStyle = grad;
      g.beginPath();
      g.roundRect(6, i * th + 5, w - 12, th - 10, 12);
      g.fill();
      if (text[i]) {
        g.fillStyle = "#fff2e6";
        g.font = `800 ${Math.round(th * 0.62)}px Arial, Helvetica, sans-serif`;
        g.textAlign = "center";
        g.textBaseline = "middle";
        g.fillText(text[i], w / 2, i * th + th / 2 + 2);
      }
    }
  });
}

/** Printed camouflage of moss and rock (stage skirts and roof liners of the Center Stage). */
export function mossTexture(): THREE.CanvasTexture {
  return canvasTexture("stages|moss", 256, 128, (g, w, h) => {
    g.fillStyle = "#2a2c28";
    g.fillRect(0, 0, w, h);
    const r = rand(41);
    const cols = ["#4c5a36", "#5f6b44", "#77806a", "#3a4030", "#8b8f86", "#252722"];
    for (let i = 0; i < 260; i++) {
      g.fillStyle = cols[Math.floor(r() * cols.length)];
      g.beginPath();
      g.ellipse(r() * w, r() * h, 4 + r() * 16, 3 + r() * 8, r() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
  });
}

/** Text drawn on a canvas texture; `draw` may decorate before the text. Returns the texture (not repeated). */
export function textTexture(key: string, text: string, cw: number, ch: number, o: { bg?: string | null; fg?: string; stroke?: string; strokeW?: number; font?: string; weight?: number; fill?: number; spacing?: number } = {}): THREE.CanvasTexture {
  return canvasTexture(`stages|text|${key}|${text}`, cw, ch, (g) => {
    if (o.bg) { g.fillStyle = o.bg; g.fillRect(0, 0, cw, ch); }
    g.textAlign = "center";
    g.textBaseline = "middle";
    let size = ch * (o.fill ?? 0.7);
    const font = (s: number) => `${o.weight ?? 800} ${s}px ${o.font ?? "Arial, Helvetica, sans-serif"}`;
    g.font = font(size);
    if (o.spacing) (g as unknown as { letterSpacing: string }).letterSpacing = `${o.spacing}px`;
    const tw = g.measureText(text).width;
    if (tw > cw * 0.94) { size *= (cw * 0.94) / tw; g.font = font(size); }
    if (o.stroke) { g.lineWidth = o.strokeW ?? 6; g.strokeStyle = o.stroke; g.lineJoin = "round"; g.strokeText(text, cw / 2, ch / 2 + size * 0.04); }
    if (o.fg !== "none") { g.fillStyle = o.fg ?? "#ffffff"; g.fillText(text, cw / 2, ch / 2 + size * 0.04); }
  });
}

/** A crowd barrier / low fence line between two points: posts, a top rail and a mesh-like panel. */
export function barrier(a: THREE.Vector3, b: THREE.Vector3, h: number, m: THREE.Material, postEvery = 2.5): THREE.Group {
  const g = new THREE.Group();
  const len = Math.hypot(b.x - a.x, b.z - a.z);
  if (len < 0.05) return g;
  const p = new THREE.Mesh(new THREE.BoxGeometry(len, h * 0.82, 0.04), m);
  p.position.set((a.x + b.x) / 2, a.y + h * 0.5, (a.z + b.z) / 2);
  p.rotation.y = -Math.atan2(b.z - a.z, b.x - a.x);
  g.add(p);
  const n = Math.max(1, Math.round(len / postEvery));
  const segs: Seg[] = [[V(a.x, a.y + h, a.z), V(b.x, a.y + h, b.z)]];
  for (let i = 0; i <= n; i++) {
    const q = a.clone().lerp(b, i / n);
    segs.push([V(q.x, a.y, q.z), V(q.x, a.y + h, q.z)]);
  }
  g.add(bars(segs, 0.035, m));
  return g;
}

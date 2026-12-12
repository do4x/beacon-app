// What surrounds the festival, in 3D: the town of Costinești south of Str. Henri Coandă (guesthouses with tiled
// roofs, taller hotels towards the sea, as in the drone photo), the railway station, thatch umbrellas on the beach,
// decor trees along the streets, in the gardens and on the verges, and the wreck offshore. Decor only: nothing
// here is an official festival structure, and every piece keeps clear of the official data (occupancy test).
// The flat part (sea, beach, fields, roads) is in env-flat.ts and is drawn with the ground.
import * as THREE from "three";
import { LAYOUT, railSides } from "./env-flat.ts";
import { disposeWithGeometry, imageAxes, occupancy, px2m, registerNight } from "./env-kit.ts";
import { P } from "./frame.ts";
import { canvasTexture, rand } from "./kit.ts";
import type { BuildCtx, Pt } from "./types.ts";
import { instancedTrees } from "./vegetation.ts";

const FLOOR = 3.0; // metres per storey
const BAY = 3.4;   // metres per window bay
const TILE_BAYS = 8, TILE_FLOORS = 8;

/** Facade tile: 8 bays x 8 storeys of windows on a white wall (tinted by the vertex colours). */
function facadeTex(): THREE.Texture {
  return canvasTexture("env|facade", 256, 256, (g, w, h) => {
    g.fillStyle = "#f4f2ee";
    g.fillRect(0, 0, w, h);
    const bw = w / TILE_BAYS, fh = h / TILE_FLOORS;
    for (let f = 0; f < TILE_FLOORS; f++) for (let b = 0; b < TILE_BAYS; b++) {
      const x = b * bw, y = f * fh;
      g.fillStyle = "#d9d5cc"; // slab line
      g.fillRect(x, y + fh - 2, bw, 2);
      g.fillStyle = "#3e4a58";
      g.fillRect(x + bw * 0.22, y + fh * 0.22, bw * 0.56, fh * 0.52);
      g.fillStyle = "#6c7c8c";
      g.fillRect(x + bw * 0.22, y + fh * 0.22, bw * 0.56, fh * 0.1);
    }
  });
}
/** The same tile at night: about a third of the windows lit warm. */
function facadeNight(): THREE.Texture {
  return canvasTexture("env|facade-night", 256, 256, (g, w, h) => {
    g.fillStyle = "#000000";
    g.fillRect(0, 0, w, h);
    const bw = w / TILE_BAYS, fh = h / TILE_FLOORS, r = rand(77);
    for (let f = 0; f < TILE_FLOORS; f++) for (let b = 0; b < TILE_BAYS; b++) {
      if (r() > 0.36) continue;
      const k = 0.65 + r() * 0.35;
      g.fillStyle = `rgb(${255 * k | 0},${(200 + r() * 30) * k | 0},${(120 + r() * 50) * k | 0})`;
      g.fillRect(b * bw + bw * 0.22, f * fh + fh * 0.22, bw * 0.56, fh * 0.52);
    }
  });
}

/** Collects walls and roofs of box buildings (vertex colours, flat faces). Points in official metres. */
class Blocks {
  wall: number[] = []; wallUv: number[] = []; wallCol: number[] = [];
  roof: number[] = []; roofCol: number[] = [];
  private push(arr: number[], col: number[], c: THREE.Color, ...pts: THREE.Vector3[]) {
    for (const p of pts) { arr.push(p.x, p.y, p.z); col.push(c.r, c.g, c.b); }
  }
  /**
   * A building: centre c, unit axis u (official metres) along its length L, depth D, height H, roof "flat" or "hip".
   * uvOff shifts the facade tile so neighbours do not share the same lit windows.
   */
  add(c: Pt, u: Pt, L: number, D: number, H: number, roof: "flat" | "hip", wallC: THREE.Color, roofC: THREE.Color, uvOff: [number, number]) {
    const v: Pt = [-u[1], u[0]];
    const at = (a: number, b: number, h: number) => P(c[0] + u[0] * a + v[0] * b, c[1] + u[1] * a + v[1] * b, h);
    const corners: [number, number][] = [[-L / 2, -D / 2], [L / 2, -D / 2], [L / 2, D / 2], [-L / 2, D / 2]];
    let along = 0;
    for (let i = 0; i < 4; i++) {
      const [a0, b0] = corners[i], [a1, b1] = corners[(i + 1) % 4], len = Math.hypot(a1 - a0, b1 - b0);
      const p0 = at(a0, b0, 0), p1 = at(a1, b1, 0), p2 = at(a1, b1, H), p3 = at(a0, b0, H);
      // counter-clockwise seen from outside (the ring runs counter-clockwise seen from above)
      this.push(this.wall, this.wallCol, wallC, p0, p1, p2, p0, p2, p3);
      const u0 = along / (BAY * TILE_BAYS) + uvOff[0], u1 = (along + len) / (BAY * TILE_BAYS) + uvOff[0];
      const v0 = uvOff[1], v1 = H / (FLOOR * TILE_FLOORS) + uvOff[1];
      this.wallUv.push(u0, v0, u1, v0, u1, v1, u0, v0, u1, v1, u0, v1);
      along += len;
    }
    if (roof === "flat") {
      const [a, b, cc, d] = corners.map(([x, y]) => at(x, y, H));
      this.push(this.roof, this.roofCol, roofC, a, b, cc, a, cc, d);
    } else {
      const o = 0.45, Lr = L / 2 + o, Dr = D / 2 + o, rh = Math.min(D, L) * 0.32, ridge = Math.max(0, Lr - Dr);
      const e0 = at(-Lr, -Dr, H), e1 = at(Lr, -Dr, H), e2 = at(Lr, Dr, H), e3 = at(-Lr, Dr, H);
      const r0 = at(-ridge, 0, H + rh), r1 = at(ridge, 0, H + rh);
      const dark = roofC.clone().multiplyScalar(0.86);
      this.push(this.roof, this.roofCol, roofC, e0, e1, r1, e0, r1, r0);   // long side
      this.push(this.roof, this.roofCol, roofC, e2, e3, r0, e2, r0, r1);   // other long side
      this.push(this.roof, this.roofCol, dark, e1, e2, r1);                 // hip ends
      this.push(this.roof, this.roofCol, dark, e3, e0, r0);
    }
  }
  meshes(): THREE.Mesh[] {
    const out: THREE.Mesh[] = [];
    if (this.wall.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(this.wall, 3));
      g.setAttribute("uv", new THREE.Float32BufferAttribute(this.wallUv, 2));
      g.setAttribute("color", new THREE.Float32BufferAttribute(this.wallCol, 3));
      g.computeVertexNormals();
      const m = new THREE.MeshStandardMaterial({ map: facadeTex(), vertexColors: true, roughness: 0.9, emissive: "#ffffff", emissiveMap: facadeNight() });
      registerNight(m, 1.1);
      const mesh = new THREE.Mesh(g, m);
      mesh.name = "oras-pereti";
      disposeWithGeometry(mesh);
      out.push(mesh);
    }
    if (this.roof.length) {
      const g = new THREE.BufferGeometry();
      g.setAttribute("position", new THREE.Float32BufferAttribute(this.roof, 3));
      g.setAttribute("color", new THREE.Float32BufferAttribute(this.roofCol, 3));
      g.computeVertexNormals();
      const mesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.85 }));
      mesh.name = "oras-acoperisuri";
      disposeWithGeometry(mesh);
      out.push(mesh);
    }
    return out;
  }
}

export function buildEnvironment(ctx: BuildCtx): THREE.Object3D {
  const g = new THREE.Group();
  g.name = "imprejurimi";
  const al = ctx.data.harta, ppm = al.px_pe_m, L = LAYOUT;
  const M = (x: number, y: number) => px2m(al, x, y);
  const ax = imageAxes(al);
  const occ = occupancy(ctx.data, 6, 4);
  const blocks = new Blocks();
  const r = rand(5150);
  const trees = { mature: [] as [number, number, number, number][], poplar: [] as [number, number, number, number][] };
  let seed = 1;
  const tree = (kind: "mature" | "poplar", e: number, n: number, h: number) => { if (occ.free(e, n, 3)) trees[kind].push([e, n, h, seed++]); };

  // --- the town: blocks between the streets ---
  const WALLS = ["#f3efe6", "#efe3c4", "#f2d7a0", "#e9e6e0", "#f1c9b0", "#dfe7e4", "#f6efd8"].map((c) => new THREE.Color(c));
  const HOTEL = ["#f4f1ea", "#f1df9e", "#ecd28a", "#e9e9e6", "#f3e6c8"].map((c) => new THREE.Color(c));
  const TILES = ["#a4513a", "#b0603f", "#8f4a38", "#9a5a4a", "#6d5b55"].map((c) => new THREE.Color(c));
  const FLATR = new THREE.Color("#b9b6ae");
  const xs = [L.town.x0, ...L.townStreetsX, L.town.x1], ys = [L.coanda.y, ...L.townStreetsY, L.town.y1];
  const edge = 9 * ppm; // half street + pavement
  for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) {
    const bx0 = xs[i] + edge, bx1 = xs[i + 1] - edge, by0 = ys[j] + edge, by1 = ys[j + 1] - edge;
    const seaSide = i === xs.length - 2;
    const lot = (seaSide ? 34 : 22) * ppm;
    for (let x = bx0; x + lot * 0.8 <= bx1; x += lot) for (let y = by0; y + lot * 0.8 <= by1; y += lot) {
      if (r() < 0.22) continue; // a garden, a yard
      const cx = x + lot / 2, cy = y + lot / 2;
      const c = M(Math.min(cx, bx1 - lot / 2), Math.min(cy, by1 - lot / 2));
      const hotel = seaSide ? r() < 0.75 : r() < 0.12;
      const Lm = hotel ? 18 + r() * 12 : 9 + r() * 6, Dm = hotel ? 12 + r() * 6 : 8 + r() * 5;
      if (!occ.free(c[0], c[1], Math.max(Lm, Dm) / 2)) continue;
      const floors = hotel ? 4 + Math.floor(r() * 5) : 2 + Math.floor(r() * 2);
      const along: Pt = r() < 0.5 ? ax.right : ax.down;
      blocks.add(c, along, Lm, Dm, floors * FLOOR + 0.6, hotel ? "flat" : "hip",
        (hotel ? HOTEL : WALLS)[Math.floor(r() * (hotel ? HOTEL.length : WALLS.length))].clone().multiplyScalar(0.94 + r() * 0.08),
        hotel ? FLATR : TILES[Math.floor(r() * TILES.length)], [Math.floor(r() * 8) / 8, Math.floor(r() * 8) / 8]);
      if (!hotel && r() < 0.6) {
        const o = M(cx + (r() - 0.5) * lot * 0.8, cy + (r() - 0.5) * lot * 0.8);
        tree("mature", o[0], o[1], 6 + r() * 5);
      }
    }
  }
  // street trees in the town
  for (const y of L.townStreetsY) for (let x = L.town.x0 + 40; x < L.town.x1 - 20; x += 13 * ppm) {
    if (r() < 0.3) continue;
    for (const s of [-1, 1]) { const p = M(x, y + s * 6 * ppm); tree("mature", p[0], p[1], 7 + r() * 4); }
  }
  for (const x of L.townStreetsX) for (let y = L.coanda.y + 40; y < L.town.y1; y += 13 * ppm) {
    if (r() < 0.3) continue;
    for (const s of [-1, 1]) { const p = M(x + s * 6 * ppm, y); tree("mature", p[0], p[1], 7 + r() * 4); }
  }

  // --- the railway station (Gara Costinești), west of the tracks at the south edge of the frame ---
  const rs = railSides(ctx);
  if (rs) {
    // the west rail of the strip near image row 1960
    const west = rs.right.map((p) => p);
    let best = 0, bestD = Infinity;
    const target = M(1372, 1960);
    west.forEach((p, i) => { const d = Math.hypot(p[0] - target[0], p[1] - target[1]); if (d < bestD && i + 1 < west.length) { bestD = d; best = i; } });
    const a = west[best], b = west[best + 1];
    const dl = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, u: Pt = [(b[0] - a[0]) / dl, (b[1] - a[1]) / dl];
    let nrm: Pt = [-u[1], u[0]];
    // the normal that points away from the other rail (west)
    const other = rs.left[best];
    if ((other[0] - a[0]) * nrm[0] + (other[1] - a[1]) * nrm[1] > 0) nrm = [-nrm[0], -nrm[1]];
    const t = Math.max(0, Math.min(1, ((target[0] - a[0]) * u[0] + (target[1] - a[1]) * u[1]) / dl));
    const base: Pt = [a[0] + u[0] * dl * t, a[1] + u[1] * dl * t];
    const off = (d: number): Pt => [base[0] + nrm[0] * d, base[1] + nrm[1] * d];
    blocks.add(off(13), u, 26, 9, 7.2, "hip", new THREE.Color("#efe0bd"), new THREE.Color("#9a4a36"), [0, 0]);
    // platform: a low long slab along the track
    const pl = off(3.5);
    const plat = new THREE.Mesh(new THREE.BoxGeometry(140, 0.55, 4), new THREE.MeshStandardMaterial({ color: "#bdb8ad", roughness: 0.9 }));
    plat.position.copy(P(pl[0], pl[1], 0.275));
    plat.rotation.y = Math.atan2(u[1], u[0]);
    plat.name = "gara-peron";
    disposeWithGeometry(plat);
    g.add(plat);
    for (let k = -3; k <= 3; k++) { const q = off(20); tree("mature", q[0] + u[0] * k * 12, q[1] + u[1] * k * 12, 8 + r() * 3); }
  }

  // --- decor trees on the verges ---
  // between the festival and the coast street
  for (let k = 0; k < 150; k++) {
    const x = 3320 + r() * (L.street.x - 20 - 3320), y = 700 + r() * (L.coanda.y - 20 - 700);
    const p = M(x, y);
    tree("mature", p[0], p[1], 6 + r() * 5);
  }
  // between the camping and the festival, and the dunes north of it
  for (let k = 0; k < 150; k++) {
    const x = 1500 + r() * 2100, y = -160 + r() * 520;
    const p = M(x, y);
    tree(r() < 0.3 ? "poplar" : "mature", p[0], p[1], 7 + r() * 6);
  }
  // poplar windbreaks along the railway (both sides) and along Str. Henri Coandă west of the tracks
  if (rs) {
    for (const side of [rs.left, rs.right]) {
      const sgn = side === rs.left ? 1 : -1;
      for (let i = 0; i + 1 < side.length; i++) {
        const a = side[i], b = side[i + 1], len = Math.hypot(b[0] - a[0], b[1] - a[1]);
        const nx = -(b[1] - a[1]) / len, ny = (b[0] - a[0]) / len;
        for (let s = 0; s < len; s += 11) {
          if (r() < 0.35) continue;
          const t = s / len, d = (9 + r() * 4) * sgn;
          tree("poplar", a[0] + (b[0] - a[0]) * t + nx * d, a[1] + (b[1] - a[1]) * t + ny * d, 12 + r() * 6);
        }
      }
    }
  }
  for (let x = -800; x < 1250; x += 11 * ppm) {
    if (r() < 0.4) continue;
    const p = M(x, L.coanda.y + 9 * ppm);
    tree("poplar", p[0], p[1], 11 + r() * 6);
  }
  for (let y = -1300; y < 2000; y += 11 * ppm) {
    if (r() < 0.4) continue;
    const p = M(L.westRoad.x + 9 * ppm, y);
    tree("poplar", p[0], p[1], 11 + r() * 6);
  }
  const tm = instancedTrees("mature", trees.mature, "copaci-decor", 0);
  const tp = instancedTrees("poplar", trees.poplar, "plopi-decor", 0);
  for (const m of [tm, tp]) if (m) g.add(m);

  // --- thatch umbrellas on the beach, in rows parallel to the water ---
  {
    const pole = new THREE.CylinderGeometry(0.035, 0.035, 2.3, 5, 1, true).translate(0, 1.15, 0);
    const top = new THREE.ConeGeometry(1.15, 0.55, 9, 1, true).translate(0, 2.45, 0);
    const geo = new THREE.BufferGeometry();
    const parts = [pole.toNonIndexed(), top.toNonIndexed()];
    const pos: number[] = [], nor: number[] = [], col: number[] = [];
    const cols = [new THREE.Color("#6b5a48"), new THREE.Color("#ffffff")];
    parts.forEach((p, k) => {
      p.computeVertexNormals();
      const a = p.attributes.position, n = p.attributes.normal;
      for (let i = 0; i < a.count; i++) { pos.push(a.getX(i), a.getY(i), a.getZ(i)); nor.push(n.getX(i), n.getY(i), n.getZ(i)); col.push(cols[k].r, cols[k].g, cols[k].b); }
      p.dispose();
    });
    pole.dispose(); top.dispose();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("normal", new THREE.Float32BufferAttribute(nor, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 3));
    const spots: Pt[] = [];
    for (let y = 560; y < 5400; y += 4.2 * ppm) {
      if (Math.floor(y / 260) % 4 === 3) continue; // gaps between the beach concessions
      for (const back of [11, 16.5, 22]) {
        const x = L.shoreX(y) - back * ppm;
        if (x < L.street.x + 6 * ppm) continue;
        if (r() < 0.25) continue;
        spots.push(M(x, y));
      }
    }
    const thatch = [new THREE.Color("#c9a66b"), new THREE.Color("#b8925a"), new THREE.Color("#d4b47c")];
    const other = [new THREE.Color("#f2f2f0"), new THREE.Color("#2f6fb0"), new THREE.Color("#e8532f")];
    const mesh = new THREE.InstancedMesh(geo, new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.9, side: THREE.DoubleSide }), spots.length);
    const mx = new THREE.Matrix4(), q = new THREE.Quaternion(), s1 = new THREE.Vector3(1, 1, 1);
    spots.forEach((p, i) => {
      mx.compose(P(p[0], p[1], 0), q, s1);
      mesh.setMatrixAt(i, mx);
      mesh.setColorAt(i, (Math.floor(p[1] / 70) % 3 === 0 ? other : thatch)[i % 3]);
    });
    mesh.name = "umbrele-plaja";
    mesh.computeBoundingSphere();
    disposeWithGeometry(mesh);
    g.add(mesh);
  }

  // --- the wreck offshore (the Evangelia, south of the resort), as in the corner of the illustration ---
  {
    const c = M(L.shoreX(4100) + 330, 4100), u = ax.down;
    const hull = new THREE.Shape();
    hull.moveTo(-34, -6); hull.lineTo(26, -6); hull.quadraticCurveTo(40, -3, 44, 0); hull.quadraticCurveTo(40, 3, 26, 6); hull.lineTo(-34, 6); hull.lineTo(-36, 0); hull.closePath();
    const geo = new THREE.ExtrudeGeometry(hull, { depth: 4.5, bevelEnabled: false });
    geo.rotateX(-Math.PI / 2);
    const m = new THREE.MeshStandardMaterial({ color: "#6e3f2c", roughness: 0.95 });
    const w = new THREE.Mesh(geo, m);
    const deck = new THREE.Mesh(new THREE.BoxGeometry(14, 6, 9), m);
    deck.position.set(-20, 6, 0);
    w.add(deck);
    w.position.copy(P(c[0], c[1], -1.2));
    w.rotation.set(0, Math.atan2(u[1], u[0]), 0.06);
    w.name = "epava";
    disposeWithGeometry(w);
    disposeWithGeometry(deck);
    g.add(w);
  }

  for (const m of blocks.meshes()) g.add(m);
  return g;
}

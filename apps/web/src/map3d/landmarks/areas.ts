// Open areas of the festival: the camping field (nib-351), the bus stop (nib-401) and two car parks (nib-402,
// nib-403). They are not buildings, so each one is a ground patch on its official outline with simple boxes for the
// tents, buses and cars. Positions, orientation and outlines come from the official map (see ../README.md).
//
// Local frame of an area: u runs along the long axis of its oriented box, v across it (metres). The group sits at
// the box centre and is turned by the box angle, so a local point (u, v) is official metres
// (cx + u*cos + v*sin, cy + u*sin - v*cos). Every object is placed only where its whole footprint lies inside the
// outline.
import * as THREE from "three";
import { box, canvasTexture, hashId, mat, rand, slab, wall } from "../kit.ts";
import { P, buildingBox, pointInRing, ringCentroid, ringShape } from "../frame.ts";
import type { Building, ExtraDef, Registry, Ring } from "../types.ts";

const GRASS = "#7a9e45";
const FENCE = "#9aa1a8";
const ASPHALT = "#4a4b52";
const TENT_COLOURS = ["#e4572e", "#f3a712", "#29a19c", "#3a6ea5", "#f4f4f4", "#8e44ad", "#2ecc71"];
const CAR_COLOURS = ["#e8e8ea", "#1d1f24", "#9aa3ad", "#b3352b", "#2b4c7e", "#d9d4c3", "#5b6b5a"];
const BUS_BLUE = "#1f6fb2";
const BUS_WHITE = "#f4f4f4";

// Real sizes in metres.
const TENT_W = 2.2, TENT_D = 2.2, TENT_H = 1.3;
const CAR_W = 1.8, CAR_L = 4.4, CAR_H = 1.5;
const BUS_L = 12, BUS_W = 2.5, BUS_H = 3.2;
const BAY_W = 2.5;          // width of one parking bay (along u)
const BAY_DEPTH = 5;        // length of one parking bay (along v)
const BAY_PERIOD = 48;      // parking bays are laid out in blocks of two rows every 48 m; the rest is open asphalt
const BAY_BLOCK = 2 * BAY_DEPTH;
const BAY_PX = 40;          // texture resolution, pixels per metre
const FILL = 0.5;           // share of the drawn bays with a parked car
const TENT_FILL = 0.4;      // share of the tent grid cells with a tent
const LIFT = 0.03;          // ground patches sit a few centimetres above the ground

type Rect = [number, number, number, number]; // u0, u1, v0, v1

interface Area {
  ring: Ring;
  cx: number; cy: number; c: number; s: number;
  L: number; S: number;
  g: THREE.Group;
  taken: Rect[];
  rng: () => number;
}

function area(b: Building): Area {
  const o = buildingBox(b);
  const g = new THREE.Group();
  g.position.copy(P(o.cx, o.cy));
  g.rotation.y = o.ang;
  return { ring: b.poligon, cx: o.cx, cy: o.cy, c: Math.cos(o.ang), s: Math.sin(o.ang), L: o.lenLong, S: o.lenShort, g, taken: [], rng: rand(hashId(b.id)) };
}

/** Local (u, v) -> official metres [east, north]. */
function toOfficial(a: Area, u: number, v: number): [number, number] {
  return [a.cx + u * a.c + v * a.s, a.cy + u * a.s - v * a.c];
}

/** Official metres -> local (u, v). */
function toLocal(a: Area, e: number, n: number): [number, number] {
  const de = e - a.cx, dn = n - a.cy;
  return [de * a.c + dn * a.s, de * a.s - dn * a.c];
}

/** True if a w x d rectangle centred at (u, v) lies inside the outline (with a margin), and clear of claimed rectangles. */
function fits(a: Area, u: number, v: number, w: number, d: number, margin = 0): boolean {
  const hw = w / 2 + margin, hd = d / 2 + margin;
  for (const [du, dv] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd], [0, 0]]) {
    const [e, n] = toOfficial(a, u + du, v + dv);
    if (!pointInRing(a.ring, e, n)) return false;
  }
  const u0 = u - w / 2, u1 = u + w / 2, v0 = v - d / 2, v1 = v + d / 2;
  for (const t of a.taken) {
    if (!(u1 <= t[0] || t[1] <= u0 || v1 <= t[2] || t[3] <= v0)) return false;
  }
  return true;
}

/** Nearest free spot to (u0, v0) where a w x d rectangle fits (1 m grid). */
function findSpot(a: Area, u0: number, v0: number, w: number, d: number, margin: number): [number, number] | null {
  let best: [number, number] | null = null, bestD = Infinity;
  for (let u = -a.L / 2; u <= a.L / 2; u += 1) {
    for (let v = -a.S / 2; v <= a.S / 2; v += 1) {
      const dd = (u - u0) ** 2 + (v - v0) ** 2;
      if (dd >= bestD) continue;
      if (fits(a, u, v, w, d, margin)) { best = [u, v]; bestD = dd; }
    }
  }
  return best;
}

/** Puts a mesh on the ground of the area, at local (u, v). */
function put(a: Area, mesh: THREE.Mesh, u: number, v: number, y = LIFT) {
  mesh.position.set(u, y, v);
  a.g.add(mesh);
}

/** Plain asphalt or grass patch on the outline. */
function groundPatch(a: Area, colour: string, rough: number): THREE.Mesh {
  return slab(a.ring, LIFT, mat(colour, { rough }));
}

/** Parking texture: asphalt with the white lines of bay blocks (one block = two rows of bays, then open asphalt). */
function bayTexture(): THREE.CanvasTexture {
  const w = Math.round(BAY_W * BAY_PX), h = Math.round(BAY_PERIOD * BAY_PX);
  return canvasTexture(`bays|${BAY_PERIOD}|${BAY_DEPTH}`, w, h, (g) => {
    g.fillStyle = ASPHALT;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#f2f2f2";
    const lw = 0.12 * BAY_PX;
    // Canvas row 0 is the top of the texture, which is v = 1; the bay block sits at v = 0 .. BAY_BLOCK.
    const yBlock = (1 - BAY_BLOCK / BAY_PERIOD) * h;
    g.fillRect(0, yBlock, lw / 2, h - yBlock);        // bay boundary at u = 0 (drawn at both edges of the tile)
    g.fillRect(w - lw / 2, yBlock, lw / 2, h - yBlock);
    g.fillRect(0, h - lw, w, lw);                     // edge at v = 0
    g.fillRect(0, yBlock - lw / 2, w, lw);            // edge at v = BAY_BLOCK
  });
}

/** Parking asphalt on the outline, with its UVs set so that the bay texture lines up with the local axes. */
function bayAsphalt(a: Area): THREE.Mesh {
  const g = new THREE.ShapeGeometry(ringShape(a.ring));
  g.rotateX(-Math.PI / 2);
  g.translate(0, LIFT, 0);
  const pos = g.attributes.position;
  const uv = new Float32Array(pos.count * 2);
  for (let i = 0; i < pos.count; i++) {
    const [u, v] = toLocal(a, pos.getX(i), -pos.getZ(i));
    uv[2 * i] = u / BAY_W;
    uv[2 * i + 1] = v / BAY_PERIOD;
  }
  g.setAttribute("uv", new THREE.BufferAttribute(uv, 2));
  return new THREE.Mesh(g, mat("#ffffff", { map: bayTexture(), rough: 0.95 }));
}

// ---------- camping (nib-351) ----------

function buildCamping(b: Building): THREE.Object3D {
  const a = area(b);
  const root = new THREE.Group();
  root.add(groundPatch(a, GRASS, 1));
  // Low fence round the outline (closed loop of thin boxes).
  root.add(wall(b.poligon.map(([e, n]) => P(e, n, 0)), 1.0, 0.06, mat(FENCE, { rough: 0.6, metal: 0.4 }), true));
  root.add(a.g);
  // Tents in rows along u, 6 m apart in the row and 8 m between rows, kept 1 m from the fence.
  for (let v = -a.S / 2 + 4; v <= a.S / 2 - 4; v += 8) {
    for (let u = -a.L / 2 + 3; u <= a.L / 2 - 3; u += 6) {
      const take = a.rng() < TENT_FILL;
      const colour = TENT_COLOURS[Math.floor(a.rng() * TENT_COLOURS.length)];
      if (!take || !fits(a, u, v, TENT_W, TENT_D, 1.0)) continue;
      put(a, box(TENT_W, TENT_H, TENT_D, mat(colour, { rough: 0.9 })), u, v);
    }
  }
  return root;
}

// ---------- bus stop (nib-401) ----------

function buildBusStop(b: Building): THREE.Object3D {
  const a = area(b);
  const root = new THREE.Group();
  root.add(groundPatch(a, ASPHALT, 0.95));
  root.add(a.g);

  // Simple shelter: roof, back panel, two posts and a bench, placed near the middle of the outline.
  const [ce, cn] = ringCentroid(a.ring);
  const [cu, cv] = toLocal(a, ce, cn);
  const sh = findSpot(a, cu, cv, 4.4, 2.2, 0.3);
  if (sh) {
    const [u, v] = sh;
    const steel = mat("#8a9099", { rough: 0.5, metal: 0.4 });
    put(a, box(4.4, 0.12, 2.2, mat("#cfd6dd", { rough: 0.6 })), u, v, 2.4);   // roof
    put(a, box(4.4, 2.3, 0.1, mat("#9fb3c8", { rough: 0.4 })), u, v - 1.05);    // back panel
    put(a, box(0.08, 2.4, 0.08, steel), u - 2.15, v + 1.0);                    // posts
    put(a, box(0.08, 2.4, 0.08, steel), u + 2.15, v + 1.0);
    put(a, box(1.8, 0.45, 0.4, mat("#6b4f3a", { rough: 0.8 })), u, v + 0.2);   // bench
    a.taken.push([u - 2.2, u + 2.2, v - 1.1, v + 1.1]);
  }

  // Two or three parked buses, lying along the long axis. The spots are searched near these points.
  const wanted: [number, number][] = [[-a.L * 0.25, -a.S * 0.22], [a.L * 0.02, a.S * 0.18], [a.L * 0.22, -a.S * 0.05]];
  for (const [wu, wv] of wanted) {
    const spot = findSpot(a, wu, wv, BUS_L, BUS_W, 0.4);
    if (!spot) continue;
    const [u, v] = spot;
    put(a, box(BUS_L, 1.2, BUS_W, mat(BUS_BLUE, { rough: 0.6 })), u, v);
    put(a, box(BUS_L, BUS_H - 1.2, BUS_W, mat(BUS_WHITE, { rough: 0.6 })), u, v, 1.23);
    a.taken.push([u - BUS_L / 2, u + BUS_L / 2, v - BUS_W / 2, v + BUS_W / 2]);
  }
  return root;
}

// ---------- car parks (nib-402, nib-403) ----------

function buildParking(b: Building): THREE.Object3D {
  const a = area(b);
  const root = new THREE.Group();
  root.add(bayAsphalt(a));
  root.add(a.g);
  // Bays: columns of 2.5 m along u, two rows of 5 m deep in each block; about half of them have a car, nose in.
  const i0 = Math.floor(-a.L / 2 / BAY_W), i1 = Math.ceil(a.L / 2 / BAY_W);
  const k0 = Math.floor(-a.S / 2 / BAY_PERIOD) - 1, k1 = Math.ceil(a.S / 2 / BAY_PERIOD);
  for (let k = k0; k <= k1; k++) {
    for (let i = i0; i < i1; i++) {
      const uc = (i + 0.5) * BAY_W;
      for (const row of [0, 1]) {
        const vc = k * BAY_PERIOD + row * BAY_DEPTH + BAY_DEPTH / 2;
        const take = a.rng() < FILL;
        const colour = CAR_COLOURS[Math.floor(a.rng() * CAR_COLOURS.length)];
        if (!take || !fits(a, uc, vc, CAR_W, CAR_L)) continue;
        put(a, box(CAR_W, CAR_H, CAR_L, mat(colour, { rough: 0.5, metal: 0.3 })), uc, vc);
      }
    }
  }
  return root;
}

export const registry: Registry = {
  "nib-351": {
    sursa: "capturi oficiale",
    nota: "Camping: grass field, rows of small tents, low fence on the official outline. Tents are boxes.",
    build: buildCamping,
  },
  "nib-401": {
    sursa: "capturi oficiale",
    nota: "Bus stop: asphalt strip with a simple shelter and two or three parked buses (boxes).",
    build: buildBusStop,
  },
  "nib-402": {
    sursa: "capturi oficiale",
    nota: "Parking 1: asphalt with white bay lines and parked cars (boxes).",
    build: buildParking,
  },
  "nib-403": {
    sursa: "capturi oficiale",
    nota: "Parking 2: asphalt with white bay lines and parked cars (boxes).",
    build: buildParking,
  },
};

export const extras: ExtraDef[] = [];

// nib-189 Scena 02 and nib-155 Nibiru Arena (its perimeter fence with the entrances).
// No real photo shows the front of Scena 02: the shape follows the official 3D screenshots 25-27 (black stage, a huge
// ring portal, gold stepped wings). The scaffold at its back and the banner fence come from the real photo
// "Imagine Muzeul planetelor.webp", where the stage is seen from behind.
import * as THREE from "three";
import { P, buildingBox, frontEdge, frontGroup, pointInRing } from "../../frame.ts";
import { box, canvasTexture, cyl, glow, mat, tiled, truss } from "../../kit.ts";
import type { Building, BuildCtx, LandmarkDef } from "../../types.ts";
import { V, along, barrier, bars, dots, lineArray, panel, put, scaffoldSegs, textTexture } from "./common.ts";
import type { Seg } from "./common.ts";

function goldTexture(): THREE.CanvasTexture {
  return canvasTexture("stages|s02-gold", 256, 64, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, 0);
    grad.addColorStop(0, "#8a6a30");
    grad.addColorStop(0.5, "#e8c878");
    grad.addColorStop(1, "#8a6a30");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#d8b860";
    g.fillRect(0, 26, w, 4);
    g.fillRect(0, 40, w, 2);
    // green leaves scattered over the gold
    for (let i = 0; i < 16; i++) {
      g.fillStyle = i % 2 ? "#2f7a3a" : "#3f9a4c";
      g.beginPath();
      g.ellipse((i * 53 + 11) % w, 10 + ((i * 29) % 44), 9, 4, (i * 0.7) % Math.PI, 0, Math.PI * 2);
      g.fill();
    }
  });
}

function buildScena02(b: Building, _ctx: BuildCtx): THREE.Object3D {
  const bx = buildingBox(b);
  // the crowd stands in the arena, north of the stage: the official view direction gives the front
  const front = frontEdge(b.poligon, bx.ang, b.fata ?? b.fata_vedere);
  const g = frontGroup(front);
  const W = bx.lenLong, D = bx.lenShort; // 63.04 x 20.81 m
  const HALF = W / 2;
  const black = mat("#0e0f11", { rough: 0.85 }), black2 = mat("#17181b", { rough: 0.8 }), steel = mat("#3a3c42", { rough: 0.5, metal: 0.5 });
  const gold = mat("#ffffff", { map: tiled(goldTexture(), 3, 1), rough: 0.45, metal: 0.35 });
  const goldPlain = mat("#b08a3e", { rough: 0.4, metal: 0.5 }), cream = mat("#d6d0c2", { rough: 0.6 });
  const DECK = 2.2, RZ = -(D - 6.2), RY = 11.6;

  // deck, gold front, subs, crowd barrier
  g.add(put(box(W - 2, DECK, D - 4, black), 0, 0, -(D / 2 + 0.5)));
  g.add(put(box(W - 1.6, 3.4, 0.3, goldPlain), 0, 0, -2.6));
  g.add(put(panel(W - 1.6, 3.4, mat("#ffffff", { map: tiled(goldTexture(), 8, 1), rough: 0.45, metal: 0.35 }), true), 0, 1.7, -2.44));
  for (let i = -4; i <= 4; i++) g.add(put(box(1.5, 1.15, 1.1, black2), i * 6, 0, -1.7));
  g.add(barrier(V(-22, 0, -0.35), V(22, 0, -0.35), 1.15, mat("#b9bdc4", { rough: 0.4, metal: 0.6 }), 3.4));

  // the ring portal: a deep ring with cream and gold bands on its face, a black disc inside
  const ringShape = new THREE.Shape();
  ringShape.absarc(0, 0, 10.4, 0, Math.PI * 2, false);
  const hole = new THREE.Path();
  hole.absarc(0, 0, 7.87, 0, Math.PI * 2, true);
  ringShape.holes.push(hole);
  const ring = new THREE.Mesh(new THREE.ExtrudeGeometry(ringShape, { depth: 2.2, bevelEnabled: false, curveSegments: 40 }), mat("#3a2a1c", { rough: 0.7 }));
  g.add(put(ring, 0, RY, RZ - 1.1));
  const disc = cyl(7.9, 0.4, mat("#050506", { rough: 0.95 }), 48);
  disc.rotation.x = Math.PI / 2;
  g.add(put(disc, 0, RY, RZ - 0.2));
  for (const [r, tube, m] of [[8.26, 0.24, cream], [8.85, 0.34, goldPlain], [9.52, 0.3, cream], [10.2, 0.26, mat("#8a5a28", { rough: 0.5, metal: 0.3 })]] as [number, number, THREE.Material][]) {
    for (const z of [RZ + 1.1, RZ - 1.1]) g.add(put(new THREE.Mesh(new THREE.TorusGeometry(r, tube, 6, 56), m), 0, RY, z));
  }
  for (let k = 0; k < 8; k++) {
    const a = (22.5 + k * 45) * (Math.PI / 180);
    const blk = new THREE.Mesh(new THREE.BoxGeometry(1.7, 0.8, 0.5), cream);
    blk.position.set(Math.cos(a) * 9.2, RY + Math.sin(a) * 9.2, RZ + 1.3);
    blk.rotation.z = a + Math.PI / 2;
    g.add(blk);
  }
  const lamps: THREE.Vector3[] = [];
  for (let i = 0; i < 15; i++) { const a = Math.PI * (0.12 + (0.76 * i) / 14); lamps.push(V(Math.cos(a) * 10.75, RY + Math.sin(a) * 10.75, RZ + 0.9)); }

  // DJ booth and the small truss arc in front of it
  g.add(put(box(6.2, 0.9, 2, black2), 0, DECK, -8.4));
  g.add(put(box(6.4, 0.08, 2.2, goldPlain), 0, DECK + 0.9, -8.4));
  const arc: Seg[] = [];
  for (let i = 0; i < 12; i++) {
    const a0 = (Math.PI * i) / 12, a1 = (Math.PI * (i + 1)) / 12;
    for (const dz of [-0.2, 0.2]) arc.push([V(Math.cos(a0) * 3.4, DECK + Math.sin(a0) * 3.4, -6.8 + dz), V(Math.cos(a1) * 3.4, DECK + Math.sin(a1) * 3.4, -6.8 + dz)]);
    arc.push([V(Math.cos(a0) * 3.4, DECK + Math.sin(a0) * 3.4, -7), V(Math.cos(a0) * 3.4, DECK + Math.sin(a0) * 3.4, -6.6)]);
  }
  g.add(bars(arc, 0.05, steel));

  // gold stepped wings: three black tiers with gold tops on each side, highest next to the ring
  const scaf: Seg[] = [];
  const addScaf = (x0: number, x1: number, h: number) => {
    const w = Math.abs(x1 - x0), d = 3.2;
    for (const [a, c] of scaffoldSegs(w, d, h, 2.6, 2.2)) scaf.push([a.clone().add(V((x0 + x1) / 2, 0, -(D - 0.3 - d / 2))), c.clone().add(V((x0 + x1) / 2, 0, -(D - 0.3 - d / 2)))]);
  };
  const TZ = RZ - 0.4, TD = 5.0;
  for (const s of [-1, 1]) {
    // the east wing (-X here) is a little wider, as in the official layout
    const w = s < 0 ? [16.5, 13.5, 9] : [14, 11.5, 8];
    const tiers: [number, number, number][] = [[w[0], DECK, 5.8], [w[1], 6.6, 9.8], [w[2], 10.6, 13.6]];
    for (const [tw, y0, y1] of tiers) {
      const cx = s * (14.02 + tw / 2);
      g.add(put(box(tw, y1 - y0, TD, black), cx, y0, TZ));
      g.add(put(box(tw + 0.3, 0.8, TD + 0.3, gold), cx, y1, TZ));
    }
    for (let i = 0; i < 5; i++) lamps.push(V(s * (14.6 + i * (w[2] - 1.2) / 4), 14.55, TZ + TD / 2));
    // PA tower with a hanging line array
    const px = s * 12.42, pz = -5.2;
    const legs: Seg[] = [];
    for (const lx of [-0.8, 0.8]) for (const lz of [-0.8, 0.8]) legs.push([V(px + lx, 0, pz + lz), V(px + lx, 15.5, pz + lz)]);
    for (const y of [4, 8, 12, 15.4]) {
      legs.push([V(px - 0.8, y, pz - 0.8), V(px + 0.8, y, pz - 0.8)], [V(px + 0.8, y, pz - 0.8), V(px + 0.8, y, pz + 0.8)], [V(px + 0.8, y, pz + 0.8), V(px - 0.8, y, pz + 0.8)], [V(px - 0.8, y, pz + 0.8), V(px - 0.8, y, pz - 0.8)]);
      if (y < 15) legs.push([V(px - 0.8, y, pz + 0.8), V(px + 0.8, y + 4 > 15.4 ? 15.4 : y + 4, pz + 0.8)], [V(px + 0.8, y, pz - 0.8), V(px - 0.8, y + 4 > 15.4 ? 15.4 : y + 4, pz - 0.8)]);
    }
    g.add(bars(legs, 0.09, steel, 5));
    g.add(truss(V(px, 15.3, pz), V(px, 15.3, pz + 2.2), 0.4, steel));
    g.add(put(lineArray(9, 1.15, 0.62, 0.85), px, 14.9, pz + 1.8));
    // scaffold behind the tiers, as the real photo shows the back of the stage
    addScaf(s * 10.5, s * (14.02 + w[2]), 13.6);
    addScaf(s * (14.02 + w[2]), s * (14.02 + w[1]), 9.8);
    addScaf(s * (14.02 + w[1]), s * Math.min(HALF - 0.3, 14.02 + w[0]), 5.8);
  }
  addScaf(-10.5, 10.5, 21.5);
  g.add(bars(scaf, 0.04, mat("#9a9499", { rough: 0.5, metal: 0.5 })));
  g.add(put(box(21, 20.5, 0.15, black), 0, 0, -(D - 3.6)));

  g.add(dots(lamps, 0.2, "#ffe6b0", 2.4));
  return g;
}

export const scena02: LandmarkDef = {
  build: buildScena02,
  sursa: "capturi oficiale",
  aproximat: true,
  nota: "Portal inel cu vârful la 22 m, aripi aurii în trepte (13,6 m), turnuri PA de 15,5 m. Fața e spre nord (publicul din Arenă). Schela din spate după fotografia „Muzeul planetelor”.",
};

// ---------- nib-155 Nibiru Arena: the perimeter ----------

function bannerTexture(): THREE.CanvasTexture {
  return canvasTexture("stages|arena-banner", 512, 200, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#c2185b");
    grad.addColorStop(0.55, "#e0257a");
    grad.addColorStop(1, "#a3154f");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "rgba(255,255,255,0.12)";
    g.beginPath(); g.arc(w * 0.82, h * 0.2, 90, 0, Math.PI * 2); g.fill();
    g.fillStyle = "#ffffff";
    g.font = "800 84px Arial, Helvetica, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("NIBIRU", w / 2, h / 2 + 4);
  });
}

/** Gaps in the fence: [edge index, from, to] in metres along that edge of the official outline. */
const GATES: { edge: number; from: number; to: number; portal: boolean }[] = [
  { edge: 6, from: 44, to: 76, portal: true },   // main entrance, north side (towards the promenade)
  { edge: 5, from: 50, to: 60, portal: false },  // east side
  { edge: 0, from: 34.5, to: 42.5, portal: false }, // between House of Glo and Ultra VIP
];

function buildArena(b: Building, ctx: BuildCtx): THREE.Object3D {
  const g = new THREE.Group();
  const ring = b.poligon;
  const others = ctx.data.cladiri.filter((c) => c.id !== b.id && c.model !== "perimeter" && pointInRing(ring, c.cutie.cx, c.cutie.cy));
  const blocked = (e: number, n: number) => others.some((c) => pointInRing(c.poligon, e, n));
  const banner = mat("#ffffff", { map: bannerTexture(), rough: 0.9 });
  const steel = mat("#8d9299", { rough: 0.5, metal: 0.5 }), dark = mat("#2b2d33", { rough: 0.6, metal: 0.4 });
  const H = 2.0, PANEL = 5;
  const posts: Seg[] = [];
  const lamps: THREE.Vector3[] = [], bulbs: THREE.Vector3[] = [];
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], c = ring[(i + 1) % ring.length];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]), ex = (c[0] - a[0]) / len, ey = (c[1] - a[1]) / len;
    const gates = GATES.filter((q) => q.edge === i);
    const open = (t: number) => gates.some((q) => t > q.from && t < q.to) || blocked(a[0] + ex * t, a[1] + ey * t);
    // cut the edge into runs of fence, then into 5 m banner panels
    const cuts = [0, len, ...gates.flatMap((q) => [q.from, q.to])].filter((t) => t >= 0 && t <= len).sort((p, q) => p - q);
    for (let k = 0; k < cuts.length - 1; k++) {
      const n = Math.max(1, Math.round((cuts[k + 1] - cuts[k]) / PANEL)), step = (cuts[k + 1] - cuts[k]) / n;
      for (let j = 0; j < n; j++) {
        const t0 = cuts[k] + j * step, tm = t0 + step / 2;
        if (open(tm)) continue;
        const p = put(box(step - 0.06, H - 0.15, 0.05, banner), a[0] + ex * tm, 0.12, -(a[1] + ey * tm), Math.atan2(ey, ex));
        g.add(p);
        for (const t of [t0, t0 + step / 2, t0 + step]) posts.push([P(a[0] + ex * t, a[1] + ey * t, 0), P(a[0] + ex * t, a[1] + ey * t, H)]);
        posts.push([P(a[0] + ex * t0, a[1] + ey * t0, H), P(a[0] + ex * (t0 + step), a[1] + ey * (t0 + step), H)]);
      }
    }
    // lamp posts with pink lamps every ~16 m, just inside the fence
    const nx = -ey, ny = ex; // inward normal of a counter-clockwise ring
    for (let t = 8; t < len - 4; t += 16) {
      const e = a[0] + ex * t + nx * 1.2, n = a[1] + ey * t + ny * 1.2;
      if (open(t) || blocked(e, n)) continue;
      posts.push([P(e, n, 0), P(e, n, 4.2)]);
      lamps.push(P(e, n, 4.35));
    }
    for (const q of gates) {
      const at = (t: number, h: number, inset = 0) => P(a[0] + ex * t + nx * inset, a[1] + ey * t + ny * inset, h);
      if (!q.portal) {
        // side gates: two dark posts and a small lit sign
        for (const t of [q.from, q.to]) g.add(put(box(0.35, 3.2, 0.35, dark), at(t, 0).x, 0, at(t, 0).z));
        continue;
      }
      // main entrance: truss portal with the lit name of the arena, facing outwards
      const hP = 6.5;
      for (const t of [q.from, q.to]) g.add(truss(at(t, 0), at(t, hP), 0.6, dark));
      g.add(truss(at(q.from, hP - 0.3), at(q.to, hP - 0.3), 0.6, dark));
      const mid = (q.from + q.to) / 2, w = (q.to - q.from) * 0.7;
      const tex = textTexture("arena", "NIBIRU ARENA", 1024, 128, { bg: "#12060f", fg: "#ff5aa5", weight: 800, fill: 0.72 });
      for (const side of [1, -1]) {
        const s = panel(w, w / 8, glow("#ffffff", 1.2, { map: tex }));
        const p = at(mid, hP + 0.9, -side * 0.08);
        s.position.copy(p);
        s.rotation.y = Math.atan2(-nx * side, ny * side); // faces outwards (side 1) or inwards (side -1)
        g.add(s);
      }
      g.add(put(box(w + 0.4, w / 8 + 0.3, 0.12, dark), at(mid, hP + 0.9 - (w / 8 + 0.3) / 2).x, hP + 0.9 - (w / 8 + 0.3) / 2, at(mid, 0).z, Math.atan2(ey, ex)));
      bulbs.push(...along([at(q.from, hP + 0.1), at(q.to, hP + 0.1)], 1.2));
    }
  }
  g.add(bars(posts, 0.035, steel));
  g.add(dots(lamps, 0.28, "#ff4fb0", 2.6));
  if (bulbs.length) g.add(dots(bulbs, 0.12, "#ffe6b0", 2.4));
  return g;
}

export const arena: LandmarkDef = {
  build: buildArena,
  sursa: "capturi oficiale",
  aproximat: true,
  nota: "Gard de 2 m cu bannere NIBIRU (ca în fotografia cu planetele), pe conturul oficial; intrarea principală pe latura de nord, două porți laterale. Pozițiile porților sunt alese după ilustrația oficială 2D, nu sunt în datele oficiale.",
};

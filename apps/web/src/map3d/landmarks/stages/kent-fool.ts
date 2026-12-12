// nib-404 Kent and nib-075 The Fool. No real photo shows either place, so both follow the official 3D screenshots
// (29, 31) and the official descriptions; they count as "aproximat".
// Kent: a covered terrace along the west facade of Mina Square: a see-through canopy on truss posts over the official
// curved outline, a bar with a blue LED counter, stools, palms in planters and two white corner towers.
// The Fool: the stand-up comedy hall: a light grey corrugated hall with a marquee entrance, a mural and benches.
import * as THREE from "three";
import { P, buildingBox, buildingFrame, frontGroup, pointInRing, ringArea } from "../../frame.ts";
import { box, canvasTexture, corrugated, cyl, glow, mat, prism, rand, tiled, wall } from "../../kit.ts";
import type { Building, BuildCtx, LandmarkDef, Pt, Ring } from "../../types.ts";
import { V, bars, panel, put, textTexture } from "./common.ts";
import type { Seg } from "./common.ts";

/** Each vertex of a ring moved `d` metres inwards (along the bisector of its two edges). */
function insetRing(ring: Ring, d: number): Ring {
  const sgn = ringArea(ring) >= 0 ? 1 : -1; // counter-clockwise: the inside is on the left of each edge
  return ring.map((p, i): Pt => {
    const a = ring[(i + ring.length - 1) % ring.length], c = ring[(i + 1) % ring.length];
    const n1 = norm(-(p[1] - a[1]), p[0] - a[0]), n2 = norm(-(c[1] - p[1]), c[0] - p[0]);
    const nx = n1[0] + n2[0], ny = n1[1] + n2[1], l = Math.hypot(nx, ny) || 1;
    return [p[0] + (sgn * d * nx) / l, p[1] + (sgn * d * ny) / l];
  });
}
const norm = (x: number, y: number): Pt => { const l = Math.hypot(x, y) || 1; return [x / l, y / l]; };

// ---------- nib-404 Kent ----------

const KENT_H = 7.4;

function palm(h: number, seed: number): THREE.Group {
  const t = new THREE.Group();
  const r = rand(seed);
  t.add(box(1.0, 0.6, 1.0, mat("#d8d6d0", { rough: 0.8 })));
  t.add(put(cyl(0.12, h - 0.6, mat("#8a6d4a", { rough: 0.95 }), 7, 0.09), 0, 0.6, 0));
  const leaf = mat("#3f7d3a", { rough: 0.9, side: THREE.DoubleSide });
  for (let i = 0; i < 7; i++) {
    const a = (i / 7) * Math.PI * 2 + r();
    const fr = new THREE.Mesh(new THREE.PlaneGeometry(0.4, 1.7), leaf);
    fr.geometry.translate(0, 0.85, 0);
    fr.position.set(0, h, 0);
    fr.rotation.set(0, a, 1.05 + r() * 0.35, "YXZ");
    t.add(fr);
  }
  return t;
}

function buildKent(b: Building, _ctx: BuildCtx): THREE.Object3D {
  const g = new THREE.Group();
  const ring = b.poligon, bx = buildingBox(b);
  const steel = mat("#2a2d33", { rough: 0.5, metal: 0.5 });
  g.add(prism(ring, 0.02, 0.1, mat("#232627", { rough: 0.9 })));
  // see-through canopy on the outline at 7.4 m, edge beams, posts at every third vertex set back 0.45 m
  const roofM = mat("#2c3138", { rough: 0.6, opacity: 0.55, side: THREE.DoubleSide });
  g.add(prism(ring, KENT_H - 0.12, KENT_H, roofM));
  g.add(wall(ring.map(([e, n]) => P(e, n, KENT_H - 0.32)), 0.32, 0.22, steel, true));
  const posts: Seg[] = [];
  const inner = insetRing(ring, 0.45);
  for (let i = 0; i < inner.length; i += 3) posts.push([P(inner[i][0], inner[i][1], 0.1), P(inner[i][0], inner[i][1], KENT_H - 0.3)]);
  // cross beams under the canopy between opposite sides of the crescent
  const half = Math.floor(inner.length / 2);
  for (let i = 1; i < half; i += 3) {
    const a = inner[i], c = inner[inner.length - 1 - i];
    posts.push([P(a[0], a[1], KENT_H - 0.35), P(c[0], c[1], KENT_H - 0.35)]);
  }
  g.add(bars(posts, 0.13, steel, 4));

  // bar in the widest part, along the long axis of the box
  const ca = Math.cos(bx.ang), sa = Math.sin(bx.ang);
  const bar = new THREE.Group();
  bar.position.copy(P(bx.cx, bx.cy));
  bar.rotation.y = bx.ang;
  bar.add(box(4, 2.2, 2.6, mat("#1b1d22", { rough: 0.8 })));
  bar.add(put(box(2.6, 3.2, 2.6, mat("#2b2f36", { rough: 0.8 })), 2.9, 0, 0));
  bar.add(put(box(4.2, 1.12, 1.0, mat("#15171b", { rough: 0.6 })), 0, 0, 1.9));
  bar.add(put(box(4.2, 0.08, 0.06, glow("#2f7bff", 2.0)), 0, 0.95, 2.42));
  bar.add(put(panel(3.2, 0.7, glow("#ffffff", 1.0, { map: textTexture("kent", "KENT", 512, 112, { bg: "#0d1a3a", fg: "#ffffff", fill: 0.66 }) })), 0, 1.75, 1.31));
  for (let i = 0; i < 6; i++) bar.add(put(cyl(0.2, 0.75, steel, 8), -1.75 + i * 0.7, 0, 2.85));
  g.add(bar);
  // palms in planters, scattered inside the outline away from the bar
  const r = rand(404);
  let n = 0;
  for (let k = 0; k < 120 && n < 9; k++) {
    const u = (r() - 0.5) * bx.lenLong, v = (r() - 0.5) * bx.lenShort;
    const e = bx.cx + u * ca - v * sa, nn = bx.cy + u * sa + v * ca;
    if (!pointInRing(inner, e, nn) || !pointInRing(inner, e + 0.8, nn) || !pointInRing(inner, e - 0.8, nn) || !pointInRing(inner, e, nn + 0.8) || !pointInRing(inner, e, nn - 0.8)) continue;
    if (Math.abs(u) < 5.5 && Math.abs(v) < 3.2) continue;
    g.add(put(palm(2.2 + r() * 0.8, 404 + k), P(e, nn).x, 0.1, P(e, nn).z));
    n++;
  }
  // two white towers with blue caps at the two ends of the crescent
  const white = mat("#f0f1f3", { rough: 0.5 }), blueCap = glow("#2f7bff", 1.4);
  let iMin = 0, iMax = 0;
  inner.forEach((p, i) => { const u = (p[0] - bx.cx) * ca + (p[1] - bx.cy) * sa; const uMin = (inner[iMin][0] - bx.cx) * ca + (inner[iMin][1] - bx.cy) * sa, uMax = (inner[iMax][0] - bx.cx) * ca + (inner[iMax][1] - bx.cy) * sa; if (u < uMin) iMin = i; if (u > uMax) iMax = i; });
  for (const i of [iMin, iMax]) {
    const [e, nn] = insetRing(ring, 0.9)[i];
    g.add(put(box(0.9, 5.2, 0.9, white), P(e, nn).x, 0.1, P(e, nn).z));
    g.add(put(box(1.0, 0.4, 1.0, blueCap), P(e, nn).x, 5.3, P(e, nn).z));
  }
  return g;
}

export const kent: LandmarkDef = {
  build: buildKent,
  sursa: "capturi oficiale",
  aproximat: true,
  nota: "Terasă acoperită lângă fațada vestică a Mina Square: copertină semitransparentă la 7,4 m (înălțimea oficială) pe conturul oficial curbat, stâlpi de oțel, bar cu tejghea cu LED albastru, palmieri în jardiniere, două turnuri albe de 5,2 m. Fără fotografie reală.",
};

// ---------- nib-075 The Fool ----------

const FOOL_H = 4.3;

function foolMural(): THREE.CanvasTexture {
  return canvasTexture("stages|fool-mural", 512, 128, (g, w, h) => {
    g.fillStyle = "#cfcfca";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#b8b8b2";
    for (let x = 0; x < w; x += 11) g.fillRect(x, 0, 2, h);
    // pink sun with rays
    g.fillStyle = "#d6259e";
    for (let i = 0; i < 10; i++) {
      const a = (i * Math.PI) / 5;
      g.save();
      g.translate(70 + 40 * Math.cos(a), 64 + 40 * Math.sin(a));
      g.rotate(a);
      g.fillRect(-9, -3, 18, 6);
      g.restore();
    }
    g.beginPath();
    g.arc(70, 64, 26, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#cfcfca";
    g.beginPath();
    g.arc(70, 64, 11, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#17181c";
    g.font = "800 58px Georgia, 'Times New Roman', serif";
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.fillText("THE FOOL", 140, 58);
    g.font = "600 22px Arial, Helvetica, sans-serif";
    g.fillText("STAND-UP COMEDY", 144, 102);
  });
}

function buildFool(b: Building): THREE.Object3D {
  const f = buildingFrame(b);
  const g = frontGroup(f.front);
  const W = f.width, D = f.depth; // front 18 m (west), 28 m deep
  const hall = mat("#ffffff", { map: tiled(corrugated("#d6d6d2"), Math.round(D), 1), rough: 0.7 });
  const cap = mat("#c2c2bc", { rough: 0.7 }), dark = mat("#17181c", { rough: 0.8 }), wood = mat("#9a7448", { rough: 0.9 });
  // the hall fills the footprint except a 1.2 m strip in front (entrance, benches)
  const hz0 = -1.2, hd = D - 1.4;
  g.add(put(box(W - 0.4, FOOL_H, hd, hall), 0, 0, hz0 - hd / 2));
  g.add(put(box(W - 0.2, 0.25, hd + 0.2, cap), 0, FOOL_H, hz0 - hd / 2));
  // mural along the long side that looks towards the promenade (+X side seen from the front)
  for (const s of [-1, 1]) {
    const m = panel(Math.min(hd - 4, 20), 3.4, mat("#ffffff", { map: foolMural(), rough: 0.8 }));
    m.rotation.y = s * Math.PI / 2;
    g.add(put(m, s * (W / 2 - 0.18), 2.15, hz0 - hd / 2));
  }
  // marquee entrance on the front: dark doorway, yellow lit edge, a lit canopy with bulbs, the name above
  g.add(put(box(5.2, 3.4, 0.3, dark), -W / 4, 0, hz0 + 0.15));
  g.add(put(box(5.4, 0.12, 0.14, glow("#d9b021", 1.6)), -W / 4, 3.42, hz0 + 0.32));
  g.add(put(box(6.4, 0.18, 1.6, mat("#e8e8e2", { rough: 0.6 })), -W / 4, 3.6, hz0 + 0.5));
  const bulbs: THREE.Vector3[] = [];
  for (let i = 0; i < 12; i++) bulbs.push(V(-W / 4 - 3 + i * (6 / 11), 3.55, hz0 + 1.28));
  const bulbM = glow("#fff1c4", 2.2);
  for (const p of bulbs) g.add(put(new THREE.Mesh(new THREE.SphereGeometry(0.08, 6, 4), bulbM), p.x, p.y, p.z));
  g.add(put(panel(6.0, 0.9, glow("#ffffff", 1.0, { map: textTexture("fool", "THE FOOL", 768, 112, { bg: "#17181c", fg: "#ff4fb0", fill: 0.7 }) })), -W / 4, FOOL_H - 0.55, hz0 + 0.03));
  // pink and white vertical sign tower at the other front corner
  g.add(put(box(1.15, 7.5, 0.9, mat("#d6259e", { rough: 0.6 })), W / 2 - 1.4, 0, hz0 - 0.5));
  g.add(put(box(0.1, 6.9, 0.8, glow("#e83aae", 1.4)), W / 2 - 2.0, 0.3, hz0 - 0.5));
  // benches along the front strip
  for (const x of [W / 8, W / 4 + 1.2]) g.add(put(box(2.2, 0.45, 0.5, wood), x, 0, -0.5));
  return g;
}

function buildFoolPlaced(b: Building, ctx: BuildCtx): THREE.Object3D {
  const root = new THREE.Group();
  root.add(buildFool(b));
  // official logo panel on the front edge, where the official map hangs it (in front of the entrance strip)
  for (const s of ctx.logos.placedSigns(b.id)) root.add(s);
  return root;
}

export const theFool: LandmarkDef = {
  build: buildFoolPlaced,
  sursa: "capturi oficiale",
  aproximat: true,
  nota: "Hală gri de tablă ondulată de 4,3 m (+ atic 4,55 m; oficial 3,2 m), intrare cu marchiză luminată pe latura de vest, pictura murală cu soarele roz pe laturile lungi, totem roz de 7,5 m, logo oficial. După codul și capturile hărții oficiale; fără fotografie reală.",
};

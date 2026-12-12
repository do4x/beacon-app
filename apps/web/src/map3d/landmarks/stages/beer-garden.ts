// The Beer Garden corner: nib-195 Scena 01, nib-162 Beer Garden (perimeter, picnic tables, festoon lights), the
// Ursus Beer Garden Bars nib-168 and nib-321 … nib-325, and the white dome next to it (an extra with an official
// position). No real photo shows this corner: everything follows official screenshot 30 and the official layout.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { P, buildingBox, buildingFrame, frontEdge, frontGroup, pointInRing } from "../../frame.ts";
import { box, canvasTexture, cyl, glow, mat, prism, truss } from "../../kit.ts";
import type { Building, BuildCtx, ExtraDef, LandmarkDef, Ring } from "../../types.ts";
import { V, bars, dots, lineArray, panel, put, textTexture } from "./common.ts";
import type { Seg } from "./common.ts";

// ---------- nib-195 Scena 01 ----------

function buildScena01(b: Building, _ctx: BuildCtx): THREE.Object3D {
  const f = buildingFrame(b);
  const g = frontGroup(f.front);
  const W = f.width, D = f.depth; // 11.74 x 6.32 m
  const dark = mat("#2b3038", { rough: 0.85 }), black = mat("#131418", { rough: 0.9 }), steel = mat("#3a3c42", { rough: 0.5, metal: 0.5 });
  const DECK = 1.4, TOP = 6.0, dw = W * 0.9, z0 = -0.9, z1 = -(D - 0.3);
  g.add(put(box(dw, DECK, z0 - z1, dark), 0, 0, (z0 + z1) / 2));
  g.add(put(panel(dw, DECK - 0.1, black), 0, DECK / 2, z0 + 0.01));
  for (let i = 0; i < 3; i++) g.add(put(box(2.4, DECK - (DECK / 4) * (i + 1), 0.3, steel), 0, 0, z0 + 0.15 + 0.3 * i));
  // truss roof on four posts, black back wall with the lit name
  const px = dw / 2 - 0.3;
  for (const sx of [-1, 1]) for (const z of [z0 - 0.4, z1 + 0.4]) g.add(truss(V(sx * px, DECK, z), V(sx * px, TOP, z), 0.35, steel));
  for (const z of [z0 - 0.4, z1 + 0.4]) g.add(truss(V(-px, TOP - 0.2, z), V(px, TOP - 0.2, z), 0.35, steel));
  for (const sx of [-1, 1]) g.add(truss(V(sx * px, TOP - 0.2, z1 + 0.4), V(sx * px, TOP - 0.2, z0 - 0.4), 0.35, steel));
  const roof = box(dw + 0.6, 0.12, z0 - z1 + 0.4, black);
  roof.rotation.x = 0.07;
  g.add(put(roof, 0, TOP + 0.15, (z0 + z1) / 2));
  g.add(put(box(dw - 0.4, TOP - DECK - 0.4, 0.12, black), 0, DECK, z1 + 0.25));
  const name = panel(5.2, 0.8, glow("#ffffff", 1.1, { map: textTexture("s01", "BEER GARDEN", 832, 128, { bg: "#131418", fg: "#ffd24d", fill: 0.66 }) }));
  g.add(put(name, 0, TOP - 1.0, z1 + 0.33));
  // coloured stage lamps on the front beam
  const cols = ["#ff8a3d", "#ff5a7a", "#ffd24d", "#8a5cff"];
  for (let i = 0; i < 6; i++) {
    const x = (-2.5 + i) * dw * 0.16;
    g.add(put(new THREE.Mesh(new THREE.SphereGeometry(0.22, 10, 8), glow(cols[i % 4], 1.8)), x, TOP - 0.6, z0 - 0.4));
    g.add(put(box(0.3, 0.3, 0.35, steel), x, TOP - 0.55, z0 - 0.45));
  }
  // PA stacks beside the deck, small line arrays, wedges, a red drum kit, microphone stands
  for (const sx of [-1, 1]) {
    g.add(put(box(1, 2.6, 1, black), sx * (W / 2 - 0.5), 0, z0 - 0.6));
    g.add(put(lineArray(5, 0.6, 0.3, 0.4), sx * (px - 0.5), TOP - 0.5, z0 - 0.1));
    g.add(put(box(1.6, 1.1, 1.1, black), sx * dw * 0.4, DECK, z1 + 1.1));
  }
  for (const x of [-dw * 0.25, 0, dw * 0.25]) {
    const wedge = box(0.7, 0.4, 0.5, black);
    wedge.rotation.x = -0.4;
    g.add(put(wedge, x, DECK, z0 - 0.5));
  }
  const red = mat("#b33939", { rough: 0.5 });
  g.add(put(cyl(0.38, 0.45, red, 14), 0, DECK + 0.15, z1 + 1.6));
  for (const x of [-0.5, 0.5]) g.add(put(cyl(0.2, 0.3, red, 10), x, DECK + 0.7, z1 + 1.9));
  for (const x of [-0.75, 0.75]) g.add(put(cyl(0.28, 0.03, mat("#d8b13a", { metal: 0.6, rough: 0.3 }), 14), x, DECK + 1.2, z1 + 1.5));
  const stands: Seg[] = [];
  for (const x of [-dw * 0.2, 0, dw * 0.2]) stands.push([V(x, DECK, z0 - 1.2), V(x, DECK + 1.5, z0 - 1.2)], [V(x, DECK + 1.5, z0 - 1.2), V(x + 0.3, DECK + 1.6, z0 - 1.0)]);
  g.add(bars(stands, 0.025, black));
  return g;
}

export const scena01: LandmarkDef = {
  build: buildScena01,
  sursa: "capturi oficiale",
  aproximat: true,
  nota: "Scenă mică cu acoperiș de truss la 6 m (oficial 3,6 m), cu fața spre mesele din Beer Garden. Fără fotografie reală.",
};

// ---------- nib-162 Beer Garden ----------

/** Outline of the table area, from the official map's own layout (official metres). */
const TABLE_AREA: Ring = [
  [-186.37, 133.83], [-185.44, 136.42], [-183.93, 139.76], [-182.95, 142.49], [-181.67, 146.05], [-179.66, 151.71], [-178.41, 154.9], [-177.39, 158.04],
  [-176.47, 160.87], [-175.73, 163.53], [-174.9, 166.11], [-174.48, 168.13], [-177.8, 169.48], [-180.79, 170.69], [-183.76, 171.9], [-186.73, 173.1],
  [-188.76, 173.63], [-192.35, 174.58], [-196.73, 176.36], [-200.94, 176.38], [-202.56, 172.58], [-205.15, 167.75], [-207.51, 162.47], [-209.75, 157.01],
  [-211.1, 152.81], [-211.73, 149.8], [-212.76, 146.6], [-213.59, 144.4], [-214.17, 141.98], [-208.42, 139.29], [-203.09, 136.9], [-200.47, 135.72],
  [-196.3, 134.03], [-192.16, 132.82], [-189.04, 132.13], [-186.6, 132.88],
];

/** One picnic table with two benches as a single geometry (table along X). */
function picnicGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const add = (w: number, h: number, d: number, x: number, y: number, z: number) => { const g = new THREE.BoxGeometry(w, h, d); g.translate(x, y + h / 2, z); parts.push(g); };
  add(2.2, 0.06, 0.8, 0, 0.72, 0);
  for (const x of [-0.85, 0.85]) add(0.08, 0.72, 0.7, x, 0, 0);
  for (const z of [-0.6, 0.6]) {
    add(2.2, 0.05, 0.28, 0, 0.42, z);
    for (const x of [-0.85, 0.85]) add(0.07, 0.42, 0.26, x, 0, z);
  }
  const geo = mergeGeometries(parts)!;
  parts.forEach((p) => p.dispose());
  return geo;
}

function buildBeerGarden(b: Building, ctx: BuildCtx): THREE.Object3D {
  const g = new THREE.Group();
  const ring = b.poligon;
  const inside = ctx.data.cladiri.filter((c) => c.id !== b.id && pointInRing(ring, c.cutie.cx, c.cutie.cy));
  const blocked = (e: number, n: number, margin = 0) =>
    inside.some((c) => [[0, 0], [margin, 0], [-margin, 0], [0, margin], [0, -margin]].some(([dx, dy]) => pointInRing(c.poligon, e + dx, n + dy)));
  const wood = mat("#b9854a", { rough: 0.85 }), darkWood = mat("#5b4630", { rough: 0.9 }), steel = mat("#c3c6ca", { rough: 0.5, metal: 0.5 });

  // low wooden fence on the official outline, open where buildings stand on it and at the entrance (east side)
  const rails: Seg[] = [];
  const gate = { edge: 3, from: 40, to: 52 };
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], c = ring[(i + 1) % ring.length];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]), n = Math.max(1, Math.round(len / 2.4));
    for (let j = 0; j < n; j++) {
      const t0 = (j / n) * len, t1 = ((j + 1) / n) * len, tm = (t0 + t1) / 2;
      const at = (t: number, h: number) => P(a[0] + ((c[0] - a[0]) * t) / len, a[1] + ((c[1] - a[1]) * t) / len, h);
      if (blocked(a[0] + ((c[0] - a[0]) * tm) / len, a[1] + ((c[1] - a[1]) * tm) / len, 0.6)) continue;
      if (i === gate.edge && tm > gate.from && tm < gate.to) continue;
      rails.push([at(t0, 0), at(t0, 1.15)], [at(t1, 0), at(t1, 1.15)], [at(t0, 1.05), at(t1, 1.05)], [at(t0, 0.6), at(t1, 0.6)], [at(t0, 0.2), at(t1, 0.2)]);
    }
    if (i === gate.edge) {
      // entrance portal: two posts and a wooden sign board
      const at = (t: number, h: number) => P(a[0] + ((c[0] - a[0]) * t) / len, a[1] + ((c[1] - a[1]) * t) / len, h);
      for (const t of [gate.from, gate.to]) g.add(put(box(0.3, 3.6, 0.3, darkWood), at(t, 0).x, 0, at(t, 0).z));
      const mid = at((gate.from + gate.to) / 2, 3.0), ex = (c[0] - a[0]) / len, ey = (c[1] - a[1]) / len;
      const tex = textTexture("bg", "BEER GARDEN", 832, 128, { bg: "#5b4630", fg: "#ffe9b0", fill: 0.66 });
      for (const side of [1, -1]) {
        const s = panel(gate.to - gate.from - 0.3, 1.1, glow("#ffffff", 0.9, { map: tex }));
        s.position.set(mid.x + ey * side * 0.09, 3.05, mid.z + ex * side * 0.09);
        s.rotation.y = Math.atan2(ey * side, ex * side); // outward normal of the edge is (ey, -ex)
        g.add(s);
      }
      g.add(put(box(gate.to - gate.from, 1.2, 0.14, darkWood), mid.x, 2.45, mid.z, Math.atan2(ey, ex)));
    }
  }
  g.add(bars(rails, 0.045, darkWood));

  // picnic tables on the official grid (3.2 x 2.6 m), turned to the garden's long axis
  const bx = buildingBox(b), ca = Math.cos(bx.ang), sa = Math.sin(bx.ang);
  const stage = ctx.byId.get("nib-195");
  let cx = 0, cy = 0;
  for (const p of TABLE_AREA) { cx += p[0]; cy += p[1]; }
  cx /= TABLE_AREA.length; cy /= TABLE_AREA.length;
  const spots: [number, number][] = [];
  for (let v = -40; v < 40; v += 2.6) for (let u = -40; u < 40; u += 3.2) {
    const e = cx + u * ca - v * sa, n = cy + u * sa + v * ca;
    const ok = (de: number, dn: number) => pointInRing(TABLE_AREA, e + de, n + dn) && pointInRing(ring, e + de, n + dn);
    if (!ok(0, 0) || !ok(1.1 * ca, 1.1 * sa) || !ok(-1.1 * ca, -1.1 * sa) || blocked(e, n, 1.3)) continue;
    if (stage && Math.hypot(e - stage.cutie.cx, n - stage.cutie.cy) < 9) continue; // standing room in front of the stage
    if (spots.length < 260) spots.push([e, n]);
  }
  const tables = new THREE.InstancedMesh(picnicGeometry(), wood, spots.length);
  const m4 = new THREE.Matrix4(), q = new THREE.Quaternion().setFromAxisAngle(new THREE.Vector3(0, 1, 0), bx.ang), one = new THREE.Vector3(1, 1, 1);
  spots.forEach(([e, n], i) => tables.setMatrixAt(i, m4.compose(P(e, n, 0.02), q, one)));
  tables.instanceMatrix.needsUpdate = true;
  tables.computeBoundingSphere();
  g.add(tables);

  // planters with small trees around the tables, light poles with festoon strings across the garden
  const planter = mat("#bdbfc2", { rough: 0.8 }), trunk = mat("#7a6a52", { rough: 0.9 });
  for (let i = 0; i < TABLE_AREA.length; i += 3) {
    const p = TABLE_AREA[i], q2 = TABLE_AREA[(i + 1) % TABLE_AREA.length];
    let e = (p[0] + q2[0]) / 2, n = (p[1] + q2[1]) / 2;
    const d = Math.hypot(cx - e, cy - n) || 1;
    e += ((cx - e) / d) * 1.5; n += ((cy - n) / d) * 1.5;
    if (!pointInRing(TABLE_AREA, e, n) || blocked(e, n, 0.8)) continue;
    const t = new THREE.Group();
    t.position.copy(P(e, n));
    t.add(box(1.15, 0.75, 1.15, planter));
    t.add(put(cyl(0.08, 1.5, trunk, 7), 0, 0.75, 0));
    const crown = new THREE.Mesh(new THREE.SphereGeometry(0.95, 10, 8), mat(i % 6 ? "#4f7f46" : "#6f9c55", { rough: 0.9, flat: true }));
    crown.scale.y = 0.82;
    t.add(put(crown, 0, 2.55, 0));
    g.add(t);
  }
  const poles: [number, number][] = [];
  for (let i = 0; i < TABLE_AREA.length; i += 6) poles.push([TABLE_AREA[i][0] + (cx - TABLE_AREA[i][0]) * 0.08, TABLE_AREA[i][1] + (cy - TABLE_AREA[i][1]) * 0.08]);
  const poleSegs: Seg[] = [], bulbs: THREE.Vector3[] = [], strings: Seg[] = [];
  const POLE = 3.6;
  for (const [e, n] of poles) poleSegs.push([P(e, n, 0), P(e, n, POLE)]);
  poleSegs.push([P(cx, cy, 0), P(cx, cy, POLE + 0.6)]);
  for (const [e, n] of poles) {
    let prev = P(e, n, POLE);
    for (let k = 1; k <= 10; k++) {
      const s = k / 10, sag = Math.sin(Math.PI * s) * 0.5;
      const pt = P(e + (cx - e) * s, n + (cy - n) * s, POLE + 0.6 * s - sag);
      strings.push([prev, pt]);
      if (k < 10) bulbs.push(pt.clone().setY(pt.y - 0.08));
      prev = pt;
    }
  }
  g.add(bars(poleSegs, 0.07, steel, 6));
  g.add(bars(strings, 0.012, mat("#1c1c1f"), 3));
  g.add(dots(bulbs, 0.1, "#ffd98a", 2.6));
  return g;
}

export const beerGarden: LandmarkDef = {
  build: buildBeerGarden,
  sursa: "capturi oficiale",
  aproximat: true,
  nota: "Gard jos de lemn pe conturul oficial (intrare pe latura de est, aleasă), mese de picnic pe grila și în conturul din harta oficială, ghirlande pe stâlpi de 3,6 m. Fără fotografie reală.",
};

// ---------- Ursus Beer Garden Bars ----------

function ursusFascia(): THREE.CanvasTexture {
  return canvasTexture("stages|ursus-fascia", 512, 96, (g, w, h) => {
    g.fillStyle = "#16171b";
    g.fillRect(0, 0, w, h);
    // cream panel with the red and orange Ursus stripes on the left
    g.fillStyle = "#e9e3d5";
    g.fillRect(14, 12, 150, h - 24);
    g.fillStyle = "#d0202a";
    g.fillRect(14, h * 0.5, 150, 12);
    g.fillStyle = "#e86a1e";
    g.fillRect(14, h * 0.5 + 16, 150, 8);
    g.fillStyle = "#d0202a";
    g.font = "800 30px Georgia, 'Times New Roman', serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.fillText("URSUS", 89, 30);
    g.fillStyle = "#e86a1e";
    g.fillRect(200, h * 0.32, 170, 10);
    g.fillRect(200, h * 0.6, 170, 10);
  });
}

function buildUrsusBar(b: Building, ctx: BuildCtx): THREE.Object3D {
  const g = new THREE.Group();
  const tall = (b.inaltime_m ?? 3.6) > 5;
  const H = b.inaltime_m ?? 3.6, bodyH = tall ? H - 1.2 : H - 0.8;
  const black = mat("#1b1e23", { rough: 0.8 });
  g.add(prism(b.poligon, 0.04, bodyH, black));
  g.add(prism(b.poligon, bodyH, bodyH + 0.14, mat("#101216", { rough: 0.8 })));
  // the bars face the middle of the Beer Garden; nib-168 faces the stage (as the official map describes it)
  const target = ctx.byId.get(b.id === "nib-168" ? "nib-195" : "nib-162");
  const tx = target ? target.cutie.cx : -193.8, ty = target ? target.cutie.cy : 154.4;
  const d = Math.hypot(tx - b.cutie.cx, ty - b.cutie.cy) || 1;
  const fr = frontEdge(b.poligon, 0, [(tx - b.cutie.cx) / d, (ty - b.cutie.cy) / d]);
  const fg = frontGroup(fr);
  g.add(fg);
  const L = Math.max(1, fr.len - 0.3);
  // fascia above the roof line with the Ursus colours, and the brand logo
  fg.add(put(box(L, H - bodyH, 0.14, black), 0, bodyH, -0.08));
  fg.add(put(panel(L, H - bodyH - 0.1, mat("#ffffff", { map: ursusFascia(), rough: 0.7 }), true), 0, bodyH + (H - bodyH) / 2, 0.0));
  const logo = ctx.logos.brandPlane("Ursus Beer Station", Math.min(1.5, L * 0.3), H - bodyH - 0.2);
  if (logo) fg.add(put(logo, L / 2 - Math.min(1.5, L * 0.3) / 2 - 0.2, bodyH + (H - bodyH) / 2, 0.03));
  // serving opening, red counter along the whole front, beer taps, a lit strip above
  fg.add(put(panel(L * 0.94, 2.05, mat("#0d0f13", { rough: 0.9 })), 0, 0.42 + 1.025, 0.02));
  fg.add(put(box(L * 0.96, 1.06, 0.46, mat("#d0202a", { rough: 0.6 })), 0, 0.04, 0.3));
  fg.add(put(box(L * 0.96, 0.1, 0.5, mat("#a8161f", { rough: 0.5 })), 0, 1.06, 0.3));
  for (const k of [-0.52, -0.18, 0.18, 0.52]) {
    fg.add(put(box(0.12, 0.42, 0.12, mat("#c9ccd2", { metal: 0.7, rough: 0.3 })), (k * L) / 2, 1.16, 0.3));
    fg.add(put(panel(Math.min(0.15 * L, 0.9), 0.3, glow("#fff1cf", 1.0)), (k * L) / 2, 2.6, 0.03));
  }
  if (tall) {
    // upper container: a window band looking over the garden
    fg.add(put(panel(L * 0.8, 1.1, mat("#39424d", { rough: 0.2, metal: 0.3 })), 0, 3.6, 0.02));
  }
  return g;
}

const ursus: LandmarkDef = {
  build: buildUrsusBar,
  sursa: "capturi oficiale",
  aproximat: true,
  nota: "Container negru cu tejghea roșie pe toată fața și fascia cu dungile Ursus; înălțimea oficială (3,6 m sau 6,5 m). Fără fotografie reală.",
};
export const ursusBars: Record<string, LandmarkDef> = Object.fromEntries(["nib-168", "nib-321", "nib-322", "nib-323", "nib-324", "nib-325"].map((id) => [id, ursus]));

// ---------- extra: the white dome south of the Beer Garden ----------

const DOME: [number, number] = [-203.47, 117.38];

function buildDome(_ctx: BuildCtx): THREE.Object3D {
  const g = new THREE.Group();
  g.position.copy(P(DOME[0], DOME[1]));
  const R = 6.4, H = 5.0;
  const shell = new THREE.Mesh(new THREE.SphereGeometry(R, 28, 12, 0, Math.PI * 2, 0, Math.PI / 2), mat("#eceae5", { rough: 0.7 }));
  shell.scale.y = H / R;
  g.add(put(shell, 0, 0.12, 0));
  const rib = mat("#c9c6bf", { rough: 0.6 });
  for (const k of [0.3, 0.58, 0.8]) {
    const r = R * Math.cos((k * Math.PI) / 2), y = 0.12 + H * Math.sin((k * Math.PI) / 2);
    const t = new THREE.Mesh(new THREE.TorusGeometry(r + 0.02, 0.05, 6, 32), rib);
    t.rotation.x = Math.PI / 2;
    g.add(put(t, 0, y, 0));
  }
  const ribs: Seg[] = [];
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    for (let k = 0; k < 8; k++) {
      const p = (k2: number) => { const t = (k2 / 8) * (Math.PI / 2); return V(Math.cos(a) * R * 1.005 * Math.cos(t), 0.14 + H * 1.005 * Math.sin(t), Math.sin(a) * R * 1.005 * Math.cos(t)); };
      ribs.push([p(k), p(k + 1)]);
    }
  }
  g.add(bars(ribs, 0.045, rib, 5));
  const base = new THREE.Mesh(new THREE.TorusGeometry(R, 0.16, 8, 36), rib);
  base.rotation.x = Math.PI / 2;
  g.add(put(base, 0, 0.16, 0));
  // entrance vestibule 5.5 m south of the centre (+Z = south in the festival frame)
  const dark = mat("#1a1d22", { rough: 0.8 });
  g.add(put(box(4.6, 2.9, 2.4, dark), 0, 0, 5.5));
  g.add(put(box(4.9, 0.16, 2.7, mat("#0e1014", { rough: 0.8 })), 0, 2.9, 5.5));
  g.add(put(panel(1.5, 2.15, mat("#d8d4cc", { rough: 0.6 })), 0, 1.1, 6.72));
  for (const x of [-1.55, 1.55]) g.add(put(panel(1.3, 2.35, mat("#0e1014", { rough: 0.5 })), x, 1.22, 6.715));
  return g;
}

export const beerDome: ExtraDef = {
  id: "x-dom-beer-garden",
  nume: "Dom alb (lângă Beer Garden)",
  build: buildDome,
  pozitie: "oficială",
  sursa: "capturi oficiale",
  inaltime_m: 5.1,
  nota: "Semisferă albă cu raza 6,4 m turtită la 5 m, cu vestibul de intrare spre sud, la (−203,5; 117,4) după harta oficială.",
};

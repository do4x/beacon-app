// The three two-storey lounges inside the Nibiru Arena: nib-009 Ultra VIP, nib-010 BAR 16 · VIP, nib-011 House of
// Glo. No real photo shows them: shapes and colours follow the official 3D screenshots 25 and 26 (black container
// buildings with a roof terrace, a bar under a canopy, sofas), so all three count as "aproximat".
import * as THREE from "three";
import { P, buildingFrame, centreGroup, frontEdge, frontGroup, pointInRing } from "../../frame.ts";
import type { BuildingFrame, Front } from "../../frame.ts";
import { box, corrugated, cyl, glow, mat, prism, tiled, wall } from "../../kit.ts";
import type { Building, BuildCtx, LandmarkDef } from "../../types.ts";
import { panel, put, textTexture } from "./common.ts";

interface Lounge {
  g: THREE.Group;
  /** Group in the centre frame (+X along the front, +Z out of the front). */
  c: THREE.Group;
  f: BuildingFrame;
  /** true when a w x d rectangle centred at local (x, z) lies inside the footprint. */
  fits(x: number, z: number, w: number, d: number): boolean;
  /** Adds an object at local (x, y, z) only if its footprint fits on the roof. */
  place(o: THREE.Object3D, x: number, y: number, z: number, w: number, d: number): boolean;
}

function lounge(b: Building, bodyH: number, body: THREE.Material, deck: THREE.Material, railH: number, rail: THREE.Material): Lounge {
  const f = buildingFrame(b);
  const g = new THREE.Group();
  g.add(prism(b.poligon, 0.04, bodyH, body));
  g.add(prism(b.poligon, bodyH, bodyH + 0.16, deck));
  g.add(wall(b.poligon.map(([e, n]) => P(e, n, bodyH + 0.16)), railH, 0.08, rail, true));
  const c = centreGroup(f.box, f.front);
  g.add(c);
  const { ex, ey, nx, ny } = f.front;
  const off = (x: number, z: number): [number, number] => [f.box.cx + x * ex + z * nx, f.box.cy + x * ey + z * ny];
  const fits = (x: number, z: number, w: number, d: number) =>
    [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, 0]].every(([sx, sz]) => { const [e, n] = off(x + (sx * w) / 2, z + (sz * d) / 2); return pointInRing(b.poligon, e, n); });
  const place = (o: THREE.Object3D, x: number, y: number, z: number, w: number, d: number) => {
    if (!fits(x, z, w + 0.5, d + 0.5)) return false;
    c.add(put(o, x, y, z));
    return true;
  };
  return { g, c, f, fits, place };
}

/** A sofa: low base with a back rest on its -Z side. */
function sofa(w: number, m: THREE.Material, cushion: THREE.Material): THREE.Group {
  const s = new THREE.Group();
  s.add(box(w, 0.42, 0.75, m));
  s.add(put(box(w, 0.4, 0.2, m), 0, 0.42, -0.28));
  s.add(put(box(w - 0.2, 0.1, 0.5, cushion), 0, 0.42, 0.08));
  return s;
}

function roundTable(top: THREE.Material, leg: THREE.Material): THREE.Group {
  const t = new THREE.Group();
  t.add(cyl(0.07, 0.5, leg, 8));
  t.add(put(cyl(0.5, 0.05, top, 16), 0, 0.5, 0));
  return t;
}

/** A canopy slab on four posts; origin at the deck under its centre. */
function canopy(w: number, d: number, h: number, roof: THREE.Material, post: THREE.Material, thick = 0.16): THREE.Group {
  const k = new THREE.Group();
  for (const sx of [-1, 1]) for (const sz of [-1, 1]) k.add(put(cyl(0.07, h, post, 8), sx * (w / 2 - 0.25), 0, sz * (d / 2 - 0.25)));
  k.add(put(box(w, thick, d, roof), 0, h, 0));
  return k;
}

/** Bar openings with a counter and lit menu panels along a front edge. `fg` = frontGroup of that edge. */
function barFront(fg: THREE.Group, len: number, n: number, o: { sill: number; openH: number; counter: THREE.Material; lit: THREE.Material; panelY: number; trim?: THREE.Material }) {
  const w = (len - 1.2) / n;
  const dark = mat("#07080a", { rough: 0.9 });
  for (let i = 0; i < n; i++) {
    const x = -len / 2 + 0.6 + w * (i + 0.5);
    fg.add(put(panel(w - 0.5, o.openH, dark), x, o.sill + o.openH / 2, 0.03));
    fg.add(put(box(w - 0.3, 0.12, 0.5, o.counter), x, o.sill - 0.12, 0.25));
    for (let k = -1; k <= 1; k++) fg.add(put(panel(Math.min(1.6, (w - 0.9) / 3), 0.4, o.lit), x + k * ((w - 0.6) / 3), o.panelY, 0.04));
  }
  if (o.trim) fg.add(put(box(len - 1, 0.06, 0.1, o.trim), 0, o.sill + 0.02, 0.5));
}

/** Front edge of the footprint that looks towards an official point (the bars face Scena 02, as on the official map). */
function edgeTowards(b: Building, e: number, n: number): Front {
  const d = Math.hypot(e - b.cutie.cx, n - b.cutie.cy) || 1;
  return frontEdge(b.poligon, 0, [(e - b.cutie.cx) / d, (n - b.cutie.cy) / d]);
}

function litSign(text: string, w: number, h: number, fg: string, bg = "#0b0b0d"): THREE.Mesh {
  return panel(w, h, glow("#ffffff", 1.1, { map: textTexture("vip", text, Math.round(128 * (w / h)), 128, { bg, fg, fill: 0.62 }) }));
}

// ---------- nib-010 BAR 16 · VIP ----------

function buildBar16(b: Building, ctx: BuildCtx): THREE.Object3D {
  const H = 3.9;
  const L = lounge(b, H, mat("#1b1d22", { rough: 0.8 }), mat("#24262b", { rough: 0.9 }), 0.95, mat("#2c3038", { rough: 0.5, metal: 0.4, opacity: 0.75 }));
  const stage = ctx.byId.get("nib-189");
  const fr = stage ? edgeTowards(b, stage.cutie.cx, stage.cutie.cy) : L.f.front;
  const fg = frontGroup(fr);
  L.g.add(fg);
  barFront(fg, fr.len, 3, { sill: 1.45, openH: 1.15, counter: mat("#3a3d44", { rough: 0.5 }), lit: glow("#f4f6fa", 1.0), panelY: 2.9 });
  fg.add(put(litSign("BAR 16 · VIP", 6.4, 0.8, "#ffffff"), 0, H - 0.5, 0.05));
  // roof terrace: bar under a canopy, sofas with round tables
  const { c } = L, y = H + 0.16, W = L.f.width, D = L.f.depth;
  const grey = mat("#b9bec6", { rough: 0.6 }), darkM = mat("#15161a", { rough: 0.7 }), cream = mat("#ede7da", { rough: 0.8 }), post = mat("#3a3d44", { metal: 0.5, rough: 0.5 });
  L.place(box(6.5, 1.0, 1.2, grey), 0, y, -D / 2 + 1.6, 6.5, 1.2);
  L.place(canopy(7.4, 2.6, 2.5, darkM, post), 0, y, -D / 2 + 1.6, 7.4, 2.6);
  for (let i = -1; i <= 1; i++) {
    L.place(sofa(1.9, darkM, cream), i * 5.2, y, D / 2 - 2.3, 1.9, 0.8);
    L.place(roundTable(cream, post), i * 5.2, y, D / 2 - 1.2, 1, 1);
  }
  for (const s of [-1, 1]) {
    const so = sofa(2.2, cream, mat("#d8d0bf", { rough: 0.8 }));
    so.rotation.y = -s * Math.PI / 2;
    L.place(so, s * (W / 2 - 1.3), y, 0, 0.8, 2.2);
  }
  return L.g;
}

// ---------- nib-011 House of Glo ----------

function buildGlo(b: Building, ctx: BuildCtx): THREE.Object3D {
  const H = 4.6;
  const black = mat("#17181c", { rough: 0.8 });
  const L = lounge(b, H, black, mat("#8a7263", { rough: 0.9 }), 1.15, black);
  const { c, f } = L, y = H + 0.16, W = f.width, D = f.depth;
  const orange = mat("#ffffff", { map: tiled(corrugated("#d84f14"), 6, 1), rough: 0.6 });
  const orangeFlat = mat("#e05a1a", { rough: 0.6 }), post = mat("#2a2b30", { metal: 0.4, rough: 0.5 });
  // corrugated orange panels on the front, next to the official logo panel, and a sign band with coloured squares
  const fg = frontGroup(f.front);
  L.g.add(fg);
  fg.add(put(panel(Math.min(5.5, f.front.len * 0.42), 4.2, orange, true), -f.front.len / 2 + 0.4 + Math.min(5.5, f.front.len * 0.42) / 2, 2.2, 0.04));
  const cols = ["#e05a1a", "#f2c21c", "#2f9a5a", "#2e6fb8", "#b04a9a", "#e23b2e", "#35b8c9", "#f08a2c"];
  for (let i = 0; i < 8; i++) fg.add(put(panel(0.55, 0.55, glow(cols[i], 0.9)), f.front.len / 2 - 1.2 - i * 0.85, 1.2, 0.04));
  for (const s of ctx.logos.placedSigns(b.id)) { s.position.addScaledVector(new THREE.Vector3(Math.sin(s.rotation.y), 0, Math.cos(s.rotation.y)), 0.06); L.g.add(s); }
  // a second orange panel on the side that looks towards the stage
  const stage = ctx.byId.get("nib-189");
  if (stage) {
    const side = edgeTowards(b, stage.cutie.cx, stage.cutie.cy);
    if (Math.abs(side.mx - f.front.mx) + Math.abs(side.my - f.front.my) > 1) {
      const sg = frontGroup(side);
      sg.add(put(panel(Math.min(6.5, side.len * 0.6), 4.2, orange, true), 0, 2.2, 0.04));
      L.g.add(sg);
    }
  }
  // corner tower, terrace bar with an orange top, the big canopy on three tapering columns
  L.place(box(3.4, 5.8 - H + 1.2, 3.4, black), -W / 2 + 2.2, y, -D / 2 + 2.2, 3.4, 3.4);
  const bx = 0.5, bz = 0.5;
  if (L.fits(bx, bz, 10.5, 3.6)) {
    c.add(put(box(8.6, 1.1, 1.4, black), bx, y, bz));
    c.add(put(box(8.8, 0.08, 1.6, orangeFlat), bx, y + 1.1, bz));
    for (const dx of [-3.8, 0, 3.8]) c.add(put(cyl(0.16, 9.8 - y, post, 10, 0.34), bx + dx, y, bz - 1.2));
    c.add(put(box(10.5, 0.85, 3.6, black), bx, 9.8 - 0.4, bz - 0.4));
    c.add(put(box(10.7, 0.12, 3.8, orangeFlat), bx, 9.8 - 0.52, bz - 0.4));
    for (let i = -3; i <= 3; i++) c.add(put(cyl(0.2, 0.75, post, 8), bx + i * 1.2, y, bz + 1.3));
  }
  // orange cylinders (seats), a lit ring, sofas
  for (const [x, z] of [[W / 2 - 2.4, D / 2 - 2.2], [W / 2 - 4.2, D / 2 - 2.6], [-W / 2 + 6.5, D / 2 - 2.2]]) L.place(cyl(0.45, 0.5, orangeFlat, 12), x, y, z, 0.9, 0.9);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.35, 0.12, 8, 28), glow("#ff7a2c", 1.4));
  ring.rotation.x = Math.PI / 2;
  L.place(ring, W / 2 - 3.2, y + 2.6, -D / 2 + 3.2, 2.9, 2.9);
  L.place(cyl(0.06, 2.6, post, 6), W / 2 - 3.2, y, -D / 2 + 3.2, 0.3, 0.3);
  for (const x of [-4, 0, 4]) L.place(sofa(2.0, mat("#2b2d33", { rough: 0.8 }), orangeFlat), x, y, D / 2 - 1.6, 2, 0.8);
  return L.g;
}

// ---------- nib-009 Ultra VIP ----------

function buildUltraVip(b: Building, ctx: BuildCtx): THREE.Object3D {
  const H = 4.05;
  const black = mat("#1b1d22", { rough: 0.8 }), goldM = mat("#c9a227", { rough: 0.4, metal: 0.5 }), cream = mat("#ede7da", { rough: 0.8 });
  const L = lounge(b, H, black, mat("#3b3e45", { rough: 0.9 }), 0.95, mat("#101216", { rough: 0.6 }));
  const stage = ctx.byId.get("nib-189");
  const fr = stage ? edgeTowards(b, stage.cutie.cx, stage.cutie.cy) : L.f.front;
  const fg = frontGroup(fr);
  L.g.add(fg);
  barFront(fg, Math.min(fr.len, 18), 2, { sill: 1.4, openH: 1.3, counter: mat("#2a2d33", { rough: 0.5 }), lit: glow("#e8eaee", 1.0), panelY: 2.85, trim: goldM });
  // the name on the side that looks into the arena
  const ng = frontGroup(L.f.front);
  ng.add(put(litSign("ULTRA VIP", 5.2, 0.9, "#e8c878"), 0, H - 0.6, 0.05));
  L.g.add(ng);
  const { c, f } = L, y = H + 0.16, W = f.width, D = f.depth;
  const darkM = mat("#101216", { rough: 0.7 });
  L.place(box(3.2, 5.6 - H + 1.3, 3.2, mat("#232427", { rough: 0.8 })), W / 2 - 2, y, -D / 2 + 2, 3.2, 3.2);
  // cream bar with a gold top under a dark canopy on gold posts
  const bx = -W / 2 + 5.2, bz = D / 2 - 3.4;
  if (L.fits(bx, bz, 8.6, 2.8)) {
    c.add(put(box(7.6, 1.05, 1.3, cream), bx, y, bz));
    c.add(put(box(7.8, 0.12, 1.4, goldM), bx, y + 1.05, bz));
    c.add(put(canopy(8.6, 2.8, 3.0, darkM, goldM), bx, y, bz));
    for (let i = 0; i < 5; i++) c.add(put(box(0.46, 0.7, 0.46, cream), bx - 2.4 + 1.2 * i, y, bz + 1.25));
  }
  // three cabanas (day beds under small canopies)
  for (let i = 0; i < 3; i++) {
    const x = -W / 2 + 3.4 + 4.1 * i, z = -D / 2 + 2.1;
    if (!L.fits(x, z, 2.8, 2.1)) continue;
    c.add(put(box(2.4, 0.45, 1.7, cream), x, y, z));
    c.add(put(canopy(2.6, 1.9, 2.25, darkM, goldM, 0.1), x, y, z));
  }
  // lounge sets and a gold lamp
  for (const [x, z] of [[0.35 * (W / 2), 0.15 * (D / 2)], [-0.05 * (W / 2), -0.35 * (D / 2)]]) {
    L.place(sofa(2.2, mat("#33363c", { rough: 0.8 }), cream), x, y, z - 1, 2.2, 0.8);
    L.place(roundTable(mat("#f2f3f5", { rough: 0.5 }), goldM), x + 0.4, y, z + 0.2, 1, 1);
  }
  if (L.place(cyl(0.9, 0.9, goldM, 14, 0.8), 0.15 * (W / 2), y, -0.05 * (D / 2) + 2.6, 1.8, 1.8)) {
    const lamp = new THREE.Mesh(new THREE.SphereGeometry(0.45, 12, 10), glow("#ffe9b0", 1.6));
    c.add(put(lamp, 0.15 * (W / 2), y + 1.35, -0.05 * (D / 2) + 2.6));
  }
  return L.g;
}

const NOTE = "Fără fotografie reală; după capturile oficiale 25-26 și dispunerea din harta oficială.";
export const bar16: LandmarkDef = { build: buildBar16, sursa: "capturi oficiale", aproximat: true, nota: `${NOTE} Corp 3,9 m, copertina de pe terasă la 6,7 m.` };
export const houseOfGlo: LandmarkDef = { build: buildGlo, sursa: "capturi oficiale", aproximat: true, nota: `${NOTE} Corp 4,6 m, copertina mare la 10,2 m; logo oficial pe fațada estică.` };
export const ultraVip: LandmarkDef = { build: buildUltraVip, sursa: "capturi oficiale", aproximat: true, nota: `${NOTE} Corp 4,05 m, copertina barului la 7,2 m.` };

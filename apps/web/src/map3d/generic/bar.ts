// Drink bars (BAR 01…16, Cocktail bar, big brand drink stands): green containers in the Tuborg look of the photo
// "Imagine ... tuborg": an open counter along the front, a back wall of fridges and menu boards, a roof with a big
// slanted sign, barrel tables and benches on the open ground in front.
import * as THREE from "three";
import { cyl, glow, hashId, mat, shade, sign } from "../kit.ts";
import { addLogoSigns, shortName } from "./signs.ts";
import { bx, pane, seg } from "./util.ts";
import type { Fr } from "./util.ts";
import { sheet } from "./stall.ts";

export interface BarOpts {
  wall?: string;
  roof?: string;
  panel?: string;
  /** Counter and fridge accent. */
  counter?: string;
}

export function buildBar(fr: Fr, o: BarOpts = {}): void {
  const { b, g, d } = fr;
  const h = hashId(b.id);
  const wallC = o.wall ?? "#2e8b3a", roofC = o.roof ?? "#1f5c28", panelC = o.panel ?? "#2a9a3c", counterC = o.counter ?? wallC;
  const wall = sheet(wallC), roofM = mat(roofC, { rough: 0.8 }), counterM = mat(counterC, { rough: 0.5 });
  const dark = mat("#17171b", { rough: 0.9 });
  const white = mat("#ecebe6", { rough: 0.4 });
  const u0 = fr.u0, u1 = fr.u1, W = u1 - u0;
  const md = Math.min(3.2, Math.max(2.0, d * 0.62));
  const zb = -d, zf = -d + md;
  const wallTop = 2.9;

  bx(g, u0, u1, 0, 0.06, -d, 0, mat("#8d9187", { rough: 1 })); // paving pad

  const nSeg = Math.max(1, Math.round(W / 12));
  const gap = nSeg > 1 ? 1.4 : 0;
  const ml = (W - (nSeg - 1) * gap) / nSeg;
  const spans = addLogoSigns(fr);
  const barrel = mat("#8a5a32", { rough: 0.8 });
  const lampPole = mat("#2a2d31", { rough: 0.5 });

  for (let i = 0; i < nSeg; i++) {
    const a = u0 + i * (ml + gap), c = a + ml, mid = (a + c) / 2;
    bx(g, a, c, 0.06, wallTop, zb, zb + 0.12, wall);
    bx(g, a, a + 0.12, 0.06, wallTop, zb, zf, wall);
    bx(g, c - 0.12, c, 0.06, wallTop, zb, zf, wall);
    bx(g, a - 0.1, c + 0.1, wallTop, wallTop + 0.18, zb - 0.05, zf + 0.6, roofM);
    // counter with a white top
    bx(g, a + 0.2, c - 0.2, 0.06, 1.07, zf - 0.55, zf - 0.05, counterM);
    bx(g, a + 0.15, c - 0.15, 1.07, 1.12, zf - 0.6, zf + 0.05, white);
    // dark back wall with fridges and bottle shelf
    pane(g, ml - 0.4, 1.7, mid, 1.55, zb + 0.13, dark);
    const nf = Math.max(1, Math.floor(ml / 2.6));
    for (let k = 0; k < nf; k++) {
      const cx = a + (ml * (k + 0.5)) / nf;
      const fm = (h + k + i) % 3 === 0 ? mat("#c8102e", { rough: 0.35 }) : (h + k + i) % 3 === 1 ? mat("#e8ecef", { rough: 0.35 }) : mat("#1d3a8f", { rough: 0.35 });
      bx(g, cx - 0.42, cx + 0.42, 0.06, 1.95, zb + 0.13, zb + 0.78, fm);
      bx(g, cx - 0.34, cx + 0.34, 0.25, 1.75, zb + 0.78, zb + 0.8, glow("#d8ecff", 0.55));
    }
    // hanging menu boards
    const nm = Math.max(1, Math.floor(ml / 1.9));
    for (let k = 0; k < nm; k++) {
      const cx = a + (ml * (k + 0.5)) / nm;
      bx(g, cx - 0.7, cx + 0.7, 2.12, 2.82, zf - 0.95, zf - 0.9, dark);
      bx(g, cx - 0.62, cx + 0.62, 2.2, 2.74, zf - 0.9, zf - 0.88, glow("#ffe3a8", 0.5));
    }
    // slanted roof sign
    const sg = new THREE.Group();
    sg.position.set(mid, wallTop + 0.18, zf + 0.3);
    sg.rotation.x = -0.14;
    const ph = 1.55;
    const panel = new THREE.Mesh(new THREE.BoxGeometry(ml * 0.94, ph, 0.1), mat(panelC, { rough: 0.5 }));
    panel.position.y = ph / 2;
    sg.add(panel);
    const label = i === 0 ? shortName(b.nume) : "DRINKS";
    const lw = Math.min(ml * 0.8, 7.5);
    const sgn = sign(label, lw, Math.min(1.0, lw / 3.2), { bg: panelC, fg: "#ffffff", weight: 900 });
    sgn.position.set(0, ph / 2, 0.052);
    sg.add(sgn);
    g.add(sg);
    // a table barrel in the gap between modules
    if (i < nSeg - 1) {
      const bxm = c + gap / 2;
      const m = cyl(0.42, 1.05, barrel, 8);
      m.position.set(bxm, 0.06, zf - 0.9);
      g.add(m);
    }
  }

  // barrel tables, benches and lamp posts on the open ground in front
  const free = -0.2 - (zf + 0.9);
  if (free > 0.8) {
    const nb = Math.min(10, Math.max(1, Math.floor(W / 3.4)));
    for (let k = 0; k < nb; k++) {
      const x = u0 + (W * (k + 0.5)) / nb + (((h >>> k) & 3) - 1.5) * 0.15;
      const z = zf + 0.9 + free * (0.35 + 0.3 * (((h >>> (k + 3)) & 1) ? 1 : 0));
      const t = cyl(0.42, 1.05, barrel, 8);
      t.position.set(x, 0.06, z);
      g.add(t);
      if (k % 2 === 0) bx(g, x - 0.9, x + 0.9, 0.06, 0.45, z + 0.65, z + 0.95, mat("#9a6b3e", { rough: 0.8 }));
    }
  }
  for (const x of [u0 + 0.3, u1 - 0.3]) {
    const p = cyl(0.04, 3.2, lampPole, 5);
    p.position.set(x, 0.06, -0.3);
    g.add(p);
    bx(g, x - 0.12, x + 0.12, 3.2, 3.3, -0.42, -0.18, glow("#fff1cf", 0.9));
  }
  void seg; void shade;
}

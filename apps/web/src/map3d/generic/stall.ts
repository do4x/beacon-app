// Container stalls: food (f), drinks (b), shops (s), brand stands (r), lounges (l) and the unclassified rest.
// A stall is a corrugated container on the official footprint with an open (counter) or glazed front set back from the
// front edge, a sign band above it, a roof; upper containers (official floors or a P+1 class) get window bands, screens or
// a loggia, and a terrace with railing, string lights and an outside stair.
import * as THREE from "three";
import { corrugated, glow, hashId, mat, shade, stripes, tiled, canvasTexture } from "../kit.ts";
import { SHOP_STYLE, isDark, stallColors } from "./palette.ts";
import type { Colors } from "./palette.ts";
import { addLogoSigns, shortName, textSign } from "./signs.ts";
import type { SignSpan } from "./signs.ts";
import { band, bx, clip, findStair, inRing, lprism, lslab, pane, railing, seg, stairs, tilted } from "./util.ts";
import type { Fr, V2 } from "./util.ts";

export type StallKind = "food" | "drink" | "shop" | "lounge";

const rimM = () => mat("#2a2d31", { rough: 0.6, metal: 0.3 });

/** Material with the corrugated sheet look in a colour. */
export const sheet = (c: string) => mat("#ffffff", { map: corrugated(c), rough: 0.72 });

function splitAround(a0: number, a1: number, gaps: [number, number][]): [number, number][] {
  let parts: [number, number][] = [[a0, a1]];
  for (const [g0, g1] of gaps) {
    const next: [number, number][] = [];
    for (const [p0, p1] of parts) {
      if (g1 <= p0 || g0 >= p1) next.push([p0, p1]);
      else {
        if (g0 - p0 > 0.4) next.push([p0, g0]);
        if (p1 - g1 > 0.4) next.push([g1, p1]);
      }
    }
    parts = next;
  }
  return parts;
}

/** Roller-shutter texture (horizontal slats). */
const shutterTex = () => canvasTexture("shutter", 32, 64, (g, w, h) => {
  g.fillStyle = "#8d9399"; g.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 4) { g.fillStyle = "#6f757b"; g.fillRect(0, y, w, 1); }
});
/** Perforated screen: dots of the accent on a darker field. */
const screenTex = (c: string) => canvasTexture(`screen|${c}`, 64, 64, (g, w, h) => {
  g.fillStyle = c; g.fillRect(0, 0, w, h);
  g.fillStyle = shade(c, -0.45);
  for (let y = 4; y < h; y += 8) for (let x = 4; x < w; x += 8) { g.beginPath(); g.arc(x, y, 2.4, 0, Math.PI * 2); g.fill(); }
});

export interface StallOpts {
  kind: StallKind;
  colors?: Colors;
  /** Ground level height and no upper container (Altos: a 3.7 m body with a tower). */
  flat?: number;
}

export function buildStall(fr: Fr, o: StallOpts): void {
  const { b, g, lr, len, d } = fr;
  const h = hashId(b.id);
  const col = o.colors ?? stallColors(b);
  const kind = o.kind;
  const hasFloors = fr.floors.length > 0;
  const p1 = !hasFloors && !o.flat && b.clasa === "P+1";
  const H0 = o.flat ?? (hasFloors ? Math.min(fr.h, 3.6) : p1 ? fr.h / 2 : fr.h);
  const wall = sheet(col.body);
  const accentWall = sheet(col.accent);
  const roofM = mat(col.roof, { rough: 0.8 });
  const dark = mat("#17171b", { rough: 0.9 });
  const steel = rimM();
  const glassM = mat("#a9c4d4", { opacity: 0.32, rough: 0.1, side: THREE.DoubleSide });
  const wood = mat("#a8733f", { rough: 0.8 });
  const blat = mat("#e8e4dc", { rough: 0.5 });
  const warm = glow("#ffe3a8", 0.7);
  const loggia = p1 && (b.id === "nib-016" || h % 3 === 2);
  const style = kind === "shop" || kind === "lounge" ? SHOP_STYLE[b.id] ?? (["glass", "glass", "open", "slats"][(h >>> 5) % 4]) : "counter";

  // ---------- ground level ----------
  const r = Math.min(0.9, Math.max(0.55, d * 0.3));
  const cheek = len < 4 ? 0.4 : 0.55;
  const openW = len - 2 * cheek;
  const canOpen = openW >= 1.4 && d >= 1.6;
  const bodyTop = H0 - 0.12;
  const bays: [number, number][] = [];
  if (canOpen) {
    const nb = Math.max(1, Math.ceil(openW / 7.5));
    const pier = 0.5;
    const bw = (openW - (nb - 1) * pier) / nb;
    for (let i = 0; i < nb; i++) { const a = -len / 2 + cheek + i * (bw + pier); bays.push([a, a + bw]); }
  }
  if (!bays.length) {
    lprism(g, lr, 0, bodyTop, wall);
  } else {
    lprism(g, clip(lr, 1, -r, true), 0, bodyTop, wall);
    const strip = clip(lr, 1, -r, false);
    const segs: [number, number][] = [];
    let prev = -1e9;
    for (const [a0, a1] of bays) { segs.push([prev, a0]); prev = a1; }
    segs.push([prev, 1e9]);
    for (const [s0, s1] of segs) lprism(g, band(strip, 0, s0, s1), 0, bodyTop, wall);
  }
  lprism(g, lr, bodyTop, H0, hasFloors || (p1 && loggia) ? mat("#8a6a45", { rough: 0.9 }) : roofM);

  // sign band over the openings, accent coloured
  const spans: SignSpan[] = addLogoSigns(fr);
  const hasLogo = spans.some((s) => s.z < 0.5 && s.front);
  const lintelLo = Math.min(2.45, bodyTop - 0.5);
  for (const [a0, a1] of bays) {
    bx(g, a0, a1, lintelLo, bodyTop, -r, 0.0, accentWall);
    const bc = (a0 + a1) / 2, bwid = a1 - a0;
    if (style === "counter") {
      bx(g, a0, a1, 0, 1.02, -0.5, 0.0, wood); // timber-clad counter
      bx(g, a0 - 0.04, a1 + 0.04, 1.02, 1.07, -0.5, 0.14, blat);
      pane(g, bwid, 1.4, bc, 1.75, -r + 0.02, dark);
      // lit menu boards at the back
      const nm = Math.min(3, Math.max(1, Math.round(bwid / 1.6)));
      for (let k = 0; k < nm; k++) {
        const cx = a0 + (bwid * (k + 0.5)) / nm, mw = Math.min(1.5, (bwid / nm) * 0.75);
        bx(g, cx - mw / 2, cx + mw / 2, 1.55, 2.3, -r + 0.02, -r + 0.07, warm);
      }
      if (o.kind === "drink") {
        const nf = Math.min(4, Math.max(1, Math.floor(bwid / 2.4)));
        for (let k = 0; k < nf; k++) {
          const cx = a0 + (bwid * (k + 0.5)) / nf;
          bx(g, cx - 0.4, cx + 0.4, 0, 1.9, -r + 0.02, -r + 0.6, k % 2 ? mat("#c8102e", { rough: 0.4 }) : mat("#e8ecef", { rough: 0.4 }));
          bx(g, cx - 0.32, cx + 0.32, 0.15, 1.7, -r + 0.6, -r + 0.63, glow("#cfe8ff", 0.5));
        }
      }
    } else if (style === "glass") {
      bx(g, a0, a1, 0, 0.35, -0.12, 0.0, wall); // stall riser
      pane(g, bwid, 2.1, bc, 1.4, -0.06, glassM);
      pane(g, bwid, 2.1, bc, 1.4, -0.06, glassM, Math.PI);
      const nmul = Math.max(1, Math.round(bwid / 1.6));
      for (let k = 0; k <= nmul; k++) { const x = a0 + (bwid * k) / nmul; bx(g, x - 0.03, x + 0.03, 0.35, 2.45, -0.1, -0.02, steel); }
      pane(g, bwid, 1.4, bc, 1.35, -r + 0.02, dark);
      bx(g, a0 + 0.1, a1 - 0.1, 2.3, 2.38, -r + 0.05, -r + 0.9, warm);
    } else if (style === "open") {
      pane(g, bwid, 2.0, bc, 1.25, -r + 0.02, dark);
      bx(g, a0 + 0.1, a1 - 0.1, 2.3, 2.38, -r + 0.05, -r + 1.2, warm);
      const ns = Math.max(1, Math.round(bwid / 1.8));
      for (let k = 0; k < ns; k++) {
        const cx = a0 + (bwid * (k + 0.5)) / ns, sw = Math.min(1.4, (bwid / ns) * 0.8);
        bx(g, cx - sw / 2, cx + sw / 2, 0.5, 0.56, -r + 0.02, -r + 0.45, steel);
        bx(g, cx - sw / 2, cx + sw / 2, 1.2, 1.26, -r + 0.02, -r + 0.45, steel);
        bx(g, cx - sw / 2, cx + sw / 2, 1.9, 1.96, -r + 0.02, -r + 0.45, steel);
      }
    } else if (style === "slats") {
      const nrep = Math.max(2, Math.round(bwid / 0.5));
      pane(g, bwid, 2.45, bc, 1.225, -0.05, mat("#ffffff", { map: tiled(stripes(col.accent, shade(col.accent, -0.55), true), nrep, 1), rough: 0.7 }));
    } else if (style === "shutter") {
      pane(g, bwid, 2.4, bc, 1.2, -0.08, mat("#ffffff", { map: tiled(shutterTex(), 1, Math.round(2.4 / 0.5)), rough: 0.6 }));
    } else {
      // panels: solid graphic panel with one window
      pane(g, bwid, 2.45, bc, 1.225, -0.05, mat(col.accent, { rough: 0.6 }));
      pane(g, Math.min(1.8, bwid * 0.5), 1.1, bc, 1.45, -0.04, glassM);
    }
  }

  // text sign when the official map has no logo
  if (!hasLogo && b.nume && len > 2.2) {
    const lh = bodyTop - lintelLo;
    const bc = bays.length ? (bays.length % 2 ? (bays[(bays.length - 1) / 2][0] + bays[(bays.length - 1) / 2][1]) / 2 : 0) : 0;
    const w = Math.min(bays.length ? (bays[0][1] - bays[0][0]) * 0.9 : len * 0.8, 4.6);
    textSign(fr, shortName(b.nume), bc, (lintelLo + bodyTop) / 2, w, Math.min(0.7, lh * 0.8), { bg: shade(col.accent, -0.45), fg: "#ffffff" });
  }

  // awning over the openings (not over a logo panel)
  const awn = style === "counter" || style === "open" ? (h >>> 9) % 3 : 0;
  if (awn && bays.length) {
    const gaps: [number, number][] = spans.filter((s) => s.front && s.z < 0.5 && s.y - s.h / 2 < 2.6).map((s) => [s.u - s.w / 2 - 0.1, s.u + s.w / 2 + 0.1]);
    for (const [a0, a1] of bays) {
      for (const [p0, p1] of splitAround(a0 - 0.1, a1 + 0.1, gaps)) {
        const w = p1 - p0, uc = (p0 + p1) / 2;
        if (awn === 1) {
          const n = Math.max(2, Math.round(w / 0.6));
          tilted(g, w, 0.04, 0.95, uc, 2.3, 0.45, 0.35, mat("#ffffff", { map: tiled(stripes(col.accent, "#f2efe8", true), n, 1), rough: 0.9 }));
        } else {
          tilted(g, w, 0.07, 0.8, uc, 2.4, 0.4, 0.06, mat(shade(col.accent, -0.2), { rough: 0.6 }));
        }
      }
    }
  }

  // ---------- upper level ----------
  const roofTop = hasFloors ? fr.floors.reduce((m, f) => Math.max(m, f.top), 0) : p1 ? fr.h : H0;
  const upperM = sheet(shade(col.body, 0.04));
  const upGlass = mat("#1f2c3a", { opacity: 0.82, rough: 0.15 });
  const trimM = accentWall;
  const windowBand = (poly: V2[], y0: number, y1: number, skipFront = false) => {
    for (let i = 0; i < poly.length; i++) {
      const a = poly[i], c = poly[(i + 1) % poly.length];
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      if (L < 1.6) continue;
      const ex = (c[0] - a[0]) / L, ez = (c[1] - a[1]) / L;
      let nx = -ez, nz = ex;
      const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
      if (inRing(poly, mx + nx * 0.2, mz + nz * 0.2)) { nx = -nx; nz = -nz; }
      if (skipFront && nz > 0.7) continue;
      const w = L - 0.8, rot = Math.atan2(nx, nz);
      pane(g, w, y1 - y0, mx + nx * 0.025, (y0 + y1) / 2, mz + nz * 0.025, upGlass, rot);
      const nmul = Math.max(1, Math.round(w / 1.8));
      for (let k = 0; k <= nmul; k++) {
        const t = -w / 2 + (w * k) / nmul;
        bx(g, mx + ex * t - 0.03 + nx * 0.03, mx + ex * t + 0.03 + nx * 0.03, y0, y1, mz + ez * t - 0.03 + nz * 0.03, mz + ez * t + 0.03 + nz * 0.03, steel);
      }
      seg(g, [a[0] + nx * 0.03, a[1] + nz * 0.03], [c[0] + nx * 0.03, c[1] + nz * 0.03], y1 + 0.1, y1 + 0.3, 0.05, trimM);
    }
  };

  let stairTop = H0;
  if (hasFloors) {
    const deck = mat("#8a6a45", { rough: 0.9 });
    for (const f of fr.floors) {
      lprism(g, f.lr, H0, f.top - 0.12, upperM);
      lprism(g, f.lr, f.top - 0.12, f.top, roofM);
      windowBand(f.lr, H0 + 0.6, f.top - 0.7);
    }
    lslab(g, lr, H0 + 0.005, deck);
    terrace(fr, H0, h, col);
  } else if (p1) {
    const variant = b.id === "nib-016" ? 2 : h % 3; // Made by Society has a terrace on the upper level
    const deckAt = H0;
    if (variant === 0) {
      lprism(g, lr, H0, roofTop - 0.12, upperM);
      lprism(g, lr, roofTop - 0.12, roofTop, roofM);
      windowBand(lr, H0 + 0.55, roofTop - 0.6);
    } else if (variant === 1) {
      lprism(g, lr, H0, roofTop - 0.12, upperM);
      lprism(g, lr, roofTop - 0.12, roofTop, roofM);
      // perforated screen on the front
      pane(g, len - 0.2, roofTop - H0 - 0.5, 0, (H0 + roofTop) / 2 - 0.05, 0.03, mat("#ffffff", { map: tiled(screenTex(col.accent), Math.round((len - 0.2) / 0.5), Math.round((roofTop - H0 - 0.5) / 0.5)), rough: 0.7 }));
      windowBand(lr, H0 + 0.55, roofTop - 0.6, true);
    } else {
      // loggia: a covered terrace on the front half, the closed container behind it
      const zc = -d * 0.5;
      lprism(g, clip(lr, 1, zc, true), H0, roofTop - 0.12, upperM);
      lprism(g, lr, roofTop - 0.12, roofTop, roofM);
      lslab(g, lr, deckAt + 0.005, mat("#8a6a45", { rough: 0.9 }));
      const T = clip(lr, 1, zc, false);
      const pts: V2[] = [];
      for (let i = 0; i < T.length; i++) {
        const a = T[i], c = T[(i + 1) % T.length];
        const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
        const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
        if (L < 0.5 || Math.abs(a[1] - zc) < 0.02 && Math.abs(c[1] - zc) < 0.02) continue;
        void mx; void mz;
        railing(g, [a, c], H0, 1.05, 2, steel, glassM);
        const n = Math.max(1, Math.round(L / 3));
        for (let k = 0; k <= n; k++) { const x = a[0] + ((c[0] - a[0]) * k) / n, z = a[1] + ((c[1] - a[1]) * k) / n; bx(g, x - 0.07, x + 0.07, H0, roofTop - 0.12, z - 0.07, z + 0.07, steel); }
        pts.push(a);
      }
      seg(g, [fr.u0, -0.05], [fr.u1, -0.05], roofTop - 0.45, roofTop - 0.12, 0.05, warm);
    }
    if (variant !== 2) stairTop = -1;
  }

  // terrace stair (ground to deck level)
  if ((hasFloors || (p1 && loggia)) && stairTop > 0) {
    const edgeSkip = railEdges(fr, H0).skip;
    const st = findStair(fr, H0, h, edgeSkip);
    if (st) stairs(g, st.x, st.z, st.dx, st.dz, H0, 0.9, steel, steel);
  }
  void accentWall; void tilted; void dark;
}

/** Which footprint edges need a railing (those on the deck level that are not covered by an upper container). */
function railEdges(fr: Fr, H0: number): { edges: number[]; skip: number[] } {
  const { lr, floors } = fr;
  const edges: number[] = [], skip: number[] = [];
  void H0;
  for (let i = 0; i < lr.length; i++) {
    const a = lr[i], c = lr[(i + 1) % lr.length];
    const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (L < 0.3) { skip.push(i); continue; }
    const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2;
    let nx = -(c[1] - a[1]) / L, nz = (c[0] - a[0]) / L;
    if (inRing(lr, mx + nx * 0.2, mz + nz * 0.2)) { nx = -nx; nz = -nz; }
    const covered = floors.some((f) => inRing(f.lr, mx - nx * 0.3, mz - nz * 0.3));
    if (covered) skip.push(i);
    else edges.push(i);
  }
  return { edges, skip };
}

/** Railing, string lights and banners on the roof terrace of a stall with upper floors. */
function terrace(fr: Fr, H0: number, h: number, col: Colors): void {
  const { g, lr } = fr;
  const steel = rimM();
  const glassM = mat("#a9c4d4", { opacity: 0.32, rough: 0.1, side: THREE.DoubleSide });
  const rail = steel;
  const style = (h >>> 4) % 3;
  const { edges } = railEdges(fr, H0);
  const st = findStair(fr, H0, h, railEdges(fr, H0).skip);
  const lights = glow("#ffd9a0", 1.0);
  for (const i of edges) {
    let a = lr[i], c = lr[(i + 1) % lr.length];
    if (st && st.edge === i) {
      // leave a gap where the stair arrives (the end of the edge nearest the stair top)
      const L = Math.hypot(c[0] - a[0], c[1] - a[1]);
      const ex = (c[0] - a[0]) / L, ez = (c[1] - a[1]) / L;
      const topX = st.x + st.dx * st.run, topZ = st.z + st.dz * st.run;
      const dA = Math.hypot(topX - a[0], topZ - a[1]), dC = Math.hypot(topX - c[0], topZ - c[1]);
      const cut = Math.min(1.2, L * 0.4);
      if (dA < dC) a = [a[0] + ex * cut, a[1] + ez * cut]; else c = [c[0] - ex * cut, c[1] - ez * cut];
    }
    railing(g, [a, c], H0, 1.05, style, rail, glassM);
    if (style === 1) seg(g, a, c, H0 + 0.3, H0 + 0.9, 0.05, mat(col.accent, { rough: 0.7 }));
    seg(g, a, c, H0 + 1.32, H0 + 1.35, 0.03, lights);
  }
  void steel;
}

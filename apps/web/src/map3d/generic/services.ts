// Service structures: Top-up kiosks, Medical / MAI / Help Desk kiosks, WC blocks, the big medical tent, technical and
// storage containers, vending machines, Altos' sign tower.
import * as THREE from "three";
import { canvasTexture, cyl, glow, hashId, mat, shade, sign, tiled } from "../kit.ts";
import { TECH } from "./palette.ts";
import { addLogoSigns, shortName, textSign } from "./signs.ts";
import { sheet } from "./stall.ts";
import { bx, findStair, lprism, stairs } from "./util.ts";
import type { Fr } from "./util.ts";

const steel = () => mat("#2a2d31", { rough: 0.6, metal: 0.3 });

// ---------- kiosks ----------

export type KioskKind = "topup" | "medical" | "mai" | "help";

const starry = (planet: string) => canvasTexture(`starry|${planet}`, 128, 128, (g, w, h) => {
  const gr = g.createLinearGradient(0, 0, 0, h);
  gr.addColorStop(0, "#150b38"); gr.addColorStop(0.5, "#241457"); gr.addColorStop(1, "#0d0a24");
  g.fillStyle = gr; g.fillRect(0, 0, w, h);
  g.fillStyle = "#ffffff";
  let s = 7;
  for (let i = 0; i < 40; i++) { s = (s * 1103515245 + 12345) & 0x7fffffff; const x = s % w; s = (s * 1103515245 + 12345) & 0x7fffffff; g.fillRect(x, s % h, 1.5, 1.5); }
  g.fillStyle = planet; g.beginPath(); g.arc(w * 0.7, h * 0.35, 14, 0, Math.PI * 2); g.fill();
});
const crossTex = () => canvasTexture("cross", 64, 64, (g, w, h) => {
  g.fillStyle = "#d9251d"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#ffffff"; g.fillRect(w * 0.4, h * 0.15, w * 0.2, h * 0.7); g.fillRect(w * 0.15, h * 0.4, w * 0.7, h * 0.2);
});

/** The kiosk of the official widget: a 3 m dark cabin with a lit header band, a row of windows and an AC unit. */
export function buildKiosk(fr: Fr, kind: KioskKind): void {
  const { b, g, d } = fr;
  const u0 = fr.u0, u1 = fr.u1, W = u1 - u0;
  // the official 1 m (Top-up) and 2 m (Help Desk) are nominal: the real cabin is about 3 m tall
  const Hk = kind === "topup" || kind === "help" ? 3.0 : Math.min(fr.h, 3.6);
  const bodyTop = Hk - 0.14;
  const bodyM = kind === "topup" ? mat("#0e0e12", { rough: 0.5 }) : kind === "help" ? mat("#14141a", { rough: 0.5 })
    : mat("#ffffff", { map: tiled(starry(kind === "mai" ? "#27c8d8" : "#e8589a"), 1 / 3, 1 / 3), rough: 0.6 });
  const roofM = mat("#1a1b20", { rough: 0.7 });
  const accent = kind === "topup" ? "#7a2ea0" : kind === "help" ? "#f2f3f5" : kind === "mai" ? "#2c50a0" : "#d9251d";
  const frameM = mat(accent, { rough: 0.5 });
  bx(g, u0, u1, 0, 0.12, -d, 0, mat("#6d7076", { rough: 1 }));
  bx(g, u0 + 0.02, u1 - 0.02, 0.12, bodyTop, -d + 0.02, -0.02, bodyM);
  bx(g, u0 - 0.06, u1 + 0.06, bodyTop, Hk, -d - 0.06, 0.06, roofM);
  // AC unit
  bx(g, u1 - 1.2, u1 - 0.65, Hk, Hk + 0.4, -d + 0.4, -d + 0.75, mat("#9aa0a6", { rough: 0.7 }));

  const label = kind === "topup" ? "TOP-UP" : kind === "help" ? "HELP DESK" : kind === "mai" ? "MAI" : "MEDICAL";
  const nW = Math.max(1, Math.min(4, Math.floor((W - 0.6) / 1.5)));
  if (kind === "topup" || kind === "help") {
    bx(g, u0 + 0.02, u1 - 0.02, 2.2, 2.8, -0.02, 0.03, kind === "topup" ? glow("#7a2ea0", 0.9) : mat("#0a0a0d", { rough: 0.6 }));
    textSign(fr, label, 0, 2.5, Math.min(W * 0.85, 4.2), 0.46, kind === "topup" ? { bg: "#7a2ea0", fg: "#ffffff", lit: true } : { bg: "#0a0a0d", fg: "#ffffff" }, 0.036);
    for (let i = 0; i < nW; i++) {
      const cx = u0 + (W * (i + 0.5)) / nW;
      bx(g, cx - 0.47, cx + 0.47, 0.95, 2.05, -0.02, 0.03, frameM);
      bx(g, cx - 0.4, cx + 0.4, 1.0, 2.0, 0.0, 0.045, glow("#1a1024", 0.5));
      bx(g, cx - 0.5, cx + 0.5, 0.9, 0.95, 0.0, 0.18, mat("#3a3d42", { rough: 0.5 })); // sill
    }
  } else {
    // starry cabin: header text, door, window, cross panel(s), stripes (MAI)
    textSign(fr, label, 0, 2.62, Math.min(W * 0.7, 3.2), 0.4, { bg: null, fg: "#ffffff" }, 0.036);
    if (kind === "mai") {
      bx(g, u0 + 0.02, u1 - 0.02, 2.3, 2.38, -0.02, 0.03, mat("#2c50a0", { rough: 0.5 }));
      bx(g, u0 + 0.02, u1 - 0.02, 2.38, 2.46, -0.02, 0.03, mat("#d9251d", { rough: 0.5 }));
      const lamp = cyl(0.1, 0.18, glow("#3a7bff", 1.2), 8);
      lamp.position.set(u0 + 0.8, Hk, -d + 0.5);
      g.add(lamp);
    } else {
      const cr = new THREE.Mesh(new THREE.PlaneGeometry(0.95, 0.95), mat("#ffffff", { map: crossTex(), rough: 0.5 }));
      cr.position.set(0, 2.3 - 0.0, 0.04);
      cr.userData.noShadow = true;
      g.add(cr);
    }
    bx(g, u0 + 0.35, u0 + 1.25, 0.12, 2.22, -0.02, 0.04, mat("#f2f3f5", { rough: 0.5 })); // door
    bx(g, u0 + 1.2, u0 + 1.3, 1.0, 1.1, 0.0, 0.1, mat("#3a3d42"));
    const wx = u0 + W * 0.7;
    bx(g, wx - 0.55, wx + 0.55, 0.95, 2.0, -0.02, 0.03, mat("#f2f3f5", { rough: 0.5 }));
    bx(g, wx - 0.48, wx + 0.48, 1.0, 1.95, 0.0, 0.045, glow("#bfe3ff", 0.45));
    if (kind === "medical" && W > 4) {
      const c2 = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.7), mat("#ffffff", { map: crossTex(), rough: 0.5 }));
      c2.position.set(u1 - 0.5, 2.1, 0.04);
      c2.userData.noShadow = true;
      g.add(c2);
    }
  }
  void b; void accent;
  // an official logo (MAI has a logo panel in front of the kiosk)
  addLogoSigns(fr);
}

// ---------- WC ----------

/** Rows of blue toilet cabins back to back, a grey pad and a tall "WC" sign pole. */
export function buildWC(fr: Fr): void {
  const { g, d } = fr;
  const u0 = fr.u0, u1 = fr.u1, W = u1 - u0;
  bx(g, u0, u1, 0, 0.14, -d, 0, mat("#cfd2d6", { rough: 1 }));
  const blue = mat("#1e6fd0", { rough: 0.5 }), doorM = mat("#155aab", { rough: 0.5 }), roof = mat("#eef1f4", { rough: 0.6 });
  const cw = 1.34;
  const n = Math.max(2, Math.floor((W - 1.2) / cw));
  const row0 = u0 + (W - n * cw) / 2;
  for (const side of [1, -1]) {
    const zc = -d / 2 + side * Math.min(d * 0.27, 3.9);
    bx(g, row0, row0 + n * cw, 0.14, 2.49, zc - 0.625, zc + 0.625, blue);
    bx(g, row0 - 0.05, row0 + n * cw + 0.05, 2.49, 2.59, zc - 0.7, zc + 0.7, roof);
    const zf = zc + side * 0.625;
    for (let i = 0; i < n; i++) {
      const a = row0 + i * cw + 0.24;
      const z0 = side === 1 ? zf : zf - 0.04, z1 = side === 1 ? zf + 0.04 : zf;
      bx(g, a, a + 0.86, 0.14, 1.99, z0, z1, doorM);
      bx(g, a + 0.7, a + 0.76, 0.95, 1.1, z0 - (side === 1 ? 0 : 0.03), z1 + (side === 1 ? 0.03 : 0), mat("#dfe5ea", { rough: 0.4 }));
    }
  }
  // sign pole at the right end
  const px = u1 - 0.6;
  const pole = cyl(0.08, 5.4, steel(), 6);
  pole.position.set(px, 0.14, -d / 2);
  g.add(pole);
  bx(g, px - 1.0, px + 1.0, 4.0, 5.4, -d / 2 - 0.08, -d / 2 + 0.08, mat("#1e6fd0", { rough: 0.5 }));
  for (const [z, ry] of [[-d / 2 + 0.085, 0], [-d / 2 - 0.085, Math.PI]] as [number, number][]) {
    const s = sign("WC", 1.9, 1.3, { bg: "#1e6fd0", fg: "#ffffff", lit: true });
    s.position.set(px, 4.7, z);
    s.rotation.y = ry;
    g.add(s);
  }
}

// ---------- big medical tent ----------

function gable(p: THREE.Object3D, u0: number, u1: number, z0: number, z1: number, yE: number, yR: number, m: THREE.Material): void {
  const zm = (z0 + z1) / 2;
  const v = (u: number, y: number, z: number) => [u, y, z];
  const tris = [
    // front slope (towards +z), back slope, two gable ends
    v(u0, yE, z1), v(u1, yE, z1), v(u1, yR, zm), v(u0, yE, z1), v(u1, yR, zm), v(u0, yR, zm),
    v(u1, yE, z0), v(u0, yE, z0), v(u0, yR, zm), v(u1, yE, z0), v(u0, yR, zm), v(u1, yR, zm),
    v(u0, yE, z0), v(u0, yE, z1), v(u0, yR, zm),
    v(u1, yE, z1), v(u1, yE, z0), v(u1, yR, zm),
  ].flat();
  const geo = new THREE.BufferGeometry();
  geo.setAttribute("position", new THREE.Float32BufferAttribute(tris, 3));
  geo.setAttribute("uv", new THREE.Float32BufferAttribute(new Array((tris.length / 3) * 2).fill(0), 2));
  geo.computeVertexNormals();
  p.add(new THREE.Mesh(geo, m));
}

/** Cort Medical: white tent, three gabled bays, red crosses, a glazed entrance. */
export function buildTent(fr: Fr): void {
  const { g, lr, d } = fr;
  const u0 = fr.u0, u1 = fr.u1, W = u1 - u0;
  const white = mat("#f0f2f4", { rough: 0.8, side: THREE.DoubleSide });
  const eave = 3.0, ridge = 5.4;
  lprism(g, lr, 0, eave, mat("#f0f2f4", { rough: 0.8 }));
  lprism(g, lr, 0, 0.4, mat("#9aa0a6", { rough: 0.9 }));
  const nb = 3;
  for (let i = 0; i < nb; i++) gable(g, u0 - 0.1, u1 + 0.1, -d + (d * i) / nb - (i === 0 ? 0.1 : 0), -d + (d * (i + 1)) / nb + (i === nb - 1 ? 0.1 : 0), eave, ridge, white);
  // gutters between the bays
  for (let i = 1; i < nb; i++) bx(g, u0, u1, eave - 0.05, eave + 0.05, -d + (d * i) / nb - 0.08, -d + (d * i) / nb + 0.08, mat("#8d9399"));
  // entrance and crosses on the front
  bx(g, -3.2, 3.2, 0.4, 2.7, -0.05, 0.06, mat("#16202c", { rough: 0.3 }));
  bx(g, -3.2, 3.2, 0.1, 0.4, -0.05, 0.4, mat("#9aa0a6"));
  bx(g, -3.5, 3.5, 2.7, 3.0, -0.1, 1.6, mat("#d9251d", { rough: 0.6 }));
  bx(g, -3.2, 3.2, 0.4, 2.7, 0.06, 0.08, glow("#cfe8ff", 0.35));
  for (const x of [-9, 9, -17, 17]) {
    if (Math.abs(x) + 1.2 > W / 2) continue;
    const cr = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), mat("#ffffff", { map: crossTex(), rough: 0.5 }));
    cr.position.set(x, 1.6, 0.04);
    g.add(cr);
  }
  textSign(fr, "CORT MEDICAL", 0, 2.85, 4.6, 0.3, { bg: "#d9251d", fg: "#ffffff" }, 1.62);
  // crosses on both short sides
  for (const s of [-1, 1]) {
    const cr = new THREE.Mesh(new THREE.PlaneGeometry(2.2, 2.2), mat("#ffffff", { map: crossTex(), rough: 0.5 }));
    cr.position.set(s > 0 ? u1 + 0.04 : u0 - 0.04, 1.7, -d / 2);
    cr.rotation.y = s > 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(cr);
  }
}

// ---------- technical and storage containers ----------

export function buildTech(fr: Fr): void {
  const { b, g, lr, len } = fr;
  const h = hashId(b.id);
  const col = TECH[h % TECH.length];
  const p1 = b.clasa === "P+1" && fr.h > 5;
  const H0 = p1 ? fr.h / 2 : fr.h;
  const wall = sheet(col), roof = mat(shade(col, 0.25), { rough: 0.8 });
  const doorM = mat(shade(col, -0.25), { rough: 0.6 }), bar = mat("#9aa0a6", { rough: 0.4, metal: 0.5 });
  const levels = p1 ? 2 : 1;
  for (let k = 0; k < levels; k++) {
    const y0 = k * H0, y1 = y0 + H0;
    lprism(g, lr, y0, y1 - 0.1, k ? sheet(shade(col, 0.08)) : wall);
    lprism(g, lr, y1 - 0.1, y1, k === levels - 1 ? roof : mat("#3d4348", { rough: 0.8 }));
    const nd = Math.max(1, Math.min(3, Math.floor(len / 3.4)));
    for (let i = 0; i < nd; i++) {
      const cx = (len * (i + 0.5)) / nd - len / 2 + (nd === 1 ? 0 : 0);
      bx(g, cx - 0.95, cx + 0.95, y0 + 0.1, y0 + 2.3, 0.0, 0.05, doorM);
      bx(g, cx - 0.015, cx + 0.015, y0 + 0.1, y0 + 2.3, 0.05, 0.07, mat("#1c1f22"));
      for (const s of [-0.45, 0.45]) bx(g, cx + s - 0.02, cx + s + 0.02, y0 + 0.3, y0 + 2.1, 0.05, 0.1, bar);
    }
  }
  if (b.nume && len > 2.4) textSign(fr, shortName(b.nume), 0, Math.min(H0 - 0.45, 2.75), Math.min(len * 0.7, 3.4), 0.38, { bg: "#1d1f22", fg: "#e6e8ea" }, 0.075);
  addLogoSigns(fr);
  if (p1) {
    const st = findStair(fr, H0, h);
    if (st) {
      stairs(g, st.x, st.z, st.dx, st.dz, H0, 0.9, mat("#3a3d42", { rough: 0.6, metal: 0.3 }), steel());
      const tx = st.x + st.dx * st.run, tz = st.z + st.dz * st.run;
      bx(g, tx - 0.5, tx + 0.5, H0 - 0.1, H0, tz - 0.5, tz + 0.5, mat("#3a3d42", { rough: 0.6 }));
    }
  }
}

// ---------- vending machines ----------

export function buildVending(fr: Fr): void {
  const { b, g, d } = fr;
  const u0 = fr.u0, u1 = fr.u1, W = u1 - u0;
  bx(g, u0, u1, 0, 0.05, -d, 0, mat("#8d9187", { rough: 1 }));
  const tall = b.id === "nib-298" || fr.h > 3;
  const n = tall ? 9 : 5;
  const colors = ["#c4302e", "#2a5cac", "#2fa05a", "#e8862a", "#c4302e"];
  const mw = tall ? 0.8 : 1.0, md = tall ? 0.55 : 0.85, mh = tall ? 1.95 : 2.0;
  const span = tall ? Math.min(W - 0.6, 12.4) : W - 0.6;
  const step = span / n;
  const glass = glow("#dfe9f2", 0.35);
  for (let i = 0; i < n; i++) {
    const cx = (-span / 2) + step * (i + 0.5);
    const c = tall ? "#eceef0" : colors[i % colors.length];
    bx(g, cx - mw / 2, cx + mw / 2, 0.05, 0.05 + mh, -md - 0.1, -0.1, mat(c, { rough: 0.4 }));
    bx(g, cx - mw * 0.36, cx + mw * 0.36, 0.5, 0.5 + mh * 0.6, -0.1, -0.08, glass);
    if (tall) bx(g, cx - mw / 2, cx + mw / 2, 0.05 + mh, 0.05 + mh + 0.42, -md - 0.1, -0.1, mat("#2a2d31", { rough: 0.5 }));
  }
  addLogoSigns(fr);
}

// ---------- Altos tower ----------

/** Turquoise sign tower of Altos: four posts, a tall white panel and a turquoise cap, 6.4 m high. */
export function altosTower(fr: Fr): void {
  const { g } = fr;
  const x = fr.u1 - 1.0, z = -0.5;
  const post = steel();
  for (const [dx, dz] of [[-0.55, -0.25], [0.55, -0.25], [-0.55, 0.25], [0.55, 0.25]]) bx(g, x + dx - 0.04, x + dx + 0.04, 0, 6.2, z + dz - 0.04, z + dz + 0.04, post);
  bx(g, x - 0.5, x + 0.5, 2.8, 6.2, z + 0.2, z + 0.28, mat("#f2f4f4", { rough: 0.5 }));
  bx(g, x - 0.6, x + 0.6, 6.2, 6.4, z - 0.3, z + 0.35, mat("#1d6b66", { rough: 0.6 }));
  const s = sign("ALTOS", 3.2, 0.9, { bg: "#f2f4f4", fg: "#1d6b66", weight: 900, lit: true });
  s.rotation.z = -Math.PI / 2;
  s.position.set(x, 4.5, z + 0.29);
  g.add(s);
}

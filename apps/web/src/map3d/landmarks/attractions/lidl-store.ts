// nib-053 LIDL (the store hall with a glazed portico on T-shaped columns, official 3D screenshots (31), (32)) and
// nib-315 ASAP Lidl (the small blue-tower shop with the yellow counter, shapes after the official map's own model).
import * as THREE from "three";
import { buildingFrame, frontEdge, frontGroup } from "../../frame.ts";
import type { Front } from "../../frame.ts";
import { box, canvasTexture, mat, sign } from "../../kit.ts";
import type { Building, BuildCtx, Pt } from "../../types.ts";
import { lidlLogoTexture } from "./paint.ts";

/** Width along a front edge and depth behind it, measured on the footprint (same rule as buildingFrame). */
function measure(b: Building, front: Front): { width: number; depth: number } {
  let u0 = 1e9, u1 = -1e9, d = 0;
  for (const p of b.poligon) {
    const u = (p[0] - front.mx) * front.ex + (p[1] - front.my) * front.ey;
    const w = -((p[0] - front.mx) * front.nx + (p[1] - front.my) * front.ny);
    u0 = Math.min(u0, u); u1 = Math.max(u1, u); d = Math.max(d, w);
  }
  return { width: u1 - u0, depth: d };
}

// ---------- nib-053 ----------

const TEAL = "#2bb5a6", HALL = "#e4e7ea";

function windowBand(cols: number) {
  return canvasTexture(`attr|lidl-windows|${cols}`, 512, 64, (g, w, h) => {
    g.fillStyle = HALL; g.fillRect(0, 0, w, h);
    g.fillStyle = "#2c3340";
    const cw = w / cols;
    for (let i = 0; i < cols; i++) g.fillRect(i * cw + cw * 0.1, h * 0.12, cw * 0.8, h * 0.76);
  });
}

export const LIDL_STORE_HEIGHT = 6.8;

export function buildLidlStore(b: Building, _ctx: BuildCtx): THREE.Object3D {
  // the official map turns the store to face the stage (the point 50 m to its west)
  const fr0 = buildingFrame(b);
  const to: Pt = [160.8 - fr0.box.cx, -19.7 - fr0.box.cy];
  const len = Math.hypot(to[0], to[1]) || 1;
  const front = frontEdge(b.poligon, fr0.box.ang, [to[0] / len, to[1] / len]);
  const { width: W, depth: D } = measure(b, front);
  const g = frontGroup(front);
  const hall = mat(HALL, { rough: 0.8 }), teal = mat(TEAL, { rough: 0.5 });
  const portD = Math.min(7, D * 0.26);
  // the hall behind the portico
  const body = box(W, 5.6, D - portD, hall);
  body.position.set(0, 0, -portD - (D - portD) / 2);
  g.add(body);
  const base = box(W + 0.1, 0.9, D - portD + 0.1, mat("#b9bec5", { rough: 0.9 }));
  base.position.copy(body.position);
  g.add(base);
  const par = box(W + 0.3, 1.0, D - portD + 0.3, hall);
  par.position.set(0, 5.6, body.position.z);
  g.add(par);
  // the row of dark square windows under the roof edge, on the front of the hall and on both sides
  const wt = windowBand(Math.round(W / 1.6));
  const band = new THREE.Mesh(new THREE.PlaneGeometry(W * 0.96, 1.05), mat("#ffffff", { map: wt, rough: 0.6 }));
  band.position.set(0, 4.5, -portD + 0.02);
  g.add(band);
  for (const s of [-1, 1]) {
    const sw = new THREE.Mesh(new THREE.PlaneGeometry((D - portD) * 0.9, 1.05), mat("#ffffff", { map: windowBand(Math.round(D / 1.8)), rough: 0.6 }));
    sw.position.set(s * (W / 2 + 0.02), 4.5, body.position.z);
    sw.rotation.y = s * Math.PI / 2;
    g.add(sw);
  }
  // glazed lobby on the front of the hall and the portico of T-shaped columns
  const lobby = box(W - 3, 3.3, 0.2, mat("#7fa9b5", { opacity: 0.45, rough: 0.1 }));
  lobby.position.set(0, 0.2, -portD);
  g.add(lobby);
  const canopy = box(W, 0.4, portD, teal);
  canopy.position.set(0, 4.3, -portD / 2);
  g.add(canopy);
  const n = Math.max(4, Math.round(W / 4.2));
  for (let i = 0; i < n; i++) {
    const x = -W / 2 + 1.0 + ((W - 2.0) * i) / (n - 1);
    const stem = box(0.35, 4.3, 0.35, teal);
    stem.position.set(x, 0, -portD + 1.3);
    g.add(stem);
    const arm = box(1.6, 0.3, 0.35, teal);
    arm.position.set(x, 4.0, -portD + 1.3);
    g.add(arm);
  }
  // the LIDL logo on the front corner of the canopy edge, and the pink item at the entrance
  const logo = new THREE.Mesh(new THREE.PlaneGeometry(2.5, 2.5), mat("#ffffff", { map: lidlLogoTexture(), rough: 0.5 }));
  logo.position.set(-W / 2 + 2.2, 5.6, -portD + 0.25);
  g.add(logo);
  const pink = box(1.1, 1.8, 1.1, mat("#ff4fa8", { rough: 0.5 }));
  pink.position.set(W / 2 - 3, 0, -2.2);
  g.add(pink);
  // roof plant
  for (let i = 0; i < 4; i++) {
    const unit = box(2.6, 1.0, 1.8, mat("#b4b9c0", { rough: 0.7 }));
    unit.position.set(-W / 2 + 6 + i * 7, 6.6, body.position.z + (i % 2 ? 2 : -3));
    g.add(unit);
  }
  return g;
}

// ---------- nib-315 ----------

export const ASAP_HEIGHT = 5.9;

export function buildAsapLidl(b: Building, ctx: BuildCtx): THREE.Object3D {
  const fr = buildingFrame(b);
  const g = frontGroup(fr.front);
  const W = fr.width, D = fr.depth;
  const blue = mat("#0a4a9c", { rough: 0.6 }), lid = mat("#1160bd", { rough: 0.6 });
  const white = mat("#f3f2ee", { rough: 0.6 });
  // blue tower at the back, with stripes and the LIDL panel on its front
  const tw = Math.min(W - 1.2, 5.6), td = Math.min(D * 0.45, 4.3), tz = -D + td / 2 + 0.2;
  const tower = box(tw, 5.4, td, blue);
  tower.position.set(0, 0, tz);
  g.add(tower);
  const cap = box(tw * 1.07, 0.5, td * 1.07, lid);
  cap.position.set(0, 5.4, tz);
  g.add(cap);
  const fz = tz + td / 2 + 0.03;
  for (let i = 0; i < 7; i++) {
    const s = box(tw * 0.86, 0.17, 0.06, mat(i % 3 === 0 ? "#e1272c" : i % 3 === 1 ? "#f5d20b" : "#1160bd", { rough: 0.5 }));
    s.position.set(0, 0.85 + 0.62 * i, fz);
    g.add(s);
  }
  const panel = box(1.9, 1.4, 0.08, white);
  panel.position.set(-tw * 0.22, 3.2, fz + 0.01);
  g.add(panel);
  const lg = new THREE.Mesh(new THREE.PlaneGeometry(1.3, 1.3), mat("#ffffff", { map: lidlLogoTexture(), rough: 0.5 }));
  lg.position.set(tw * 0.24, 2.7, fz + 0.06);
  g.add(lg);
  // portal at the front: two blue pillars, a beam, and the yellow counter between them
  const pw = Math.min(W - 0.4, 7.2), pz = -1.4;
  for (const s of [-1, 1]) {
    const pil = box(0.85, 4.2, 1.5, blue);
    pil.position.set(s * (pw / 2 - 0.42), 0, pz);
    g.add(pil);
  }
  const beam = box(pw, 0.95, 1.5, blue);
  beam.position.set(0, 4.15, pz);
  g.add(beam);
  const counter = box(pw - 1.6, 2.6, 1.2, mat("#f5d20b", { rough: 0.5 }));
  counter.position.set(0, 0, pz + 0.3);
  g.add(counter);
  const strip = box(pw - 1.8, 0.55, 0.1, white);
  strip.position.set(0, 1.05, pz + 0.95);
  g.add(strip);
  const awn = sign("ASAP Lidl", pw * 0.6, 0.9, { bg: "#ffffff", fg: "#0a4a9c" });
  awn.position.set(0, 4.15, pz + 0.78);
  g.add(awn);
  const out = new THREE.Group();
  out.add(g);
  for (const s of ctx.logos.placedSigns("nib-315")) out.add(s);
  return out;
}

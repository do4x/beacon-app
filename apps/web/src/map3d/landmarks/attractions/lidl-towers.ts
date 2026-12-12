// The two LIDL zip-line towers and the zip line between them.
//
// nib-003 LIDL Tower #1: the giant blue shopping basket of the photos (`Imagine cu vedere la tiroliana lidl.webp`,
// `Imagine tiroliana LIdl.webp`): a tapered body with rows of slots holding red and yellow bars, a thick flared rim
// with a notch in the middle of the front, a deck inside the rim with a square truss frame where the zip-line crew
// stands, the "15 ANI" and LIDL marks under the notch. About 11.4 m to the top of the truss (official 9.6 m).
//
// nib-005 LIDL Tower #2 (the other end of the zip line): the blue tower of `Imagine Muzeul planetelor 3.webp`
// (right edge): a slimmer square shaft with yellow concentric arcs, a wider cube head with the "15 ANI" and LIDL
// marks, and a small truss on top where the cables start. Its yellow deck, sails, deck chairs and kiosk follow the
// official 3D map.
import * as THREE from "three";
import { buildingFrame, frontGroup, P } from "../../frame.ts";
import type { BuildingFrame } from "../../frame.ts";
import { box, canvasTexture, cyl, mat, rand, truss } from "../../kit.ts";
import type { Building, BuildCtx } from "../../types.ts";
import { cable, frustumSides, quad, sagPoints, triangle } from "./geom.ts";
import { draw15Ani, drawLidl, LIDL_RED, LIDL_YELLOW, lidlLogoTexture, lidlPairTexture } from "./paint.ts";

const BLUE = "#2a5cc4", BLUE_DARK = "#1f4aa6", SLOT = "#173f94", TRUSS = "#1d1f24", SAIL = "#e9c437";

// ---------- nib-003: the basket ----------

/** Basket proportions (metres), measured on the photo at ~39 px/m. */
const B = { w0: 3.5, d0: 2.95, hBody: 8.1, w1: 4.38, d1: 3.73, rimTop: 9.35, wr: 4.8, dr: 4.12, notch: 1.5, trussH: 3.3 };

/** Face of the basket: rows of vertical slots, some holding red or yellow bars; `band` leaves the top free for the marks. */
function basketFaceTexture(key: string, cols: number, band: boolean, seed: number) {
  return canvasTexture(`attr|basket|${key}`, 512, 512, (g, w, h) => {
    g.fillStyle = BLUE;
    g.fillRect(0, 0, w, h);
    // faint panel joints
    g.fillStyle = "rgba(10,30,80,0.18)";
    for (let i = 1; i < 4; i++) g.fillRect((i * w) / 4 - 1, 0, 2, h);
    const r = rand(seed);
    const top = band ? 0.2 : 0.04, rows = band ? 6 : 7;
    const rowH = (1 - top - 0.03) / rows;
    for (let row = 0; row < rows; row++) {
      for (let c = 0; c < cols; c++) {
        const x = ((c + 0.5) / cols) * w, y = (top + row * rowH) * h;
        const sw = (w / cols) * 0.42, sh = rowH * h * 0.82;
        const k = r();
        g.fillStyle = k < 0.36 ? LIDL_YELLOW : k < 0.68 ? LIDL_RED : SLOT;
        if (!band && k < 0.68 && r() < 0.5) g.fillStyle = SLOT;
        g.fillRect(x - sw / 2, y, sw, sh);
        g.fillStyle = "rgba(0,0,0,0.22)";
        g.fillRect(x - sw / 2, y, sw, sh * 0.08);
      }
    }
    if (band) {
      // the slots on both sides of the marks continue in the band
      for (let c = 0; c < cols; c++) {
        if (c >= cols * 0.3 && c < cols * 0.7) continue;
        const x = ((c + 0.5) / cols) * w, sw = (w / cols) * 0.42;
        g.fillStyle = c % 3 === 0 ? LIDL_YELLOW : SLOT;
        g.fillRect(x - sw / 2, 0.05 * h, sw, 0.13 * h);
      }
    }
  });
}

/** z of the front face of the basket at height y (local frame of the front group). */
function basketZ(fr: BuildingFrame, y: number) {
  const zc = -fr.depth / 2;
  return zc + B.d0 + ((B.d1 - B.d0) * y) / B.hBody;
}

export function buildLidlTower1(b: Building, ctx: BuildCtx): THREE.Object3D {
  const fr = buildingFrame(b);
  const root = frontGroup(fr.front);
  const zc = -fr.depth / 2;
  const blue = mat(BLUE, { rough: 0.6 }), blueDark = mat(BLUE_DARK, { rough: 0.55 });
  const front = mat("#ffffff", { map: basketFaceTexture("front", 14, true, 3), rough: 0.6 });
  const side = mat("#ffffff", { map: basketFaceTexture("side", 12, false, 7), rough: 0.6 });
  const back = mat("#ffffff", { map: basketFaceTexture("back", 14, false, 11), rough: 0.6 });
  // body
  for (const f of frustumSides(B.w0, B.d0, B.w1, B.d1, 0, B.hBody, zc, [front, side, back, side])) root.add(f);
  // deck inside the rim, with the blue tarp
  const deck = box(B.w1 * 2, 0.12, B.d1 * 2, mat("#2a5bc0"));
  deck.position.set(0, B.hBody - 0.12, zc);
  root.add(deck);
  // rim: a flared band, split by the notch on the front (the basket's handle opening)
  const wn = B.notch;
  const rimFaces = frustumSides(B.w1, B.d1, B.wr, B.dr, B.hBody, B.rimTop, zc, [blueDark]);
  rimFaces.shift(); // the front face is rebuilt below with the notch
  for (const f of rimFaces) root.add(f);
  const yb = B.hBody, yt = B.rimTop;
  const zb = zc + B.d1, zt = zc + B.dr;
  const fracB = wn / B.w1, fracT = wn / B.wr;
  root.add(quad([-B.w1, yb, zb], [-wn, yb, zb], [-B.wr * fracT, yt, zt], [-B.wr, yt, zt], blueDark));
  root.add(quad([wn, yb, zb], [B.w1, yb, zb], [B.wr, yt, zt], [B.wr * fracT, yt, zt], blueDark));
  void fracB;
  // notch sides
  root.add(quad([-wn, yb, zb], [-wn, yb, zb - 0.4], [-B.wr * fracT, yt, zt - 0.4], [-B.wr * fracT, yt, zt], blueDark));
  root.add(quad([wn, yb, zb - 0.4], [wn, yb, zb], [B.wr * fracT, yt, zt], [B.wr * fracT, yt, zt - 0.4], blueDark));
  // inner face of the rim and the rounded lip on top
  const inner = mat(BLUE_DARK, { rough: 0.6, side: THREE.BackSide });
  for (const f of frustumSides(B.w1 - 0.35, B.d1 - 0.35, B.wr - 0.35, B.dr - 0.35, B.hBody, B.rimTop, zc, [inner]).slice(1)) root.add(f);
  const lipR = 0.2;
  const lip = (a: THREE.Vector3, c: THREE.Vector3) => {
    const d = c.clone().sub(a), len = d.length();
    const m = new THREE.Mesh(new THREE.CylinderGeometry(lipR, lipR, len, 10), blue);
    m.position.copy(a).lerp(c, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    root.add(m);
  };
  const L = (x: number, z: number) => new THREE.Vector3(x, yt, z);
  lip(L(-B.wr, zc + B.dr), L(-B.wr * fracT, zc + B.dr));
  lip(L(B.wr * fracT, zc + B.dr), L(B.wr, zc + B.dr));
  lip(L(B.wr, zc + B.dr), L(B.wr, zc - B.dr));
  lip(L(B.wr, zc - B.dr), L(-B.wr, zc - B.dr));
  lip(L(-B.wr, zc - B.dr), L(-B.wr, zc + B.dr));
  // the marks under the notch, on the slanted front face
  const slope = (B.d1 - B.d0) / B.hBody;
  const marks = new THREE.Mesh(new THREE.PlaneGeometry(3.0, 1.5), mat("#ffffff", { map: lidlPairTexture(), rough: 0.5 }));
  const ym = B.hBody - 0.95;
  marks.position.set(0, ym, basketZ(fr, ym) + 0.03);
  marks.rotation.x = Math.atan(slope);
  marks.userData.noShadow = true;
  root.add(marks);
  // the crew's truss frame on the deck
  const tm = mat(TRUSS, { rough: 0.5, metal: 0.4 });
  const y0 = B.hBody, y1 = B.hBody + B.trussH, hx = 1.55, hz = 1.0;
  const zf = zc + 0.9;
  for (const [x, z] of [[-hx, zf + hz], [hx, zf + hz], [hx, zf - hz], [-hx, zf - hz]]) root.add(truss(new THREE.Vector3(x, y0, z), new THREE.Vector3(x, y1, z), 0.29, tm));
  const beamX = (y: number, z: number) => root.add(truss(new THREE.Vector3(-hx - 0.15, y, z), new THREE.Vector3(hx + 0.15, y, z), 0.29, tm));
  const beamZ = (y: number, x: number) => root.add(truss(new THREE.Vector3(x, y, zf + hz + 0.15), new THREE.Vector3(x, y, zf - hz - 0.15), 0.29, tm));
  beamX(y1, zf + hz); beamX(y1, zf - hz); beamZ(y1, -hx); beamZ(y1, hx);
  beamX(y0 + 1.2, zf + hz); beamX(y0 + 1.2, zf - hz);
  // a few lamps / pulleys under the top beam
  for (const x of [-0.5, 0.5]) {
    const p = box(0.18, 0.3, 0.18, mat("#c9ccd2", { metal: 0.5 }));
    p.position.set(x, y1 - 0.5, zf);
    root.add(p);
  }
  return root;
}

/** Top of the nib-003 truss frame, where the zip-line cables end (festival frame). */
export function tower1Anchor(b: Building): THREE.Vector3 {
  const fr = buildingFrame(b);
  const g = frontGroup(fr.front);
  g.updateMatrixWorld(true);
  return new THREE.Vector3(0, B.hBody + B.trussH - 0.15, -fr.depth / 2 + 0.9).applyMatrix4(g.matrixWorld);
}

// ---------- nib-005: the cube-head tower ----------

const T2 = { shaft: 2.9, shaftH: 5.4, head: 4.1, headH: 5.6, trussH: 2.2 };

function arcsTexture() {
  return canvasTexture("attr|lidl-arcs", 256, 256, (g, w, h) => {
    g.fillStyle = BLUE;
    g.fillRect(0, 0, w, h);
    g.strokeStyle = LIDL_YELLOW;
    g.lineWidth = 9;
    for (let i = 1; i <= 6; i++) {
      g.beginPath();
      g.arc(0, h, i * 26, -Math.PI / 2, 0);
      g.stroke();
    }
  });
}
function headSideTexture() {
  return canvasTexture("attr|lidl-head-side", 256, 256, (g, w) => {
    g.fillStyle = "#1d4aa2";
    g.fillRect(0, 0, w, w);
    drawLidl(g, w * 0.1, w * 0.1, w * 0.8);
  });
}
function headFrontTexture() {
  return canvasTexture("attr|lidl-head-front", 512, 340, (g, w, h) => {
    g.fillStyle = "#1d4aa2";
    g.fillRect(0, 0, w, h);
    draw15Ani(g, 6, (h - 230) / 2, 230);
    drawLidl(g, w - 252, (h - 240) / 2, 240);
  });
}

export function buildLidlTower2(b: Building, ctx: BuildCtx): THREE.Object3D {
  const fr = buildingFrame(b);
  const root = frontGroup(fr.front);
  const zc = -fr.depth / 2;
  const blue = mat(BLUE, { rough: 0.6 });
  // yellow decks (official 3D map)
  const d1 = box(10.3, 0.18, 10.3, mat("#c9a227"));
  d1.position.set(0, 0, zc);
  root.add(d1);
  const d2 = box(9.5, 0.27, 9.5, mat("#d9b021"));
  d2.position.set(0, 0.18, zc);
  root.add(d2);
  const y0 = 0.45;
  // shaft: arcs on the front and back, plain blue on the sides
  const arcs = mat("#ffffff", { map: arcsTexture(), rough: 0.6 });
  const s = T2.shaft;
  for (const f of frustumSides(s, s, s, s, y0, y0 + T2.shaftH, zc, [arcs, blue, arcs, blue])) root.add(f);
  // head: the marks on front and back, the LIDL logo on the sides
  const yh = y0 + T2.shaftH, hd = T2.head;
  const headFront = mat("#ffffff", { map: headFrontTexture(), rough: 0.55 });
  const headSide = mat("#ffffff", { map: headSideTexture(), rough: 0.55 });
  for (const f of frustumSides(hd, hd, hd, hd, yh, yh + T2.headH, zc, [headFront, headSide, headFront, headSide])) root.add(f);
  const lid = box(hd * 2, 0.2, hd * 2, mat("#183f8f"));
  lid.position.set(0, yh + T2.headH - 0.2, zc);
  root.add(lid);
  const under = box(hd * 2, 0.15, hd * 2, mat("#183f8f"));
  under.position.set(0, yh, zc);
  root.add(under);
  // small truss frame on top, where the cables start
  const tm = mat("#c9ccd2", { rough: 0.45, metal: 0.5 });
  const yt = yh + T2.headH, ht = T2.trussH;
  for (const [x, z] of [[-1, 0.8], [1, 0.8], [1, -0.8], [-1, -0.8]]) root.add(truss(new THREE.Vector3(x, yt, zc + z), new THREE.Vector3(x * 0.6, yt + ht, zc + z * 0.6), 0.22, tm));
  root.add(truss(new THREE.Vector3(-0.75, yt + ht, zc), new THREE.Vector3(0.75, yt + ht, zc), 0.22, tm));
  // sails, deck chairs and kiosk around the tower (official 3D map)
  const r = rand(5);
  const sail = mat(SAIL, { rough: 0.8, side: THREE.DoubleSide });
  const pole = mat("#d8d8d8", { metal: 0.3, rough: 0.5 });
  for (let i = 0; i < 6; i++) {
    const a = (i / 6) * Math.PI * 2 + 0.3;
    const x = Math.cos(a) * 7.2, z = zc + Math.sin(a) * 6.2;
    if (Math.abs(x) > fr.width / 2 - 0.3 || Math.abs(z - zc) > fr.depth / 2 - 0.3) continue;
    const p = cyl(0.06, 5.6, pole, 6);
    p.position.set(x, 0, z);
    root.add(p);
    const tx = Math.cos(a + 0.6) * 5.2, tz = zc + Math.sin(a + 0.6) * 4.5;
    root.add(triangle([x, 5.5, z], [tx, 2.2, tz], [Math.cos(a - 0.5) * 5.4, 2.6 + r(), zc + Math.sin(a - 0.5) * 4.7], sail));
  }
  const chair = mat("#f2f3f5", { rough: 0.7 }), cloth = mat(LIDL_YELLOW, { rough: 0.8 });
  for (let i = 0; i < 6; i++) {
    const x = -6 + i * 2.1, z = -0.9;
    const c = box(0.6, 0.35, 1.5, chair);
    c.position.set(x, 0, z);
    root.add(c);
    const back = box(0.6, 0.05, 0.8, cloth);
    back.position.set(x, 0.55, z - 0.55);
    back.rotation.x = -0.9;
    root.add(back);
  }
  // kiosk (official 3D map: 4.6 x 3 x 2.5 m, white sign with blue / yellow / red circles)
  const kx = fr.width / 2 - 3.0, kz = -fr.depth + 2.0;
  const k = box(4.6, 2.5, 3.0, mat("#1d4aa2", { rough: 0.6 }));
  k.position.set(kx, 0, kz);
  root.add(k);
  const kSign = new THREE.Mesh(new THREE.PlaneGeometry(4.4, 0.7), mat("#ffffff", { map: kioskSign(), rough: 0.6 }));
  kSign.position.set(kx, 2.15, kz + 1.52);
  root.add(kSign);
  void ctx;
  return root;
}

function kioskSign() {
  return canvasTexture("attr|lidl-kiosk-sign", 512, 82, (g, w, h) => {
    g.fillStyle = "#ffffff";
    g.fillRect(0, 0, w, h);
    const cols = ["#1c46a0", LIDL_YELLOW, LIDL_RED];
    for (let i = 0; i < 9; i++) {
      g.fillStyle = cols[i % 3];
      g.beginPath();
      g.arc(40 + i * 54, h / 2, 22, 0, Math.PI * 2);
      g.fill();
    }
  });
}

/** Top of the nib-005 truss, where the zip-line cables start (festival frame). */
export function tower2Anchor(b: Building): THREE.Vector3 {
  const fr = buildingFrame(b);
  const g = frontGroup(fr.front);
  g.updateMatrixWorld(true);
  return new THREE.Vector3(0, 0.45 + T2.shaftH + T2.headH + T2.trussH - 0.1, -fr.depth / 2).applyMatrix4(g.matrixWorld);
}
export const TOWER1_HEIGHT = B.hBody + B.trussH; // 11.4 m
export const TOWER2_HEIGHT = 0.45 + T2.shaftH + T2.headH + T2.trussH; // 13.65 m

// ---------- extras ----------

/** The two zip-line cables between the truss tops of nib-003 and nib-005 (sag ~2 % of the span). */
export function buildZipLine(ctx: BuildCtx): THREE.Object3D {
  const g = new THREE.Group();
  const t1 = ctx.byId.get("nib-003"), t2 = ctx.byId.get("nib-005");
  if (!t1 || !t2) return g;
  const a = tower2Anchor(t2), c = tower1Anchor(t1);
  const dir = c.clone().sub(a);
  const side = new THREE.Vector3(-dir.z, 0, dir.x).normalize().multiplyScalar(0.4);
  const span = Math.hypot(dir.x, dir.z);
  const m = mat("#151515", { rough: 0.5, metal: 0.6 });
  for (const s of [1, -1]) {
    const p0 = a.clone().addScaledVector(side, s), p1 = c.clone().addScaledVector(side, s);
    g.add(cable(sagPoints(p0, p1, span * 0.02), 0.035, m, 60));
  }
  return g;
}

/**
 * Yellow shade sails around nib-003, as seen in the photos: tall pointed triangles on poles, most of them on the
 * west and south-west side, two on the east side tied to the rim. Positions estimated from the photo.
 */
export function buildTower1Sails(ctx: BuildCtx): THREE.Object3D {
  const g = new THREE.Group();
  const b = ctx.byId.get("nib-003");
  if (!b) return g;
  const fr = buildingFrame(b);
  const root = frontGroup(fr.front);
  g.add(root);
  const zc = -fr.depth / 2;
  const sail = mat(SAIL, { rough: 0.85, side: THREE.DoubleSide });
  const pole = mat("#cfcfcf", { metal: 0.3, rough: 0.5 });
  const rope = mat("#3a3a3a");
  // [x, z of the pole foot (local metres: -X = SSW side, +Z = official front), top height, which way the sail opens]
  const list: [number, number, number, number][] = [
    [-6.2, 5.0, 7.6, 1], [-7.4, 2.2, 7.0, 1], [-7.8, -0.8, 7.4, -1], [-6.8, -3.6, 6.6, 1], [-4.2, 6.6, 6.8, -1],
    [-9.2, 3.6, 5.8, -1], [6.4, 5.2, 7.2, 1], [7.2, 2.0, 6.6, -1],
  ];
  for (const [x, z, h, s] of list) {
    const px = x, pz = zc + z;
    const p = cyl(0.07, h, pole, 6);
    p.position.set(px, 0, pz);
    root.add(p);
    // a tall "boat sail": luff along the pole, foot tied to a stake ~2.4 m away
    const ox = Math.sign(x) * 0.8 + s * 1.2, oz = 1.9 * s;
    root.add(triangle([px, h, pz], [px, 0.9, pz], [px + ox, 0.5, pz + oz], sail));
    if (x > 0) {
      // the east-side sails also hang from a rope tied to the basket rim
      const rim = new THREE.Vector3(4.7, 9.2, zc + Math.max(-3.5, Math.min(3.5, z)));
      const tip = new THREE.Vector3(px, h, pz);
      const d = rim.clone().sub(tip);
      const r = new THREE.Mesh(new THREE.CylinderGeometry(0.02, 0.02, d.length(), 4), rope);
      r.position.copy(tip).lerp(rim, 0.5);
      r.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
      r.userData.noShadow = true;
      root.add(r);
    }
  }
  return g;
}

/** Official point helper for other extras of this file. */
export const at = (e: number, n: number, h = 0) => P(e, n, h);
void lidlLogoTexture;

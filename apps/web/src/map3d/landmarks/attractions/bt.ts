// BT: the "BT UNIVERSE" stand (nib-148), the red-ringed lattice sphere, the crane with the hanging "dinner in the
// sky" platform, and the red Coca-Cola coach seen in `Imagine cu vedere la tiroliana lidl.webp`.
import * as THREE from "three";
import { bearingGroup, buildingFrame, frontGroup } from "../../frame.ts";
import { box, canvasTexture, corrugated, glow, mat, sign, tiled, truss } from "../../kit.ts";
import type { Building, BuildCtx } from "../../types.ts";

const BT_RED = "#c8102e", NAVY = "#1d2350";

function btShield(ctx: BuildCtx, w: number, h: number): THREE.Mesh {
  return ctx.logos.brandPlane("BT", w, h) ?? ctx.logos.plane("nib-148", w, h) ?? sign("BT", w, h, { bg: NAVY, fg: "#ffffff" });
}

/** Wall graphic of the stand's containers: pink / violet wave on white (the "ESCAPE THE…" container). */
function graphicTex(key: string, words: string) {
  return canvasTexture(`attr|bt-graphic|${key}`, 512, 160, (g, w, h) => {
    g.fillStyle = "#e9ebee";
    g.fillRect(0, 0, w, h);
    const gr = g.createLinearGradient(0, 0, w, 0);
    gr.addColorStop(0, "#5a6cff"); gr.addColorStop(0.5, "#e0459a"); gr.addColorStop(1, "#ff8a5c");
    g.fillStyle = gr;
    g.beginPath();
    g.moveTo(0, h * 0.75);
    for (let x = 0; x <= w; x += 8) g.lineTo(x, h * (0.45 + 0.25 * Math.sin(x / 70)));
    g.lineTo(w, 0); g.lineTo(0, 0); g.closePath(); g.fill();
    g.fillStyle = "#1a1a22";
    g.font = "800 30px Arial, Helvetica, sans-serif";
    g.textAlign = "center";
    g.fillText(words, w / 2, h * 0.88);
  });
}

/**
 * nib-148: two levels of light corrugated containers with colourful graphics, "BT UNIVERSE" letters on the roof
 * edge and a white lookout tower with the BT shield and a wide flat canopy (~14.5 m; official 3.6 m).
 */
export function buildBtStand(b: Building, ctx: BuildCtx): THREE.Object3D {
  const fr = buildingFrame(b);
  const root = frontGroup(fr.front);
  const W = fr.width, D = fr.depth;
  const cont = (len: number, alongX: boolean, key: number) => {
    const t = tiled(corrugated("#d3d7dc"), len / 1.2, 1);
    return box(alongX ? len : 2.44, 2.9, alongX ? 2.44 : len, mat("#ffffff", { map: t, rough: 0.7 }));
  };
  // ground level: a row along the front and a row along the +X side
  const front = cont(W - 0.4, true, 1);
  front.position.set(0, 0, -1.4);
  root.add(front);
  const sideX = W / 2 - 1.42;
  const side = cont(D - 3.2, false, 2);
  side.position.set(sideX, 0, -2.6 - (D - 3.2) / 2);
  root.add(side);
  const back = cont(8.5, true, 3);
  back.position.set(W / 2 - 4.45, 0, -D + 1.4);
  root.add(back);
  // upper level on the front row and the +X side
  const up1 = cont(W - 4, true, 4);
  up1.position.set(1.6, 2.9, -1.4);
  root.add(up1);
  const up2 = cont(D - 3.2, false, 5);
  up2.position.set(sideX, 2.9, -2.6 - (D - 3.2) / 2);
  root.add(up2);
  // graphics on the ground-level fronts and the +X side
  const gFront = new THREE.Mesh(new THREE.PlaneGeometry(9, 2.2), mat("#ffffff", { map: graphicTex("front", "ESCAPE THE ORDINARY"), rough: 0.7 }));
  gFront.position.set(-3.5, 1.5, -0.17);
  root.add(gFront);
  const gSide = new THREE.Mesh(new THREE.PlaneGeometry(8, 2.2), mat("#ffffff", { map: graphicTex("side", "WHOLE LOTTA UNIVERSE"), rough: 0.7 }));
  gSide.position.set(W / 2 - 0.19, 1.5, -6.5);
  gSide.rotation.y = Math.PI / 2;
  root.add(gSide);
  // roof terrace railing
  const rail = mat("#eef0f2", { rough: 0.5 });
  const rr = box(W - 4, 1.0, 0.06, mat("#ffffff", { opacity: 0.35, rough: 0.2 }));
  rr.position.set(1.6, 5.8, -0.2);
  root.add(rr);
  const rt = box(W - 4, 0.08, 0.1, rail);
  rt.position.set(1.6, 6.8, -0.2);
  root.add(rt);
  // "BT UNIVERSE" letters on the roof edge, on the front and on the +X side
  const letters = (len: number) => sign("BT UNIVERSE", len, len / 7.5, { bg: null, fg: "#f4f4f6", lit: true });
  const l1 = letters(8.5);
  l1.position.set(-3.6, 6.95, -0.15);
  root.add(l1);
  const l2 = letters(7.5);
  l2.position.set(W / 2 - 0.15, 6.85, -5.5);
  l2.rotation.y = Math.PI / 2;
  root.add(l2);
  // lookout tower at the back of the +X side
  const tx = W / 2 - 3.2, tz = -D + 3.4;
  const white = mat("#f1f2f4", { rough: 0.6 });
  const shaft = box(2.8, 4.7, 2.8, white);
  shaft.position.set(tx, 5.8, tz);
  root.add(shaft);
  const shield = btShield(ctx, 1.6, 1.9);
  shield.position.set(tx + 1.42, 8.3, tz);
  shield.rotation.y = Math.PI / 2;
  root.add(shield);
  const shield2 = btShield(ctx, 1.6, 1.9);
  shield2.position.set(tx, 8.3, tz + 1.42);
  root.add(shield2);
  const deck = box(4.4, 0.25, 4.4, white);
  deck.position.set(tx, 10.5, tz);
  root.add(deck);
  for (const [x, z] of [[-2, -2], [2, -2], [2, 2], [-2, 2]]) {
    const p = box(0.18, 2.9, 0.18, white);
    p.position.set(tx + x, 10.75, tz + z);
    root.add(p);
  }
  const cone = new THREE.Mesh(new THREE.ConeGeometry(1.3, 2.6, 4), mat("#9aa0a8", { rough: 0.6 }));
  cone.position.set(tx, 12.05, tz);
  cone.rotation.y = Math.PI / 4;
  root.add(cone);
  const glass = box(4.2, 1.0, 4.2, mat("#cfe3ef", { opacity: 0.35, rough: 0.2 }));
  glass.position.set(tx, 10.75, tz);
  root.add(glass);
  const canopy = new THREE.Mesh(new THREE.CylinderGeometry(3.2, 3.4, 0.55, 8), mat("#c9ccd1", { rough: 0.5 }));
  canopy.position.set(tx, 13.9, tz);
  root.add(canopy);
  for (let i = 0; i < 16; i++) {
    const a = (i / 16) * Math.PI * 2;
    const lamp = box(0.16, 0.12, 0.05, glow("#fff3cf", 1.5));
    lamp.position.set(tx + Math.cos(a) * 3.33, 13.8, tz + Math.sin(a) * 3.33);
    lamp.rotation.y = -a + Math.PI / 2;
    root.add(lamp);
  }
  // stairs to the roof (a dark flight against the -X end of the front row)
  for (let i = 0; i < 10; i++) {
    const s = box(1.1, 0.08, 0.32, mat("#2d3036"));
    s.position.set(-W / 2 + 1.0, 0.29 * i + 0.25, -3.0 - 0.3 * i);
    root.add(s);
  }
  // the official BT signs on the footprint edge (festival frame, so they go beside the front group)
  const out = new THREE.Group();
  out.add(root);
  for (const s of ctx.logos.placedSigns("nib-148")) out.add(s);
  return out;
}
export const BT_STAND_HEIGHT = 14.2;

/**
 * Lattice sphere with BT (official point from the official map's code, −196.4, 84.7): a geodesic sphere of white
 * bars on a scaffold base with a red walkway ring and a dark BT banner. Size from the photos: Ø ≈ 11.5 m, centre
 * ≈ 11.5 m, top ≈ 17.3 m (the official 3D map draws it Ø 10 m with its top at 11.8 m). The banner faces south-east.
 */
export function buildBtSphere(ctx: BuildCtx): THREE.Object3D {
  const g = bearingGroup(-196.4, 84.7, 137);
  const R = 5.75, yc = 11.5;
  const white = mat("#e8e9ec", { rough: 0.45, metal: 0.3 });
  // geodesic bars: the edges of a subdivided icosahedron
  const ico = new THREE.IcosahedronGeometry(R, 3);
  const pos = ico.getAttribute("position");
  const seen = new Set<string>();
  const parts: THREE.BufferGeometry[] = [];
  const key = (v: THREE.Vector3) => `${v.x.toFixed(2)},${v.y.toFixed(2)},${v.z.toFixed(2)}`;
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < pos.count; i += 3) {
    const v = [0, 1, 2].map((k) => new THREE.Vector3().fromBufferAttribute(pos, i + k));
    for (let e = 0; e < 3; e++) {
      const a = v[e], c = v[(e + 1) % 3];
      const k1 = key(a), k2 = key(c), k = k1 < k2 ? k1 + "|" + k2 : k2 + "|" + k1;
      if (seen.has(k)) continue;
      seen.add(k);
      const d = c.clone().sub(a), len = d.length();
      const bar = new THREE.CylinderGeometry(0.045, 0.045, len, 4, 1, true);
      bar.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(up, d.normalize()));
      bar.translate((a.x + c.x) / 2, (a.y + c.y) / 2 + yc, (a.z + c.z) / 2);
      parts.push(bar);
    }
  }
  ico.dispose();
  const lattice = new THREE.Group();
  for (const p of parts) lattice.add(new THREE.Mesh(p, white));
  g.add(lattice);
  // walkway ring (red) where the lower third of the sphere meets the scaffold
  const yr = yc - 3.2, rin = Math.sqrt(R * R - 3.2 * 3.2);
  const ringGeo = new THREE.RingGeometry(rin - 0.2, rin + 1.5, 40);
  ringGeo.rotateX(-Math.PI / 2);
  const ring = new THREE.Mesh(ringGeo, mat(BT_RED, { rough: 0.6, side: THREE.DoubleSide }));
  ring.position.y = yr;
  g.add(ring);
  const band = new THREE.Mesh(new THREE.CylinderGeometry(rin + 1.5, rin + 1.5, 1.1, 40, 1, true), mat(BT_RED, { rough: 0.6, side: THREE.DoubleSide }));
  band.position.y = yr + 0.55;
  g.add(band);
  const band2 = new THREE.Mesh(new THREE.CylinderGeometry(rin + 1.0, rin + 1.0, 0.7, 40, 1, true), mat(BT_RED, { rough: 0.6, side: THREE.DoubleSide }));
  band2.position.y = yr - 2.4;
  g.add(band2);
  // scaffold base: truss legs and bracing up to the walkway
  const tm = mat("#b9bcc2", { rough: 0.5, metal: 0.4 });
  const s = 3.6;
  for (const [x, z] of [[-s, -s], [s, -s], [s, s], [-s, s]]) g.add(truss(new THREE.Vector3(x, 0, z), new THREE.Vector3(x, yr, z), 0.4, tm));
  for (const y of [2.5, 5.2, yr - 0.2]) {
    for (const [a, c] of [[[-s, -s], [s, -s]], [[s, -s], [s, s]], [[s, s], [-s, s]], [[-s, s], [-s, -s]]] as [number, number][][]) {
      g.add(truss(new THREE.Vector3(a[0], y, a[1]), new THREE.Vector3(c[0], y, c[1]), 0.3, tm));
    }
  }
  // dark banner with the BT shield on the front of the scaffold
  const banner = box(4.2, 3.6, 0.12, mat(NAVY, { rough: 0.7 }));
  banner.position.set(0, yr - 3.9, s + 0.3);
  g.add(banner);
  const logo = btShield(ctx, 2.4, 2.8);
  logo.position.set(0, yr - 2.1, s + 0.37);
  g.add(logo);
  return g;
}
export const BT_SPHERE_HEIGHT = 17.25;

/**
 * Mobile crane with the hanging "dinner in the sky" platform, estimated from the photo: base on the bearing 319.6°
 * from the photo's camera (−41, −81.5) at about 210 m, i.e. ≈ (−177, 79), just west of the BT stand. Boom tip
 * ≈ 45 m, platform ≈ 33 m. The boom leans to the north-east as in the photo.
 */
export function buildCrane(_ctx: BuildCtx): THREE.Object3D {
  const g = bearingGroup(-177, 79, 50); // +Z = the direction the boom leans
  const dark = mat("#3b3e44", { rough: 0.6, metal: 0.3 }), yellow = mat("#e0b21c", { rough: 0.6 });
  // carrier with outriggers
  const carrier = box(2.8, 1.6, 13, dark);
  carrier.position.set(0, 0.9, -2);
  g.add(carrier);
  const cab = box(2.6, 1.6, 2.2, yellow);
  cab.position.set(0, 1.9, 3.3);
  g.add(cab);
  for (const z of [-6.5, 2.5]) for (const x of [-1, 1]) {
    const o = box(3.2, 0.25, 0.4, dark);
    o.position.set(x * 2.6, 0.6, z);
    g.add(o);
    const f = box(0.8, 0.6, 0.8, dark);
    f.position.set(x * 4.0, 0, z);
    g.add(f);
  }
  const turret = box(2.6, 1.4, 3.6, yellow);
  turret.position.set(0, 2.5, -3.5);
  g.add(turret);
  // telescopic boom: three sections, tip at ~45 m, leaning towards +Z
  const base = new THREE.Vector3(0, 3.6, -3.5), tip = new THREE.Vector3(0, 45, 4.2);
  const dir = tip.clone().sub(base);
  const secs = [[0, 0.4, 0.75], [0.38, 0.72, 0.6], [0.7, 1, 0.45]];
  for (const [a, c, r] of secs) {
    const p0 = base.clone().addScaledVector(dir, a), p1 = base.clone().addScaledVector(dir, c);
    const d = p1.clone().sub(p0);
    const m = new THREE.Mesh(new THREE.BoxGeometry(r * 1.4, d.length(), r * 1.6), mat("#d6d7d9", { rough: 0.5 }));
    m.position.copy(p0).lerp(p1, 0.5);
    m.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    g.add(m);
  }
  const head = box(0.9, 1.0, 1.4, dark);
  head.position.copy(tip);
  g.add(head);
  // hook cable and the platform (~8 x 4 m) at ~33 m
  const py = 33;
  const hook = new THREE.Vector3(tip.x, py + 6.5, tip.z);
  const cab1 = new THREE.Mesh(new THREE.CylinderGeometry(0.03, 0.03, tip.y - hook.y, 4), dark);
  cab1.position.set(tip.x, (tip.y + hook.y) / 2, tip.z);
  g.add(cab1);
  for (const [x, z] of [[-3.8, -1.8], [3.8, -1.8], [3.8, 1.8], [-3.8, 1.8]]) {
    const a = new THREE.Vector3(tip.x + x, py + 0.6, tip.z + z);
    const d = hook.clone().sub(a);
    const c = new THREE.Mesh(new THREE.CylinderGeometry(0.025, 0.025, d.length(), 4), dark);
    c.position.copy(a).lerp(hook, 0.5);
    c.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    g.add(c);
  }
  const plat = new THREE.Group();
  plat.position.set(tip.x, py, tip.z);
  plat.add(box(8, 0.3, 4, dark));
  const table = box(6, 0.9, 1.6, mat("#f2f2f2"));
  table.position.y = 0.3;
  plat.add(table);
  for (let i = 0; i < 9; i++) for (const s of [-1, 1]) {
    const seat = box(0.5, 1.1, 0.5, mat("#c8102e"));
    seat.position.set(-2.8 + i * 0.7, 0.3, s * 1.25);
    plat.add(seat);
  }
  const roof = box(8.2, 0.12, 4.2, mat("#1a1a1a"));
  roof.position.y = 2.6;
  plat.add(roof);
  for (const [x, z] of [[-3.9, -1.9], [3.9, -1.9], [3.9, 1.9], [-3.9, 1.9]]) {
    const p = box(0.12, 2.3, 0.12, dark);
    p.position.set(x, 0.3, z);
    plat.add(p);
  }
  g.add(plat);
  return g;
}
export const CRANE_HEIGHT = 45;

/** Red coach with Coca-Cola graphics (~13 x 2.55 x 3.7 m), origin at its centre on the ground, front towards +Z. */
function coachTex(side: boolean) {
  return canvasTexture(`attr|coach|${side}`, 512, 160, (g, w, h) => {
    g.fillStyle = "#d8101c";
    g.fillRect(0, 0, w, h);
    if (side) {
      // the white "ribbon" swoosh and big red bubbles of the livery
      g.strokeStyle = "#ffffff";
      g.lineWidth = 7;
      g.beginPath();
      g.moveTo(0, h * 0.72);
      g.bezierCurveTo(w * 0.3, h * 0.5, w * 0.6, h * 0.95, w, h * 0.6);
      g.stroke();
      g.fillStyle = "rgba(255,255,255,0.18)";
      for (const [x, r] of [[0.25, 0.32], [0.55, 0.42], [0.8, 0.28]]) { g.beginPath(); g.arc(w * x, h * 0.4, h * r, 0, Math.PI * 2); g.fill(); }
      // dark window band
      g.fillStyle = "#2a1c22";
      g.fillRect(0, h * 0.12, w, h * 0.3);
      g.fillStyle = "#ffffff";
      g.font = "italic 700 30px Georgia, serif";
      g.fillText("Coca-Cola", w * 0.38, h * 0.86);
    } else {
      g.fillStyle = "#2a1c22";
      g.fillRect(w * 0.06, h * 0.08, w * 0.88, h * 0.5);
    }
  });
}
/**
 * nib-149 BAR 07: the red Coca-Cola coach seen next to the BT stand in `Imagine cu vedere la tiroliana lidl.webp` is
 * the bar. It stands at the centre of the official footprint, its long axis along the footprint's shorter edge
 * (compass 22° / 202°, nose to the south-south-west as in the photo).
 */
export function buildBusBar(b: Building, _ctx: BuildCtx): THREE.Object3D {
  const g = bearingGroup(b.cutie.cx, b.cutie.cy, 360 - (b.cutie.unghi_deg + b.rotire_deg));
  const sideM = mat("#ffffff", { map: coachTex(true), rough: 0.45 });
  const endM = mat("#ffffff", { map: coachTex(false), rough: 0.45 });
  const red = mat("#d8101c", { rough: 0.45 });
  const L = 13, W = 2.55, H = 3.7;
  const body = new THREE.Group();
  const shell = box(W, H - 0.45, L, red);
  shell.position.y = 0.45;
  body.add(shell);
  for (const s of [1, -1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(L - 0.4, H - 0.6), sideM);
    p.position.set(s * (W / 2 + 0.01), 0.45 + (H - 0.6) / 2 + 0.05, 0);
    p.rotation.y = s * Math.PI / 2;
    body.add(p);
  }
  for (const s of [1, -1]) {
    const p = new THREE.Mesh(new THREE.PlaneGeometry(W - 0.1, H - 0.7), endM);
    p.position.set(0, 0.45 + (H - 0.7) / 2 + 0.1, s * (L / 2 + 0.01));
    if (s < 0) p.rotation.y = Math.PI;
    body.add(p);
  }
  for (const z of [-4.6, -3.2, 4.3]) for (const s of [1, -1]) {
    const w = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 0.3, 14), mat("#151515"));
    w.rotation.z = Math.PI / 2;
    w.position.set(s * (W / 2 - 0.1), 0.5, z);
    body.add(w);
  }
  g.add(body);
  // the "Coca-Cola ON TOUR" stand-up sign beside the door
  const sgn = sign("Coca-Cola ON TOUR", 1.1, 1.4, { bg: "#ffffff", fg: "#d8101c" });
  sgn.position.set(W / 2 + 1.2, 0.8, L / 2 - 2.0);
  sgn.rotation.y = Math.PI / 2;
  g.add(sgn);
  return g;
}
export const BUS_BAR_HEIGHT = 3.7;

// The amusement park north-east of Poarta Acces 1. Which ride stands on which official footprint follows the photos
// and their camera poses (data/map3d/photo-poses.json), not the official names (probably another edition):
//  - nib-318 ("Pendul"): the tall chain-swing lattice tower ("Imagine roata", "Imagine intrare nibiru astronaut").
//  - nib-320 ("Enterprise", round 18 m): the "XXL" giant pendulum (the A-frame with the red arm in "Imagine roata";
//    "Imagine carusel cu vedere la iesirea nibiru" is taken from its gondola, looking west at the gate).
//  - nib-158 ("Alibaba"): souvenir shop as the official text says (no photo). The "1001 NACHTS" flying carpet of
//    "rides-night-crowd" (buildFlyingCarpet, written for a 15.6 m footprint) is NOT registered: "Imagine roata" shows no
//    16 m tower on any footprint here, so that photo is probably from another edition.
//  - nib-319 ("Fly Tower", round): nothing tall shows there in "Imagine roata", so a small chain-swing carousel at the
//    official 9.6 m (approximate).
//  - nib-157 bumper-car hall (painted fascia in "Imagine carusel ..."), nib-160 Rebound Island (inflatable),
//    nib-204 ... nib-210 game stalls (pointed burgundy roofs, "HOOK A DUCK").
import * as THREE from "three";
import { bearingGroup, DEG } from "../../frame.ts";
import { box, canvasTexture, cyl, glow, hashId, mat, mergeStatic, rand, sign, truss } from "../../kit.ts";
import type { BuildCtx, Building } from "../../types.ts";
import { barGeo, boxAt, centred, drawText, merged, put, shapeGeo, tubeGeo } from "./util.ts";

const v3 = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);

/** Fence of coloured panels round a ride platform (like the official screenshots and the green railings on the photo). */
function platformFence(r: number, n: number, colours: string[], gap = -1): THREE.Group {
  const g = new THREE.Group();
  for (let i = 0; i < n; i++) {
    if (i === gap) continue;
    const a = ((i + 0.5) / n) * Math.PI * 2, len = 2 * r * Math.sin(Math.PI / n) - 0.1;
    const p = box(len, 1.0, 0.06, mat(colours[i % colours.length], { rough: 0.6 }));
    put(g, p, r * Math.cos(a), 0, r * Math.sin(a), 0, Math.PI / 2 - a, 0);
  }
  return g;
}

/** Small pay booth with a lit name board. */
function cashBooth(label: string, color: string): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.6, 2.4, 1.4, mat(color, { rough: 0.6 })));
  put(g, box(1.1, 0.9, 0.05, mat("#9fc6dd", { rough: 0.2, metal: 0.3 })), 0, 1.1, 0.71);
  put(g, box(1.8, 0.12, 1.6, mat("#2a2d35")), 0, 2.4, 0);
  put(g, sign(label, 1.6, 0.42, { bg: "#ff8a1e", fg: "#ffffff", lit: true }), 0, 2.78, 0.2);
  return g;
}

// ---------- chain-swing rides: nib-318 (tall lattice tower) and nib-319 (small "Fly Tower") ----------

interface SwingOpts { baseR: number; crown: number; top: number; arms: number; chain: number; rArm: number; lattice: boolean; booth: [number, number] }

function swingRide(b: Building, o: SwingOpts, seed: string): THREE.Object3D {
  const { g } = centred(b);
  const white = mat("#eceef1", { rough: 0.4, metal: 0.35 });
  // octagonal base with steps, fence and the pay booth
  const base = new THREE.Mesh(new THREE.CylinderGeometry(o.baseR, o.baseR + 0.1, 0.8, 8), mat("#b9bec6", { rough: 0.6, metal: 0.3 }));
  base.rotation.y = Math.PI / 8; base.position.y = 0.4; g.add(base);
  put(g, platformFence(o.baseR - 0.1, 8, ["#3f9dff", "#e5409a", "#f6c945", "#4fbf5a"], 2), 0, 0.8, 0);
  for (let i = 0; i < 3; i++) put(g, box(2.0, 0.27 * (i + 1), 0.35, mat("#9aa0a6")), 0, 0, o.baseR + 0.2 + (2 - i) * 0.35);
  put(g, cashBooth("CASA", "#e9e3f0"), o.booth[0], 0, o.booth[1], 0, -0.6, 0);
  if (o.lattice) {
    // white lattice mast with a purple-lit core, lattice spire above the crown
    g.add(truss(v3(0, 0.8, 0), v3(0, o.crown + 0.6, 0), 1.5, white));
    g.add(truss(v3(0, o.crown + 0.6, 0), v3(0, o.top - 1.2, 0), 0.7, white));
    put(g, new THREE.Mesh(new THREE.ConeGeometry(0.4, 1.2, 4), white), 0, o.top - 0.6, 0);
    put(g, cyl(0.4, o.crown - 8, glow("#c04cff", 1.8), 8), 0, 7, 0);
    put(g, cyl(0.3, 1.2, white, 8, 0.3), 0, 0.8, 0);
  } else {
    put(g, cyl(0.6, o.top - 0.8, white, 14, 0.4), 0, 0.8, 0);
    put(g, cyl(0.64, o.crown - 3, glow("#c04cff", 1.4), 8, 0.5), 0, 2.5, 0);
    put(g, new THREE.Mesh(new THREE.SphereGeometry(0.5, 12, 8), glow("#fff3c8", 1.6)), 0, o.top, 0);
  }
  // turning crown: teal-lit arms, chains, swing seats thrown outwards
  const rot = new THREE.Group();
  const arms: THREE.BufferGeometry[] = [], chains: THREE.BufferGeometry[] = [], seats: THREE.BufferGeometry[] = [], seats2: THREE.BufferGeometry[] = [];
  arms.push(new THREE.CylinderGeometry(0.9, o.rArm * 0.55, 1.0, 12, 1, true));
  const tilt = 40 * DEG;
  for (let i = 0; i < o.arms; i++) {
    const a = (i / o.arms) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    arms.push(barGeo(v3(0.8 * c, -0.3, 0.8 * s), v3(o.rArm * c, 0.6, o.rArm * s), 0.16, 0.16));
    const top = v3(o.rArm * c, 0.55, o.rArm * s);
    const seat = v3((o.rArm + o.chain * Math.sin(tilt)) * c, 0.55 - o.chain * Math.cos(tilt), (o.rArm + o.chain * Math.sin(tilt)) * s);
    for (const k of [-0.3, 0.3]) chains.push(tubeGeo(top.clone().add(v3(-s * k, 0, c * k)), seat.clone().add(v3(-s * k, 0.6, c * k)), 0.02, 3));
    (i % 2 ? seats : seats2).push(boxAt(0.75, 0.6, 0.7, seat.x, seat.y + 0.2, seat.z, 0, -a, tilt));
  }
  rot.add(merged(arms, glow("#3fe0c8", 1.2)));
  rot.add(merged(chains, mat("#8a8f96", { metal: 0.7, rough: 0.4 })));
  rot.add(merged(seats, glow("#4fd65a", 0.9)));
  rot.add(merged(seats2, glow("#ff8a2a", 0.9)));
  const turning = mergeStatic(rot);
  turning.position.y = o.crown;
  const ph = hashId(seed) % 7;
  turning.userData.tick = (t: number) => { turning.rotation.y = ((t + ph) / SW_PERIOD) * Math.PI * 2; };
  g.add(turning);
  return g;
}

const SW_PERIOD = 9;

/** nib-318: the tall chain-swing tower of the photos: crown at 23 m, lattice spire to 31 m. */
export const buildSwingTower = (b: Building, _ctx: BuildCtx) =>
  swingRide(b, { baseR: 4.5, crown: 23, top: 31, arms: 12, chain: 5.2, rArm: 3.6, lattice: true, booth: [3.6, 3.9] }, b.id);

/** nib-319: a small chain-swing carousel at the official height (9.6 m), no photo. */
export const buildSmallSwing = (b: Building, _ctx: BuildCtx) =>
  swingRide(b, { baseR: 4.6, crown: 7.6, top: 9.6, arms: 10, chain: 2.6, rArm: 2.4, lattice: false, booth: [4.4, 4.4] }, b.id);

// ---------- nib-320: the XXL giant pendulum ----------

const XXL_APEX = 14.8, XXL_ARM = 11.6, XXL_PERIOD = 11;

export function buildPendulum(b: Building, _ctx: BuildCtx): THREE.Object3D {
  const g = bearingGroup(b.cutie.cx, b.cutie.cy, 351); // the frame spreads east-west, as seen from the south in "Imagine roata"
  const white = mat("#eef0f2", { rough: 0.4, metal: 0.35 });
  const legs: THREE.BufferGeometry[] = [], leds: THREE.BufferGeometry[] = [];
  for (const z of [-1, 1]) for (const x of [-1, 1]) {
    const foot = v3(x * 7.4, 0.4, z * 2.7), top = v3(0, XXL_APEX, z * 1.25);
    legs.push(barGeo(foot, top, 0.55, 0.55));
    // ladder on the legs and the green LED strip along their outer edge
    const dir = top.clone().sub(foot).normalize(), side = v3(x * 0.33, 0.12, 0);
    leds.push(barGeo(foot.clone().add(side).addScaledVector(dir, 0.5), top.clone().add(side).addScaledVector(dir, -0.6), 0.1, 0.1));
  }
  for (const z of [-1, 1]) legs.push(boxAt(10.9, 0.35, 0.35, 0, 4.2, z * 2.25));
  legs.push(tubeGeo(v3(0, XXL_APEX, -1.4), v3(0, XXL_APEX, 1.4), 0.35, 10));
  g.add(merged(legs, white));
  g.add(merged(leds, glow("#3dff6a", 1.8)));
  for (const z of [-1, 1]) for (const x of [-1, 1]) put(g, box(0.9, 0.4, 0.9, mat("#6a6e76")), x * 7.4, 0, z * 2.7);
  // red machinery box and the lit "XXL" board on top
  put(g, box(1.8, 1.4, 1.4, mat("#c0281e", { rough: 0.5 })), 0, XXL_APEX + 0.2, 0);
  const xxl = canvasTexture("xxl-sign", 256, 128, (c, w, h) => {
    c.fillStyle = "#3a1206"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#ffb15a";
    for (let x = 6; x < w; x += 12) { c.fillRect(x, 4, 5, 5); c.fillRect(x, h - 9, 5, 5); }
    drawText(c, "XXL", w / 2, h / 2 + 4, 92, "#ffd2a0", { weight: 900, glow: "#ff7a1a", blur: 14 });
  });
  const board = new THREE.Mesh(new THREE.BoxGeometry(3.2, 1.7, 0.25), [mat("#5a1a08"), mat("#5a1a08"), mat("#5a1a08"), mat("#5a1a08"), glow("#ffffff", 1.6, { map: xxl }), glow("#ffffff", 1.6, { map: xxl })]);
  board.position.set(0, XXL_APEX + 2.3, 0); board.rotation.z = 0.12; g.add(board);
  // boarding platform, fence, steps, operator cabin
  put(g, cyl(4.4, 0.6, mat("#8d929b", { rough: 0.6, metal: 0.3 }), 24), 0, 0, 0);
  put(g, platformFence(4.6, 14, ["#2fae4a", "#2fae4a", "#f6c945"], 3), 0, 0.6, 0);
  for (let i = 0; i < 3; i++) put(g, box(2.2, 0.2 * (i + 1), 0.35, mat("#9aa0a6")), 0, 0, 4.6 + (2 - i) * 0.35);
  put(g, cashBooth("XXL", "#3a3d46"), -5.2, 0, 3.6, 0, 0.5, 0);

  // pendulum: arm with orange LEDs and the gondola (ring of outward-facing red seats); swings and spins
  const swing = new THREE.Group();
  const armG: THREE.BufferGeometry[] = [], armLed: THREE.BufferGeometry[] = [];
  for (const z of [-0.45, 0.45]) armG.push(barGeo(v3(0, 0, z), v3(0, -XXL_ARM + 1.2, z * 0.4), 0.4, 0.3));
  for (const z of [-0.65, 0.65]) armLed.push(barGeo(v3(0, -0.6, z), v3(0, -XXL_ARM + 1.6, z * 0.5), 0.12, 0.08));
  swing.add(merged(armG, mat("#c0281e", { rough: 0.45, metal: 0.3 })));
  swing.add(merged(armLed, glow("#ff7a2a", 2)));
  const gondola = new THREE.Group();
  const gRed: THREE.BufferGeometry[] = [], gSilver: THREE.BufferGeometry[] = [], gWhite: THREE.BufferGeometry[] = [];
  gRed.push(new THREE.CylinderGeometry(0.9, 0.9, 1.6, 14));
  const disc = new THREE.CylinderGeometry(2.3, 2.3, 0.18, 24); disc.translate(0, -0.7, 0); gSilver.push(disc);
  const nS = 16;
  for (let i = 0; i < nS; i++) {
    const a = (i / nS) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a);
    gRed.push(boxAt(0.6, 0.9, 0.5, 2.0 * c, -0.15, 2.0 * s, 0, -a + Math.PI / 2, 0));
    gSilver.push(boxAt(0.5, 0.12, 0.4, 2.25 * c, 0.45, 2.25 * s, 0, -a + Math.PI / 2, 0));
    if (i % 4 === 0) gWhite.push(barGeo(v3(0, 0.6, 0), v3(2.4 * c, 0.6, 2.4 * s), 0.18, 0.14));
  }
  gondola.add(merged(gRed, mat("#c8231c", { rough: 0.45 })));
  gondola.add(merged(gSilver, mat("#c9ced6", { rough: 0.3, metal: 0.8 })));
  gondola.add(merged(gWhite, mat("#f2f2f2", { rough: 0.4 })));
  gondola.add(put(new THREE.Group(), new THREE.Mesh(new THREE.SphereGeometry(0.75, 12, 8), glow("#ff3a2a", 1.4)), 0, 1.0, 0));
  const gon = mergeStatic(gondola);
  gon.userData.keep = true;
  gon.position.y = -XXL_ARM;
  swing.add(gon);
  const sw = mergeStatic(swing);
  sw.position.y = XXL_APEX;
  sw.userData.tick = (t: number) => {
    sw.rotation.z = 1.15 * Math.sin((t / XXL_PERIOD) * Math.PI * 2);
    gon.rotation.y = t * 0.8;
  };
  sw.rotation.z = 0.9;
  g.add(sw);
  return g;
}

// ---------- the "1001 NACHTS" flying carpet (not registered, see the header) ----------

const nachtsWallTex = () => canvasTexture("nachts-wall", 1024, 384, (c, w, h) => {
  const grd = c.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, "#0e2f7a"); grd.addColorStop(0.6, "#1f6bc4"); grd.addColorStop(1, "#5ec2e8");
  c.fillStyle = grd; c.fillRect(0, 0, w, h);
  const r = rand(1001);
  c.fillStyle = "#fff6c0";
  for (let i = 0; i < 90; i++) c.fillRect(r() * w, r() * h * 0.6, 2.5, 2.5);
  // palace silhouettes, onion domes, a crescent, a genie lamp
  c.fillStyle = "#f0a83c";
  for (const [x, s] of [[150, 1], [420, 1.3], [700, 0.9], [900, 1.1]] as const) {
    c.fillRect(x - 40 * s, h - 150 * s, 80 * s, 150 * s);
    c.beginPath(); c.ellipse(x, h - 150 * s, 46 * s, 50 * s, 0, Math.PI, 0); c.fill();
    c.beginPath(); c.moveTo(x - 10 * s, h - 196 * s); c.lineTo(x, h - 240 * s); c.lineTo(x + 10 * s, h - 196 * s); c.fill();
  }
  c.fillStyle = "#fff0a0"; c.beginPath(); c.arc(820, 80, 40, 0, Math.PI * 2); c.fill();
  c.fillStyle = "#0e2f7a"; c.beginPath(); c.arc(838, 70, 36, 0, Math.PI * 2); c.fill();
  c.fillStyle = "#3fd0a0"; c.beginPath(); c.ellipse(560, 210, 90, 40, 0, 0, Math.PI * 2); c.fill();
  c.fillStyle = "#e85fb0"; c.beginPath(); c.ellipse(300, 230, 70, 30, 0.3, 0, Math.PI * 2); c.fill();
  // bulbs along the wavy top edge
  c.fillStyle = "#ffe9b0";
  for (let x = 6; x < w; x += 16) c.fillRect(x, 6 + 8 * Math.sin(x / 40), 6, 6);
});
const nachtsSignTex = () => canvasTexture("nachts-sign", 512, 256, (c, w, h) => {
  c.fillStyle = "#081030"; c.fillRect(0, 0, w, h);
  drawText(c, "★1001☾", w / 2, h * 0.3, 92, "#7ff0ff", { weight: 900, glow: "#3fd0ff", blur: 14 });
  drawText(c, "NACHTS", w / 2, h * 0.72, 104, "#9fe4ff", { weight: 900, glow: "#3f8dff", blur: 14 });
});
const diamondTex = () => canvasTexture("nachts-pylon", 64, 256, (c, w, h) => {
  c.fillStyle = "#3a1410"; c.fillRect(0, 0, w, h);
  for (let y = 0; y < h; y += 32) {
    c.strokeStyle = (y / 32) % 2 ? "#ffb02a" : "#ff4a2a"; c.lineWidth = 5;
    c.beginPath(); c.moveTo(w / 2, y); c.lineTo(w - 4, y + 16); c.lineTo(w / 2, y + 32); c.lineTo(4, y + 16); c.closePath(); c.stroke();
    c.fillStyle = "#6dff7a"; c.fillRect(w / 2 - 4, y + 12, 8, 8);
  }
});

const NA_PIVOT = 4.6, NA_ARM = 3.6, NA_PERIOD = 12, NA_Z = 0.6;

export function buildFlyingCarpet(b: Building, _ctx: BuildCtx): THREE.Object3D {
  const { g, f } = centred(b); // wall along the long side of the footprint (15.6 m, the width of the painted wall)
  const W = f.box.lenLong - 0.2, WZ = -f.box.lenShort / 2 + 1.0;
  // painted back wall with a wavy top
  const pts: [number, number][] = [[-W / 2, 0], [W / 2, 0]];
  for (let i = 0; i <= 24; i++) { const x = W / 2 - (i / 24) * W; pts.push([x, 5.4 + 0.45 * Math.sin(i * 1.3) + (i % 6 === 3 ? 0.6 : 0)]); }
  const wall = new THREE.Mesh(shapeGeo(pts), glow("#ffffff", 0.75, { map: nachtsWallTex() }));
  wall.position.set(0, 0.6, WZ + 0.01); wall.userData.noShadow = true; g.add(wall);
  put(g, box(W, 6.4, 0.3, mat("#1a2340")), 0, 0, WZ - 0.15);
  // deck with the bulb-lit front fascia
  put(g, box(W, 0.6, 2.8 - WZ, mat("#3b3e46", { rough: 0.7 })), 0, 0, (2.8 + WZ) / 2);
  const fasc = new THREE.Mesh(new THREE.PlaneGeometry(W, 0.6), glow("#ffd27a", 1.1, { map: canvasTexture("nachts-fascia", 256, 16, (c, w, h) => {
    c.fillStyle = "#c2272d"; c.fillRect(0, 0, w, h); c.fillStyle = "#ffe9a0"; for (let x = 3; x < w; x += 8) c.fillRect(x, 5, 4, 6);
  }) }));
  fasc.position.set(0, 0.3, 2.81); g.add(fasc);
  for (let i = 0; i < 4; i++) put(g, box(3, 0.15 * (i + 1), 0.22, mat("#9aa0a6")), 0, 0, 3.55 - i * 0.22);
  // the lit sign pylon in the middle of the wall: diamond LEDs, onion ornament, "1001 NACHTS" board at the top
  const py = glow("#ffffff", 1.2, { map: diamondTex() });
  put(g, new THREE.Mesh(new THREE.BoxGeometry(1.1, 7.2, 1.1), py), 0, 3.6, WZ - 0.75);
  put(g, new THREE.Mesh(new THREE.BoxGeometry(0.85, 6, 0.85), py), 0, 10.6, WZ - 0.75);
  const onion = new THREE.Mesh(new THREE.LatheGeometry([0, 0.3, 0.6, 0.9, 1.05, 1.0, 0.8, 0.5, 0.25, 0.08, 0].map((r, i) => new THREE.Vector2(r * 1.1, i * 0.32)), 16), glow("#ff7a2a", 1.2));
  onion.position.set(0, 7.0, WZ - 0.75); g.add(onion);
  for (const s of [-1, 1]) put(g, cyl(0.12, 8, mat("#dfe3e8", { metal: 0.6, rough: 0.3 }), 6), s * 1.1, 0, WZ - 1.05);
  const sb = new THREE.Mesh(new THREE.PlaneGeometry(4.6, 2.3), glow("#ffffff", 1.6, { map: nachtsSignTex() }));
  sb.position.set(0, 15.0, WZ - 0.6); sb.userData.noShadow = true; g.add(sb);
  put(g, box(4.7, 2.4, 0.2, mat("#081030")), 0, 13.85, WZ - 0.72);
  put(g, new THREE.Mesh(new THREE.ConeGeometry(0.9, 0.6, 4, 1, true), glow("#ff4fae", 1.4)), 0, 13.3, WZ - 0.75, Math.PI, 0, 0);
  // two masts carrying the carpet's arms
  const white = mat("#e8e9ec", { rough: 0.4, metal: 0.4 });
  for (const s of [-1, 1]) {
    put(g, box(0.7, NA_PIVOT, 0.7, white), s * 6.9, 0.6, NA_Z);
    put(g, box(1.0, 0.6, 1.0, mat("#c0281e")), s * 6.9, NA_PIVOT + 0.3, NA_Z);
  }
  // the carpet: platform with three rows of seats, hung from two arms that turn round the pivots, staying level
  const arms: THREE.Mesh[] = [];
  const carpet = new THREE.Group();
  const seatsG: THREE.BufferGeometry[] = [];
  for (let row = 0; row < 3; row++) for (let i = 0; i < 8; i++) seatsG.push(boxAt(1.2, 0.9, 0.7, -5.25 + i * 1.5, 0.6 + row * 0.35, 0.8 - row * 1.0));
  carpet.add(merged(seatsG, mat("#c8231c", { rough: 0.5 })));
  carpet.add(box(12.6, 0.3, 3.2, mat("#8a6a3a", { rough: 0.6 })));
  carpet.add(put(new THREE.Group(), new THREE.Mesh(new THREE.BoxGeometry(12.7, 0.2, 3.3), glow("#ffcf6a", 1.2)), 0, -0.2, 0));
  const carpetM = mergeStatic(carpet);
  for (const s of [-1, 1]) {
    const arm = box(0.35, NA_ARM, 0.35, mat("#c0281e"));
    arm.geometry.translate(0, -NA_ARM, 0);
    arm.position.set(s * 6.4, NA_PIVOT + 0.6, NA_Z);
    arms.push(arm);
  }
  const moving = new THREE.Group();
  moving.add(...arms, carpetM);
  const place = (th: number) => {
    for (const a of arms) a.rotation.x = th;
    carpetM.position.set(0, NA_PIVOT + 0.6 - NA_ARM * Math.cos(th), NA_Z + NA_ARM * Math.sin(th));
  };
  place(0.3);
  moving.userData.tick = (t: number) => place(0.5 * Math.sin((t / NA_PERIOD) * Math.PI * 2));
  g.add(moving);
  // "CASSA" booth next to the ride
  put(g, cashBooth("CASSA", "#e6d6b0"), 7.1, 0, 2.2).scale.setScalar(0.7);
  return g;
}

// ---------- nib-157: bumper-car hall ----------

const carsFasciaTex = () => canvasTexture("bumper-fascia", 1024, 128, (c, w, h) => {
  const grd = c.createLinearGradient(0, 0, w, 0);
  grd.addColorStop(0, "#5a2a9a"); grd.addColorStop(0.5, "#d0408a"); grd.addColorStop(1, "#ffb43a");
  c.fillStyle = grd; c.fillRect(0, 0, w, h);
  const cols = ["#e8302a", "#2a8cff", "#ffd23a", "#3fd06a", "#ff6fc4"];
  for (let i = 0; i < 9; i++) {
    const x = 50 + i * 112;
    c.fillStyle = cols[i % cols.length];
    c.beginPath(); c.ellipse(x, 78, 44, 22, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#1a1a24"; c.beginPath(); c.arc(x - 24, 98, 10, 0, Math.PI * 2); c.arc(x + 24, 98, 10, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#cfe8ff"; c.fillRect(x - 12, 58, 26, 14);
  }
  c.fillStyle = "#fff2b0";
  for (let x = 4; x < w; x += 14) { c.fillRect(x, 4, 6, 6); c.fillRect(x, h - 10, 6, 6); }
});

export function buildBumperCars(b: Building, _ctx: BuildCtx): THREE.Object3D {
  const { g, f } = centred(b); // +Z = front (south-south-west, towards the rides)
  const L = f.box.lenLong - 0.4, D = f.box.lenShort - 0.4, H = 4.6;
  // steel floor with a rubber kerb, the posts, the flat roof and the painted fascia with bulbs
  put(g, box(L, 0.25, D, mat("#5d636c", { rough: 0.35, metal: 0.6 })), 0, 0, 0);
  put(g, box(L - 3, 0.02, D - 3, mat("#7a8089", { rough: 0.3, metal: 0.7 })), 0, 0.25, 0);
  const kerb: THREE.BufferGeometry[] = [];
  for (const s of [-1, 1]) { kerb.push(boxAt(L - 1.6, 0.5, 0.3, 0, 0.5, s * (D / 2 - 0.8))); kerb.push(boxAt(0.3, 0.5, D - 1.6, s * (L / 2 - 0.8), 0.5, 0)); }
  g.add(merged(kerb, mat("#f6c945", { rough: 0.6 })));
  const posts: THREE.BufferGeometry[] = [];
  for (let i = 0; i <= 6; i++) for (const s of [-1, 1]) posts.push(boxAt(0.25, H, 0.25, -L / 2 + 0.3 + (i * (L - 0.6)) / 6, H / 2, s * (D / 2 - 0.3)));
  g.add(merged(posts, mat("#c9ced6", { rough: 0.4, metal: 0.6 })));
  // roof: checked canopy (yellow / pink / cyan, as in the official screenshot)
  const roofTex = canvasTexture("bumper-roof", 128, 64, (c, w, h) => {
    const cols = ["#f6d23a", "#ff6fb0", "#3fd6e8"];
    for (let y = 0; y < 4; y++) for (let x = 0; x < 8; x++) { c.fillStyle = cols[(x + y) % 3]; c.fillRect(x * 16, y * 16, 16, 16); }
  });
  put(g, box(L + 0.6, 0.35, D + 0.6, mat("#ffffff", { map: roofTex, rough: 0.7 })), 0, H, 0);
  const fascia = new THREE.Mesh(new THREE.PlaneGeometry(L + 0.6, 1.5), glow("#ffffff", 0.9, { map: carsFasciaTex() }));
  fascia.position.set(0, H + 0.6, D / 2 + 0.32); fascia.userData.noShadow = true; g.add(fascia);
  put(g, box(L + 0.6, 1.5, 0.15, mat("#2a1a40")), 0, H - 0.15, D / 2 + 0.22);
  // lamps under the roof
  for (let i = 0; i < 4; i++) put(g, box(L - 2, 0.06, 0.15, glow("#fff1d6", 1.2)), 0, H - 0.1, -D / 2 + 1.5 + i * ((D - 3) / 3));
  // the cars and the poles to the ceiling net
  const r = rand(157);
  const cols = ["#e8302a", "#2a8cff", "#ffd23a", "#3fd06a", "#ff6fc4", "#9a5cf0"];
  for (let i = 0; i < 12; i++) {
    const car = new THREE.Group();
    car.add(put(new THREE.Group(), new THREE.Mesh(new THREE.CylinderGeometry(0.95, 1.0, 0.5, 12), mat("#222")), 0, 0.25, 0));
    car.add(put(new THREE.Group(), box(1.5, 0.55, 1.1, mat(cols[i % cols.length], { rough: 0.35, metal: 0.2 })), 0, 0.4, 0));
    car.add(put(new THREE.Group(), cyl(0.03, H - 1.3, mat("#9aa0a6", { metal: 0.6 }), 4), -0.5, 0.95, 0));
    car.position.set((r() - 0.5) * (L - 4), 0.27, (r() - 0.5) * (D - 4));
    car.rotation.y = r() * Math.PI * 2;
    g.add(car);
  }
  // purple pay booth and the lit control cabin at the front corners
  put(g, cashBooth("CASA", "#8a3ac8"), L / 2 - 1.5, 0.25, D / 2 + 1.2);
  const cab = new THREE.Group();
  cab.add(box(2.2, 2.4, 1.6, mat("#e8eaec", { rough: 0.6 })));
  cab.add(put(new THREE.Group(), box(1.9, 1.0, 0.05, glow("#6dff8a", 1.2)), 0, 1.1, 0.81));
  put(g, cab, -L / 2 + 1.6, 0.25, D / 2 + 1.1);
  return g;
}

// ---------- nib-158 Alibaba (souvenir shop, official text; no photo) ----------

export function buildAlibaba(b: Building, _ctx: BuildCtx): THREE.Object3D {
  const { g, f } = centred(b);
  const L = f.box.lenLong - 0.3, D = f.box.lenShort - 0.3;
  // long market booth: closed back and ends, open front with a counter, striped awning, onion-arch fascia with the name
  put(g, box(L, 2.8, 0.15, mat("#5a2a6e", { rough: 0.7 })), 0, 0, -D / 2 + 0.1);
  for (const s of [-1, 1]) put(g, box(0.15, 2.8, D, mat("#5a2a6e", { rough: 0.7 })), s * (L / 2 - 0.08), 0, 0);
  put(g, box(L, 0.15, D, mat("#3a1a46")), 0, 2.8, 0);
  put(g, box(L - 0.4, 1.0, 0.6, mat("#d8b46a", { rough: 0.6 })), 0, 0, D / 2 - 1.2);
  const r = rand(158);
  const goods = ["#e8302a", "#2a8cff", "#ffd23a", "#3fd06a", "#ff6fc4", "#f2f2f2"];
  for (let i = 0; i < 18; i++) put(g, box(0.5 + r() * 0.4, 0.3 + r() * 0.4, 0.4, mat(goods[i % goods.length], { rough: 0.6 })), -L / 2 + 0.8 + (i % 9) * ((L - 1.6) / 8), 0.9 + Math.floor(i / 9) * 0.8, -D / 2 + 0.5);
  const awning = new THREE.Mesh(new THREE.PlaneGeometry(L + 0.2, 1.6), mat("#ffffff", { side: THREE.DoubleSide, map: canvasTexture("alibaba-awning", 128, 16, (c, w, h) => { for (let x = 0; x < w; x += 16) { c.fillStyle = (x / 16) % 2 ? "#f2e6c8" : "#b8232e"; c.fillRect(x, 0, 16, h); } }) }));
  awning.rotation.x = -Math.PI / 2 + 0.35; awning.position.set(0, 2.55, D / 2 - 0.2); g.add(awning);
  const fas: [number, number][] = [[-L / 2, 0], [L / 2, 0], [L / 2, 0.7], [1.6, 0.7], [0.8, 1.1], [0, 1.6], [-0.8, 1.1], [-1.6, 0.7], [-L / 2, 0.7]];
  const fz = new THREE.Mesh(shapeGeo(fas), glow("#ffffff", 0.9, { map: canvasTexture("alibaba-fascia", 512, 64, (c, w, h) => {
    c.fillStyle = "#2a1460"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#ffd27a"; for (let x = 4; x < w; x += 12) c.fillRect(x, h - 8, 5, 5);
    drawText(c, "ALIBABA", w / 2, h * 0.62, 30, "#ffd27a", { weight: 900, glow: "#ff9a2a", blur: 6 });
  }) }));
  fz.position.set(0, 2.9, D / 2 - 0.05); fz.userData.noShadow = true; g.add(fz);
  return g;
}

// ---------- nib-160 Rebound Island (inflatable) ----------

export function buildReboundIsland(b: Building, _ctx: BuildCtx): THREE.Object3D {
  const { g, f } = centred(b);
  const L = f.box.lenLong - 0.3, D = f.box.lenShort - 0.3;
  const blue = mat("#2a8cff", { rough: 0.5 }), yellow = mat("#ffd23a", { rough: 0.5 }), green = mat("#3fd06a", { rough: 0.5 }), sand = mat("#f0d08a", { rough: 0.7 });
  // inflated base (rounded tubes round a bouncing floor), a sand-coloured island, a palm tree and a slide
  put(g, box(L, 0.6, D, blue), 0, 0, 0);
  for (const s of [-1, 1]) {
    put(g, new THREE.Mesh(new THREE.CapsuleGeometry(0.45, L - 0.9, 4, 10), yellow), 0, 1.05, s * (D / 2 - 0.45), 0, 0, Math.PI / 2);
    put(g, new THREE.Mesh(new THREE.CapsuleGeometry(0.45, D - 0.9, 4, 10), yellow), s * (L / 2 - 0.45), 1.05, 0, Math.PI / 2, 0, 0);
  }
  put(g, new THREE.Mesh(new THREE.SphereGeometry(1.6, 16, 10, 0, Math.PI * 2, 0, Math.PI / 2), sand), -1.2, 0.6, -0.6);
  put(g, new THREE.Mesh(new THREE.CapsuleGeometry(0.28, 2.6, 4, 8), mat("#a0662e", { rough: 0.6 })), -1.2, 2.6, -0.6, 0, 0, 0.12);
  for (let i = 0; i < 5; i++) {
    const a = (i / 5) * Math.PI * 2;
    const leaf = new THREE.Mesh(new THREE.CapsuleGeometry(0.25, 1.6, 4, 8), green);
    leaf.scale.set(1.4, 1, 0.5);
    put(g, leaf, -1.2 - 0.25 + Math.cos(a) * 0.8, 3.75, -0.6 + Math.sin(a) * 0.8, Math.sin(a) * 1.1, 0, -Math.cos(a) * 1.1);
  }
  const slide = new THREE.Mesh(new THREE.BoxGeometry(1.4, 0.3, 3.4), mat("#ff4f6a", { rough: 0.5 }));
  slide.position.set(2.0, 1.4, 0.6); slide.rotation.x = 0.45; g.add(slide);
  put(g, box(1.6, 2.4, 1.4, mat("#ff8a2a", { rough: 0.5 })), 2.0, 0.6, -1.5);
  return g;
}

// ---------- nib-204 ... nib-210: game stalls ----------

const STALL_SIGN: Record<string, string> = {
  "nib-204": "BASKETBALL", "nib-205": "HOOK A DUCK", "nib-206": "COLOURS ISLANDS", "nib-207": "LOBSTER POT LINE",
  "nib-208": "RING TOSS", "nib-209": "BLOCKBUSTER LINE", "nib-210": "BASKETBALL",
};
const prizesTex = (seed: number) => canvasTexture(`stall-prizes-${seed}`, 256, 64, (c, w, h) => {
  c.clearRect(0, 0, w, h);
  const r = rand(seed);
  const cols = ["#f6c945", "#7ec84f", "#f08a2a", "#59b8e8", "#d85fb8", "#9a68d8", "#ececec", "#e8302a"];
  for (let i = 0; i < 34; i++) { c.fillStyle = cols[i % 8]; c.beginPath(); c.arc(r() * w, 10 + r() * (h - 20), 7 + r() * 8, 0, Math.PI * 2); c.fill(); }
});

/** Carnival game stall: counter on the open sides, prizes hanging under a pointed burgundy-and-cream striped roof. */
export function buildGameStall(b: Building, _ctx: BuildCtx): THREE.Object3D {
  const { g, f } = centred(b);
  const L = f.box.lenLong - 0.2, D = f.box.lenShort - 0.2, E = 2.5, TOP = 3.6;
  const seed = Number(b.id.slice(4));
  put(g, box(L, 0.08, D, mat("#3a3d44")), 0, 0, 0);
  // back wall, side walls, corner posts
  put(g, box(L, E, 0.1, mat("#4a2030", { rough: 0.7 })), 0, 0, -D / 2 + 0.05);
  const posts: THREE.BufferGeometry[] = [];
  for (const x of [-1, 1]) for (const z of [-1, 1]) posts.push(boxAt(0.12, E, 0.12, x * (L / 2 - 0.1), E / 2, z * (D / 2 - 0.1)));
  g.add(merged(posts, mat("#d8d2c4", { rough: 0.5, metal: 0.3 })));
  // counters on the front and both sides
  const counter = mat("#e560ac", { rough: 0.6 });
  put(g, box(L - 0.3, 1.0, 0.5, counter), 0, 0, D / 2 - 0.35);
  for (const s of [-1, 1]) put(g, box(0.5, 1.0, D - 1.2, counter), s * (L / 2 - 0.35), 0, 0.2);
  put(g, box(L - 0.2, 0.06, 0.62, mat("#f4f4f0")), 0, 1.0, D / 2 - 0.35);
  // pointed roof: four striped triangles up to the peak, a scalloped valance
  const stripes = canvasTexture("stall-roof", 128, 64, (c, w, h) => { for (let x = 0; x < w; x += 16) { c.fillStyle = (x / 16) % 2 ? "#f0e2c8" : "#7a1a2a"; c.fillRect(x, 0, 16, h); } });
  const roofM = mat("#ffffff", { map: stripes, rough: 0.7, side: THREE.DoubleSide });
  const hl = L / 2 + 0.15, hd = D / 2 + 0.15;
  const peak = v3(0, TOP, 0), c4 = [v3(-hl, E, hd), v3(hl, E, hd), v3(hl, E, -hd), v3(-hl, E, -hd)];
  const pos: number[] = [], uv: number[] = [];
  for (let i = 0; i < 4; i++) {
    const a = c4[i], c = c4[(i + 1) % 4];
    pos.push(a.x, a.y, a.z, c.x, c.y, c.z, peak.x, peak.y, peak.z);
    uv.push(0, 0, 1, 0, 0.5, 1);
  }
  const rg = new THREE.BufferGeometry();
  rg.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  rg.setAttribute("uv", new THREE.Float32BufferAttribute(uv, 2));
  rg.computeVertexNormals();
  g.add(new THREE.Mesh(rg, roofM));
  const val = mat("#7a1a2a", { rough: 0.7, side: THREE.DoubleSide });
  for (const s of [-1, 1]) {
    put(g, new THREE.Mesh(new THREE.PlaneGeometry(2 * hl, 0.35), val), 0, E - 0.15, s * hd, 0, s > 0 ? 0 : Math.PI, 0);
    put(g, new THREE.Mesh(new THREE.PlaneGeometry(2 * hd, 0.35), val), s * hl, E - 0.15, 0, 0, s * Math.PI / 2, 0);
  }
  // prizes hanging round the inside, bulbs under the eaves
  const pz = mat("#ffffff", { map: prizesTex(seed), alphaTest: 0.5, side: THREE.DoubleSide });
  put(g, new THREE.Mesh(new THREE.PlaneGeometry(L - 0.4, 0.6), pz), 0, 1.95, -D / 2 + 0.2);
  for (const s of [-1, 1]) put(g, new THREE.Mesh(new THREE.PlaneGeometry(D - 0.6, 0.6), pz), s * (L / 2 - 0.25), 1.95, 0, 0, Math.PI / 2, 0);
  put(g, box(L - 0.3, 0.06, 0.06, glow("#ffe9a0", 1.6)), 0, E - 0.35, hd - 0.1);
  // name board over the front (orange, like the "HOOK A DUCK" board on the photo)
  const name = STALL_SIGN[b.id] ?? (b.nume ?? "").toUpperCase();
  put(g, sign(name, Math.min(L - 0.6, 3.6), 0.55, { bg: "#ff8a1e", fg: "#ffffff", lit: true }), 0, E + 0.15, hd + 0.03);
  return g;
}

// nib-350 Center Stage, after the photos "Imagine center stage.webp" (front, dusk) and "Imagine center stage 2.webp"
// (oblique, night): two tall grey towers with amber LED strips, a faceted grey arch over a dark roof, a chevron band
// with the pink sphere, a row of moving heads, LED columns and a back screen, hanging line arrays on scaffold towers
// and side wings with LED screens. Built in the front frame: +X along the official front edge, +Z towards the crowd.
import * as THREE from "three";
import { buildingFrame, frontGroup } from "../../frame.ts";
import { box, canvasTexture, cyl, glow, mat, tiled, truss } from "../../kit.ts";
import type { Building, BuildCtx, LandmarkDef } from "../../types.ts";
import { V, along, amberBarsTexture, barrier, dots, extrudeXY, ledTexture, lineArray, mossTexture, panel, put, quad, scaffold, tilesTexture } from "./common.ts";

/** Heights taken from the photos (metres above the ground). */
const DECK = 2.0, LED_TOP = 22.0, FIN_TOP = 23.6, ARCH_CROWN = 19.6, BAND_Y0 = 12.4, BAND_Y1 = 15.6;
/** Half-widths along the front: stage opening, tower outer edge. */
const OPEN = 10.0, TOWER = 15.1;

function bandTexture(): THREE.CanvasTexture {
  return canvasTexture("stages|cs-band", 1024, 164, (g, w, h) => {
    g.fillStyle = "#c6cad1";
    g.fillRect(0, 0, w, h);
    const moss = ["#59604f", "#6b7458", "#4a4e45"];
    for (const dir of [-1, 1]) {
      for (let i = 0; i < 5; i++) {
        const x0 = w / 2 + dir * (95 + i * 92), lean = dir * 58;
        // dark mossy parallelogram
        g.fillStyle = moss[i % moss.length];
        g.beginPath();
        g.moveTo(x0, 10); g.lineTo(x0 + dir * 30, 10); g.lineTo(x0 + dir * 30 + lean, h - 10); g.lineTo(x0 + lean, h - 10);
        g.closePath();
        g.fill();
        // lighter facet next to it
        g.fillStyle = "#dfe2e7";
        g.beginPath();
        g.moveTo(x0 + dir * 30, 10); g.lineTo(x0 + dir * 52, 10); g.lineTo(x0 + dir * 52 + lean, h - 10); g.lineTo(x0 + dir * 30 + lean, h - 10);
        g.closePath();
        g.fill();
      }
    }
    g.fillStyle = "rgba(60,64,72,0.3)";
    for (let y = h * 0.55; y < h - 8; y += 14) g.fillRect(0, y, w, 3);
    g.fillStyle = "#9da2ab";
    g.fillRect(0, 0, w, 6);
    g.fillRect(0, h - 6, w, 6);
  });
}

function backScreenTexture(): THREE.CanvasTexture {
  return canvasTexture("stages|cs-back", 512, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, "#2a0f52");
    grad.addColorStop(0.6, "#b02a86");
    grad.addColorStop(1, "#ff6f61");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    // a city skyline along the bottom, as in the photo
    g.fillStyle = "rgba(20,10,40,0.75)";
    let x = 0, i = 0;
    while (x < w) { const bw = 14 + ((i * 37) % 22), bh = 30 + ((i * 53) % 70); g.fillRect(x, h - bh, bw, bh); x += bw + 3; i++; }
    g.font = "800 92px Arial, Helvetica, sans-serif";
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.lineWidth = 7;
    g.strokeStyle = "#ff5aa5";
    g.strokeText("NIBIRU", w / 2, h * 0.42);
    g.lineWidth = 2;
    g.strokeStyle = "#ffe3f0";
    g.strokeText("NIBIRU", w / 2, h * 0.42);
  });
}

/** A Shape as a flat panel facing +Z with UVs stretched over its bounding box. */
function shapePanel(shape: THREE.Shape, m: THREE.Material): THREE.Mesh {
  const g = new THREE.ShapeGeometry(shape, 16);
  g.computeBoundingBox();
  const bb = g.boundingBox!, uv = g.attributes.uv, pos = g.attributes.position;
  for (let i = 0; i < uv.count; i++) uv.setXY(i, (pos.getX(i) - bb.min.x) / (bb.max.x - bb.min.x), (pos.getY(i) - bb.min.y) / (bb.max.y - bb.min.y));
  const mesh = new THREE.Mesh(g, m);
  mesh.userData.noShadow = true;
  return mesh;
}

/** Arch-topped outline: a w x h rectangle with a half circle on top, base centre at (0, 0). */
function archShape(w: number, h: number): THREE.Shape {
  const s = new THREE.Shape();
  s.moveTo(-w / 2, 0);
  s.lineTo(w / 2, 0);
  s.lineTo(w / 2, h);
  s.absarc(0, h, w / 2, 0, Math.PI, false);
  s.lineTo(-w / 2, 0);
  return s;
}

function build(b: Building, _ctx: BuildCtx): THREE.Object3D {
  const f = buildingFrame(b);
  const g = frontGroup(f.front);
  const HALF = f.width / 2, DEPTH = f.depth; // 45.15 x 19.04 m

  const grey = mat("#c3c7cf", { rough: 0.75, flat: true }), grey2 = mat("#aab0ba", { rough: 0.75, flat: true }), grey3 = mat("#8e949e", { rough: 0.8, flat: true });
  const dark = mat("#17181b", { rough: 0.9 }), frame = mat("#1c1d21", { rough: 0.7 }), steel = mat("#3a3c42", { rough: 0.5, metal: 0.5 });
  const moss = mossTexture();
  const lights: THREE.Vector3[] = [];

  // --- deck, skirt, stairs, back wall ---
  const deckW = TOWER * 2 + 0.2, z0 = -2.2, z1 = -15.5;
  g.add(put(box(deckW, DECK, z0 - z1, dark), 0, 0, (z0 + z1) / 2));
  g.add(put(box(deckW, 0.06, z0 - z1, mat("#26272c", { rough: 0.95 })), 0, DECK, (z0 + z1) / 2));
  g.add(put(panel(deckW, DECK - 0.1, mat("#ffffff", { map: tiled(moss, 7, 1), rough: 0.95 })), 0, DECK / 2, z0 + 0.02));
  for (let i = 0; i < 4; i++) g.add(put(box(5, DECK - 0.4 * (i + 1), 0.42, steel), 0, 0, z0 + 0.21 + 0.42 * i));
  g.add(put(box(deckW, 13.6, 0.5, dark), 0, DECK, z1 - 0.25));
  for (const s of [-1, 1]) g.add(put(box(0.3, 12.5, 6.8, dark), s * (TOWER - 0.3), DECK, -12.0));
  g.add(put(scaffold(deckW, Math.max(1.5, DEPTH - 16.2), 14), 0, 0, -(16 + DEPTH) / 2));
  g.add(barrier(V(-HALF + 0.2, 0, -0.25), V(HALF - 0.2, 0, -0.25), 1.2, mat("#b9bdc4", { rough: 0.4, metal: 0.6 })));
  // The stage takes the whole official footprint: heavy-duty flooring under everything, subs in the pit, side-stage
  // decks behind the wings and a backstage platform with technical containers along the back edge.
  g.add(put(box(f.width, 0.1, DEPTH, mat("#2a2b2f", { rough: 1 })), 0, 0, -DEPTH / 2));
  for (let i = -8; i <= 8; i++) if (Math.abs(i) > 1) g.add(put(box(1.5, 0.9, 1.0, dark), i * 2.1, 0.1, -1.5));
  const backD = DEPTH - 16;
  g.add(put(box(f.width, DECK, backD, dark), 0, 0, -(16 + backD / 2)));
  const cont = [mat("#d9dde2", { rough: 0.7 }), mat("#3b4350", { rough: 0.7 })];
  for (const s of [-1, 1]) {
    const sw = HALF - TOWER - 0.1;
    g.add(put(box(sw, DECK, 8.4, dark), s * (TOWER + 0.1 + sw / 2), 0, -11.8));
    g.add(put(box(sw, 0.06, 8.4, mat("#26272c", { rough: 0.95 })), s * (TOWER + 0.1 + sw / 2), DECK, -11.8));
    g.add(put(box(6.06, 2.6, Math.min(2.44, backD - 0.3), cont[s < 0 ? 0 : 1]), s * (HALF - 3.4), DECK, -(16 + backD / 2)));
    g.add(put(box(2.44, 2.6, 6.06, cont[s < 0 ? 1 : 0]), s * (TOWER + 1.7), DECK, -12.6));
  }
  // monitors and the DJ riser
  for (let i = -3; i <= 3; i++) if (i) g.add(put(box(0.9, 0.45, 0.6, dark), i * 2.6, DECK, z0 - 0.7));
  g.add(put(box(3.4, 1.0, 1.3, frame), 0, DECK, -6.2));
  lights.push(...along([V(-TOWER, DECK + 0.08, z0 + 0.05), V(TOWER, DECK + 0.08, z0 + 0.05)], 2.2));

  // --- the two towers ---
  const amber = glow("#ffffff", 1.5, { map: amberBarsTexture() });
  for (const s of [-1, 1]) {
    const cx = s * (OPEN + 1.3 + (TOWER - OPEN - 1.3) / 2), w = TOWER - OPEN - 1.3;
    g.add(put(box(w, LED_TOP, 5.5, grey2), cx, 0, -5.75));
    g.add(put(box(w, LED_TOP - 0.2, 0.16, frame), cx, 0.2, -2.95));
    g.add(put(panel(w - 0.5, LED_TOP - DECK - 0.6, amber), cx, DECK + 0.3 + (LED_TOP - DECK - 0.6) / 2, -2.85));
    g.add(put(box(w + 0.15, 0.5, 5.65, frame), cx, LED_TOP, -5.75));
    g.add(put(panel(1.1, 0.45, glow("#c93ad6", 1.3)), cx, LED_TOP + 0.25, -2.9));
    // the taller grey fin on the inner side, with its magenta cap
    g.add(extrudeXY([[s * OPEN, 0], [s * (OPEN + 1.3), 0], [s * (OPEN + 1.3), FIN_TOP - 0.9], [s * (OPEN + 0.9), FIN_TOP], [s * OPEN, FIN_TOP - 0.6]], -8.6, -2.5, grey));
    g.add(extrudeXY([[s * (OPEN - 0.8), DECK + 1.6], [s * OPEN, DECK], [s * OPEN, BAND_Y0 - 0.2], [s * (OPEN - 0.8), BAND_Y0 - 3.4]], -7.6, -2.9, grey2));
    g.add(put(panel(0.8, 2.8, glow("#c93ad6", 1.3)), s * (OPEN + 0.65), FIN_TOP - 2.6, -2.48));
    lights.push(...along([V(s * (TOWER + 0.05), DECK + 0.6, -2.8), V(s * (TOWER + 0.05), LED_TOP, -2.8)], 1.35));
    lights.push(...along([V(s * (OPEN - 0.05), DECK + 1, -2.45), V(s * (OPEN - 0.05), FIN_TOP - 0.7, -2.45)], 1.5));
    lights.push(...along([V(s * (OPEN + 1.3), LED_TOP + 0.6, -2.8), V(s * TOWER, LED_TOP + 0.6, -2.8), V(s * TOWER, LED_TOP + 0.6, -8.4)], 1.3));
  }

  // --- faceted arch and the roof shell under it ---
  const N = 9, AX = OPEN + 0.6;
  const outer = (x: number) => ARCH_CROWN - 2.0 * (x / AX) ** 2;
  const inner = (x: number) => outer(x) - (1.1 + 0.9 * (x / AX) ** 2);
  const rear = (x: number) => 13.2 + 1.2 * (1 - (x / AX) ** 2);
  const shell = mat("#2a2c2b", { rough: 0.95, side: THREE.DoubleSide });
  const mossPanel = mat("#ffffff", { map: moss, rough: 0.95 });
  for (let i = 0; i < N; i++) {
    const xa = -AX + (i / N) * 2 * AX, xb = -AX + ((i + 1) / N) * 2 * AX;
    g.add(extrudeXY([[xa, inner(xa)], [xb, inner(xb)], [xb, outer(xb)], [xa, outer(xa)]], -4.6, -3.0, i % 2 ? grey2 : grey));
    if (i % 2) {
      // dark recessed slot on every second facet
      const c: [number, number][] = [[xa, inner(xa)], [xb, inner(xb)], [xb, outer(xb)], [xa, outer(xa)]];
      const mx = (xa + xb) / 2, my = c.reduce((s, p) => s + p[1], 0) / 4;
      const q = c.map(([x, y]) => V(mx + (x - mx) * 0.78, my + (y - my) * 0.5, -2.97));
      g.add(quad(q[0], q[1], q[2], q[3], mossPanel));
    }
    g.add(quad(V(xa, inner(xa), -4.6), V(xb, inner(xb), -4.6), V(xb, rear(xb), z1), V(xa, rear(xa), z1), shell));
    lights.push(V((xa + xb) / 2, outer((xa + xb) / 2) + 0.12, -3.1), V(xa, outer(xa) + 0.12, -3.1));
  }
  lights.push(V(AX, outer(AX) + 0.12, -3.1));
  g.add(put(panel(0.5, 1.0, glow("#c93ad6", 1.3)), 0, ARCH_CROWN - 0.55, -2.97));
  // moss liner between the band and the arch (the underside of the roof seen from the crowd)
  g.add(extrudeXY([[-AX, BAND_Y1], [AX, BAND_Y1], ...Array.from({ length: N + 1 }, (_, i): [number, number] => { const x = AX - (i / N) * 2 * AX; return [x, inner(x) + 0.02]; })], -4.75, -4.55, mat("#2f332c", { rough: 1 })));

  // --- chevron band with the pink sphere ---
  g.add(put(box(OPEN * 2, BAND_Y1 - BAND_Y0, 0.7, grey3), 0, BAND_Y0, -3.6));
  g.add(put(panel(OPEN * 2, BAND_Y1 - BAND_Y0, mat("#ffffff", { map: bandTexture(), rough: 0.8 }), true), 0, (BAND_Y0 + BAND_Y1) / 2, -3.24));
  const disc = cyl(2.0, 0.5, grey, 32);
  disc.rotation.x = Math.PI / 2;
  g.add(put(disc, 0, (BAND_Y0 + BAND_Y1) / 2, -3.3));
  const rim = cyl(1.55, 0.06, frame, 32);
  rim.rotation.x = Math.PI / 2;
  g.add(put(rim, 0, (BAND_Y0 + BAND_Y1) / 2, -2.8));
  const sphere = new THREE.Mesh(new THREE.SphereGeometry(1.32, 28, 18), glow("#ff4fa8", 1.5));
  sphere.scale.z = 0.45;
  g.add(put(sphere, 0, (BAND_Y0 + BAND_Y1) / 2, -2.8));
  lights.push(...along([V(-OPEN + 0.4, BAND_Y1 + 0.1, -3.2), V(-2.6, BAND_Y1 + 0.1, -3.2)], 1.5), ...along([V(2.6, BAND_Y1 + 0.1, -3.2), V(OPEN - 0.4, BAND_Y1 + 0.1, -3.2)], 1.5));
  lights.push(...along([V(-OPEN + 0.4, BAND_Y0 - 0.1, -3.2), V(OPEN - 0.4, BAND_Y0 - 0.1, -3.2)], 1.7));
  for (let a = 0; a < 10; a++) lights.push(V(Math.cos((a / 10) * Math.PI * 2) * 2.05, (BAND_Y0 + BAND_Y1) / 2 + Math.sin((a / 10) * Math.PI * 2) * 2.05, -2.75));

  // --- moving heads under the band (clear rain domes in the photo) ---
  g.add(truss(V(-OPEN + 0.3, BAND_Y0 - 0.35, -4.4), V(OPEN - 0.3, BAND_Y0 - 0.35, -4.4), 0.4, steel));
  const dome = mat("#cfd6dd", { rough: 0.25, opacity: 0.8 });
  for (let i = 0; i < 16; i++) {
    const x = -8.7 + i * (17.4 / 15);
    g.add(put(box(0.5, 0.35, 0.35, frame), x, BAND_Y0 - 0.95, -4.4));
    g.add(put(cyl(0.3, 0.8, dome, 10, 0.42), x, BAND_Y0 - 1.75, -4.4));
  }

  // --- LED columns left and right, back screen, rear light grid ---
  const tiles = glow("#ffffff", 1.3, { map: tilesTexture("cs", "#ff5f9e", "#ff9a4a", "NIBIRU") });
  for (const s of [-1, 1]) {
    for (let j = 0; j < 3; j++) {
      const h = 8.2 - 0.8 * j, x = s * (8.9 - 1.3 * j), z = -6.4 - 1.7 * j;
      const col = put(box(1.3, h, 0.25, frame), x, DECK, z, -s * 0.28);
      col.add(put(panel(1.2, h - 0.1, tiles), 0, h / 2, 0.14));
      g.add(col);
    }
  }
  g.add(put(panel(13, 6.2, glow("#ffffff", 1.15, { map: backScreenTexture() })), 0, DECK + 0.9 + 3.1, z1 + 0.03));
  const spots: THREE.Vector3[] = [];
  for (const [y, z] of [[11.0, -13.4], [9.6, -14.4]]) {
    g.add(truss(V(-7.5, y, z), V(7.5, y, z), 0.35, steel));
    spots.push(...along([V(-6.8, y - 0.35, z), V(6.8, y - 0.35, z)], 1.25));
  }
  g.add(dots(spots, 0.17, "#f4f6ff", 2.6));

  // --- line arrays on scaffold towers ---
  for (const s of [-1, 1]) {
    g.add(put(scaffold(2.4, 2.4, 15.2), s * 16.5, 0, -5.5));
    g.add(truss(V(s * 16.5, 14.2, -6.4), V(s * 16.5, 14.2, -2.3), 0.4, steel));
    g.add(put(lineArray(18, 1.5, 0.44, 0.8), s * 16.5, 13.8, -2.9, s * 0.14));
  }

  // --- side wings: faceted grey structure, vertical LED strip, arch-topped screen, wide IMAG screen ---
  const wingLed = glow("#ffffff", 1.3, { map: tilesTexture("cs-wing", "#ff4f8a", "#ff8a3d", "NIBIRU") });
  const archLed = glow("#ffffff", 1.15, { map: ledTexture("cs-arch", ["#ffb347", "#ff5fa2", "#3b1a6e"], 11) });
  const imagLed = glow("#ffffff", 1.15, { map: ledTexture("cs-imag", ["#5a2a9a", "#d23c8c", "#f2a35e"], 23, 40) });
  for (const s of [-1, 1]) {
    const xi = s * 18.3, xo = s * HALF;
    g.add(extrudeXY([[xi, 0], [xo, 0], [xo, 17.0], [s * (HALF - 1.1), 18.8], [xi, 17.6]], -7.6, -2.6, grey));
    g.add(extrudeXY([[s * 17.6, 6.0], [xi, 5.2], [xi, 12.5], [s * 17.6, 11.0]], -6.8, -2.9, grey2));
    g.add(put(box(1.9, 7.0, 0.2, frame), s * 20.6, 10.2, -2.55));
    g.add(put(panel(1.7, 6.8, wingLed), s * 20.6, 13.7, -2.42));
    // arch-topped screen in a grey portal frame
    const ax = s * 20.3;
    const fr = new THREE.Mesh(new THREE.ExtrudeGeometry(archShape(4.5, 1.5), { depth: 0.5, bevelEnabled: false }), grey2);
    g.add(put(fr, ax, 5.95, -2.6));
    g.add(put(shapePanel(archShape(3.7, 1.35), archLed), ax, 6.25, -2.08));
    // IMAG screen on a low scaffold
    const ix = s * (HALF - 2.7);
    g.add(put(scaffold(5.8, 1.4, 2.4), ix, 0, -2.2));
    g.add(put(box(6.2, 3.5, 0.3, frame), ix, 2.4, -1.75));
    g.add(put(panel(6.0, 3.3, imagLed), ix, 4.15, -1.58));
    g.add(put(scaffold(4.2, 4.2, 14), s * 20.4, 0, -10.2));
    lights.push(...along([V(xi, 6, -2.55), V(xi, 17.7, -2.55), V(s * (HALF - 1.1), 18.9, -2.55), V(xo, 17.1, -2.55), V(xo, 6.5, -2.55)], 1.5));
    lights.push(...along([V(ix - 3.1, 6.05, -1.6), V(ix + 3.1, 6.05, -1.6)], 1.55));
  }

  g.add(dots(lights, 0.17, "#ff3fd0", 2.6));
  return g;
}

export const centerStage: LandmarkDef = {
  build,
  sursa: "fotografii",
  nota: "Turnuri cu benzi LED până la 22 m (aripioara gri 23,6 m), arc 19,6 m; proporții măsurate pe fotografia din față. Aripile laterale reale par mai late decât conturul oficial: sunt strânse în cei 45 m oficiali.",
};

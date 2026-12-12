// nib-156 Poarta Acces 1: the semicircular LED arch "NIBIRU FESTIVAL CITY" (outside, north-west face) /
// "NIBIRU SEE YOU TOMORROW" (inside, south-east face), and the giant inflatable astronaut that stands outside it.
// Measured on the photos "Imagine intrare nibiru astronaut" (outside, night) and "Imagine carusel cu vedere la
// iesirea nibiru" (inside): a half ring centred at ground level, outer radius 12.5 m (= the official 25.2 m length),
// inner radius 7.8 m, 4 m deep, a sign panel 11.2 x 4.2 m between 7.5 and 11.7 m, seven trapezoid plates on the rim,
// stepped wedge pedestals at the feet.
import * as THREE from "three";
import { DEG } from "../../frame.ts";
import { canvasTexture, glow, mat, tiled } from "../../kit.ts";
import type { BuildCtx, Building } from "../../types.ts";
import { arcSolid, arcStrip, centred, cylStrip, drawText, plate, put, shapeGeo } from "./util.ts";

const R_OUT = 12.5, R_IN = 7.8, HALF_D = 1.95;
const R_BAND1 = 11.55, R_BAND2 = 9.35; // outer band 11.55–12.5, middle band 9.35–11.55, inner band 7.8–9.35

type Face = "out" | "in";
const PAL = {
  out: { body: "#141a3c", dash: "#8fd4ff", led: "#3f9dff", slatBg: "#16205a", slat: "#7fa6ff", quilt: "#5f9be0", quiltLine: "#2c4f95", mouth: "#c05cff", mouth2: "#ff4fc0", panel: "#0d1130", border: "#8796c8" },
  in: { body: "#1a1440", dash: "#ff6fc4", led: "#4f8dff", slatBg: "#1b1852", slat: "#c9a8ff", quilt: "#d9d3ee", quiltLine: "#8f86b8", mouth: "#ff3fd0", mouth2: "#d040ff", panel: "#4a2a86", border: "#b9a4e8" },
};

// ---------- textures (canvas top row = outer edge of the band) ----------

const outerBandTex = (f: Face) => canvasTexture(`g1-band1-${f}`, 256, 64, (g, w, h) => {
  const p = PAL[f];
  g.fillStyle = p.body; g.fillRect(0, 0, w, h);
  g.fillStyle = p.led; g.fillRect(0, 2, w, 5); g.fillRect(0, h - 7, w, 4);
  g.fillStyle = p.dash;
  for (let x = 4; x < w; x += 21) g.fillRect(x, 22, 9, 18);
});
const slatTex = (f: Face) => canvasTexture(`g1-slat-${f}`, 256, 128, (g, w, h) => {
  const p = PAL[f];
  g.fillStyle = p.slatBg; g.fillRect(0, 0, w, h);
  g.strokeStyle = p.slat; g.lineWidth = 7;
  for (let x = -h; x < w + h; x += 64) { g.beginPath(); g.moveTo(x, h); g.lineTo(x + h * 0.7, 0); g.stroke(); }
  g.fillStyle = p.led; g.fillRect(0, 0, w, 4); g.fillRect(0, h - 4, w, 4);
});
const quiltTex = (f: Face) => canvasTexture(`g1-quilt-${f}`, 128, 128, (g, w, h) => {
  const p = PAL[f];
  g.fillStyle = p.quilt; g.fillRect(0, 0, w, h);
  // faceted diamonds: light upper facets, darker lower facets
  const n = 4, s = w / n;
  for (let i = 0; i <= n; i++) for (let j = 0; j <= n; j++) {
    const cx = i * s + (j % 2) * s / 2, cy = j * s / 2;
    g.fillStyle = "rgba(255,255,255,0.28)";
    g.beginPath(); g.moveTo(cx, cy - s / 2); g.lineTo(cx + s / 2, cy); g.lineTo(cx, cy); g.closePath(); g.fill();
    g.fillStyle = "rgba(0,0,30,0.22)";
    g.beginPath(); g.moveTo(cx, cy + s / 2); g.lineTo(cx - s / 2, cy); g.lineTo(cx, cy); g.closePath(); g.fill();
  }
  g.strokeStyle = p.quiltLine; g.lineWidth = 2;
  for (let k = -w; k < 2 * w; k += s) {
    g.beginPath(); g.moveTo(k, 0); g.lineTo(k + h, h); g.stroke();
    g.beginPath(); g.moveTo(k, h); g.lineTo(k + h, 0); g.stroke();
  }
});
const mouthTex = (f: Face) => canvasTexture(`g1-mouth-${f}`, 64, 64, (g, w, h) => {
  const p = PAL[f];
  g.fillStyle = "#0f0b26"; g.fillRect(0, 0, w, h);
  g.fillStyle = p.mouth; g.fillRect(0, 6, w, 6); g.fillRect(0, 50, w, 9);
  g.fillStyle = p.mouth2; g.fillRect(0, 28, w, 4);
});
const tunnelTex = () => canvasTexture("g1-tunnel", 32, 128, (g, w, h) => {
  g.fillStyle = "#120d2c"; g.fillRect(0, 0, w, h);
  g.fillStyle = "#b44cff";
  for (const y of [10, 42, 74, 106]) g.fillRect(0, y, w, 5);
  g.fillStyle = "#3a2a7a"; g.fillRect(14, 0, 4, h);
});
/** Sign board outline (x, y in metres on the face): straight top, chamfered corners, sides closing in to the bottom. */
const SIGN: [number, number][] = [[-5.3, 11.7], [5.3, 11.7], [5.6, 11.4], [5.6, 9.8], [4.2, 7.5], [-4.2, 7.5], [-5.6, 9.8], [-5.6, 11.4]];
const grow = (pts: [number, number][], k: number): [number, number][] => pts.map(([x, y]) => [x + Math.sign(x) * k, y + (y > 9.6 ? k : -k)]);
// texture over the sign's bounding box 11.2 x 4.2 m (canvas 1024 x 384): y = 7.5 m is the bottom row
const signTex = (f: Face) => canvasTexture(`g1-sign-${f}`, 1024, 384, (g, w, h) => {
  const p = PAL[f];
  g.fillStyle = p.panel; g.fillRect(0, 0, w, h);
  const yAt = (m: number) => h * (1 - (m - 7.5) / 4.2);
  if (f === "out") {
    drawText(g, "NIBIRU", w / 2, yAt(10.5), 166, "#ffffff", { weight: 700, glow: "#ffd9b0", blur: 26, maxW: 680 });
    drawText(g, "FESTIVAL CITY", w / 2, yAt(9.25), 132, "#ffffff", { weight: 700, glow: "#ffd9b0", blur: 22, maxW: 740 });
  } else {
    drawText(g, "NIBIRU", w / 2, yAt(10.45), 176, "#ffffff", { weight: 700, glow: "#e9d8ff", blur: 18, maxW: 700 });
    drawText(g, "SEE YOU TOMORROW", w / 2, yAt(9.05), 100, "#ffffff", { weight: 800, glow: "#e9d8ff", blur: 12, maxW: 760 });
  }
});

/** One face of the arch (decorated bands, sign, plates). Built facing +Z at z = 0; the caller mirrors it for the inside. */
function face(f: Face): THREE.Group {
  const g = new THREE.Group();
  const p = PAL[f];
  const arcLen = (r: number) => Math.PI * r;
  // outer band with LED dashes
  g.add(new THREE.Mesh(arcStrip(R_BAND1, R_OUT, Math.PI, 0, 96, Math.round(arcLen(12) / 2.2)), glow("#ffffff", 1.1, { map: outerBandTex(f) })));
  // middle band: louvre slats over the top, quilted panels low on both sides
  const low = 34 * DEG;
  g.add(new THREE.Mesh(arcStrip(R_BAND2, R_BAND1, Math.PI - low, low, 64, Math.round((arcLen(10.5) * (1 - (2 * low) / Math.PI)) / 2.6)), glow("#ffffff", 0.7, { map: slatTex(f) })));
  const qt = tiled(quiltTex(f), 1, 1);
  for (const [a0, a1] of [[low, 0], [Math.PI, Math.PI - low]]) {
    g.add(new THREE.Mesh(arcStrip(R_BAND2, R_BAND1, a0, a1, 16, 3), glow("#ffffff", 0.35, { map: qt })));
  }
  // inner band: the tunnel mouth with purple / pink LED lines
  g.add(new THREE.Mesh(arcStrip(R_IN, R_BAND2, Math.PI, 0, 96, 20), glow("#ffffff", 1.3, { map: mouthTex(f) })));
  for (const m of g.children) m.userData.noShadow = true;

  // seven trapezoid plates standing out of the rim
  const plateMat = mat(f === "out" ? "#6f80aa" : "#8a78b8", { rough: 0.45, metal: 0.35 });
  const plateHi = glow(f === "out" ? "#a9c4ff" : "#e7c8ff", 0.6);
  for (const a of [27, 52, 75, 90, 105, 128, 153]) {
    // wide edge outward, like the plates on the real arch
    const t = new THREE.Group();
    t.add(new THREE.Mesh(plate([[-0.5, -0.55], [0.5, -0.55], [0.85, 1.1], [-0.85, 1.1]], -0.25, 0.12), plateMat));
    t.add(new THREE.Mesh(plate([[-0.28, -0.25], [0.28, -0.25], [0.52, 0.85], [-0.52, 0.85]], 0.12, 0.18), plateHi));
    t.position.set(R_OUT * Math.cos(a * DEG), R_OUT * Math.sin(a * DEG), -0.05);
    t.rotation.z = (a - 90) * DEG;
    g.add(t);
  }

  // sign panel: light frame, dark (outside) or purple (inside) board, lit lettering
  g.add(new THREE.Mesh(plate(grow(SIGN, 0.3), 0, 0.22), glow(p.border, 0.35)));
  g.add(new THREE.Mesh(plate(SIGN, 0.22, 0.34), mat(p.panel, { rough: 0.6 })));
  const txt = new THREE.Mesh(shapeGeo(SIGN), glow("#ffffff", 1.4, { map: signTex(f) }));
  txt.position.z = 0.35;
  txt.userData.noShadow = true;
  g.add(txt);
  return g;
}

export function buildGate1(b: Building, _ctx: BuildCtx): THREE.Object3D {
  const { g } = centred(b); // +X = south-west, +Z = north-west (outside)
  // body of the arch and the curved surfaces
  g.add(new THREE.Mesh(arcSolid(R_IN, R_OUT, 0, Math.PI, -HALF_D, HALF_D, 64), mat("#151a3a", { rough: 0.6, metal: 0.2 })));
  const ext = new THREE.Mesh(cylStrip(R_OUT + 0.01, 0, Math.PI, -HALF_D, HALF_D, false, 96, 24, 1), glow("#ffffff", 1.0, { map: canvasTexture("g1-extrados", 64, 64, (c, w, h) => {
    c.fillStyle = "#151a3a"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#3f9dff"; c.fillRect(0, 0, w, 4); c.fillRect(0, h - 4, w, 4);
  }) }));
  ext.userData.noShadow = true;
  g.add(ext);
  const intr = new THREE.Mesh(cylStrip(R_IN - 0.01, 0, Math.PI, -HALF_D, HALF_D, true, 96, 1, 1), glow("#ffffff", 1.0, { map: tunnelTex() }));
  intr.userData.noShadow = true;
  g.add(intr);

  // outside face (+Z) and inside face (-Z, mirrored)
  put(g, face("out"), 0, 0, HALF_D + 0.01);
  put(g, face("in"), 0, 0, -HALF_D - 0.01, 0, Math.PI, 0);

  // wedge pedestals at the feet: light quilted cladding, blue LED strip at the base
  const ped = glow("#ffffff", 0.3, { map: tiled(quiltTex("out"), 2, 1) });
  for (const s of [-1, 1]) {
    const pts: [number, number][] = [[7.35, 0], [12.6, 0], [12.6, 1.5], [9.2, 3.1], [7.35, 3.1]];
    // (ExtrudeGeometry fixes the winding of the mirrored outline itself)
    g.add(new THREE.Mesh(plate(pts.map(([x, y]) => [s * x, y] as [number, number]), -2.1, 2.1), ped));
    const strip = new THREE.Mesh(new THREE.BoxGeometry(5.3, 0.22, 4.24), glow("#3f8dff", 1.6));
    strip.position.set(s * 9.97, 0.11, 0);
    g.add(strip);
  }
  return g;
}

// ---------- the astronaut ----------

export interface AstronautOpts {
  /** Full height in metres. */
  height: number;
  suit: string;
  accent: string;
  dark: string;
  /** The pink lit ball with "NIBIRU" held at the chest. */
  ball: boolean;
  /** Night-time floodlit look of the suit (glow strength, 0 = plain material). */
  lit?: number;
}

const ballTex = () => canvasTexture("g1-ball", 512, 256, (g, w, h) => {
  const grd = g.createRadialGradient(w * 0.5, h * 0.5, 10, w * 0.5, h * 0.5, w * 0.5);
  grd.addColorStop(0, "#ff7fc4"); grd.addColorStop(1, "#e2207f");
  g.fillStyle = grd; g.fillRect(0, 0, w, h);
  // the +Z side of three.js' SphereGeometry is u = 0.25
  drawText(g, "NIBIRU", w * 0.25, h * 0.5, 30, "#ffffff", { weight: 800, glow: "#ffffff", blur: 6 });
  g.strokeStyle = "rgba(255,255,255,0.8)"; g.lineWidth = 2;
  g.beginPath(); g.ellipse(w * 0.25, h * 0.5, 60, 36, 0, 0, Math.PI * 2); g.stroke();
});

/** Inflatable-style astronaut figure, feet at the origin, facing +Z. */
export function astronautFigure(o: AstronautOpts): THREE.Group {
  const g = new THREE.Group();
  const H = o.height;
  const L = o.lit ?? 0;
  const suit = L ? glow(o.suit, L) : mat(o.suit, { rough: 0.55 }), acc = L ? glow(o.accent, L) : mat(o.accent, { rough: 0.5 }), dark = mat(o.dark, { rough: 0.6 });
  const visor = mat("#07080c", { rough: 0.12, metal: 0.7 });
  const cap = (r: number, len: number, m: THREE.Material) => new THREE.Mesh(new THREE.CapsuleGeometry(r * H, len * H, 6, 14), m);
  const limb = (a: THREE.Vector3, b: THREE.Vector3, r: number, m: THREE.Material) => {
    const d = b.clone().sub(a), len = Math.max(0.001, d.length() - 2 * r * H);
    const mesh = new THREE.Mesh(new THREE.CapsuleGeometry(r * H, len, 6, 12), m);
    mesh.position.copy(a).lerp(b, 0.5);
    mesh.quaternion.setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize());
    return mesh;
  };
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x * H, y * H, z * H);
  for (const s of [-1, 1]) {
    // boots, shins, knee pads, thighs
    const boot = new THREE.Mesh(new THREE.BoxGeometry(0.1 * H, 0.08 * H, 0.17 * H), dark);
    put(g, boot, s * 0.078 * H, 0.04 * H, 0.025 * H);
    g.add(limb(v(s * 0.078, 0.07, 0), v(s * 0.08, 0.27, 0.01), 0.062, suit));
    put(g, new THREE.Mesh(new THREE.TorusGeometry(0.06 * H, 0.016 * H, 6, 16), acc), s * 0.08 * H, 0.27 * H, 0.012 * H, Math.PI / 2, 0, 0);
    put(g, new THREE.Mesh(new THREE.BoxGeometry(0.08 * H, 0.06 * H, 0.03 * H), acc), s * 0.08 * H, 0.255 * H, 0.06 * H);
    g.add(limb(v(s * 0.08, 0.27, 0.01), v(s * 0.08, 0.47, 0), 0.068, suit));
    put(g, new THREE.Mesh(new THREE.BoxGeometry(0.055 * H, 0.08 * H, 0.03 * H), dark), s * 0.11 * H, 0.38 * H, 0.05 * H);
  }
  // hips, belt with pockets, torso, chest panel
  const hip = cap(0.13, 0.06, suit); hip.rotation.z = Math.PI / 2; hip.scale.set(1, 1, 0.8); put(g, hip, 0, 0.47 * H, 0, 0, 0, Math.PI / 2);
  const torso = cap(0.15, 0.04, suit); torso.scale.set(1, 1, 0.72); put(g, torso, 0, 0.63 * H, 0);
  put(g, new THREE.Mesh(new THREE.CylinderGeometry(0.155 * H, 0.15 * H, 0.04 * H, 20), dark), 0, 0.505 * H, 0).scale.set(1, 1, 0.78);
  for (const x of [-0.11, -0.04, 0.04, 0.11]) put(g, new THREE.Mesh(new THREE.BoxGeometry(0.05 * H, 0.045 * H, 0.03 * H), mat("#d6d8de")), x * H, 0.505 * H, 0.115 * H);
  for (const s of [-1, 1]) put(g, new THREE.Mesh(new THREE.BoxGeometry(0.05 * H, 0.16 * H, 0.2 * H), acc), s * 0.14 * H, 0.62 * H, 0);
  // backpack
  put(g, new THREE.Mesh(new THREE.BoxGeometry(0.26 * H, 0.27 * H, 0.1 * H), mat("#cfd2d8", { rough: 0.6 })), 0, 0.64 * H, -0.15 * H);
  // shoulders, arms bent forward to hold the ball, gloves
  const sh = 0.165, el = [0.2, 0.585, 0.09] as const, hand = [0.135, 0.66, 0.2] as const;
  for (const s of [-1, 1]) {
    put(g, new THREE.Mesh(new THREE.SphereGeometry(0.07 * H, 14, 10), acc), s * sh * H, 0.735 * H, 0);
    g.add(limb(v(s * sh, 0.73, 0), v(s * el[0], el[1], el[2]), 0.052, acc));
    g.add(limb(v(s * el[0], el[1], el[2]), v(s * hand[0], hand[1], hand[2]), 0.048, suit));
    put(g, new THREE.Mesh(new THREE.SphereGeometry(0.046 * H, 12, 8), dark), s * hand[0] * H, hand[1] * H, hand[2] * H);
  }
  // neck ring, helmet, visor
  put(g, new THREE.Mesh(new THREE.TorusGeometry(0.085 * H, 0.02 * H, 8, 24), acc), 0, 0.79 * H, 0, Math.PI / 2, 0, 0);
  put(g, new THREE.Mesh(new THREE.SphereGeometry(0.105 * H, 24, 16), suit), 0, 0.885 * H, 0);
  // visor: front cap of a slightly larger sphere (SphereGeometry's +Z is phi = pi/2)
  put(g, new THREE.Mesh(new THREE.SphereGeometry(0.108 * H, 24, 12, Math.PI * 0.18, Math.PI * 0.64, Math.PI * 0.26, Math.PI * 0.42), visor), 0, 0.885 * H, 0);
  put(g, new THREE.Mesh(new THREE.TorusGeometry(0.1 * H, 0.012 * H, 6, 24, Math.PI), acc), 0, 0.885 * H, 0, 0, Math.PI / 2, 0);
  if (o.ball) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(0.13 * H, 32, 20), glow("#ffffff", 1.3, { map: ballTex() }));
    put(g, ball, 0, 0.64 * H, 0.2 * H);
  }
  return g;
}

/** The inflatable astronaut outside Poarta Acces 1, next to the south-west foot of the arch, in crowd barriers. */
export function buildAstronaut(ctx: BuildCtx): THREE.Object3D {
  const b = ctx.byId.get("nib-156");
  const root = new THREE.Group();
  if (!b) return root;
  const { g } = centred(b);
  const fig = astronautFigure({ height: 11.5, suit: "#eceef2", accent: "#c8283a", dark: "#4a4f5c", ball: true, lit: 0.22 });
  const X = 8.8, Z = 5.0;
  put(g, fig, X, 0, Z);
  // crowd barriers around its feet
  const fence = mat("#b9bec6", { rough: 0.4, metal: 0.6, map: barrierTex(), alphaTest: 0.5, side: THREE.DoubleSide });
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2;
    put(g, new THREE.Mesh(new THREE.PlaneGeometry(2.1, 1.1), fence), X + 2.6 * Math.cos(a), 0.6, Z + 2.6 * Math.sin(a), 0, Math.PI / 2 - a, 0);
  }
  root.add(g);
  return root;
}

/** Galvanised crowd-barrier panel (frame + vertical bars), cut out with alphaTest. */
export const barrierTex = () => canvasTexture("crowd-barrier", 128, 64, (g, w, h) => {
  g.clearRect(0, 0, w, h);
  g.fillStyle = "#ffffff";
  g.fillRect(0, 2, w, 5); g.fillRect(0, h - 14, w, 5); g.fillRect(0, 0, 5, h); g.fillRect(w - 5, 0, 5, h);
  for (let x = 10; x < w - 6; x += 9) g.fillRect(x, 4, 2, h - 16);
});

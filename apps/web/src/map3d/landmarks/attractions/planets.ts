// The inflatable planets of the planet park ("Muzeul planetelor") and the two geodesic domes.
// Look: printed inflatable balloons lit from inside at night, sitting on the lawn on a low ring, with visible seams
// (photos `Imagine Muzeul planetelor*.webp`). Sizes and positions are the official ones (data.sfere).
import * as THREE from "three";
import { canvasTexture, cyl, glow, mat } from "../../kit.ts";
import { fbm, mix, paintPixels, ramp, rgb, smooth } from "./paint.ts";
import type { RGB } from "./paint.ts";

export type Skin = "sun" | "jupiter" | "saturn" | "earth" | "mars" | "mercury" | "moon" | "venus" | "uranus" | "neptune" | "nibiru" | "tinted";

const TW = 512, TH = 256;

/** Seams of the inflatable: gores every 1/12 of the circumference and a ring at the equator. */
function seam(u: number, v: number, c: RGB): RGB {
  const gu = Math.abs(((u * 12) % 1) - 0.5) > 0.493;
  const gv = Math.abs(v - 0.5) < 0.003;
  return gu || gv ? mix(c, [255, 255, 255], 0.16) : c;
}

function craters(seed: number, n: number): { u: number; v: number; r: number }[] {
  const out: { u: number; v: number; r: number }[] = [];
  let s = seed;
  const r = () => { s = (s * 1103515245 + 12345) & 0x7fffffff; return s / 0x7fffffff; };
  for (let i = 0; i < n; i++) out.push({ u: r(), v: 0.15 + 0.7 * r(), r: 0.012 + 0.045 * r() ** 2 });
  return out;
}
function craterShade(list: { u: number; v: number; r: number }[], u: number, v: number): number {
  let k = 0;
  for (const c of list) {
    let du = Math.abs(u - c.u); if (du > 0.5) du = 1 - du;
    const d = Math.hypot(du * 2, v - c.v) / c.r;
    if (d < 1) k -= 0.22 * (1 - d * d);
    else if (d < 1.25) k += 0.12 * (1.25 - d) * 4;
  }
  return k;
}
const shadeBy = (c: RGB, k: number): RGB => (k >= 0 ? mix(c, [255, 255, 255], k) : mix(c, [0, 0, 0], -k));

/** Equirectangular texture of a planet skin (cached per skin + tint). */
export function skinTexture(skin: Skin, tint = "#999999"): THREE.Texture {
  return canvasTexture(`attr|planet|${skin}|${skin === "tinted" ? tint : ""}`, TW, TH, (g, w, h) => {
    const n1 = fbm(11 + skin.length * 31, 6, 4), n2 = fbm(97 + skin.length * 17, 10, 3), n3 = fbm(503, 3, 2);
    let f: (u: number, v: number) => RGB;
    if (skin === "sun") {
      const r = ramp([[0, "#b81d0a"], [0.38, "#e0420f"], [0.55, "#f26a12"], [0.7, "#fb9a22"], [0.82, "#ffc94a"], [1, "#fff0b0"]]);
      f = (u, v) => r(smooth(0.2, 0.85, n1(u, v) * 0.6 + n2(u * 1, v) * 0.55 - 0.08));
    } else if (skin === "jupiter") {
      const r = ramp([[0, "#f3ebdd"], [0.2, "#e2c8a6"], [0.35, "#c9946a"], [0.48, "#efe2cc"], [0.6, "#b9825a"], [0.72, "#e8d6bc"], [0.86, "#a8764f"], [1, "#efe6d6"]]);
      f = (u, v) => {
        const lat = v + (n1(u, v) - 0.5) * 0.07;
        let c = r((lat * 3.2) % 1);
        // great red spot
        let du = Math.abs(u - 0.3); if (du > 0.5) du = 1 - du;
        const e = Math.hypot(du / 0.07, (v - 0.64) / 0.045);
        if (e < 1) c = mix(c, rgb("#c0603a"), 0.85 * (1 - e * e) + 0.15);
        else if (e < 1.35) c = mix(c, rgb("#f0e3d0"), 0.5);
        return c;
      };
    } else if (skin === "saturn") {
      const r = ramp([[0, "#efe0bd"], [0.3, "#dcc390"], [0.5, "#f0e4c6"], [0.7, "#cfae78"], [1, "#efe0bd"]]);
      f = (u, v) => r(((v + (n1(u, v) - 0.5) * 0.04) * 4.5) % 1);
    } else if (skin === "venus") {
      const r = ramp([[0, "#d9b46a"], [0.45, "#ecd593"], [0.7, "#f6e8b8"], [1, "#fff6d8"]]);
      f = (u, v) => r(smooth(0.25, 0.8, n1(u, v * 0.6 + n2(u, v) * 0.3)));
    } else if (skin === "earth") {
      const ocean = ramp([[0, "#123f86"], [1, "#2d7cc7"]]);
      const land = ramp([[0, "#5c8a3c"], [0.5, "#7d8f45"], [1, "#b49a62"]]);
      f = (u, v) => {
        const e = n1(u, v) * 0.75 + n3(u, v) * 0.35;
        let c = e > 0.6 ? land(smooth(0.6, 0.8, e) + (n2(u, v) - 0.5) * 0.6) : ocean(n2(u, v));
        if (v < 0.07 || v > 0.93) c = rgb("#eef3f7");
        const cl = n2(u * 1, v * 1.4 % 1);
        if (cl > 0.56) c = mix(c, [246, 248, 250], smooth(0.56, 0.7, cl) * 0.85);
        return c;
      };
    } else if (skin === "mars") {
      const r = ramp([[0, "#a9502f"], [0.4, "#d7774a"], [0.7, "#ec9f73"], [1, "#f6c3a0"]]);
      f = (u, v) => {
        let c = r(n1(u, v) * 0.9 + 0.1 * n2(u, v));
        if (n2(u, v) > 0.62) c = mix(c, rgb("#8f412b"), 0.6);
        if (v < 0.05) c = rgb("#f4ece6");
        return c;
      };
    } else if (skin === "mercury" || skin === "moon") {
      const list = craters(skin === "moon" ? 77 : 41, 70);
      const r = skin === "moon" ? ramp([[0, "#8f8b86"], [1, "#d8d4ce"]]) : ramp([[0, "#5e5672"], [0.5, "#878099"], [1, "#b6b0c2"]]);
      f = (u, v) => shadeBy(r(n1(u, v) * 0.8 + 0.2 * n2(u, v)), craterShade(list, u, v));
    } else if (skin === "uranus") {
      const r = ramp([[0, "#b9e3ec"], [0.5, "#d6f1f4"], [1, "#eefafb"]]);
      f = (u, v) => r(0.35 + 0.4 * Math.sin(v * 9 + n1(u, v) * 2) * 0.5 + 0.25 * n1(u, v));
    } else if (skin === "neptune") {
      const r = ramp([[0, "#22359a"], [0.5, "#3a5bc4"], [0.8, "#5d82dc"], [1, "#a9c2f0"]]);
      f = (u, v) => r(((v + (n1(u, v) - 0.5) * 0.08) * 3) % 1 * 0.6 + n2(u, v) * 0.4);
    } else if (skin === "nibiru") {
      // magenta marble with pale pink and white swirls (photos 1 and 2)
      const base = ramp([[0, "#c8158a"], [0.5, "#e23ca6"], [0.8, "#ee7cc4"], [1, "#f6b2dc"]]);
      f = (u, v) => {
        const w = n1(u, v) * 2.2 + n2(u, v) * 1.2;
        const s = Math.sin((u * 9 + v * 5 + w) * Math.PI * 2);
        const s2 = Math.sin((u * 17 - v * 7 + w * 1.7) * Math.PI * 2);
        let c = base(n3(u, v) * 0.6 + 0.2 + 0.25 * smooth(0.2, 1, s));
        c = mix(c, rgb("#f07cc4"), 0.5 * smooth(0.75, 1, s2));
        if (s > 0.97) c = mix(c, rgb("#f9c2e3"), 0.35);
        return c;
      };
    } else {
      const t = rgb(tint);
      f = (u, v) => shadeBy(t, (n1(u, v) - 0.5) * 0.5 + Math.sin(v * 14 + n2(u, v) * 3) * 0.08);
    }
    paintPixels(g, w, h, (u, v) => seam(u, v, f(u, v)));
  });
}

/**
 * Spheres whose look is read from the photos rather than from the colour: the biggest sphere of the eastern group
 * is the Sun (`Imagine Muzeul planetelor 3.webp`: the largest balloon), and the big red one next to the Earth is Mars
 * (`Imagine Muzeul planetelor.webp`: Earth and Mars side by side, seen from the NIBIRU planet).
 */
const SKIN_BY_ID: Record<string, Skin> = { "p3-027": "sun", "p3-023": "mars", "p3-029": "jupiter", "p3-028": "saturn" };

/** Look of an official sphere, chosen from its official colour (the widget colours stand for the planets). */
export function skinFor(color: string | null, diameter: number, id = ""): Skin {
  if (SKIN_BY_ID[id]) return SKIN_BY_ID[id];
  switch ((color ?? "").toLowerCase()) {
    case "#c1440e": case "#c94b4b": case "#b03030": return "mars";
    case "#8c7853": case "#757575": return "mercury";
    case "#d9b87c": return "saturn";
    case "#c88a4a": return "jupiter";
    case "#a7850c": return diameter >= 5 ? "jupiter" : "saturn";
    case "#bfb8b0": return "moon";
    case "#3f54ba": return "neptune";
    case "#7fd4d4": case "#3aacf2": return "uranus";
    case "#2e6fb8": case "#257e34": return "earth";
    case "#fe2a2a": return "sun";
    case "#e4e186": return "venus";
    default: return "tinted";
  }
}

/**
 * An inflatable planet of diameter d on its low base ring, origin on the ground at its centre.
 * Lit from inside (glow), so it shines at night like in the photos.
 */
export function planet(d: number, skin: Skin, tint = "#999999", seg = 36): THREE.Group {
  const g = new THREE.Group();
  const r = d / 2, lift = 0.12;
  const ball = new THREE.Mesh(new THREE.SphereGeometry(r, seg, Math.round(seg * 0.6)), glow("#ffffff", 0.75, { map: skinTexture(skin, tint) }));
  ball.position.y = r + lift;
  ball.rotation.y = (d * 1.7) % (Math.PI * 2); // not every print shows the same side
  g.add(ball);
  const ring = cyl(Math.max(0.5, r * 0.42), 0.16, mat("#d9d6cf", { rough: 0.6 }), 24);
  g.add(ring);
  const foot = cyl(Math.max(0.55, r * 0.45), 0.04, mat("#9a978f"), 24);
  g.add(foot);
  return g;
}

/**
 * The pink NIBIRU planet with its lit letters (`Imagine Muzeul planetelor.webp`, `… 2.webp`): a magenta marbled
 * balloon (official 3D map: radius 2.7 m) sitting on a low ring, and in front of it the word NIBIRU in warm white
 * light-box letters (~1.25 m) on a black plinth. Origin at the official point; the letters face +Z.
 */
export function nibiruPlanet(): THREE.Group {
  const g = new THREE.Group();
  g.add(planet(5.4, "nibiru", "#e0248f", 48));
  const plinth = new THREE.Mesh(new THREE.BoxGeometry(7.4, 0.35, 0.9), mat("#141414", { rough: 0.6 }));
  plinth.position.set(0, 0.175, 4.0);
  g.add(plinth);
  const word = "NIBIRU", lh = 1.25, lw = [0.95, 0.4, 0.9, 0.4, 0.92, 0.95];
  const total = lw.reduce((a, b) => a + b, 0) + 0.25 * (word.length - 1);
  let x = -total / 2;
  for (let i = 0; i < word.length; i++) {
    const w = lw[i];
    const tex = letterTexture(word[i]);
    const face = new THREE.Mesh(new THREE.PlaneGeometry(w, lh), glow("#ffffff", 1.6, { map: tex }));
    face.material.transparent = false;
    face.material.alphaTest = 0.5;
    face.position.set(x + w / 2, 0.35 + lh / 2, 4.21);
    face.userData.noShadow = true;
    g.add(face);
    // the same glyph a little behind, unlit: the letters' sides
    const back = new THREE.Mesh(new THREE.PlaneGeometry(w, lh), mat("#d8d2c6", { map: tex, alphaTest: 0.5, side: THREE.DoubleSide }));
    back.position.set(x + w / 2, 0.35 + lh / 2, 4.05);
    g.add(back);
    x += w + 0.25;
  }
  return g;
}

function letterTexture(ch: string) {
  return canvasTexture(`attr|nibiru-letter|${ch}`, 128, 160, (gc, w, h) => {
    gc.clearRect(0, 0, w, h);
    gc.fillStyle = "#fffaf0";
    gc.textAlign = "center";
    gc.textBaseline = "middle";
    gc.font = `700 ${Math.round(h * 0.98)}px Arial, Helvetica, sans-serif`;
    gc.fillText(ch, w / 2, h * 0.54);
  });
}

/** Triangulated hemisphere: `rings` rows of `n` vertices, alternate rows offset by half a step, closed by a fan. */
function geodesicGeometry(r: number, n = 15, rings = 5): THREE.BufferGeometry {
  const pos: number[] = [];
  const at = (k: number, i: number): [number, number, number] => {
    if (k >= rings) return [0, r, 0];
    const el = (k / rings) * (Math.PI / 2), az = ((i + (k % 2) * 0.5) / n) * Math.PI * 2;
    return [r * Math.cos(el) * Math.sin(az), r * Math.sin(el), r * Math.cos(el) * Math.cos(az)];
  };
  // counter-clockwise seen from outside
  const tri = (a: number[], b: number[], c: number[]) => pos.push(...a, ...b, ...c);
  for (let k = 0; k < rings; k++) {
    for (let i = 0; i < n; i++) {
      const a0 = at(k, i), a1 = at(k, i + 1);
      if (k === rings - 1) { tri(a0, a1, at(rings, 0)); continue; }
      const b0 = at(k + 1, i), b1 = at(k + 1, i + 1);
      if (k % 2 === 0) { tri(a0, a1, b0); tri(a1, b1, b0); } // upper row sits half a step to the right
      else { tri(a0, a1, b1); tri(a0, b1, b0); } // upper row sits half a step to the left
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.computeVertexNormals();
  return g;
}

/** Geodesic dome (white-cream panels on a triangulated frame), radius r, origin at the ground centre. */
export function geodesicDome(r: number): THREE.Group {
  const g = new THREE.Group();
  const geo = geodesicGeometry(r);
  const shell = new THREE.Mesh(geo, mat("#efe8d8", { rough: 0.75, flat: true }));
  g.add(shell);
  const edges = new THREE.LineSegments(new THREE.EdgesGeometry(geo, 1), new THREE.LineBasicMaterial({ color: "#a98e62" }));
  edges.scale.setScalar(1.004);
  g.add(edges);
  // entrance on +Z: a short arched tunnel (half cylinder along Z) with a dark door
  const tl = 1.8, tr = 1.2;
  const tgeo = new THREE.CylinderGeometry(tr, tr, tl, 12, 1, true, -Math.PI / 2, Math.PI);
  tgeo.rotateX(-Math.PI / 2);
  const tunnel = new THREE.Mesh(tgeo, mat("#e6dece", { rough: 0.8, side: THREE.DoubleSide }));
  tunnel.position.set(0, 0.6, r - 0.4 + tl / 2);
  g.add(tunnel);
  const sides = new THREE.Mesh(new THREE.BoxGeometry(tr * 2, 0.6, tl), mat("#e6dece", { rough: 0.8 }));
  sides.position.set(0, 0.3, r - 0.4 + tl / 2);
  g.add(sides);
  const door = new THREE.Mesh(new THREE.PlaneGeometry(1.4, 1.65), mat("#2a2622"));
  door.position.set(0, 0.85, r - 0.39 + tl);
  g.add(door);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(r * 0.998, 0.09, 6, 40), mat("#b89a6a"));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.09;
  g.add(ring);
  return g;
}

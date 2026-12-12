// Shared helpers of the ground, the surroundings, the trees and the sky ("mediu"): procedural canvas textures,
// flat geometry in the festival frame with UVs in metres, the ground material (large-scale colour variation plus a
// horizon haze that matches the sky), and tests against the official data so decor never lands on the festival.
import * as THREE from "three";
import type { WebGLProgramParametersWithUniforms } from "three";
import { fromPx, pointInRing } from "./frame.ts";
import { canvasTexture, rand } from "./kit.ts";
import type { MapAlign, Pt, Ring, SceneData } from "./types.ts";

// ---------- small maths ----------

export type RGB = [number, number, number];
/** "#rrggbb" -> 0..255 sRGB triple (no colour management: canvas pixels are sRGB). */
export const rgb = (hex: string): RGB => {
  const n = parseInt(hex.slice(1), 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
};
const smooth = (t: number) => t * t * (3 - 2 * t);
const c255 = (v: number) => (v < 0 ? 0 : v > 255 ? 255 : v);
export const mix3 = (a: RGB, b: RGB, t: number): RGB => [a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t];

/**
 * Tileable value noise, w x h values in 0..1: a weighted sum of octaves, each `cells` cells across the width
 * (an integer, so the result repeats seamlessly).
 */
export function tileNoise(w: number, h: number, seed: number, octaves: [number, number][]): Float32Array {
  const out = new Float32Array(w * h);
  let total = 0;
  octaves.forEach(([cells, amp], k) => {
    total += amp;
    const r = rand(seed * 977 + k * 131 + 7);
    const cx = Math.max(1, cells), cy = Math.max(1, Math.round((cells * h) / w));
    const grid = new Float32Array(cx * cy);
    for (let i = 0; i < grid.length; i++) grid[i] = r();
    for (let y = 0; y < h; y++) {
      const fy = (y / h) * cy, y0 = Math.floor(fy), ty = smooth(fy - y0);
      const ra = (y0 % cy) * cx, rb = ((y0 + 1) % cy) * cx;
      for (let x = 0; x < w; x++) {
        const fx = (x / w) * cx, x0 = Math.floor(fx), tx = smooth(fx - x0);
        const a = x0 % cx, b = (x0 + 1) % cx;
        const top = grid[ra + a] + (grid[ra + b] - grid[ra + a]) * tx;
        const bot = grid[rb + a] + (grid[rb + b] - grid[rb + a]) * tx;
        out[y * w + x] += (top + (bot - top) * ty) * amp;
      }
    }
  });
  for (let i = 0; i < out.length; i++) out[i] /= total;
  return out;
}

/** Multiplies every pixel by (1 + grain noise + `noise` field), keeping the hue. */
function grain(g: CanvasRenderingContext2D, w: number, h: number, seed: number, amount: number, noise?: Float32Array, noiseAmt = 0) {
  const img = g.getImageData(0, 0, w, h), d = img.data, r = rand(seed);
  for (let i = 0; i < w * h; i++) {
    const k = 1 + (r() - 0.5) * amount + (noise ? (noise[i] - 0.5) * noiseAmt : 0);
    d[i * 4] = c255(d[i * 4] * k);
    d[i * 4 + 1] = c255(d[i * 4 + 1] * k);
    d[i * 4 + 2] = c255(d[i * 4 + 2] * k);
  }
  g.putImageData(img, 0, 0);
}

/** A texture painted pixel by pixel. `f` writes the sRGB colour of (x, y) into `out`. Cached by key (kit.ts). */
function pixelTexture(key: string, w: number, h: number, f: (x: number, y: number, i: number, out: RGB) => void): THREE.CanvasTexture {
  return canvasTexture(key, w, h, (g) => {
    const img = g.createImageData(w, h), d = img.data, c: RGB = [0, 0, 0];
    for (let y = 0, i = 0; y < h; y++) {
      for (let x = 0; x < w; x++, i++) {
        f(x, y, i, c);
        d[i * 4] = c255(c[0]); d[i * 4 + 1] = c255(c[1]); d[i * 4 + 2] = c255(c[2]); d[i * 4 + 3] = 255;
      }
    }
    g.putImageData(img, 0, 0);
  });
}

const css = (c: RGB, k = 1) => `rgb(${c255(c[0] * k) | 0},${c255(c[1] * k) | 0},${c255(c[2] * k) | 0})`;

// ---------- ground textures (one tile each; `tile` = its size in metres) ----------

export interface GroundTex { tex: THREE.Texture; tile: number }

/** Mown lawn (the official grass surfaces). */
export function texGrass(): GroundTex {
  const W = 256, n1 = tileNoise(W, W, 11, [[64, 1]]), n2 = tileNoise(W, W, 12, [[16, 1], [8, 0.6]]), n3 = tileNoise(W, W, 13, [[5, 1]]);
  const dark = rgb("#5a8a3c"), light = rgb("#8ab35a"), dry = rgb("#a3a85e"), r = rand(14);
  const tex = pixelTexture("env|grass", W, W, (_x, _y, i, o) => {
    const v = 0.45 * n1[i] + 0.4 * n2[i] + 0.15 * r();
    const c = mix3(mix3(dark, light, smooth(Math.min(1, Math.max(0, v * 1.4 - 0.2)))), dry, Math.max(0, n3[i] - 0.62) * 0.9);
    o[0] = c[0]; o[1] = c[1]; o[2] = c[2];
  });
  return { tex, tile: 3 };
}

/** Dry, trampled grass (the camping field, the fields around the site). */
export function texDryGrass(): GroundTex {
  const W = 256, n1 = tileNoise(W, W, 21, [[48, 1]]), n2 = tileNoise(W, W, 22, [[12, 1], [6, 0.8]]), n3 = tileNoise(W, W, 23, [[4, 1]]);
  const straw = rgb("#b8a670"), pale = rgb("#cdbd8a"), green = rgb("#8d9658"), soil = rgb("#9c8466"), r = rand(24);
  const tex = pixelTexture("env|drygrass", W, W, (_x, _y, i, o) => {
    let c = mix3(straw, pale, smooth(Math.min(1, Math.max(0, n1[i] * 1.3 - 0.15))));
    c = mix3(c, green, Math.max(0, n2[i] - 0.5) * 1.3);
    c = mix3(c, soil, Math.max(0, n3[i] - 0.66) * 1.6);
    const k = 0.9 + 0.2 * r();
    o[0] = c[0] * k; o[1] = c[1] * k; o[2] = c[2] * k;
  });
  return { tex, tile: 6 };
}

/** Rectangular paving stones in running bond: rows of `rows` stones, `cols` stones per row, joint colour. */
function paverTexture(key: string, size: number, cols: number, rows: number, base: RGB, joint: RGB, vary: number, seed: number, stack = false, warm = 0): THREE.CanvasTexture {
  return canvasTexture(key, size, size, (g, w, h) => {
    g.fillStyle = css(joint);
    g.fillRect(0, 0, w, h);
    const r = rand(seed), cw = w / cols, rh = h / rows, gap = Math.max(1, size / 256);
    for (let row = 0; row < rows; row++) {
      const off = stack ? 0 : (row % 2) * cw * 0.5;
      for (let col = -1; col < cols; col++) {
        const k = 1 + (r() - 0.5) * vary, t = (r() - 0.5) * warm;
        g.fillStyle = `rgb(${c255(base[0] * k * (1 + t)) | 0},${c255(base[1] * k) | 0},${c255(base[2] * k * (1 - t)) | 0})`;
        g.fillRect(col * cw + off + gap * 0.5, row * rh + gap * 0.5, cw - gap, rh - gap);
      }
    }
    grain(g, w, h, seed + 1, 0.07, tileNoise(w, h, seed + 2, [[24, 1], [8, 1]]), 0.08);
  });
}

/** The promenade: light grey-beige concrete pavers, 40 x 20 cm, running bond (photos of the promenade). */
export function texPavers(): GroundTex {
  return { tex: paverTexture("env|pavers", 512, 6, 12, rgb("#bcb7ae"), rgb("#8c8780"), 0.13, 31, false, 0.04), tile: 2.4 };
}
/** Plazas: the same pavers, laid as 40 x 40 cm squares, a little lighter. */
export function texPlaza(): GroundTex {
  return { tex: paverTexture("env|plaza", 512, 6, 6, rgb("#c9c3b7"), rgb("#9a948b"), 0.1, 41, true, 0.03), tile: 2.4 };
}
/** Brick-red pavers at Poarta Acces 1 (photo of the entrance). */
export function texBrick(): GroundTex {
  return { tex: paverTexture("env|brick", 256, 8, 16, rgb("#a8644a"), rgb("#7d6457"), 0.2, 51, false, 0.08), tile: 1.6 };
}

/** Asphalt with light and dark aggregate. */
export function texAsphalt(): GroundTex {
  const W = 256, n = tileNoise(W, W, 61, [[32, 1], [8, 1]]), r = rand(62), base = rgb("#55565a");
  const tex = pixelTexture("env|asphalt", W, W, (_x, _y, i, o) => {
    const s = r();
    const k = 0.9 + 0.18 * n[i] + (s > 0.97 ? 0.35 : s < 0.04 ? -0.22 : (s - 0.5) * 0.1);
    o[0] = base[0] * k; o[1] = base[1] * k; o[2] = base[2] * k * 1.02;
  });
  return { tex, tile: 4 };
}

/** Light grey gravel (the amusement park, photo of the rides at night). */
export function texGravel(): GroundTex {
  const tex = canvasTexture("env|gravel", 256, 256, (g, w, h) => {
    g.fillStyle = css(rgb("#aaa69c"));
    g.fillRect(0, 0, w, h);
    const r = rand(71);
    for (let k = 0; k < 2600; k++) {
      const x = r() * w, y = r() * h, rx = 1.2 + r() * 3, ry = rx * (0.6 + r() * 0.4), a = r() * Math.PI;
      const v = 150 + r() * 95, warm = (r() - 0.5) * 18;
      g.fillStyle = `rgb(${c255(v + warm) | 0},${c255(v) | 0},${c255(v - warm * 0.6) | 0})`;
      for (const dx of [-w, 0, w]) for (const dy of [-h, 0, h]) {
        if (x + dx < -6 || x + dx > w + 6 || y + dy < -6 || y + dy > h + 6) continue;
        g.beginPath();
        g.ellipse(x + dx, y + dy, rx, ry, a, 0, Math.PI * 2);
        g.fill();
      }
    }
    grain(g, w, h, 72, 0.06);
  });
  return { tex, tile: 2 };
}

/** Fine sand with faint ripples. `wet` = the darker band at the waterline. */
export function texSand(): GroundTex {
  const W = 256, n = tileNoise(W, W, 81, [[48, 1], [12, 0.7]]), wv = tileNoise(W, W, 82, [[4, 1]]), r = rand(83), base = rgb("#e2d1a6");
  const tex = pixelTexture("env|sand", W, W, (x, y, i, o) => {
    const ripple = Math.sin(((x + wv[i] * 60) / W) * Math.PI * 2 * 7 + (y / W) * Math.PI * 2);
    const k = 0.93 + 0.1 * n[i] + 0.025 * ripple + (r() - 0.5) * 0.08;
    o[0] = base[0] * k; o[1] = base[1] * k; o[2] = base[2] * k;
  });
  return { tex, tile: 4 };
}

/** Grey composite decking boards of the terraces (photo at Pizza Mafia): boards run along u. */
export function texDeck(): GroundTex {
  const tex = canvasTexture("env|deck", 256, 256, (g, w, h) => {
    const boards = 12, bh = h / boards, r = rand(91);
    g.fillStyle = "rgb(74,70,66)";
    g.fillRect(0, 0, w, h);
    for (let b = 0; b < boards; b++) {
      const joint = r() * w, k = 0.92 + r() * 0.14;
      const col = (s: number) => `rgb(${c255(156 * s) | 0},${c255(149 * s) | 0},${c255(140 * s) | 0})`;
      g.fillStyle = col(k);
      g.fillRect(0, b * bh + 1, w, bh - 2);
      g.fillStyle = col(k * 0.96);
      g.fillRect(joint, b * bh + 1, w, bh - 2); // the second board of the row, butt joint at `joint`
      g.fillStyle = "rgb(84,80,76)";
      g.fillRect(joint, b * bh, 1.5, bh);
    }
    grain(g, w, h, 92, 0.05, tileNoise(w, h, 93, [[64, 1]]), 0.06);
  });
  return { tex, tile: 1.68 };
}

/** Concrete slabs 3 x 3 m with joints and stains. */
export function texConcrete(): GroundTex {
  const W = 256, n = tileNoise(W, W, 101, [[24, 1], [6, 1]]), r = rand(102), base = rgb("#c6c3bb");
  const tex = pixelTexture("env|concrete", W, W, (x, y, i, o) => {
    const joint = x < 2 || y < 2 ? 0.8 : 1;
    const k = joint * (0.9 + 0.16 * n[i] + (r() - 0.5) * 0.05);
    o[0] = base[0] * k; o[1] = base[1] * k; o[2] = base[2] * k;
  });
  return { tex, tile: 3 };
}

/** Grey-brown track ballast. */
export function texBallast(): GroundTex {
  const tex = canvasTexture("env|ballast", 256, 256, (g, w, h) => {
    g.fillStyle = "rgb(118,110,102)";
    g.fillRect(0, 0, w, h);
    const r = rand(111);
    for (let k = 0; k < 3000; k++) {
      const x = r() * w, y = r() * h, s = 1 + r() * 2.6, v = 95 + r() * 80;
      g.fillStyle = `rgb(${v | 0},${(v * 0.95) | 0},${(v * 0.9) | 0})`;
      g.fillRect(((x % w) + w) % w, ((y % h) + h) % h, s, s * (0.7 + r() * 0.5));
    }
  });
  return { tex, tile: 2 };
}

/**
 * Two railway tracks on ballast, as a strip: u runs across the strip (0..1 over `width` metres), v along it
 * (one tile = 4 sleepers, 2.48 m). Tracks at +-1.25 m from the axis, rails +-0.7175 m from the track centre.
 */
export function texTracks(width: number): GroundTex {
  const W = 512, H = 256, along = 2.48;
  const tex = canvasTexture(`env|tracks|${width.toFixed(2)}`, W, H, (g) => {
    const px = W / width, py = H / along;
    g.fillStyle = "rgb(112,104,96)";
    g.fillRect(0, 0, W, H);
    const r = rand(121);
    for (let k = 0; k < 6000; k++) {
      const v = 90 + r() * 85, s = 1 + r() * 2.4;
      g.fillStyle = `rgb(${v | 0},${(v * 0.95) | 0},${(v * 0.9) | 0})`;
      g.fillRect(r() * W, r() * H, s, s);
    }
    for (const axis of [-1.25, 1.25]) {
      const cx = (width / 2 + axis) * px;
      for (let s = 0; s < 4; s++) {
        const y = (s + 0.5) * 0.62 * py;
        g.fillStyle = "rgb(168,163,155)";
        g.fillRect(cx - 1.2 * px, y - 0.13 * py, 2.4 * px, 0.26 * py);
        g.fillStyle = "rgb(140,136,129)";
        g.fillRect(cx - 1.2 * px, y + 0.1 * py, 2.4 * px, 0.03 * py);
      }
      for (const side of [-0.7175, 0.7175]) {
        const x = cx + side * px;
        g.fillStyle = "rgb(88,78,70)";
        g.fillRect(x - 0.045 * px, 0, 0.09 * px, H);
        g.fillStyle = "rgb(196,194,190)";
        g.fillRect(x - 0.018 * px, 0, 0.036 * px, H);
      }
    }
  });
  return { tex, tile: along };
}

/** A two-lane road: u across (0..1 over the road width), v along (one tile = 9 m: 3 m dash, 6 m gap). */
export function texRoad(): GroundTex {
  const W = 128, H = 256;
  const tex = canvasTexture("env|road", W, H, (g) => {
    g.fillStyle = "rgb(84,85,89)";
    g.fillRect(0, 0, W, H);
    const r = rand(131);
    for (let k = 0; k < 2500; k++) {
      const v = 60 + r() * 70;
      g.fillStyle = `rgb(${v | 0},${v | 0},${(v + 3) | 0})`;
      g.fillRect(r() * W, r() * H, 1, 1);
    }
    g.fillStyle = "rgb(225,225,218)";
    g.fillRect(W * 0.04, 0, W * 0.025, H);
    g.fillRect(W * 0.935, 0, W * 0.025, H);
    g.fillRect(W * 0.49, 0, W * 0.02, H / 3);
  });
  return { tex, tile: 9 };
}

/** Small ripples of the sea as a tangent-space normal map (tile ~ 22 m). */
export function texSeaNormal(): THREE.Texture {
  const W = 256, n1 = tileNoise(W, W, 141, [[12, 1], [24, 0.5]]), n2 = tileNoise(W, W, 142, [[40, 1]]);
  const hgt = new Float32Array(W * W);
  for (let y = 0, i = 0; y < W; y++) for (let x = 0; x < W; x++, i++) {
    hgt[i] = 0.55 * Math.sin(((x * 3 + y * 1) / W) * Math.PI * 2 + n1[i] * 5) + 0.35 * Math.sin(((x * -2 + y * 5) / W) * Math.PI * 2 + n2[i] * 4) + 0.5 * n1[i] + 0.25 * n2[i];
  }
  const t = pixelTexture("env|seanormal", W, W, (x, y, _i, o) => {
    const at = (xx: number, yy: number) => hgt[((yy + W) % W) * W + ((xx + W) % W)];
    const dx = (at(x + 1, y) - at(x - 1, y)) * 2.2, dy = (at(x, y + 1) - at(x, y - 1)) * 2.2;
    const l = Math.hypot(dx, dy, 1);
    o[0] = (-dx / l * 0.5 + 0.5) * 255; o[1] = (-dy / l * 0.5 + 0.5) * 255; o[2] = (1 / l * 0.5 + 0.5) * 255;
  });
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

/** Large-scale brightness variation shared by all ground materials (breaks the tiling seen from far away). */
export function texMacro(): THREE.Texture {
  const W = 256, n = tileNoise(W, W, 151, [[3, 1], [6, 0.8], [13, 0.5], [27, 0.3]]);
  const t = pixelTexture("env|macro", W, W, (_x, _y, i, o) => {
    const v = Math.min(255, Math.max(0, (0.5 + (n[i] - 0.5) * 1.8) * 255));
    o[0] = v; o[1] = v; o[2] = v;
  });
  t.colorSpace = THREE.NoColorSpace;
  return t;
}

// ---------- the horizon haze, shared by the ground and the sky ----------

/**
 * Uniforms of the haze: the far ground and the sea fade into the colour of the sky at the horizon, which is
 * brighter towards the light (the planet at sunset) and shows a glitter column under it on the water. The sky
 * dome (lighting.ts) uses the same function below the horizon, so the end of the ground meets the sky without a
 * seam. One set per festival: ground.ts creates it, lighting.ts finds it (userData.mediuHaze) and sets it.
 */
export interface HazeUniforms {
  [name: string]: THREE.IUniform;
  /** View depth (world units) where the haze starts and where it is complete. */
  uHzNear: THREE.IUniform<number>;
  uHzFar: THREE.IUniform<number>;
  uHzBase: THREE.IUniform<THREE.Color>;
  uHzGlow: THREE.IUniform<THREE.Color>;
  uHzStreak: THREE.IUniform<THREE.Color>;
  /** World direction towards the light / the planet. */
  uHzSun: THREE.IUniform<THREE.Vector3>;
  uSkyZen: THREE.IUniform<THREE.Color>;
  /** Colour of the planet's disc seen in the water, and the cosine of its angular radius. */
  uHzDisc: THREE.IUniform<THREE.Color>;
  uHzDiscCos: THREE.IUniform<number>;
}

export function createHaze(): HazeUniforms {
  return {
    uHzNear: { value: 1500 }, uHzFar: { value: 9000 },
    uHzBase: { value: new THREE.Color("#cfe2ef") }, uHzGlow: { value: new THREE.Color(0, 0, 0) },
    uHzStreak: { value: new THREE.Color(0, 0, 0) }, uHzSun: { value: new THREE.Vector3(0, 1, 0) },
    uSkyZen: { value: new THREE.Color("#5d9fd8") }, uHzDisc: { value: new THREE.Color(0, 0, 0) }, uHzDiscCos: { value: 1 },
  };
}

/** GLSL of the haze (declares the uniforms of HazeUniforms). Colours are linear. */
export const HAZE_GLSL = /* glsl */ `
uniform float uHzNear;
uniform float uHzFar;
uniform vec3 uHzBase;
uniform vec3 uHzGlow;
uniform vec3 uHzStreak;
uniform vec3 uHzSun;
uniform vec3 uSkyZen;
uniform vec3 uHzDisc;
uniform float uHzDiscCos;
float hzAz(vec3 d) {
  float la = length(d.xz), ls = length(uHzSun.xz);
  return (la > 1e-5 && ls > 1e-5) ? max(dot(d.xz, uHzSun.xz) / (la * ls), 0.0) : 0.0;
}
// Colour of the far land / sea looking along d. water = 1 adds the glitter column under the planet.
vec3 hzHorizon(vec3 d, float water) {
  float c = hzAz(d);
  return uHzBase + uHzGlow * pow(c, 6.0) + water * uHzStreak * (pow(c, 90.0) + 1.5 * pow(c, 1200.0));
}
// The sky seen in the water along r: gradient, glow around the light, the planet's disc.
vec3 hzSky(vec3 r) {
  float e = clamp(r.y, 0.0, 1.0);
  vec3 col = mix(uHzBase + uHzGlow * pow(hzAz(r), 6.0), uSkyZen, pow(e, 0.5));
  float c = max(dot(r, uHzSun), 0.0);
  col += uHzGlow * (0.45 * pow(c, 12.0) + 0.8 * pow(c, 160.0));
  col += uHzDisc * smoothstep(uHzDiscCos - 0.003, uHzDiscCos + 0.001, c);
  return col;
}
`;

// ---------- the ground material ----------

const GROUND_VERT = /* glsl */ `
varying vec2 vMacroUv;
varying vec3 vHzWorld;
varying float vHzDepth;
uniform float uMacroScale;
`;
const GROUND_FRAG = /* glsl */ `
varying vec2 vMacroUv;
varying vec3 vHzWorld;
varying float vHzDepth;
uniform sampler2D uMacro;
uniform float uMacroAmp;
uniform float uReflect;
${HAZE_GLSL}
`;
const HAZE_APPLY = /* glsl */ `
{
  vec3 hzV = vHzWorld - cameraPosition;
  vec3 hzD = isOrthographic ? normalize(vec3(-viewMatrix[0][2], -viewMatrix[1][2], -viewMatrix[2][2])) : normalize(hzV);
  #ifdef MEDIU_WATER
    vec3 hzN = inverseTransformDirection(normal, viewMatrix);
    float hzF = 0.02 + 0.98 * pow(1.0 - clamp(dot(-hzD, hzN), 0.0, 1.0), 5.0);
    gl_FragColor.rgb = mix(gl_FragColor.rgb, hzSky(reflect(hzD, hzN)), hzF * uReflect);
    float hzWater = 1.0;
  #else
    float hzWater = 0.0;
  #endif
  float hzK = isOrthographic ? 0.0 : smoothstep(uHzNear, uHzFar, vHzDepth);
  gl_FragColor.rgb = mix(gl_FragColor.rgb, hzHorizon(hzD, hzWater), hzK);
}
`;

/** One shared function, so every ground material compiles to the same program (three.js caches by its source). */
function groundCompile(this: THREE.Material, shader: WebGLProgramParametersWithUniforms) {
  Object.assign(shader.uniforms, this.userData.mediuUniforms as Record<string, THREE.IUniform>);
  shader.vertexShader = GROUND_VERT + shader.vertexShader
    .replace("#include <begin_vertex>", "#include <begin_vertex>\n\tvMacroUv = position.xz * uMacroScale;")
    .replace("#include <project_vertex>", "#include <project_vertex>\n\tvHzWorld = (modelMatrix * vec4(transformed, 1.0)).xyz;\n\tvHzDepth = -mvPosition.z;");
  shader.fragmentShader = GROUND_FRAG + shader.fragmentShader
    .replace("#include <map_fragment>", "#include <map_fragment>\n\tdiffuseColor.rgb *= 1.0 + uMacroAmp * (texture2D(uMacro, vMacroUv).r - 0.5) * 2.0;")
    .replace("#include <opaque_fragment>", "#include <opaque_fragment>\n" + HAZE_APPLY);
}

export interface GroundMatOpts {
  map: THREE.Texture;
  /** Multiplies the map (sRGB hex). */
  color?: string;
  rough?: number;
  /** Strength of the large-scale variation, 0..0.3. */
  macro?: number;
  /** Size of one macro tile, metres. */
  macroSize?: number;
  vertexColors?: boolean;
  /** Water: reflects the sky (fresnel), normal map, glitter column in the haze. */
  water?: { normalMap: THREE.Texture; normalScale: number };
}

/**
 * A material for a flat ground layer, drawn painter-style: it writes no depth (no flicker between coplanar layers,
 * nothing it hides), it is drawn in renderOrder, and it fades into the sky's haze far away instead of using the
 * scene fog. A new material per call, so the material ids follow the order of creation (they also order meshes
 * whose renderOrder is equal).
 */
export function groundMaterial(haze: HazeUniforms, macroTex: THREE.Texture, o: GroundMatOpts): THREE.MeshStandardMaterial {
  const m = new THREE.MeshStandardMaterial({
    map: o.map, color: o.color ?? "#ffffff", roughness: o.rough ?? 0.95, metalness: 0,
    depthWrite: false, fog: false, vertexColors: !!o.vertexColors,
    normalMap: o.water?.normalMap ?? null,
  });
  if (o.water) {
    m.normalScale.setScalar(o.water.normalScale);
    m.defines = { MEDIU_WATER: "" };
  }
  m.userData.mediuUniforms = {
    ...haze,
    uMacro: { value: macroTex }, uMacroAmp: { value: o.macro ?? 0.12 }, uMacroScale: { value: 1 / (o.macroSize ?? 170) },
    uReflect: { value: o.water ? 1 : 0 },
  };
  m.onBeforeCompile = groundCompile;
  return m;
}

/**
 * Keeps the haze in step with the scene: the same distances as the scene's fog when it has one (so the ground
 * fades like the models), otherwise a default in metres; never beyond the camera's far plane, where the sky
 * dome takes over with the same colour.
 */
export function hazeUpdater(haze: HazeUniforms): THREE.Object3D["onBeforeRender"] {
  const s = new THREE.Vector3();
  return function (this: THREE.Object3D, _r, scene, camera) {
    const cam = camera as THREE.PerspectiveCamera;
    const U = s.setFromMatrixScale(this.matrixWorld).x || 1;
    let near = 1600 * U, far = 12000 * U;
    const fog = scene.fog as THREE.Fog | null;
    if (fog && (fog as THREE.Fog).isFog) { near = fog.near; far = fog.far; }
    if (cam.far) { far = Math.min(far, cam.far * 0.97); near = Math.min(near, far * 0.6); }
    haze.uHzNear.value = near;
    haze.uHzFar.value = far;
  };
}

/** Frees a material of ours (and its own textures, not the cached ones) when its geometry is disposed. */
export function disposeWithGeometry(mesh: THREE.Mesh, extra: { dispose(): void }[] = []) {
  const m = mesh.material as THREE.Material;
  mesh.geometry.addEventListener("dispose", () => { m.dispose(); extra.forEach((x) => x.dispose()); });
}

// ---------- flat geometry ----------

/**
 * Collects flat triangles in the festival frame (x = east, y = up, z = south) with UVs and optional vertex colours;
 * one builder per mesh. Rings are official metres [east, north]; any winding.
 */
export class FlatBuilder {
  pos: number[] = [];
  uv: number[] = [];
  col: number[] | null;
  constructor(withColor = false) {
    this.col = withColor ? [] : null;
  }
  get empty() { return this.pos.length === 0; }

  /** A triangle (official metres); faces up whatever the order of its points. */
  tri(a: Pt, b: Pt, c: Pt, uvf: (e: number, n: number) => [number, number], h = 0, color?: THREE.Color | ((e: number, n: number) => THREE.Color)) {
    const area = (b[0] - a[0]) * (c[1] - a[1]) - (c[0] - a[0]) * (b[1] - a[1]);
    if (Math.abs(area) < 1e-9) return;
    const pts = area > 0 ? [a, b, c] : [a, c, b];
    for (const p of pts) {
      this.pos.push(p[0], h, -p[1]);
      const t = uvf(p[0], p[1]);
      this.uv.push(t[0], t[1]);
      if (this.col) {
        const k = typeof color === "function" ? color(p[0], p[1]) : color ?? WHITE;
        this.col.push(k.r, k.g, k.b);
      }
    }
  }

  /** A polygon with holes. */
  poly(outer: Ring, holes: Ring[], uvf: (e: number, n: number) => [number, number], h = 0, color?: THREE.Color | ((e: number, n: number) => THREE.Color)) {
    const clean = (r: Ring) => r.filter((p, i) => { const q = r[(i + 1) % r.length]; return Math.hypot(p[0] - q[0], p[1] - q[1]) > 1e-6; });
    const o = clean(outer);
    if (o.length < 3) return;
    const hs = holes.map(clean).filter((r) => r.length >= 3);
    const v2 = (r: Ring) => r.map((p) => new THREE.Vector2(p[0], p[1]));
    const all: Pt[] = [...o, ...hs.flat()];
    const tris = THREE.ShapeUtils.triangulateShape(v2(o), hs.map(v2));
    for (const [a, b, c] of tris) this.tri(all[a], all[b], all[c], uvf, h, color);
  }

  /** A strip along a polyline (official metres): `width` wide, u across (0..1), v along (metres / vTile). */
  strip(line: Pt[], width: number, vTile: number, h = 0, color?: THREE.Color) {
    let along = 0;
    const L: Pt[] = [], R: Pt[] = [], V: number[] = [];
    for (let i = 0; i < line.length; i++) {
      const p = line[i], a = line[Math.max(0, i - 1)], b = line[Math.min(line.length - 1, i + 1)];
      let dx = b[0] - a[0], dy = b[1] - a[1];
      const l = Math.hypot(dx, dy) || 1;
      dx /= l; dy /= l;
      if (i > 0) along += Math.hypot(p[0] - line[i - 1][0], p[1] - line[i - 1][1]);
      L.push([p[0] - dy * width / 2, p[1] + dx * width / 2]);
      R.push([p[0] + dy * width / 2, p[1] - dx * width / 2]);
      V.push(along / vTile);
    }
    this.quads(L, R, V, h, color);
  }

  /** Quads between two matching rails of points; u = 0 on `left`, 1 on `right`; v given per pair. */
  quads(left: Pt[], right: Pt[], v: number[], h = 0, color?: THREE.Color) {
    for (let i = 0; i + 1 < left.length; i++) {
      const pts: [Pt, number, number][] = [[left[i], 0, v[i]], [right[i], 1, v[i]], [right[i + 1], 1, v[i + 1]], [left[i + 1], 0, v[i + 1]]];
      const uvOf = new Map(pts.map(([p, u, vv]) => [p, [u, vv] as [number, number]]));
      const f = (e: number, n: number): [number, number] => { for (const [p, t] of uvOf) if (p[0] === e && p[1] === n) return t; return [0, 0]; };
      this.tri(pts[0][0], pts[1][0], pts[2][0], f, h, color);
      this.tri(pts[0][0], pts[2][0], pts[3][0], f, h, color);
    }
  }

  build(): THREE.BufferGeometry | null {
    if (this.empty) return null;
    const g = new THREE.BufferGeometry();
    g.setAttribute("position", new THREE.Float32BufferAttribute(this.pos, 3));
    const nrm = new Float32Array(this.pos.length);
    for (let i = 1; i < nrm.length; i += 3) nrm[i] = 1;
    g.setAttribute("normal", new THREE.BufferAttribute(nrm, 3));
    g.setAttribute("uv", new THREE.Float32BufferAttribute(this.uv, 2));
    if (this.col) g.setAttribute("color", new THREE.Float32BufferAttribute(this.col, 3));
    g.computeBoundingSphere();
    return g;
  }
}
const WHITE = new THREE.Color(1, 1, 1);

/** UVs in metres: rotated by `angle` (radians, counter-clockwise from east) and divided by the tile size. */
export const metreUV = (tile: number, angle = 0, ox = 0, oy = 0) => {
  const c = Math.cos(angle), s = Math.sin(angle);
  return (e: number, n: number): [number, number] => [((e - ox) * c + (n - oy) * s) / tile, (-(e - ox) * s + (n - oy) * c) / tile];
};

/** Keeps the part of a ring where a*e + b*n <= k (Sutherland-Hodgman against one line). */
export function clipRing(r: Ring, a: number, b: number, k: number): Ring {
  const out: Ring = [];
  for (let i = 0; i < r.length; i++) {
    const p = r[i], q = r[(i + 1) % r.length];
    const fp = a * p[0] + b * p[1] - k, fq = a * q[0] + b * q[1] - k;
    if (fp <= 0) out.push(p);
    if ((fp < 0 && fq > 0) || (fp > 0 && fq < 0)) {
      const t = fp / (fp - fq);
      out.push([p[0] + (q[0] - p[0]) * t, p[1] + (q[1] - p[1]) * t]);
    }
  }
  return out;
}

/** Half-plane "image pixel x < px" as a*e + b*n <= k in official metres. */
export function pxLeftOf(al: MapAlign, px: number): [number, number, number] {
  const th = (al.rotatie_fata_de_nord_deg * Math.PI) / 180;
  return [Math.cos(th), -Math.sin(th), (px - al.tx) / al.px_pe_m];
}

/** Image pixel -> official metres. */
export const px2m = (al: MapAlign, x: number, y: number): Pt => fromPx(al, x, y);

/** The direction (official metres, unit) of the image's x axis ("right") and y axis ("down"). */
export function imageAxes(al: MapAlign): { right: Pt; down: Pt } {
  const th = (al.rotatie_fata_de_nord_deg * Math.PI) / 180;
  return { right: [Math.cos(th), -Math.sin(th)], down: [-Math.sin(th), -Math.cos(th)] };
}

// ---------- where the festival is (decor must keep clear of it) ----------

/**
 * A coarse occupancy grid of the official data (buildings, surfaces, tree points), grown by `margin` metres.
 * `free(e, n, r)` tells whether a circle of radius r is clear of all of it.
 */
export function occupancy(data: SceneData, margin = 8, cell = 4): { free(e: number, n: number, r?: number): boolean } {
  const rings: Ring[] = [];
  for (const b of data.cladiri) rings.push(b.poligon);
  for (const s of data.suprafete) if (s.poligon[0]?.length >= 3) rings.push(s.poligon[0]);
  let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
  for (const r of rings) for (const [e, n] of r) { x0 = Math.min(x0, e); y0 = Math.min(y0, n); x1 = Math.max(x1, e); y1 = Math.max(y1, n); }
  for (const t of data.copaci) { x0 = Math.min(x0, t.x); y0 = Math.min(y0, t.y); x1 = Math.max(x1, t.x); y1 = Math.max(y1, t.y); }
  x0 -= margin + cell; y0 -= margin + cell; x1 += margin + cell; y1 += margin + cell;
  const nx = Math.ceil((x1 - x0) / cell), ny = Math.ceil((y1 - y0) / cell);
  const grid = new Uint8Array(nx * ny);
  const mark = (e: number, n: number, rad: number) => {
    const i0 = Math.max(0, Math.floor((e - rad - x0) / cell)), i1 = Math.min(nx - 1, Math.floor((e + rad - x0) / cell));
    const j0 = Math.max(0, Math.floor((n - rad - y0) / cell)), j1 = Math.min(ny - 1, Math.floor((n + rad - y0) / cell));
    for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) grid[j * nx + i] = 1;
  };
  for (const r of rings) {
    let a0 = Infinity, b0 = Infinity, a1 = -Infinity, b1 = -Infinity;
    for (const [e, n] of r) { a0 = Math.min(a0, e); b0 = Math.min(b0, n); a1 = Math.max(a1, e); b1 = Math.max(b1, n); }
    for (let n = b0; n <= b1 + cell; n += cell) for (let e = a0; e <= a1 + cell; e += cell) if (pointInRing(r, Math.min(e, a1), Math.min(n, b1))) mark(e, n, margin);
    for (let i = 0; i < r.length; i++) {
      const p = r[i], q = r[(i + 1) % r.length], len = Math.hypot(q[0] - p[0], q[1] - p[1]), steps = Math.ceil(len / cell) + 1;
      for (let s = 0; s <= steps; s++) mark(p[0] + ((q[0] - p[0]) * s) / steps, p[1] + ((q[1] - p[1]) * s) / steps, margin);
    }
  }
  for (const t of data.copaci) mark(t.x, t.y, margin);
  return {
    free(e, n, rad = 0) {
      const i0 = Math.floor((e - rad - x0) / cell), i1 = Math.floor((e + rad - x0) / cell);
      const j0 = Math.floor((n - rad - y0) / cell), j1 = Math.floor((n + rad - y0) / cell);
      for (let j = j0; j <= j1; j++) for (let i = i0; i <= i1; i++) {
        if (i < 0 || j < 0 || i >= nx || j >= ny) continue;
        if (grid[j * nx + i]) return false;
      }
      return true;
    },
  };
}

// ---------- lights of the surroundings at night ----------

const nightMats = new Set<{ m: THREE.MeshStandardMaterial; base: number }>();
let nightLevel = 0;
/**
 * Materials of the surroundings that light up at night (the town's windows): their emissiveIntensity follows the
 * mood's glow level (lighting.ts calls setEnvNight). Unregistered when the material is disposed.
 */
export function registerNight(m: THREE.MeshStandardMaterial, base: number) {
  const e = { m, base };
  nightMats.add(e);
  m.emissiveIntensity = base * nightLevel;
  m.addEventListener("dispose", () => nightMats.delete(e));
}
export function setEnvNight(level: number) {
  nightLevel = Math.min(1, Math.max(0, level));
  for (const e of nightMats) e.m.emissiveIntensity = e.base * nightLevel;
}

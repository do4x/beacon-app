// Canvas painting helpers for the attractions: deterministic noise, colour mixing and the LIDL / "15 ANI" logos.
// The official logo set has no LIDL logo, so it is drawn here (blue square, yellow disc with a red ring, "LIDL").
import { canvasTexture, rand } from "../../kit.ts";

export type RGB = [number, number, number];

/** "#rrggbb" -> sRGB bytes (no colour-management conversion: these go straight into a canvas). */
export function rgb(hex: string): RGB {
  const h = hex.replace("#", "");
  return [parseInt(h.slice(0, 2), 16), parseInt(h.slice(2, 4), 16), parseInt(h.slice(4, 6), 16)];
}
export const mix = (a: RGB, b: RGB, t: number): RGB => {
  const k = Math.max(0, Math.min(1, t));
  return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k];
};
/** Colour ramp: stops [position 0..1, colour]. */
export function ramp(stops: [number, string][]): (t: number) => RGB {
  const s = stops.map(([p, c]) => [p, rgb(c)] as [number, RGB]);
  return (t) => {
    if (t <= s[0][0]) return s[0][1];
    for (let i = 1; i < s.length; i++) if (t <= s[i][0]) return mix(s[i - 1][1], s[i][1], (t - s[i - 1][0]) / (s[i][0] - s[i - 1][0] || 1));
    return s[s.length - 1][1];
  };
}
export const smooth = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** Value noise on [0,1) x [0,1], periodic in u (so an equirectangular texture has no seam). */
function valueNoise(seed: number, gx: number, gy: number): (u: number, v: number) => number {
  const r = rand(seed);
  const vals = new Float32Array(gx * (gy + 1));
  for (let i = 0; i < vals.length; i++) vals[i] = r();
  return (u, v) => {
    const x = u * gx, y = Math.max(0, Math.min(gy - 1e-6, v * gy));
    const x0 = Math.floor(x), y0 = Math.floor(y), fx = x - x0, fy = y - y0;
    const sx = fx * fx * (3 - 2 * fx), sy = fy * fy * (3 - 2 * fy);
    const xa = ((x0 % gx) + gx) % gx, xb = (xa + 1) % gx;
    const a = vals[y0 * gx + xa], b = vals[y0 * gx + xb], c = vals[(y0 + 1) * gx + xa], d = vals[(y0 + 1) * gx + xb];
    return a + (b - a) * sx + (c - a) * sy + (a - b - c + d) * sx * sy;
  };
}
/** Fractal noise in [0,1]: `oct` octaves starting at `base` cells around the u axis. */
export function fbm(seed: number, base: number, oct = 4): (u: number, v: number) => number {
  const layers: ((u: number, v: number) => number)[] = [];
  for (let i = 0; i < oct; i++) layers.push(valueNoise(seed + i * 7919, base << i, Math.max(2, (base << i) >> 1)));
  let norm = 0;
  for (let i = 0; i < oct; i++) norm += 0.5 ** i;
  return (u, v) => {
    let s = 0;
    for (let i = 0; i < oct; i++) s += layers[i](u, v) * 0.5 ** i;
    return s / norm;
  };
}

/** Paints every pixel of a w x h canvas from a function of (u, v) in [0,1). */
export function paintPixels(g: CanvasRenderingContext2D, w: number, h: number, f: (u: number, v: number) => RGB) {
  const img = g.createImageData(w, h);
  const d = img.data;
  for (let y = 0; y < h; y++) {
    const v = (y + 0.5) / h;
    for (let x = 0; x < w; x++) {
      const c = f((x + 0.5) / w, v);
      const i = (y * w + x) * 4;
      d[i] = c[0]; d[i + 1] = c[1]; d[i + 2] = c[2]; d[i + 3] = 255;
    }
  }
  g.putImageData(img, 0, 0);
}

// ---------- LIDL brand marks ----------

export const LIDL_BLUE = "#1c46a0";
export const LIDL_YELLOW = "#f2c418";
export const LIDL_RED = "#d9251d";

/** The LIDL logo inside a square of side s at (x, y). */
export function drawLidl(g: CanvasRenderingContext2D, x: number, y: number, s: number, border = true) {
  g.fillStyle = "#0e3a96";
  g.fillRect(x, y, s, s);
  if (border) {
    g.strokeStyle = "#e9eef8";
    g.lineWidth = s * 0.018;
    g.strokeRect(x + s * 0.035, y + s * 0.035, s * 0.93, s * 0.93);
  }
  const cx = x + s / 2, cy = y + s / 2, r = s * 0.4;
  g.fillStyle = LIDL_RED;
  g.beginPath(); g.arc(cx, cy, r, 0, Math.PI * 2); g.fill();
  g.fillStyle = LIDL_YELLOW;
  g.beginPath(); g.arc(cx, cy, r * 0.94, 0, Math.PI * 2); g.fill();
  // L, i (red dot + red diamond), D, L
  g.fillStyle = "#0e3a96";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `900 ${Math.round(s * 0.2)}px Arial, Helvetica, sans-serif`;
  const ty = cy + s * 0.02;
  g.fillText("L", cx - s * 0.2, ty);
  g.fillText("D", cx + s * 0.07, ty);
  g.fillText("L", cx + s * 0.22, ty);
  g.fillStyle = LIDL_RED;
  g.beginPath(); g.arc(cx - s * 0.075, cy - s * 0.085, s * 0.03, 0, Math.PI * 2); g.fill();
  g.beginPath();
  g.moveTo(cx - s * 0.075, cy - s * 0.035); g.lineTo(cx - s * 0.025, cy + s * 0.02);
  g.lineTo(cx - s * 0.075, cy + s * 0.075); g.lineTo(cx - s * 0.125, cy + s * 0.02);
  g.closePath(); g.fill();
}

/** The "15 ANI" anniversary mark (a "1" of squares and a "5" of quarter discs) in a square of side s. */
export function draw15Ani(g: CanvasRenderingContext2D, x: number, y: number, s: number) {
  g.fillStyle = "#123d9a";
  g.fillRect(x, y, s, s);
  const c = s / 4.4, ox = x + s * 0.08, oy = y + s * 0.12;
  const sq = (i: number, j: number, col: string) => { g.fillStyle = col; g.fillRect(ox + i * c, oy + j * c, c, c); };
  const quarter = (i: number, j: number, col: string, a0: number, ax: number, ay: number) => {
    g.fillStyle = col;
    g.beginPath();
    g.moveTo(ox + (i + ax) * c, oy + (j + ay) * c);
    g.arc(ox + (i + ax) * c, oy + (j + ay) * c, c, a0, a0 + Math.PI / 2);
    g.closePath(); g.fill();
  };
  // "1"
  quarter(0, 0, "#f4f1ea", Math.PI / 2, 1, 0);
  sq(1, 0, LIDL_RED); sq(1, 1, "#f4f1ea"); sq(1, 2, LIDL_YELLOW);
  // "5"
  sq(2, 0, "#f4f1ea"); quarter(3, 0, LIDL_RED, Math.PI / 2, 0, 0);
  quarter(2, 1, LIDL_YELLOW, Math.PI / 2, 1, 0); quarter(3, 1, "#c8326a", -Math.PI / 2, 0, 1);
  g.fillStyle = "#f4f1ea";
  g.beginPath(); g.arc(ox + 3 * c, oy + 2.15 * c, c * 0.95, 0, Math.PI); g.lineTo(ox + 2.05 * c, oy + 2.15 * c); g.fill();
  g.fillStyle = "#123d9a";
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.font = `800 ${Math.round(c * 0.5)}px Arial, Helvetica, sans-serif`;
  g.fillText("ANI", ox + 3 * c, oy + 2.55 * c);
}

/** A texture with the "15 ANI" mark on the left and the LIDL logo on the right (2:1). */
export function lidlPairTexture() {
  return canvasTexture("attr|lidl-pair", 512, 256, (g, w, h) => {
    g.fillStyle = "#123d9a";
    g.fillRect(0, 0, w, h);
    draw15Ani(g, 0, 0, h);
    drawLidl(g, w / 2 + 4, 4, h - 8);
  });
}
/** A texture with the LIDL logo alone (square). */
export function lidlLogoTexture() {
  return canvasTexture("attr|lidl-logo", 256, 256, (g, w) => drawLidl(g, 0, 0, w));
}

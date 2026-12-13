// The crowd heatmap as one moving picture. Every moment is prepared once (local densities, blurred like `heatRaster` in
// packages/shared/cameras/heatmap.ts); a frame then only mixes prepared densities and looks up their colours, so the
// heat can follow a finger and one moment turns into the next: a crowd grows, shrinks or cools through the scale.
import { useEffect, useMemo, useRef } from "react";
import { densityRgb, densityScale, scanPoly, snapshotFields, type SnapshotFile } from "../../../../packages/shared/cameras/heatmap.ts";
import type { Plan } from "../../../../packages/shared/cameras/live.ts";
import type { ForecastCtl } from "./useForecast.ts";

/** What a moment needs to be drawn; a forecast without its polygons is enough. */
export type Moment = Pick<SnapshotFile, "densitate_celule_m2" | "scala_densitate" | "prag_alerta_pers_m2" | "prag_monitorizare_pers_m2"> & { camere: { camera_id: string; densitate_m2: number }[] };

const RES = 1.1, R = 2; // 1.1 m pixels, three 5-pixel boxes: the same 5.5 m box as heatRaster's 11 × 0.5 m
const OPACITY = 0.85;
const UNIT = 4096; // densities are kept as whole 1/4096 persons/m², up to 16
const MAX = 65535;
const NONE = -1;

interface Field { d: Uint16Array; cover: Uint8Array }
interface Goal { a: Field; b: Field; t: number }

const still = () => window.matchMedia("(prefers-reduced-motion: reduce)").matches;
const ease = (t: number) => (t < 0.5 ? 2 * t * t : 1 - (-2 * t + 2) ** 2 / 2);

/** Three box blurs, rows then columns, edges clamped. Returns the buffer that holds the result. */
function blur(a: Float32Array, b: Float32Array, w: number, h: number) {
  const n = 1 / (2 * R + 1), sum = new Float32Array(w);
  for (let pass = 0; pass < 3; pass++) {
    for (let j = 0; j < h; j++) {
      const o = j * w;
      let s = 0;
      for (let k = -R - 1; k < R; k++) s += a[o + Math.max(0, k)];
      for (let i = 0; i < w; i++) { s += a[o + Math.min(w - 1, i + R)] - a[o + Math.max(0, i - R - 1)]; b[o + i] = s * n; }
    }
    [a, b] = [b, a];
  }
  for (let pass = 0; pass < 3; pass++) {
    sum.fill(0);
    for (let k = -R - 1; k < R; k++) { const o = Math.max(0, k) * w; for (let i = 0; i < w; i++) sum[i] += a[o + i]; }
    for (let j = 0; j < h; j++) {
      const add = Math.min(h - 1, j + R) * w, sub = Math.max(0, j - R - 1) * w, o = j * w;
      for (let i = 0; i < w; i++) { sum[i] += a[add + i] - a[sub + i]; b[o + i] = sum[i] * n; }
    }
    [a, b] = [b, a];
  }
  return a;
}

export class HeatMotion {
  /** The picture; the views copy it when told so. */
  readonly canvas = document.createElement("canvas");
  /** Map metres it covers, and where it lies in map pixels. */
  readonly x0: number; readonly y0: number; readonly x1: number; readonly y1: number;
  readonly box: { x: number; y: number; w: number; h: number };
  /** The slider is held: new moments wait until it is let go. */
  held = false;

  private w: number; private h: number;
  private image: ImageData; private out: Uint32Array;
  private px: Uint32Array; // pixels with any heat
  private inside: Uint32Array; private cellOf: Int32Array; private camOf: Uint16Array; // pixels in a camera's field
  private cells: Map<string, number>; private cams: Map<string, number>; private apps: string[];
  private bufA: Float32Array; private bufB: Float32Array;
  private lut = new Uint32Array(4096); private lutKey = "";
  private ready = new WeakMap<Moment, Field>(); private off = ""; private cover: Uint8Array | null = null; private mask: Float32Array | null = null;

  private cur: Field; private from: Field; private goal: Goal | null = null; private next: Moment | null | undefined;
  private level = 0; private level0 = 0; private level1 = 0; private start = 0; private ms = 0; private raf = 0;
  private views = new Set<() => void>();

  constructor(plan: Plan, base: SnapshotFile) {
    let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
    for (const p of plan.scene.contur) for (const [x, y] of p[0]) { x0 = Math.min(x0, x); y0 = Math.min(y0, y); x1 = Math.max(x1, x); y1 = Math.max(y1, y); }
    this.x0 = x0 - 12; this.y1 = y1 + 12;
    const w = this.w = Math.ceil((x1 + 12 - this.x0) / RES), h = this.h = Math.ceil((this.y1 - (y0 - 12)) / RES);
    this.x1 = this.x0 + w * RES; this.y0 = this.y1 - h * RES;
    const [x, y] = plan.toPx(this.x0, this.y1), [right, bottom] = plan.toPx(this.x1, this.y0);
    this.box = { x, y, w: right - x, h: bottom - y };
    this.canvas.width = w; this.canvas.height = h;
    this.image = new ImageData(w, h); this.out = new Uint32Array(this.image.data.buffer);

    const { coloane: cols, celula_m: cell, celule } = plan.grid;
    const at = new Map<number, number>();
    this.cells = new Map(celule.map((c, i) => { at.set(c.r * cols + c.c, i); return [c.id, i]; }));
    const fields = snapshotFields(base, plan.toMap);
    this.cams = new Map(fields.map((f, i) => [f.cam.camera_id, i]));
    this.apps = fields.map((f) => f.cam.camera_aplicatie);
    const own = new Int32Array(w * h).fill(NONE), cellAt = new Int32Array(w * h).fill(NONE);
    fields.forEach((f, k) => scanPoly(f.poly, { x0: this.x0, y1: this.y1, res: RES, width: w, height: h }, (i, j, mx, my) => {
      own[j * w + i] = k; cellAt[j * w + i] = at.get(Math.floor(my / cell) * cols + Math.floor(mx / cell)) ?? NONE;
    }));
    const inside: number[] = [];
    for (let i = 0; i < own.length; i++) if (own[i] !== NONE) inside.push(i);
    this.inside = Uint32Array.from(inside);
    this.cellOf = Int32Array.from(inside, (i) => cellAt[i]);
    this.camOf = Uint16Array.from(inside, (i) => own[i]);
    this.bufA = new Float32Array(w * h); this.bufB = new Float32Array(w * h);
    for (const i of inside) this.bufA[i] = 1;
    const m = blur(this.bufA, this.bufB, w, h), px: number[] = [];
    for (let i = 0; i < m.length; i++) if (m[i] >= 1e-3) px.push(i);
    this.px = Uint32Array.from(px);
    const blank = (): Field => ({ d: new Uint16Array(px.length), cover: new Uint8Array(px.length) });
    this.cur = blank(); this.from = blank();
  }

  /** Cameras that are down count nobody: their ground has no heat. */
  setDown(down: ReadonlySet<string>) {
    const key = [...down].sort().join();
    if (key === this.off && this.cover) return;
    this.off = key; this.ready = new WeakMap(); this.cover = null;
  }

  /** A moment ready to be drawn. A few milliseconds the first time. */
  prepare(m: Moment): Field {
    const had = this.ready.get(m);
    if (had) return had;
    const { w, h, inside, px } = this, gone = new Set(this.off ? this.off.split(",") : []), out = this.apps.map((id) => gone.has(id));
    if (!this.cover) {
      this.bufA.fill(0);
      for (let k = 0; k < inside.length; k++) if (!out[this.camOf[k]]) this.bufA[inside[k]] = 1;
      const b = blur(this.bufA, this.bufB, w, h);
      this.mask = Float32Array.from(px, (i) => b[i]);
      this.cover = Uint8Array.from(this.mask, (v) => (v < 1e-3 ? 0 : Math.min(1, v * 1.15) * 255));
    }
    const cells = new Float32Array(this.cells.size).fill(NaN), cams = new Float32Array(this.apps.length);
    for (const id in m.densitate_celule_m2) { const i = this.cells.get(id); if (i !== undefined) cells[i] = m.densitate_celule_m2[id]; }
    for (const c of m.camere) { const i = this.cams.get(c.camera_id); if (i !== undefined) cams[i] = c.densitate_m2; }
    const a = this.bufA.fill(0);
    for (let k = 0; k < inside.length; k++) {
      const cam = this.camOf[k];
      if (out[cam]) continue;
      const v = this.cellOf[k] === NONE ? NaN : cells[this.cellOf[k]];
      a[inside[k]] = v === v ? v : cams[cam];
    }
    const b = blur(a, this.bufB, w, h), mask = this.mask!, d = new Uint16Array(px.length);
    for (let k = 0; k < d.length; k++) d[k] = mask[k] < 1e-3 ? 0 : Math.min(MAX, (b[px[k]] / mask[k]) * UNIT);
    const f = { d, cover: this.cover };
    this.ready.set(m, f);
    return f;
  }

  /** Turns into this moment in `ms`; null: the heat fades away. While the slider is held it only remembers it. */
  show(m: Moment | null, ms: number) {
    this.next = m;
    if (this.held) return;
    if (!m) return this.go(null, ms);
    this.colours(m);
    const f = this.prepare(m);
    if (this.goal && this.goal.t === 0 && this.goal.a === f && this.level1 === 1) return; // already there, or on its way
    this.go({ a: f, b: f, t: 0 }, ms);
  }

  /** Nothing to settle on yet. */
  wait() { this.next = undefined; }

  /** Between two moments (t = 0..1), right now: what the held slider asks for. */
  scrub(a: Moment, b: Moment, t: number) {
    if (still()) { if (t >= 0.5) a = b; t = 0; }
    this.colours(a);
    const goal = { a: this.prepare(a), b: this.prepare(b), t };
    if (!this.held) { this.held = true; this.go(goal, 120); } // the first jump, to the finger
    else if (!this.raf) this.go(goal, 0);
    else this.goal = goal;
  }

  /** The slider was let go: settle on the chosen moment. */
  release() {
    if (!this.held) return;
    this.held = false;
    if (this.next !== undefined) this.show(this.next, 180);
  }

  /** `draw` runs after every change of the picture. */
  watch(draw: () => void) { this.views.add(draw); draw(); return () => { this.views.delete(draw); }; }

  private go(goal: Goal | null, ms: number) {
    if (goal && this.level === 0) { this.goal = goal; this.mix(1); if (ms) ms = 300; } // from nothing: it only fades in
    this.from.d.set(this.cur.d); this.from.cover.set(this.cur.cover);
    if (goal) this.goal = goal;
    this.level0 = this.level; this.level1 = goal ? 1 : 0;
    this.start = performance.now(); this.ms = still() ? 0 : ms;
    if (this.raf) cancelAnimationFrame(this.raf);
    if (this.ms && !document.hidden) this.raf = requestAnimationFrame(this.tick); else { this.raf = 0; this.step(1); }
  }

  private tick = (now: number) => {
    const t = Math.min(1, Math.max(0, (now - this.start) / this.ms));
    this.raf = t < 1 ? requestAnimationFrame(this.tick) : 0;
    this.step(ease(t));
  };

  private step(e: number) {
    this.level = this.level0 + (this.level1 - this.level0) * e;
    if (this.goal) this.mix(e);
    this.paint();
    for (const draw of this.views) draw();
  }

  /** cur = from → goal, `e` of the way. */
  private mix(e: number) {
    const { a, b, t } = this.goal!, c = this.cur.d, f = this.from.d, n = c.length;
    const kb = e * t, ka = e - kb, kf = 1 - e, da = a.d, db = b.d;
    if (kf === 0 && kb === 0) c.set(da);
    else for (let i = 0; i < n; i++) c[i] = da[i] * ka + db[i] * kb + f[i] * kf + 0.5;
    const cc = this.cur.cover, cf = this.from.cover, ca = a.cover;
    if (kf === 0) cc.set(ca); else for (let i = 0; i < n; i++) cc[i] = ca[i] * e + cf[i] * kf + 0.5;
  }

  private paint() {
    const { out, px, lut, level } = this, d = this.cur.d, cover = this.cur.cover;
    if (level === 0) out.fill(0);
    else for (let i = 0; i < px.length; i++) {
      const c = lut[d[i] >> 4], k = cover[i];
      out[px[i]] = k === 255 && level === 1 ? c : (c & 0xffffff) | (((((c >>> 24) * k * level) / 255) & 255) << 24);
    }
    this.canvas.getContext("2d")!.putImageData(this.image, 0, 0);
  }

  /** The scale's colours; quiet ground is drawn lighter, as in heatRaster. */
  private colours(m: Moment) {
    const key = JSON.stringify([m.scala_densitate, m.prag_alerta_pers_m2]);
    if (key === this.lutKey) return;
    this.lutKey = key;
    const scale = densityScale(m), quiet = scale.classes[1]?.sub ?? 2;
    for (let i = 0; i < 4096; i++) {
      const v = (i + 0.5) / 256, [r, g, b] = densityRgb(scale, v);
      this.lut[i] = ((Math.round(OPACITY * Math.min(1, 0.45 + (0.55 * v) / quiet) * 255) << 24) | (Math.round(b) << 16) | (Math.round(g) << 8) | Math.round(r)) >>> 0;
    }
  }
}

const nightOf = (ts: string) => new Date(Date.parse(`${ts.slice(0, 16)}:00Z`) - 12 * 3600_000).toISOString().slice(0, 10);

/** The heat of the chosen moment, moving to the next one: quickly for another hour, slowly for the live updates. */
export function useHeatMotion(on: boolean, plan: Plan | null, base: SnapshotFile | null, forecast: ForecastCtl, down?: ReadonlySet<string>) {
  const motion = useMemo(() => (on && plan && base ? new HeatMotion(plan, base) : null), [on, plan, base]);
  const last = useRef<{ when: ForecastCtl["when"]; ts: string } | null>(null);
  const { when, file, missing, busy } = forecast;
  useEffect(() => {
    if (!motion) return;
    motion.setDown(down ?? new Set());
    if (missing) return motion.show(null, 300);
    if (busy && last.current) return motion.wait(); // the answer is on its way: what is drawn stays
    const m = file ?? base!, was = last.current;
    last.current = { when, ts: m.ts };
    motion.show(m, !was ? 300 : was.when === when ? 1500 : nightOf(was.ts) !== nightOf(m.ts) ? 700 : 400);
  }, [motion, file, missing, busy, when, base, down]);
  return motion;
}

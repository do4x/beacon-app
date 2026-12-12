// The flat part of the surroundings (decor, not official): fields, the sea, the beach, roads, the town's ground and
// the railway beyond the official strip. It is drawn with the ground (ground.ts) so that it always lies under the
// official surfaces. Where things lie comes from the map illustration (nibiru-map-2026.webp, image pixels): the sea
// east of a shoreline at x ~ 3660, the beach and Str. Emil Costinescu (x ~ 3535) between it and the festival,
// Str. Henri Coandă (y ~ 1985) and the town of Costinești to the south, the railway on the west. The west half of
// the illustration is schematic, so out there only the official roads are followed (one road meets the frame's west
// edge at x ~ -846) and the rest is farmland.
import * as THREE from "three";
import {
  FlatBuilder, disposeWithGeometry, groundMaterial, metreUV, px2m, rgb, texConcrete, texDryGrass, texGrass, texRoad,
  texSand, texSeaNormal, texTracks, tileNoise,
} from "./env-kit.ts";
import type { HazeUniforms } from "./env-kit.ts";
import { canvasTexture, rand } from "./kit.ts";
import type { BuildCtx, MapAlign, Pt } from "./types.ts";

export interface FlatPart { mesh: THREE.Mesh; layer: number }

/** Image pixels of the decor layout (see the header). */
export const LAYOUT = {
  /** Shoreline x at image row y. */
  shoreX: (y: number) => 3662 + 9 * Math.sin(y / 170) + 4 * Math.sin(y / 47 + 1.3) + 2.5 * Math.sin(y / 13 + 0.4),
  /** Str. Emil Costinescu: centre line x, from y0 southwards; 7 m wide. North of y0 the camping reaches x = 3615. */
  street: { x: 3537, y0: -150, width: 7 },
  /** Str. Henri Coandă: centre line y (the official surfaces end at y = 1939-1950). */
  coanda: { y: 1986, width: 7 },
  /** The north-south country road the official access road surf-164 runs into, at the frame's west edge. */
  westRoad: { x: -846, width: 8 },
  /** The town: between the railway and the street, south of Str. Henri Coandă. */
  town: { x0: 1440, x1: 3522, y0: 2000, y1: 5600 },
  townStreetsY: [2380, 2800, 3230, 3700, 4200, 4750],
  townStreetsX: [1880, 2330, 2800, 3180],
  /** The festival and its official areas (no fields here). */
  festival: { x0: 1440, x1: 3540, y0: -470, y1: 2000 },
} as const;

/** The official rail strip surf-167 as two rails of points (left, right), or null. */
export function railSides(ctx: BuildCtx): { left: Pt[]; right: Pt[]; width: number } | null {
  const s = ctx.data.suprafete.find((x) => x.tip === "sine");
  const r = s?.poligon[0];
  if (!r || r.length < 4 || r.length % 2) return null;
  const n = r.length / 2, left = r.slice(0, n), right = r.slice(n).reverse();
  let width = 0;
  for (let i = 0; i < n; i++) width += Math.hypot(left[i][0] - right[i][0], left[i][1] - right[i][1]) / n;
  return { left, right, width };
}

// ---------- textures of the farmland ----------

/** Crop rows (maize, sunflowers, ploughed soil): light and dark bands along u, one tile = 8 rows of 0.75 m. */
function texRows(): THREE.Texture {
  return canvasTexture("env|rows", 128, 128, (g, w, h) => {
    const n = tileNoise(w, h, 171, [[16, 1], [4, 0.7]]), r = rand(172);
    const img = g.createImageData(w, h), d = img.data;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      const band = 0.5 + 0.5 * Math.cos((y / h) * Math.PI * 2 * 8);
      const k = 0.78 + 0.3 * band + (n[i] - 0.5) * 0.25 + (r() - 0.5) * 0.12;
      d[i * 4] = Math.min(255, 196 * k); d[i * 4 + 1] = Math.min(255, 190 * k); d[i * 4 + 2] = Math.min(255, 170 * k); d[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
}

/** Foam at the waterline: broken white streaks. u across the strip, v along it (tile 12 m). */
function texFoam(): THREE.Texture {
  return canvasTexture("env|foam", 64, 256, (g, w, h) => {
    const n = tileNoise(w, h, 181, [[2, 1], [8, 0.8], [16, 0.5]]);
    const img = g.createImageData(w, h), d = img.data;
    for (let y = 0, i = 0; y < h; y++) for (let x = 0; x < w; x++, i++) {
      const u = x / (w - 1); // 0 = shore side, 1 = sea side
      const lace = Math.max(0, n[i] - 0.35 - u * 0.4) * 2.6;
      const v = Math.min(1, lace);
      const sand = [168, 160, 138], sea = [96, 160, 170], foam = [240, 244, 242];
      const base = sand.map((a, j) => a + (sea[j] - a) * u);
      for (let j = 0; j < 3; j++) d[i * 4 + j] = base[j] + (foam[j] - base[j]) * v;
      d[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
}

// ---------- helpers in image pixels ----------

/** A rectangle of the image (pixels) as an official-metres ring. */
const rectPx = (al: MapAlign, x0: number, y0: number, x1: number, y1: number): Pt[] =>
  [px2m(al, x0, y0), px2m(al, x1, y0), px2m(al, x1, y1), px2m(al, x0, y1)];

const lerpColor = (stops: [number, string][], t: number) => {
  for (let i = 1; i < stops.length; i++) {
    if (t <= stops[i][0] || i === stops.length - 1) {
      const [t0, c0] = stops[i - 1], [t1, c1] = stops[i];
      const k = Math.min(1, Math.max(0, (t - t0) / (t1 - t0 || 1)));
      return new THREE.Color(c0).lerp(new THREE.Color(c1), k);
    }
  }
  return new THREE.Color(stops[0][1]);
};

/** Shoreline rows: fine near the festival, coarse far away (image y). */
function shoreRows(): number[] {
  const ys: number[] = [];
  for (let y = -60000; y < -6000; y += 3000) ys.push(y);
  for (let y = -6000; y < -2400; y += 120) ys.push(y);
  for (let y = -2400; y < 4800; y += 24) ys.push(y);
  for (let y = 4800; y < 9000; y += 120) ys.push(y);
  for (let y = 9000; y <= 60000; y += 3000) ys.push(y);
  return ys;
}

// ---------- build ----------

export function buildFlatSurroundings(ctx: BuildCtx, haze: HazeUniforms, macro: THREE.Texture): FlatPart[] {
  const al = ctx.data.harta;
  const ppm = al.px_pe_m;
  const M = (x: number, y: number) => px2m(al, x, y);
  const imageAngle = (-al.rotatie_fata_de_nord_deg * Math.PI) / 180;
  const parts: FlatPart[] = [];
  const add = (b: FlatBuilder, m: THREE.Material, layer: number, name: string) => {
    const geo = b.build();
    if (!geo) { m.dispose(); return; }
    const mesh = new THREE.Mesh(geo, m);
    mesh.name = name;
    disposeWithGeometry(mesh);
    parts.push({ mesh, layer });
  };
  const L = LAYOUT;

  // 1. Farmland: a patchwork of parcels in the image's grid, west of the railway and north of the camping, out to
  //    ~5 km; tracks between them show the dry base. Under the official parkings and roads too (those cover it).
  {
    const plain = new FlatBuilder(true), rows = new FlatBuilder(true);
    const r = rand(901);
    const dry = texDryGrass(), rowT = texRows();
    const pal: [string, number][] = [
      ["#ddd0a2", 3], ["#d2c592", 3], ["#c7b88a", 2], ["#b9ac8a", 2], ["#a5a878", 2], ["#939e6a", 1.5], ["#87905f", 1], ["#a8937a", 1.5], ["#c0b094", 1],
    ];
    const total = pal.reduce((s, p) => s + p[1], 0);
    const pick = () => { let t = r() * total; for (const [c, w] of pal) { t -= w; if (t <= 0) return c; } return pal[0][0]; };
    const fest = L.festival, town = L.town;
    const blocked = (x0: number, y0: number, x1: number, y1: number) => {
      const hit = (a: { x0: number; x1: number; y0: number; y1: number }, m: number) => !(x1 < a.x0 - m || x0 > a.x1 + m || y1 < a.y0 - m || y0 > a.y1 + m);
      if (hit(fest, 20) || hit(town, 20)) return true;
      if (x1 > L.street.x - 40) return true; // the coast
      // a strip along the railway (it has its own ballast and verges)
      return false;
    };
    const step = 4 * ppm; // 4 m tracks
    for (let x = -19000; x < 3600; ) {
      const cw = (130 + r() * 230) * ppm;
      for (let y = -19000; y < 19000; ) {
        const rh = (70 + r() * 200) * ppm;
        const x0 = x + step / 2, x1 = x + cw - step / 2, y0 = y + step / 2, y1 = y + rh - step / 2;
        if (!blocked(x0, y0, x1, y1)) {
          const ring = rectPx(al, x0, y0, x1, y1);
          const col = new THREE.Color(pick()).multiplyScalar(0.92 + r() * 0.12);
          if (r() < 0.38) {
            const ang = imageAngle + (r() < 0.5 ? 0 : Math.PI / 2);
            rows.poly(ring, [], metreUV(6, ang), 0, col);
          } else plain.poly(ring, [], metreUV(dry.tile * 1.6, imageAngle), 0, col);
        }
        y += rh;
      }
      x += cw;
    }
    add(plain, groundMaterial(haze, macro, { map: dry.tex, macro: 0.16, macroSize: 220, vertexColors: true }), 0, "campuri");
    add(rows, groundMaterial(haze, macro, { map: rowT, macro: 0.14, macroSize: 220, vertexColors: true }), 0, "campuri-randuri");
  }

  // 2. Green verges: the strip between the festival and the street, the dunes north of the camping, and the
  //    town's gardens (the official surfaces lie on top wherever they reach).
  {
    const b = new FlatBuilder(true), t = texDryGrass();
    const c1 = new THREE.Color("#c2c99a"), c2 = new THREE.Color("#cfcc9c");
    b.poly(rectPx(al, 3200, 900, L.street.x - L.street.width * ppm / 2, L.coanda.y), [], metreUV(t.tile, imageAngle), 0, c1);
    b.poly(rectPx(al, 3150, -2600, 3620, -150), [], metreUV(t.tile, imageAngle), 0, c2);
    b.poly(rectPx(al, 1440, -150, 3540, 380), [], metreUV(t.tile, imageAngle), 0, c2);
    add(b, groundMaterial(haze, macro, { map: t.tex, macro: 0.2, macroSize: 120, vertexColors: true }), 1, "spatii-verzi"); // dry summer verges
  }

  // 3. The town's ground: paved yards and gardens under the blocks of environment.ts.
  {
    const b = new FlatBuilder(true), t = texConcrete(), g = texGrass();
    b.poly(rectPx(al, L.town.x0, L.town.y0, L.town.x1, L.town.y1), [], metreUV(t.tile * 2, imageAngle), 0, new THREE.Color("#d8d2c4"));
    add(b, groundMaterial(haze, macro, { map: t.tex, macro: 0.18, macroSize: 90, vertexColors: true }), 1, "oras-curti");
    // gardens: a few green patches between the streets
    const gb = new FlatBuilder(true), r = rand(911);
    const xs = [L.town.x0, ...L.townStreetsX, L.town.x1], ys = [L.town.y0, ...L.townStreetsY, L.town.y1];
    for (let i = 0; i + 1 < xs.length; i++) for (let j = 0; j + 1 < ys.length; j++) {
      const n = 2 + Math.floor(r() * 3);
      for (let k = 0; k < n; k++) {
        const w = (xs[i + 1] - xs[i]) * (0.15 + r() * 0.2), h = (ys[j + 1] - ys[j]) * (0.12 + r() * 0.2);
        const x0 = xs[i] + 30 + r() * (xs[i + 1] - xs[i] - 60 - w), y0 = ys[j] + 30 + r() * (ys[j + 1] - ys[j] - 60 - h);
        gb.poly(rectPx(al, x0, y0, x0 + w, y0 + h), [], metreUV(g.tile, imageAngle), 0, new THREE.Color("#a9b878").multiplyScalar(0.9 + r() * 0.2));
      }
    }
    add(gb, groundMaterial(haze, macro, { map: g.tex, macro: 0.2, macroSize: 90, vertexColors: true }), 2, "oras-gradini");
  }

  // 4. The beach: dry sand from the street to the water, the wet band, the foam line.
  const rowsY = shoreRows();
  const shore: Pt[] = rowsY.map((y) => M(L.shoreX(y), y));
  {
    const sand = texSand();
    const dry = new FlatBuilder(), wet = new FlatBuilder(true);
    const inner = (y: number) => (y < L.street.y0 ? 3622 : L.street.x + (L.street.width * ppm) / 2);
    const left: Pt[] = [], right: Pt[] = [], wetL: Pt[] = [];
    for (const y of rowsY) {
      const sx = L.shoreX(y);
      left.push(M(Math.min(inner(y), sx - 8 * ppm), y));
      wetL.push(M(sx - 7 * ppm, y));
      right.push(M(sx, y));
    }
    const uvf = metreUV(sand.tile, imageAngle);
    const wetKey = new Set(wetL.map((p) => `${p[0]},${p[1]}`));
    const cw = new THREE.Color("#b9a98a"), cd = new THREE.Color("#fff8ec");
    const col = (e: number, n: number) => (wetKey.has(`${e},${n}`) ? cd : cw); // darker towards the water
    for (let i = 0; i + 1 < rowsY.length; i++) {
      dry.tri(left[i], right[i], right[i + 1], uvf); dry.tri(left[i], right[i + 1], left[i + 1], uvf);
      wet.tri(wetL[i], right[i], right[i + 1], uvf, 0, col); wet.tri(wetL[i], right[i + 1], wetL[i + 1], uvf, 0, col);
    }
    add(dry, groundMaterial(haze, macro, { map: sand.tex, macro: 0.1, macroSize: 80, color: "#fff8ec" }), 2, "plaja");
    add(wet, groundMaterial(haze, macro, { map: sand.tex, macro: 0.08, macroSize: 80, vertexColors: true }), 3, "plaja-uda");
  }

  // 5. The sea: bands parallel to the shore, turquoise in the shallows to deep blue offshore; it reflects the sky.
  {
    const b = new FlatBuilder(true);
    const stops: [number, string][] = [[0, "#5aa9ad"], [10, "#3f93a3"], [45, "#2a7593"], [220, "#1f5f86"], [1400, "#1a4d74"], [20000, "#173f63"]];
    const offs = [0, 10, 45, 220, 1400, 20000];
    const uvf = metreUV(22, imageAngle);
    const at = (y: number, o: number) => M(L.shoreX(y) + o * ppm, y);
    for (let k = 0; k + 1 < offs.length; k++) {
      const c0 = lerpColor(stops, offs[k]), c1 = lerpColor(stops, offs[k + 1]);
      for (let i = 0; i + 1 < rowsY.length; i++) {
        const a = at(rowsY[i], offs[k]), bb = at(rowsY[i + 1], offs[k]), c = at(rowsY[i + 1], offs[k + 1]), d = at(rowsY[i], offs[k + 1]);
        const col = (e: number, n: number) => ((e === a[0] && n === a[1]) || (e === bb[0] && n === bb[1]) ? c0 : c1);
        b.tri(a, bb, c, uvf, 0, col);
        b.tri(a, c, d, uvf, 0, col);
      }
    }
    const seaMat = groundMaterial(haze, macro, {
      map: texSand().tex, rough: 0.32, macro: 0.05, macroSize: 400, vertexColors: true,
      water: { normalMap: texSeaNormal(), normalScale: 0.22 },
    });
    seaMat.map = null; // plain water colour (vertex colours), no sand grain
    add(b, seaMat, 4, "mare");
    // foam on the waterline, 2.5 m into the water
    const f = new FlatBuilder();
    const L2: Pt[] = [], R2: Pt[] = [], V: number[] = [];
    let along = 0;
    for (let i = 0; i < rowsY.length; i++) {
      const y = rowsY[i];
      if (y < -6000 || y > 9000) continue;
      if (L2.length) along += Math.hypot(shore[i][0] - shore[i - 1][0], shore[i][1] - shore[i - 1][1]);
      L2.push(M(L.shoreX(y) - 1 * ppm, y));
      R2.push(M(L.shoreX(y) + 2.5 * ppm, y));
      V.push(along / 12);
    }
    f.quads(L2, R2, V, 0);
    add(f, groundMaterial(haze, macro, { map: texFoam(), macro: 0.03 }), 5, "spuma");
  }

  // 6. Roads: the coast street, Str. Henri Coandă and its country continuation west of the railway, the town's
  //    streets, the north-south road at the frame's west edge.
  {
    const rd = texRoad();
    const b = new FlatBuilder();
    const line = (pts: [number, number][]) => pts.map(([x, y]) => M(x, y));
    const S = L.street, C = L.coanda;
    b.strip(line([[S.x, S.y0], [S.x, 9000]]), S.width, rd.tile);
    b.strip(line([[L.westRoad.x, -12000], [L.westRoad.x, 12000]]), L.westRoad.width, rd.tile);
    b.strip(line([[L.westRoad.x, 2010], [1100, 2000], [1300, C.y], [S.x, C.y]]), C.width, rd.tile);
    for (const y of L.townStreetsY) b.strip(line([[1400, y], [S.x, y]]), 6, rd.tile);
    for (const x of L.townStreetsX) b.strip(line([[x, C.y], [x, L.town.y1]]), 6, rd.tile);
    add(b, groundMaterial(haze, macro, { map: rd.tex, macro: 0.06, rough: 0.85 }), 3, "drumuri");
  }

  // 7. The railway beyond the ends of the official strip (4 km each way, straight on).
  {
    const rs = railSides(ctx);
    if (rs) {
      const { left, right, width } = rs, n = left.length;
      const t = texTracks(width);
      const ext = (i0: number, i1: number) => {
        const dx = left[i1][0] - left[i0][0], dy = left[i1][1] - left[i0][1], l = Math.hypot(dx, dy) || 1;
        const ux = dx / l, uy = dy / l, D = 4000;
        const Ls: Pt[] = [left[i1], [left[i1][0] + ux * D, left[i1][1] + uy * D]];
        const Rs: Pt[] = [right[i1], [right[i1][0] + ux * D, right[i1][1] + uy * D]];
        return { Ls, Rs, v: [0, D / t.tile] };
      };
      const b = new FlatBuilder();
      for (const e of [ext(1, 0), ext(n - 2, n - 1)]) b.quads(e.Ls, e.Rs, e.v, 0);
      add(b, groundMaterial(haze, macro, { map: t.tex, macro: 0.04 }), 2, "sine-prelungire");
    }
  }

  return parts;
}

/** sRGB triple of the sea's shallows (for legends). */
export const SEA_COLOR = rgb("#2a7593");

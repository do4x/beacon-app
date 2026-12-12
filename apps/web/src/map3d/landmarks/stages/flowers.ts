// Extra: the beige sunshade "flowers" on the promenade, after the photos "Imagine promenada in care se vede si
// iesirea.webp" (close-up by day), "Imagine promenda din drona.jpeg" and the evening drone shot: a tapered white
// column about 5.5 m tall, a galvanised hub with four triangular arms reaching up and out, and beige triangular sails
// between them (top ≈ 10 m, span ≈ 12 m); lit violet from the column head at night. They are not in the official map
// data, so their positions are estimates (see FLOWERS) and they never stand on an official footprint.
import * as THREE from "three";
import { P, pointInRing } from "../../frame.ts";
import { glow, mat } from "../../kit.ts";
import type { BuildCtx, ExtraDef } from "../../types.ts";
import { V, bars, dots, put, quad } from "./common.ts";
import type { Seg } from "./common.ts";

/**
 * Positions (official metres east, north) and turn (degrees). The first three are the sunshade icons of the official
 * 2D illustration (nibiru-map-2026.webp) on the north promenade, converted with the map alignment; the fourth is the
 * flower on the south-east promenade at (117, -130), on open paving 4.8 m south of BAR 15: two photos with solved camera poses ("Imagine promenada in
 * care se vede si iesirea" ~(115, -127), the night drone screenshot ~(134, -123)); see data/map3d/photo-decor.json.
 */
export const FLOWERS: [number, number, number][] = [
  [-116.6, 139.7, 20],
  [-51.6, 116.0, 20],
  [-2.9, 98.2, 20],
  [117.0, -130.0, 20],
];

const COL_H = 5.5, TOP = 10.4, REACH = 5.8;

function flower(): THREE.Group {
  const g = new THREE.Group();
  const white = mat("#f1f2f0", { rough: 0.55, flat: true }), steel = mat("#a9afb6", { rough: 0.4, metal: 0.6 });
  const sailM = mat("#dcc28e", { rough: 0.9, side: THREE.DoubleSide });
  // tapered faceted column (square, turned 45°), narrow at the foot
  const col = new THREE.Mesh(new THREE.CylinderGeometry(1.35, 0.8, COL_H, 4, 1), white);
  col.geometry.translate(0, COL_H / 2, 0);
  col.rotation.y = Math.PI / 4;
  g.add(col);
  // spotlights under the head of the column
  const spots: THREE.Vector3[] = [];
  for (let i = 0; i < 4; i++) { const a = (i / 4) * Math.PI * 2; spots.push(V(Math.cos(a) * 1.1, COL_H - 0.25, Math.sin(a) * 1.1)); }
  g.add(dots(spots, 0.14, "#c46bff", 2.4));
  // hub, mast and four arms; each arm is a triangle frame (upper and lower chord)
  const hub = V(0, COL_H + 0.6, 0);
  const segs: Seg[] = [[V(0, COL_H, 0), V(0, COL_H + 2.6, 0)]];
  const tips: THREE.Vector3[] = [];
  for (let i = 0; i < 4; i++) {
    const a = (i / 4) * Math.PI * 2;
    const tip = V(Math.cos(a) * REACH, TOP, Math.sin(a) * REACH);
    tips.push(tip);
    const low = V(Math.cos(a) * 1.0, COL_H, Math.sin(a) * 1.0);
    const mid = V(Math.cos(a) * 1.6, COL_H + 2.6, Math.sin(a) * 1.6);
    segs.push([low, tip], [mid, tip], [low, mid], [V(0, COL_H + 2.6, 0), mid]);
  }
  g.add(bars(segs, 0.07, steel, 5));
  // four sails: a triangle from the tips of two neighbouring arms down to a corner just above the column head
  for (let i = 0; i < 4; i++) {
    const a = tips[i], b = tips[(i + 1) % 4], m = (((i + 0.5) / 4) * Math.PI * 2);
    const low = V(Math.cos(m) * 1.1, COL_H + 0.7, Math.sin(m) * 1.1);
    g.add(quad(low, a, b, b, sailM));
  }
  const glowHead = new THREE.Mesh(new THREE.SphereGeometry(0.35, 10, 8), glow("#c46bff", 1.6));
  g.add(put(glowHead, 0, COL_H + 0.3, 0));
  return g;
}

function build(ctx: BuildCtx): THREE.Object3D {
  const g = new THREE.Group();
  for (const [e, n, turn] of FLOWERS) {
    // never on an official footprint
    if (ctx.data.cladiri.some((c) => pointInRing(c.poligon, e, n))) continue;
    const f = flower();
    f.position.copy(P(e, n));
    f.rotation.y = (turn * Math.PI) / 180;
    g.add(f);
  }
  return g;
}

export const flowers: ExtraDef = {
  id: "x-flori-parasolar",
  nume: "Florile parasolar (promenadă)",
  build,
  pozitie: "estimată din fotografii",
  sursa: "fotografii",
  inaltime_m: TOP,
  nota: "Patru parasolare „floare” (coloană albă de 5,5 m, patru brațe, pânze bej, vârf 10,4 m, anvergură ~12 m) după fotografiile promenadei. Nu sunt în harta oficială: trei poziții după pictogramele din ilustrația oficială 2D, una după fotografia din dronă de seară; niciuna pe un contur oficial.",
};

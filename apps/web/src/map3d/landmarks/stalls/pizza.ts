// nib-041 Pizza Mafia: turquoise two-level container block. L-shaped footprint: a tall front wing (x -11.1..-5.6,
// z -5.6..5.5) and a lower, set-back main body (x -5.6..5.6, z -5.6..0). Looks from the photos "cu vedere la pizza
// mafia" and "food zone cu pizza mafia".
import type * as THREE from "three";
import type { Building, BuildCtx } from "../../types.ts";
import { C, awning, balustrade, blk, bar, glassMat, lamp, posts, slatRoof, solid, start, txt, wallQ, FACE } from "./parts.ts";

const TEAL = "#58c0c3", TEAL_D = "#3a9ea4", MAROON = "#6b2338", YEL = "#f4b63a", ORG = "#f2a23e";

export function buildPizzaMafia(b: Building, _ctx: BuildCtx): THREE.Object3D {
  const { g } = start(b);
  const teal = solid(TEAL), tealD = solid(TEAL_D), org = solid(ORG), glass = glassMat("#cfe8e6", 0.3);

  // ---- front wing: ground floor with orange interior behind glass, counters on the front and on the +x side ----
  blk(g, org, [-11.0, -5.7], [0, 3.1], [-5.5, 5.2]);
  blk(g, teal, [-11.1, -5.6], [0, 0.95], [5.2, 5.5]); // base walls
  blk(g, teal, [-5.7, -5.5], [0, 0.95], [-0.1, 5.5]);
  wallQ(g, glass, -11.0, 5.45, -5.7, 5.45, 0.95, 2.95);
  wallQ(g, glass, -5.62, 5.4, -5.62, 0.1, 0.95, 2.95);
  posts(g, teal, [[-11.0, 5.38], [-8.3, 5.38], [-5.72, 5.38], [-5.72, 0.1], [-5.72, 2.8], [-11.0, 0.1]], 0, 3.1, 0.24);
  bar(g, tealD, [-11.1, 5.4], [-5.6, 5.4], 3.0, 0.2, 0.2);
  bar(g, tealD, [-5.7, 5.4], [-5.7, 0], 3.0, 0.2, 0.2);
  for (const x of [-10.3, -8.9, -7.4]) lamp(g, x, 2.55, 5.05, 0.13);
  // ---- front wing: upper terrace ----
  blk(g, tealD, [-11.1, -5.6], [3.1, 3.32], [-5.6, 5.5]); // deck
  blk(g, teal, [-11.1, -5.6], [3.32, 6.45], [-5.6, -5.4]); // back wall
  blk(g, teal, [-11.1, -10.9], [3.32, 6.45], [-5.6, 5.5]); // left wall
  blk(g, teal, [-5.8, -5.6], [3.1, 6.8], [-5.6, 5.5]); // +x side: solid panel under the big lettering
  posts(g, teal, [[-10.97, 5.38], [-5.72, 5.38]], 3.3, 6.8, 0.26);
  blk(g, teal, [-11.1, -5.6], [6.32, 6.8], [5.25, 5.5]); // front fascia
  blk(g, tealD, [-11.1, -5.6], [6.45, 6.7], [-5.6, 5.5]); // roof
  slatRoof(g, [-10.9, -5.8], [-5.4, 5.3], 6.4);
  for (const z of [-2.5, 0.5, 3.5]) bar(g, tealD, [-10.9, z], [-5.8, z], 6.3, 0.1, 0.16);
  balustrade(g, MAROON, -10.85, 5.36, -5.85, 5.36, 3.32, 4.5);
  txt(g, "PIZZA", 3.2, 1.2, -8.35, 4.15, 5.4, { ry: FACE.front, weight: 900 });
  txt(g, "MAFIA", 3.4, 1.2, -8.35, 3.55, 5.4, { ry: FACE.front, weight: 900 });
  // the big lettering on the +x side of the wing
  txt(g, "PIZZA", 4.5, 1.2, -5.57, 5.95, 2.75, { ry: FACE.right, weight: 900 });
  txt(g, "MAFIA", 4.7, 1.2, -5.57, 4.7, 2.75, { ry: FACE.right, weight: 900 });
  txt(g, "Omnia", 2.4, 0.6, -5.57, 3.85, 2.75, { ry: FACE.right, weight: 500 });
  // awnings: front (left part) and two on the +x side
  awning(g, -11.1, 5.5, -8.0, 5.5, { yWall: 3.05, yOut: 2.78, depth: 1.3, val: 0.3, a: YEL, b: "#ffffff", valColor: YEL });
  awning(g, -5.6, 5.4, -5.6, 2.9, { yWall: 3.05, yOut: 2.78, depth: 1.3, val: 0.3, a: YEL, b: "#ffffff", valColor: ORG });
  awning(g, -5.6, 2.7, -5.6, 0.05, { yWall: 3.05, yOut: 2.78, depth: 1.3, val: 0.3, a: YEL, b: "#ffffff", valColor: ORG, text: "ORDER HERE" });

  // ---- main body: lower, set back ----
  blk(g, org, [-5.5, 5.5], [0, 3.1], [-5.5, -0.3]);
  blk(g, teal, [-5.6, 5.6], [0, 0.95], [-0.3, 0]);
  wallQ(g, glass, -5.5, -0.05, 5.5, -0.05, 0.95, 2.95);
  posts(g, teal, [[-5.5, -0.1], [-2.75, -0.1], [0, -0.1], [2.75, -0.1], [5.5, -0.1]], 0, 3.1, 0.24);
  bar(g, tealD, [-5.6, -0.1], [5.6, -0.1], 3.0, 0.2, 0.2);
  awning(g, -5.5, 0.05, 5.5, 0.05, { yWall: 3.05, yOut: 2.78, depth: 1.3, val: 0.3, a: YEL, b: "#ffffff", valColor: YEL, text: "PASTA" });
  for (const x of [-4, -1.6, 1.6, 4]) lamp(g, x, 2.5, -0.6, 0.13);
  blk(g, tealD, [-5.6, 5.6], [3.1, 3.32], [-5.6, 0]);
  blk(g, teal, [-5.6, 5.6], [3.32, 5.9], [-5.6, -5.4]);
  blk(g, teal, [5.4, 5.6], [3.32, 5.9], [-5.6, 0]);
  balustrade(g, MAROON, -5.5, -0.1, 5.5, -0.1, 3.32, 4.45);
  posts(g, teal, [[-5.5, -0.1], [-2.75, -0.1], [0, -0.1], [2.75, -0.1], [5.5, -0.1]], 3.32, 5.9, 0.24);
  bar(g, tealD, [-5.6, -0.1], [5.6, -0.1], 5.8, 0.2, 0.25);
  slatRoof(g, [-5.6, 5.6], [-5.4, 0.1], 5.7);
  for (const x of [-4.1, -1.4, 1.4, 4.1]) bar(g, solid(C.timberDark), [x, -5.4], [x, 0], 5.85, 0.12, 0.16);
  return g;
}

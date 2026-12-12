// KFC, Dabo and Burgerini: the row of stalls seen in "Imagine promenada zona cu mancare". Front frame: +X to the right
// when looking at the front, so KFC lies on the left (-x) of Dabo and Burgerini on the right (+x).
import * as THREE from "three";
import type { Building, BuildCtx } from "../../types.ts";
import { C, awning, balustrade, bar, blk, bay, flat, glassMat, glassRail, lamp, logo, meshMat, posts, ring, slatRoof, solid, start, txt, wallQ, FACE, MESH_TILE } from "./parts.ts";

/** nib-284 KFC: black steel frame on three levels, a glazed ground floor, an open terrace and a crown of grey mesh. */
export function buildKfc(b: Building, ctx: BuildCtx): THREE.Object3D {
  const { g } = start(b);
  const black = solid("#1c1c20", { metal: 0.3 }), glass = glassMat("#6f8794", 0.4), mesh = meshMat("#a9bccb", "#46515c");
  const X: [number, number] = [-5.7, 5.7], Z: [number, number] = [-10.9, 0];
  // ground floor (to 2.45 m): dark interior behind a glazed front, deck fascia on top
  blk(g, solid("#2b2622"), [-5.6, 5.6], [0, 2.45], [-10.8, -0.5]);
  blk(g, black, [-5.7, 5.7], [0, 0.5], [-0.5, 0]);
  wallQ(g, glass, -5.6, -0.1, 5.6, -0.1, 0.5, 2.4);
  blk(g, solid("#e8e6e2"), [-0.4, -0.15], [0, 2.45], [-0.5, -0.1]); // the pale column in the photo
  blk(g, black, X, [2.45, 3.3], Z); // deck, its fascia band is the dark strip in the photo
  // terrace storey (3.3 .. 6.2 m): glass railing, black frame, pergola beams
  const px = [-5.65, -2.85, 0, 2.85, 5.65];
  posts(g, black, px.flatMap((x) => [[x, -0.1], [x, -10.8]] as [number, number][]), 0, 9.7, 0.2);
  posts(g, black, [[-5.65, -3.6], [-5.65, -7.2], [5.65, -3.6], [5.65, -7.2]], 3.3, 9.7, 0.2);
  glassRail(g, -5.6, -0.15, 5.6, -0.15, 3.3, 1.15);
  glassRail(g, -5.6, -10.7, -5.6, -0.15, 3.3, 1.15);
  glassRail(g, 5.6, -0.15, 5.6, -10.7, 3.3, 1.15);
  ring(g, black, [-5.7, 5.7], [-10.9, 0], 6.2, 0.22, 0.3);
  for (const z of [-2.7, -5.4, -8.1]) bar(g, black, [-5.7, z], [5.7, z], 6.05, 0.12, 0.24);
  for (const x of [-2.85, 0, 2.85]) bar(g, black, [x, -10.9], [x, 0], 5.95, 0.12, 0.2);
  // crown (6.2 .. 9.7 m): an empty frame clad in grey expanded mesh on all four sides
  const u = 11.4 / MESH_TILE;
  wallQ(g, mesh, -5.55, -0.18, 5.55, -0.18, 6.3, 9.6, u, 3.3 / MESH_TILE);
  wallQ(g, mesh, 5.55, -10.75, -5.55, -10.75, 6.3, 9.6, u, 3.3 / MESH_TILE);
  wallQ(g, mesh, 5.62, -0.2, 5.62, -10.7, 6.3, 9.6, 10.5 / MESH_TILE, 3.3 / MESH_TILE);
  wallQ(g, mesh, -5.62, -10.7, -5.62, -0.2, 6.3, 9.6, 10.5 / MESH_TILE, 3.3 / MESH_TILE);
  ring(g, black, [-5.7, 5.7], [-10.9, 0], 9.6, 0.22, 0.26);
  for (const y of [7.4, 8.5]) bar(g, black, [-5.7, -0.12], [5.7, -0.12], y, 0.06, 0.1);
  txt(g, "KFC", 3.0, 1.1, -1.0, 8.15, -0.05, { ry: FACE.front });
  logo(g, ctx, b.id, 1.5, 1.5, 2.1, 8.15, -0.05);
  for (const x of [-4.2, -1.4, 1.4, 4.2]) lamp(g, x, 5.7, -2.0, 0.1);
  return g;
}

/** nib-252 Dabo: white and light-grey frame, red base, white 3D lettering, upper terrace under a white pergola. */
export function buildDabo(b: Building, ctx: BuildCtx): THREE.Object3D {
  const { g } = start(b);
  const white = solid(C.white), red = solid("#c8102e"), glass = glassMat("#9fb7bf", 0.35), grey = solid("#b4b8bc");
  // ground floor: front part, rear part, red wall towards KFC (-x)
  blk(g, white, [-2.8, 3.0], [0, 3.1], [-11.2, -0.8]);
  blk(g, white, [-2.6, 0.4], [0, 3.1], [-16.6, -11.2]);
  blk(g, red, [-2.9, -2.7], [0, 3.1], [-11.2, 0.05]);
  blk(g, red, [-2.8, 3.0], [0, 0.9], [-0.8, 0.02]);
  wallQ(g, glass, -2.7, -0.05, 3.0, -0.05, 0.9, 2.5);
  blk(g, grey, [-2.8, 3.0], [2.5, 3.1], [-0.8, 0.12]); // fascia
  blk(g, white, [2.9, 3.0], [0, 3.1], [-11.2, 0.05]);
  for (const x of [-0.3, 1.2]) blk(g, solid("#dcdfe2"), [x - 0.4, x + 0.4], [0.9, 1.0], [-0.7, 0.04]);
  // upper terrace (official upper floor nib-336): deck, balustrade carrying the lettering, white pergola
  blk(g, white, [-2.9, 2.9], [3.1, 3.3], [-5.7, 0.15]);
  blk(g, white, [-2.9, 2.9], [3.3, 4.35], [-0.25, -0.05]); // balustrade panel
  posts(g, white, [[-2.85, -0.1], [2.85, -0.1], [-2.85, -2.9], [2.85, -2.9], [-2.85, -5.7], [2.85, -5.7], [0, -0.1]], 3.3, 6.2, 0.16);
  glassRail(g, -2.85, -5.7, -2.85, -0.1, 3.3, 1.0, "#e0e2e4");
  glassRail(g, 2.85, -0.1, 2.85, -5.7, 3.3, 1.0, "#e0e2e4");
  ring(g, white, [-2.9, 2.9], [-5.8, 0.15], 6.15, 0.2, 0.22);
  for (const z of [-1.4, -2.9, -4.3]) bar(g, white, [-2.9, z], [2.9, z], 6.1, 0.12, 0.18);
  balustrade(g, "#f6f6f4", -2.9, 0.12, 2.9, 0.12, 5.55, 6.15); // fringe of hanging slats under the roof edge
  blk(g, white, [-2.9, 2.9], [6.15, 6.3], [-5.8, 0.15]);
  txt(g, "DABO", 3.6, 0.9, 0, 3.8, 0.08, { ry: FACE.front, fg: "#ffffff" });
  blk(g, solid("#b9bdc1"), [-2.8, 2.8], [3.3, 4.3], [-0.06, 0.04]); // light plate behind the lettering
  txt(g, "DABO", 3.6, 0.9, -2.9, 3.8, -2.6, { ry: FACE.left });
  logo(g, ctx, b.id, 0.9, 0.9, 2.3, 5.2, 0.2);
  for (const x of [-1.5, 0, 1.5]) lamp(g, x, 2.3, -0.5, 0.1);
  return g;
}

/** nib-251 Burgerini: red base and "order here" band, a yellow-orange panel with the logo, dark steel pergola above. */
export function buildBurgerini(b: Building, ctx: BuildCtx): THREE.Object3D {
  const { g } = start(b);
  const white = solid("#e9e7e3"), red = solid("#c8102e"), yellow = solid("#f2a100"), steel = solid("#4a4d52", { metal: 0.3 }), glass = glassMat("#9fb7bf", 0.35);
  blk(g, white, [-2.8, 2.8], [0, 3.1], [-11.2, -0.8]);
  blk(g, white, [0.2, 3.0], [0, 3.1], [-16.7, -11.2]);
  blk(g, red, [-2.8, 2.8], [0, 1.0], [-0.8, 0.02]);
  wallQ(g, glass, -2.8, -0.05, 2.8, -0.05, 1.0, 2.7);
  blk(g, red, [-2.8, 2.8], [2.7, 3.15], [-0.8, 0.1]);
  txt(g, "order here", 1.5, 0.3, -1.25, 2.93, 0.12, { ry: FACE.front });
  txt(g, "order here", 1.5, 0.3, 1.25, 2.93, 0.12, { ry: FACE.front });
  posts(g, white, [[-2.8, -0.05], [-0.95, -0.05], [0.95, -0.05], [2.8, -0.05]], 1.0, 2.7, 0.14);
  blk(g, solid("#dcdcdc"), [-2.8, 2.8], [1.0, 1.06], [-0.8, 0.0]);
  // yellow-orange panel with the official logo
  blk(g, yellow, [-2.8, 2.8], [3.15, 4.7], [-0.3, 0.05]);
  logo(g, ctx, b.id, 4.6, 1.35, 0, 3.92, 0.07);
  // upper terrace (official upper floor nib-335): steel frame and pergola, open towards the front
  blk(g, white, [-2.8, 2.8], [3.1, 3.3], [-5.7, 0.05]);
  blk(g, white, [-2.8, 2.8], [3.3, 3.9], [-5.8, -5.6]);
  posts(g, steel, [[-2.75, -0.1], [2.75, -0.1], [-2.75, -2.9], [2.75, -2.9], [-2.75, -5.65], [2.75, -5.65]], 3.3, 6.2, 0.16);
  glassRail(g, -2.75, -5.65, -2.75, -0.1, 3.3, 1.0, "#6c7076");
  glassRail(g, 2.75, -0.1, 2.75, -5.65, 3.3, 1.0, "#6c7076");
  ring(g, steel, [-2.8, 2.8], [-5.8, 0.05], 6.15, 0.18, 0.22);
  for (const z of [-1.4, -2.9, -4.3]) bar(g, steel, [-2.8, z], [2.8, z], 6.1, 0.1, 0.18);
  for (const x of [-1.4, 0, 1.4]) bar(g, steel, [x, -5.8], [x, 0.05], 6.05, 0.08, 0.14);
  flat(g, solid("#6a6e74"), [-2.8, 2.8], [-11.2, -5.8], 3.15);
  for (const x of [-1.6, 0, 1.6]) lamp(g, x, 2.3, -0.5, 0.1);
  void bay; void slatRoof;
  return g;
}

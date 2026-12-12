// Cartofisserie, La Mici and Splendid Chicken: the row seen in "Imagine promenada zona cu mancare unde se vede
// cartofiseria". Their fronts face south (200 deg), so +X is east: Splendid Chicken on the left, La Mici on the right.
import * as THREE from "three";
import type { Building, BuildCtx } from "../../types.ts";
import { C, balustrade, bar, blk, face, flat, glassMat, glassRail, lamp, logo, meshMat, posts, ring, rib, slatMat, SLAT_TILE, solid, start, stairs, txt, wallQ, FACE, MESH_TILE, roundLogo } from "./parts.ts";

const ORANGE = "#f28c1e", YELLOW = "#f8b400", WOOD = "#8a5a34";

/** nib-183 Cartofisserie: yellow-orange container with counters, an orange terrace on the left, a yellow mesh box on the right. */
export function buildCartofisserie(b: Building, ctx: BuildCtx): THREE.Object3D {
  const { g } = start(b);
  const dark = solid("#2b2420"), wood = slatMat(WOOD, -0.5), glass = glassMat("#3b3530", 0.55);
  // ground floor: left part (front at z=0) and right block (front at z=3)
  rib(g, ORANGE, [-2.9, 2.8], [0, 3.2], [-5.5, 0]);
  rib(g, ORANGE, [2.8, 8.5], [0, 3.2], [-5.5, 3.0]);
  // counters: a timber base, dark interior behind glass, posters
  wallQ(g, wood, -2.7, 0.04, 2.7, 0.04, 0, 1.0, 5.4 / SLAT_TILE, 1);
  wallQ(g, wood, 3.0, 3.04, 8.4, 3.04, 0, 1.0, 5.4 / SLAT_TILE, 1);
  wallQ(g, glass, -2.6, 0.05, 2.7, 0.05, 1.0, 2.5);
  wallQ(g, glass, 3.0, 3.05, 8.4, 3.05, 1.0, 2.5);
  blk(g, dark, [-2.6, 2.7], [1.0, 2.5], [-0.8, -0.5]);
  blk(g, dark, [3.0, 8.4], [1.0, 2.5], [2.2, 2.5]);
  for (const x of [-0.9, 0.2, 1.3]) blk(g, solid(["#f4c23a", "#e24a2a", "#f4c23a"][Math.round((x + 0.9) / 1.1)]), [x - 0.3, x + 0.3], [1.1, 2.3], [0.04, 0.08]);
  txt(g, "CARTOFISSERIE", 4.9, 0.5, 0.0, 2.85, 0.04, { ry: FACE.front, fg: "#f6a840", weight: 700 });
  txt(g, "CARTOFISSERIE", 3.2, 0.32, 5.6, 2.85, 3.04, { ry: FACE.front, fg: "#ffffff" });
  roundLogo(g, ctx, b.id, 0.5, "#1d3557", -2.0, 1.8, 0.09);
  // orange terrace over the left part: deck, perforated rail with the black banner, string-light posts
  blk(g, solid(ORANGE), [-2.9, 2.8], [3.2, 3.4], [-5.5, 0]);
  balustrade(g, ORANGE, -2.9, -0.1, 2.8, -0.1, 3.4, 4.35);
  txt(g, "CARTOFII #1", 3.4, 0.8, 0, 3.9, 0.0, { ry: FACE.front, bg: "#1d1d1f", weight: 900 });
  glassRail(g, -2.9, -5.4, -2.9, -0.1, 3.4, 1.0, "#d77a16");
  rib(g, ORANGE, [-2.9, 2.8], [3.4, 4.4], [-5.5, -5.3]);
  // yellow expanded-mesh box over the forward right block: slopes outwards going up, flat yellow roof
  const mesh = meshMat("#f8b400", "#c88a00");
  const sl = 3.8 / MESH_TILE;
  face(g, mesh, [[3.3, 3.2, 2.3], [8.0, 3.2, 2.3], [8.5, 6.6, 3.0], [2.8, 6.6, 3.0]], 5.7 / MESH_TILE, sl);
  face(g, mesh, [[8.0, 3.2, 2.3], [8.0, 3.2, -5.5], [8.5, 6.6, -5.5], [8.5, 6.6, 3.0]], 8 / MESH_TILE, sl);
  face(g, mesh, [[3.3, 3.2, -5.5], [3.3, 3.2, 2.3], [2.8, 6.6, 3.0], [2.8, 6.6, -5.5]], 8 / MESH_TILE, sl);
  blk(g, solid(YELLOW), [2.8, 8.5], [6.6, 6.8], [-5.5, 3.0]);
  blk(g, solid(YELLOW), [2.8, 8.5], [3.2, 3.35], [-5.5, 3.0]);
  for (const x of [2.8, 8.5]) bar(g, solid(YELLOW), [x, 3.0], [x, -5.5], 6.6, 0.1, 0.1);
  roundLogo(g, ctx, b.id, 0.95, "#1d3557", 6.3, 5.0, 3.12);
  roundLogo(g, ctx, b.id, 0.7, "#1d3557", 3.9, 5.4, 3.0);
  void flat; void bar; void posts; void ring; void lamp;
  return g;
}

/** nib-184 La Mici: red containers with white lettering and a raised red billboard box on white stilts. */
export function buildLaMici(b: Building, ctx: BuildCtx): THREE.Object3D {
  const { g } = start(b);
  const RED = "#d8262f";
  rib(g, RED, [-5.8, 5.8], [0, 3.1], [-5.6, 0]);
  rib(g, RED, [-5.8, 0.2], [0, 3.1], [-8.3, -5.6]);
  wallQ(g, glassMat("#3a1e20", 0.55), -5.0, 0.05, 5.0, 0.05, 0.9, 2.4);
  blk(g, solid("#2b1a1a"), [-5.0, 5.0], [0.9, 2.4], [-0.6, -0.4]);
  blk(g, solid("#f2f2f0"), [-5.0, 5.0], [0.85, 0.95], [-0.5, 0.15]);
  txt(g, "LA MICI", 3.2, 0.55, 0.0, 2.75, 0.04, { ry: FACE.front });
  // raised billboard box on four white stilts
  posts(g, solid("#f1f1ef", { metal: 0.3 }), [[-5.2, -0.4], [5.2, -0.4], [-5.2, -4.8], [5.2, -4.8], [0, -0.4]], 3.1, 5.7, 0.16);
  blk(g, solid(RED), [-5.8, 5.8], [5.7, 7.1], [-5.2, 0.1]);
  blk(g, solid("#f1f1ef"), [-5.8, 5.8], [5.6, 5.7], [-5.2, 0.1]);
  txt(g, "La Mici", 3.2, 0.8, 0.8, 6.4, 0.13, { ry: FACE.front });
  roundLogo(g, ctx, b.id, 0.55, "#ffffff", -3.9, 6.4, 0.12);
  return g;
}

/** nib-074 Splendid Chicken: orange corrugated container, outside stair, dark portal, orange mesh cage on the roof. */
export function buildSplendidChicken(b: Building, ctx: BuildCtx): THREE.Object3D {
  const { g } = start(b);
  const steel = solid("#35383e", { metal: 0.3 });
  rib(g, ORANGE, [-5.6, 5.6], [0, 3.2], [-8.5, 0]);
  // dark teal portal with the lit "CHICKEN" sign, counter inside
  blk(g, solid("#1f5560"), [-5.0, 1.0], [0, 3.0], [-0.3, 0.12]);
  blk(g, solid("#2a1d18"), [-4.6, 0.6], [0.9, 2.5], [-0.6, -0.2]);
  blk(g, solid("#2b2f35"), [-5.0, 1.0], [2.45, 3.05], [-0.1, 0.22]);
  txt(g, "SPLENDID CHICKEN", 5.4, 0.5, -2.0, 2.78, 0.24, { ry: FACE.front, fg: "#ff9a3c", lit: true });
  logo(g, ctx, b.id, 1.3, 1.3, 3.0, 1.9, 0.04);
  // outside stair up to the roof terrace, on the right of the front
  stairs(g, solid("#2e3036"), "z", [4.0, 5.6], 0.2, -3.8, 0, 3.3);
  blk(g, solid("#d97a14"), [-5.6, 5.6], [3.2, 3.4], [-8.5, -3.8]);
  blk(g, solid("#d97a14"), [-5.6, 3.9], [3.2, 3.4], [-3.8, 0]);
  glassRail(g, -5.6, 0, 3.9, 0, 3.4, 1.0, "#d97a14");
  glassRail(g, 3.9, 0, 3.9, -3.8, 3.4, 1.0, "#d97a14");
  // orange expanded-mesh cage on the roof, about 6.5 m
  const mesh = meshMat("#f28c1e", "#a85a10");
  posts(g, steel, [[-5.5, -4.0], [-0.5, -4.0], [-5.5, -8.4], [-0.5, -8.4]], 3.4, 6.5, 0.14);
  wallQ(g, mesh, -5.5, -4.0, -0.5, -4.0, 3.4, 6.5, 5 / MESH_TILE, 3.1 / MESH_TILE);
  wallQ(g, mesh, -0.5, -4.0, -0.5, -8.4, 3.4, 6.5, 4.4 / MESH_TILE, 3.1 / MESH_TILE);
  wallQ(g, mesh, -5.5, -8.4, -5.5, -4.0, 3.4, 6.5, 4.4 / MESH_TILE, 3.1 / MESH_TILE);
  wallQ(g, mesh, -0.5, -8.4, -5.5, -8.4, 3.4, 6.5, 5 / MESH_TILE, 3.1 / MESH_TILE);
  blk(g, steel, [-5.6, -0.4], [6.5, 6.6], [-8.5, -3.9]);
  void C; void balustrade; void bar; void ring; void flat; void lamp; void THREE;
  return g;
}

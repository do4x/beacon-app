// Book Zone (+ upper floor nib-333), August Rumenit and Tuborg: stalls from the photos "bookzone" and "tuborg".
import * as THREE from "three";
import type { Building, BuildCtx } from "../../types.ts";
import { canvasTexture, glow, mat } from "../../kit.ts";
import { awnMat, bar, billboard, blk, face, glassMat, logo, meshMat, playTri, posts, rib, solid, start, stairs, txt, umbrella, wallQ, FACE } from "./parts.ts";

/** nib-211 Book Zone: purple corrugated container with a perforated parapet and two geodesic umbrellas on the roof. */
export function buildBookZone(b: Building, ctx: BuildCtx): THREE.Object3D {
  const { g } = start(b);
  const PUR = "#a02d8c";
  const dark = solid("#0d0c12"), glassD = glassMat("#22343d", 0.82), frame = solid("#3a3a40");
  rib(g, PUR, [-2.6, 2.6], [0, 3.0], [-8.5, 0]);
  // violet LED line and the perforated parapet (top about 4.2 m in the photo, official 3.6)
  const led = glow("#a98bff", 1.3);
  blk(g, led, [-2.62, 2.62], [3.0, 3.06], [-0.02, 0.03]);
  blk(g, led, [2.58, 2.65], [3.0, 3.06], [-8.5, 0]);
  blk(g, solid("#6b1f66"), [-2.55, 2.55], [3.0, 4.2], [-8.45, -0.05]);
  const perf = meshMat(PUR, "#4a1346", false);
  wallQ(g, perf, -2.6, 0.01, 2.6, 0.01, 3.06, 4.2, 5.2 / 0.2, 1.14 / 0.2);
  wallQ(g, perf, 2.6, 0.0, 2.6, -8.5, 3.06, 4.2, 8.5 / 0.2, 1.14 / 0.2);
  wallQ(g, perf, -2.6, -8.5, -2.6, 0.0, 3.06, 4.2, 8.5 / 0.2, 1.14 / 0.2);
  wallQ(g, perf, 2.6, -8.5, -2.6, -8.5, 3.06, 4.2, 5.2 / 0.2, 1.14 / 0.2);
  blk(g, solid("#7b2a78"), [-2.62, 2.62], [4.2, 4.25], [-8.52, 0.02]);
  // front: doorway, tall narrow windows on the left, a big window by the corner
  wallQ(g, dark, -1.0, 0.03, 0.8, 0.03, 0, 2.5);
  blk(g, frame, [-1.08, -1.0], [0, 2.58], [-0.02, 0.05]);
  blk(g, frame, [0.8, 0.88], [0, 2.58], [-0.02, 0.05]);
  blk(g, frame, [-1.08, 0.88], [2.5, 2.58], [-0.02, 0.05]);
  wallQ(g, glassD, -2.3, 0.03, -2.05, 0.03, 0.6, 2.2);
  wallQ(g, glassD, -1.75, 0.03, -1.5, 0.03, 0.6, 2.2);
  wallQ(g, glassD, 1.25, 0.03, 2.45, 0.03, 0.45, 2.9);
  blk(g, frame, [1.2, 1.25], [0.4, 2.95], [-0.01, 0.05]);
  blk(g, frame, [2.45, 2.5], [0.4, 2.95], [-0.01, 0.05]);
  blk(g, frame, [1.2, 2.5], [2.9, 2.95], [-0.01, 0.05]);
  txt(g, "BOOKZONE", 3.0, 0.5, -0.4, 3.62, 0.04, { ry: FACE.front });
  // +x long side: a narrow window by the corner, the mural, another window, lettering on the parapet
  wallQ(g, glassD, 2.63, -0.35, 2.63, -1.1, 0.6, 2.6);
  const mural = canvasTexture("mural-bookzone", 128, 160, (c, w, h) => {
    c.fillStyle = "#101820"; c.fillRect(0, 0, w, h);
    const grd = c.createLinearGradient(0, 0, w, h); grd.addColorStop(0, "#ff4fa8"); grd.addColorStop(0.5, "#1c2a48"); grd.addColorStop(1, "#22d3a0");
    c.fillStyle = grd; c.fillRect(0, 0, w, h);
    c.fillStyle = "#3fcf6a"; c.beginPath(); c.ellipse(w * 0.62, h * 0.42, w * 0.2, h * 0.3, 0, 0, Math.PI * 2); c.fill();
    c.fillStyle = "#ff3c8e"; c.fillRect(w * 0.42, h * 0.38, w * 0.4, h * 0.05);
    c.fillStyle = "#101010"; c.fillRect(w * 0.05, h * 0.55, w * 0.4, h * 0.4);
  });
  wallQ(g, mat("#ffffff", { map: mural, rough: 0.6 }), 2.63, -1.5, 2.63, -3.7, 0.4, 2.9);
  wallQ(g, glassD, 2.63, -4.0, 2.63, -5.0, 0.6, 2.6);
  txt(g, "BOOKZONE", 3.0, 0.5, 2.67, 3.62, -3.0, { ry: FACE.right });
  // two geodesic umbrellas: one over the front of the roof, one over the rear (upper-floor ring nib-333)
  umbrella(g, 0.0, -2.7, 4.2, 2.6);
  umbrella(g, -0.05, -7.2, 4.2, 2.3);
  void bar; void posts; void awnMat; void logo; void ctx; void face; void stairs; void billboard; void playTri; void umbrella; void THREE;
  return g;
}

/** nib-182 August Rumenit: black container, a red perforated block on top, and a tall striped pylon in a black portal. */
export function buildAugustRumenit(b: Building, _ctx: BuildCtx): THREE.Object3D {
  const { g } = start(b);
  const steel = solid("#17171a", { metal: 0.4 });
  rib(g, "#1b1b1f", [-5.7, 5.7], [0, 3.0], [-5.8, 0]);
  blk(g, solid("#2a2a30"), [-5.0, 1.0], [0.9, 2.4], [-0.1, 0.06]);
  txt(g, "AUGUST RUMENIT", 4.0, 0.3, -2.0, 2.7, 0.08, { ry: FACE.front });
  // red perforated block on the roof, about 3 x 2.5 m
  blk(g, solid("#c8321e"), [-4.2, -1.2], [3.0, 5.7], [-4.6, -1.8]);
  const perf = meshMat("#d6402a", "#7a1a10", false);
  wallQ(g, perf, -4.2, -1.78, -1.2, -1.78, 3.05, 5.65, 3 / 0.2, 2.6 / 0.2);
  wallQ(g, perf, -1.18, -4.6, -1.18, -1.8, 3.05, 5.65, 2.8 / 0.2, 2.6 / 0.2);
  // striped pylon (vertical orange and white stripes) and the black portal beam
  const stripe = awnMat("#f08c1a", "#ffffff");
  const PY: [number, number] = [-5.6, -4.1];
  face(g, stripe, [[PY[0], 0, -0.3], [PY[1], 0, -0.3], [PY[1], 7.5, -0.3], [PY[0], 7.5, -0.3]], 1.5 / 0.7, 1);
  face(g, stripe, [[PY[1], 0, -0.3], [PY[1], 0, -1.2], [PY[1], 7.5, -1.2], [PY[1], 7.5, -0.3]], 0.9 / 0.7, 1);
  face(g, stripe, [[PY[0], 0, -1.2], [PY[0], 0, -0.3], [PY[0], 7.5, -0.3], [PY[0], 7.5, -1.2]], 0.9 / 0.7, 1);
  blk(g, steel, [-5.7, -4.0], [7.3, 7.7], [-1.3, -0.2]);
  bar(g, steel, [-4.0, -0.75], [0.6, -0.75], 7.5, 0.3, 0.4);
  posts(g, steel, [[0.6, -0.75]], 3.0, 7.7, 0.3);
  return g;
}

/** nib-194 Tuborg: green container bar, black menu boards, two big tilted green billboards, a closed green container. */
export function buildTuborg(b: Building, ctx: BuildCtx): THREE.Object3D {
  const { g } = start(b);
  const GREEN = "#10843c", LIME = "#c8f03a";
  rib(g, GREEN, [-11.8, 3.6], [0, 2.9], [-9.2, -1.7]);
  rib(g, GREEN, [3.6, 7.7], [0, 2.6], [-9.2, -3.6]);
  rib(g, GREEN, [3.8, 7.7], [0, 2.6], [-3.6, -0.8]);
  playTri(g, 2.4, LIME, 5.75, 1.4, -0.79);
  // serving counter and the dark bar behind it with its black menu boards
  blk(g, solid("#2f9d3f"), [-7.2, 3.6], [0, 1.1], [-1.5, 0]);
  blk(g, solid("#1a1a1e"), [-7.2, 3.6], [1.1, 2.9], [-1.75, -1.65]);
  wallQ(g, solid("#14141a"), -7.2, -1.62, 3.6, -1.62, 1.1, 2.4);
  for (let i = 0; i < 7; i++) {
    const x = -6.6 + i * 1.5;
    blk(g, solid("#0c0c0f"), [x - 0.65, x + 0.65], [1.95, 2.65], [-1.62, -1.55]);
    blk(g, glow("#fff1c9", 0.5), [x - 0.5, x + 0.5], [2.1, 2.14], [-1.55, -1.53]);
    blk(g, glow("#fff1c9", 0.5), [x - 0.5, x + 0.5], [2.3, 2.34], [-1.55, -1.53]);
  }
  for (let i = 0; i < 5; i++) playTri(g, 0.95, LIME, -6.0 + i * 2.5, 0.55, 0.01);
  // fridges: Coca-Cola (red) and Tuborg (green) with lit fronts
  for (const [x, c] of [[-6.4, "#c8102e"], [-4.0, "#1d4a2f"], [-1.7, "#c8102e"], [0.8, "#1d4a2f"]] as [number, string][]) {
    blk(g, solid(c), [x - 0.4, x + 0.4], [1.1, 2.1], [-1.55, -0.85]);
    blk(g, glow("#e8f4ff", 0.8), [x - 0.3, x + 0.3], [1.3, 1.9], [-0.86, -0.84]);
  }
  logo(g, ctx, b.id, 1.0, 1.0, 2.4, 1.7, -0.8);
  // two big tilted billboards on the roof (top about 4.8 m)
  billboard(g, "TUBORG DĂ TONUL!", 7.4, 2.0, -7.4, 2.9, -2.2, 0.25, "#1b8a3e");
  billboard(g, "DRINKS", 6.4, 2.0, 0.3, 2.9, -2.2, 0.25, "#1b8a3e");
  void bar; void posts; void awnMat; void face; void stairs; void umbrella; void THREE; void mat; void canvasTexture;
  return g;
}

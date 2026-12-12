// Brand stands near the Ferris wheel and the promenade: eMAG, the Red Bull entries, Takis, Velo, Jagermeister,
// and Shaormeria Baneasa (night drone photo).
import * as THREE from "three";
import { prism } from "../../kit.ts";
import type { Building, BuildCtx } from "../../types.ts";
import { C, awning, balustrade, bar, billboard, blk, ext, face, glassMat, glassRail, lamp, logo, meshMat, posts, rib, slatRoof, slatMat, solid, start, stairs, txt, wallQ, FACE, MESH_TILE } from "./parts.ts";
import { canvasTexture, glow, mat } from "../../kit.ts";

/** The eMAG wordmark: a red lower-case "e" and the blue "MAG" in one texture (alpha-cut, no background). */
function emagTexture(): THREE.CanvasTexture {
  return canvasTexture("emag-wordmark", 512, 128, (c) => {
    c.textBaseline = "middle";
    c.font = "900 118px Arial, Helvetica, sans-serif";
    const eW = c.measureText("e").width, magW = c.measureText("MAG").width, x0 = (512 - eW - magW) / 2;
    c.fillStyle = "#e3262e";
    c.fillText("e", x0, 70);
    c.fillStyle = "#2a2f9a";
    c.fillText("MAG", x0 + eW, 70);
  });
}

/** nib-310 eMAG: dark blue corrugated container, blue columns, glazed front, a thick light-grey roof fascia with 3D letters. */
export function buildEmag(b: Building, ctx: BuildCtx): THREE.Object3D {
  const { g } = start(b);
  const glass = glassMat("#6f8fb3", 0.45);
  rib(g, "#24559e", [-4.8, 4.8], [0, 3.3], [-7.7, 0]);
  // columns with a lighter stripe, glazed front and left side, dark interior
  for (const x of [-4.8, -1.6, 1.6, 4.8]) {
    blk(g, solid("#1f3fa8"), [x - 0.15, x + 0.15], [0, 3.3], [-0.05, 0.18]);
    blk(g, solid("#3fa0ea"), [x - 0.04, x + 0.04], [0, 3.3], [0.18, 0.2]);
  }
  blk(g, solid("#0f1a2e"), [-4.6, 4.6], [0.2, 3.0], [-1.2, -0.9]);
  wallQ(g, glass, -4.6, 0.02, 4.6, 0.02, 0.2, 3.0);
  wallQ(g, glass, -4.93, -0.1, -4.93, -7.4, 0.2, 3.0);
  blk(g, solid("#0f1a2e"), [-4.7, -4.45], [0.2, 3.0], [-7.4, -0.1]);
  // roof fascia: thick light-grey slab with a chamfered front-left corner
  const grey = solid("#dde1e6", { rough: 0.5 });
  ext(g, grey, [[-5.3, -0.8], [-4.2, 0.55], [5.3, 0.55], [5.3, -7.9], [-5.3, -7.9]], 3.3, 4.25);
  // "eMAG": red "e" then blue "MAG", reading left to right as seen from outside (the +x of a face = to the right)
  const em = mat("#ffffff", { map: emagTexture(), alphaTest: 0.4, rough: 0.5 });
  const plane = (x: number, z: number, ry: number) => {
    const m = new THREE.Mesh(new THREE.PlaneGeometry(3.8, 0.95), em);
    m.userData.noShadow = true;
    m.position.set(x, 3.78, z);
    m.rotation.y = ry;
    g.add(m);
  };
  plane(-2.5, 0.58, FACE.front);
  plane(-5.34, -3.4, FACE.left);
  void logo; void ctx;
  return g;
}

/** nib-304 B10 Redbull: light-blue container below, a navy cube with a dotted facade and the Red Bull logo above. */
export function buildRedBull304(b: Building, ctx: BuildCtx): THREE.Object3D {
  const { g } = start(b);
  rib(g, "#3a78d0", [-2.9, 2.9], [0, 3.0], [-6.0, 0]);
  blk(g, solid("#e8edf5"), [-2.9, 2.9], [3.0, 3.12], [-6.0, 0]);
  blk(g, solid("#16224a"), [-2.9, 2.9], [3.12, 6.4], [-6.0, 0]);
  const dots = meshMat("#16224a", "#5f78b8", false);
  wallQ(g, dots, -2.9, 0.01, 2.9, 0.01, 3.2, 6.35, 5.8 / MESH_TILE, 3.15 / MESH_TILE);
  wallQ(g, dots, 2.91, 0, 2.91, -6, 3.2, 6.35, 6 / MESH_TILE, 3.15 / MESH_TILE);
  wallQ(g, dots, -2.91, -6, -2.91, 0, 3.2, 6.35, 6 / MESH_TILE, 3.15 / MESH_TILE);
  wallQ(g, glassMat("#1a2640", 0.6), -2.2, 0.03, 2.2, 0.03, 0.5, 2.5);
  logo(g, ctx, b.id, 2.6, 2.6, 0, 4.2, 0.03);
  return g;
}

/** nib-191 and nib-153 Red Bull: a navy box with a dotted facade, a blue base and the logo (no photo: official 3D look). */
export function buildRedBullBox(b: Building, ctx: BuildCtx): THREE.Object3D {
  const { g, f } = start(b);
  const w = f.width, d = f.depth, hw = w / 2;
  rib(g, "#16224a", [-hw, hw], [0, 3.6], [-d, 0]);
  blk(g, solid("#3a78d0"), [-hw, hw], [0, 0.9], [-d, 0.04]);
  const dots = meshMat("#16224a", "#5f78b8", false);
  wallQ(g, dots, -hw, 0.05, hw, 0.05, 0.95, 3.55, w / MESH_TILE, 2.6 / MESH_TILE);
  wallQ(g, glassMat("#1a2640", 0.6), -hw + 0.8, 0.07, hw - 0.8, 0.07, 0.5, 2.3);
  blk(g, solid("#e8edf5"), [-hw, hw], [3.6, 3.72], [-d, 0.3]);
  awning(g, -hw + 0.5, 0.08, hw - 0.5, 0.08, { yWall: 2.9, yOut: 2.65, depth: 0.9, val: 0.25, a: "#c8102e", b: "#ffffff", valColor: "#c8102e" });
  const l = logo(g, ctx, b.id, 1.6, 1.6, 0, 1.7, 0.08) ?? ctx.logos.brandPlane("Red Bull", 1.6, 1.6);
  if (l && !l.parent) { l.position.set(0, 1.7, 0.1); g.add(l); }
  return g;
}

/** nib-314 Takis: purple container kiosk with a yellow Takis sign on top. */
export function buildTakis(b: Building, ctx: BuildCtx): THREE.Object3D {
  const { g } = start(b);
  rib(g, "#4a2a8c", [-4.1, 4.1], [0, 3.1], [-6.6, 0]);
  blk(g, solid("#2b1a56"), [-3.6, 3.6], [0.9, 2.5], [-0.1, 0.05]);
  wallQ(g, glassMat("#8a7ac0", 0.4), -3.5, 0.06, 3.5, 0.06, 0.9, 2.5);
  blk(g, solid("#f7d117"), [-4.1, 4.1], [3.1, 3.3], [-6.6, 0.4]);
  blk(g, solid("#2b1a56"), [-2.0, 2.0], [3.3, 4.5], [-0.3, 0.05]);
  logo(g, ctx, b.id, 3.6, 1.1, 0, 3.9, 0.07);
  return g;
}

/** nib-141 Velo: black box (irregular footprint) with white VELO lettering. */
export function buildVelo(b: Building, ctx: BuildCtx): THREE.Object3D {
  const out = new THREE.Group();
  out.add(prism(b.poligon, 0, 3.4, solid("#1a1a1e")));
  out.add(prism(b.poligon, 3.4, 3.55, solid("#2e2e34")));
  const { g } = start(b);
  txt(g, "VELO", 3.0, 0.7, 0, 2.6, 0.05, { ry: FACE.front, fg: "#ffffff" });
  logo(g, ctx, b.id, 1.2, 1.2, 4.5, 2.0, 0.05);
  wallQ(g, glassMat("#243040", 0.55), -6.0, 0.04, 6.0, 0.04, 0.4, 2.1);
  out.add(g);
  return out;
}

/** nib-193 Jagermeister: orange container with a big slanted orange billboard (seen only far away in the photos). */
export function buildJagermeister(b: Building, ctx: BuildCtx): THREE.Object3D {
  const { g } = start(b);
  rib(g, "#f2791a", [-5.8, 5.8], [0, 3.2], [-11.5, 0]);
  wallQ(g, glassMat("#3a2a1a", 0.5), -4.5, 0.03, 4.5, 0.03, 0.9, 2.5);
  blk(g, solid("#2a1c10"), [-4.5, 4.5], [0.9, 2.5], [-1.0, -0.8]);
  billboard(g, "Jägermeister ORANGE", 11.4, 2.6, 0, 3.2, -0.6, 0.32, "#f2791a");
  blk(g, solid("#1f1f24"), [-5.4, -5.2], [3.2, 5.6], [-1.5, -1.3]);
  blk(g, solid("#1f1f24"), [5.2, 5.4], [3.2, 5.6], [-1.5, -1.3]);
  logo(g, ctx, b.id, 1.5, 1.5, 4.2, 1.7, 0.04);
  return g;
}

/** nib-212 Shaormeria Baneasa: pale two-level building with green LED outlines, a green SB block and a lit fascia. */
export function buildShaormeria(b: Building, ctx: BuildCtx): THREE.Object3D {
  const { g } = start(b);
  const pale = "#d9dedc", led = glow("#35e36a", 1.5), roof = glow("#1fae4d", 0.9);
  rib(g, pale, [-7.0, -1.5], [0, 2.9], [-5.85, -0.4]);
  rib(g, pale, [-1.5, 7.0], [0, 3.0], [-5.85, 0]);
  rib(g, pale, [1.3, 7.4], [0, 3.0], [-8.7, -5.85]);
  // green LED lines and green-lit roofs
  for (const y of [0.45, 0.9]) blk(g, led, [-7.02, -1.5], [y, y + 0.07], [-0.42, -0.38]);
  blk(g, led, [-7.04, -7.0], [0, 2.9], [-5.85, -0.4]);
  blk(g, roof, [-7.0, -1.5], [2.9, 2.96], [-5.85, -0.4]);
  blk(g, roof, [-1.5, 7.0], [3.0, 3.06], [-5.85, 0]);
  blk(g, roof, [1.3, 7.4], [3.0, 3.06], [-8.7, -5.85]);
  // counter bay: lit interior and the white fascia sign
  blk(g, glow("#f4fff6", 0.8), [-1.2, 6.8], [0.9, 2.45], [-0.5, -0.3]);
  wallQ(g, glassMat("#bfe9c8", 0.25), -1.3, 0.03, 6.9, 0.03, 0.9, 2.5);
  blk(g, solid("#ffffff"), [-1.5, 7.0], [2.45, 3.0], [-0.1, 0.08]);
  txt(g, "SHAORMERIA BĂNEASA", 7.0, 0.45, 2.75, 2.73, 0.1, { ry: FACE.front, fg: "#1c1c1c", bg: "#f7fff9", lit: true });
  blk(g, led, [-1.5, 7.0], [0.0, 0.1], [0.0, 0.06]);
  // upper floor nib-334 (x -4.4..7.2, z -5.9..-2.9, top 6.4): pale body, green roof, the big SB block
  blk(g, solid(pale), [-4.4, 7.2], [3.0, 6.3], [-5.9, -2.9]);
  blk(g, roof, [-4.4, 7.2], [6.3, 6.4], [-5.9, -2.9]);
  blk(g, led, [-4.42, 7.22], [3.0, 3.07], [-5.92, -2.88]);
  blk(g, led, [-4.42, 7.22], [6.2, 6.27], [-5.92, -2.88]);
  blk(g, solid("#14803a"), [-4.4, -1.3], [3.0, 6.3], [-3.0, -2.8]);
  logo(g, ctx, "nib-334", 2.6, 2.6, -2.85, 4.6, -2.75) ?? logo(g, ctx, b.id, 2.6, 2.6, -2.85, 4.6, -2.75);
  return g;
}

// Sport areas: the Energy Games roller rink (nib-140), the basketball court (nib-145) and the two padel courts
// (nib-146, nib-147). No real photo shows them; the shapes follow the official 3D screenshots (23), (24), (30):
// a dark asphalt court with yellow lines inside a yellow-framed fence, blue padel courts with glass walls.
import * as THREE from "three";
import { buildingFrame, centreGroup } from "../../frame.ts";
import { box, canvasTexture, cyl, glow, mat, sign } from "../../kit.ts";
import type { Building, BuildCtx } from "../../types.ts";

const YELLOW = "#e0b81c";

/** Group at the centre of the oriented box: local x along the long side, local z across it (turned like the box). */
function boxGroup(b: Building): { g: THREE.Group; L: number; W: number } {
  const fr = buildingFrame(b);
  const g = centreGroup(fr.box, fr.front);
  // centreGroup follows the front edge; re-aim it along the long axis of the box
  g.rotation.y = fr.box.ang;
  return { g, L: fr.box.lenLong, W: fr.box.lenShort };
}

/** A flat textured plane lying on the ground. */
function flat(w: number, d: number, tex: THREE.Texture, y = 0.03, color = "#ffffff"): THREE.Mesh {
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, d), mat(color, { map: tex, rough: 0.9 }));
  m.rotation.x = -Math.PI / 2;
  m.position.y = y;
  m.userData.noShadow = true;
  return m;
}

/** Fence: yellow posts every ~3 m, a translucent dark mesh and a yellow top rail, `h` metres high, around a rectangle. */
function fence(L: number, W: number, h: number, inset = 0.3, meshOpacity = 0.22): THREE.Group {
  const g = new THREE.Group();
  const post = mat(YELLOW, { rough: 0.5, metal: 0.3 });
  const hx = L / 2 - inset, hz = W / 2 - inset;
  const pts: [number, number][] = [[-hx, -hz], [hx, -hz], [hx, hz], [-hx, hz]];
  for (let i = 0; i < 4; i++) {
    const a = pts[i], c = pts[(i + 1) % 4];
    const len = Math.hypot(c[0] - a[0], c[1] - a[1]);
    const n = Math.max(1, Math.round(len / 3));
    for (let k = 0; k < n; k++) {
      const x = a[0] + ((c[0] - a[0]) * k) / n, z = a[1] + ((c[1] - a[1]) * k) / n;
      const p = box(0.12, h, 0.12, post);
      p.position.set(x, 0, z);
      g.add(p);
    }
    const mx = (a[0] + c[0]) / 2, mz = (a[1] + c[1]) / 2, ang = Math.atan2(c[1] - a[1], c[0] - a[0]);
    const wallMesh = new THREE.Mesh(new THREE.PlaneGeometry(len, h - 0.4), mat("#101418", { opacity: meshOpacity, side: THREE.DoubleSide }));
    wallMesh.position.set(mx, 0.2 + (h - 0.4) / 2, mz);
    wallMesh.rotation.y = -ang;
    wallMesh.userData.noShadow = true;
    g.add(wallMesh);
    const rail = box(len, 0.08, 0.08, post);
    rail.position.set(mx, h - 0.04, mz);
    rail.rotation.y = -ang;
    g.add(rail);
  }
  return g;
}

// ---------- nib-145: basketball ----------

function basketCourtTexture(L: number, W: number) {
  return canvasTexture(`attr|court-b|${L.toFixed(1)}|${W.toFixed(1)}`, 1024, Math.round(1024 * (W / L)), (g, w, h) => {
    g.fillStyle = "#2b2f36";
    g.fillRect(0, 0, w, h);
    const sx = w / L, sz = h / W;
    g.strokeStyle = "#ffe600";
    g.lineWidth = Math.max(2, 0.07 * sx);
    const m = 0.9;
    g.strokeRect(m * sx, m * sz, w - 2 * m * sx, h - 2 * m * sz);
    g.beginPath(); g.moveTo(w / 2, m * sz); g.lineTo(w / 2, h - m * sz); g.stroke();
    g.beginPath(); g.arc(w / 2, h / 2, 1.8 * sx, 0, Math.PI * 2); g.stroke();
    for (const s of [-1, 1]) {
      const bx = s < 0 ? m * sx : w - m * sx; // baseline
      const key = 5.8 * sx, kw = 4.9 * sz;
      g.strokeRect(s < 0 ? bx : bx - key, h / 2 - kw / 2, key, kw);
      g.beginPath(); g.arc(s < 0 ? bx + key : bx - key, h / 2, 1.8 * sx, s < 0 ? -Math.PI / 2 : Math.PI / 2, s < 0 ? Math.PI / 2 : -Math.PI / 2); g.stroke();
      g.beginPath(); g.arc(s < 0 ? bx + 1.6 * sx : bx - 1.6 * sx, h / 2, 6.75 * sx, s < 0 ? -1.2 : Math.PI - 1.2 + 0, s < 0 ? 1.2 : Math.PI + 1.2); g.stroke();
    }
  });
}

function hoop(): THREE.Group {
  const g = new THREE.Group();
  const steel = mat("#3b3f48", { rough: 0.5, metal: 0.4 });
  g.add(cyl(0.09, 3.6, steel, 8));
  const arm = box(0.1, 0.1, 1.1, steel);
  arm.position.set(0, 3.3, 0.55);
  g.add(arm);
  const board = box(1.8, 1.05, 0.06, mat("#f1f3f5", { rough: 0.4 }));
  board.position.set(0, 2.85, 1.1);
  g.add(board);
  const ring = new THREE.Mesh(new THREE.TorusGeometry(0.23, 0.02, 6, 16), mat("#ff7a1f"));
  ring.rotation.x = Math.PI / 2;
  ring.position.set(0, 3.05, 1.45);
  g.add(ring);
  return g;
}

export const COURT_B_HEIGHT = 4.0;
export function buildBasketball(b: Building, _ctx: BuildCtx): THREE.Object3D {
  const { g, L, W } = boxGroup(b);
  g.add(flat(L, W, basketCourtTexture(L, W)));
  for (const s of [-1, 1]) {
    const h = hoop();
    h.position.set(s * (L / 2 - 1.2), 0, 0);
    h.rotation.y = s < 0 ? Math.PI / 2 : -Math.PI / 2;
    g.add(h);
  }
  g.add(fence(L, W, COURT_B_HEIGHT));
  return g;
}

// ---------- nib-146, nib-147: padel ----------

function padelTexture(L: number, W: number) {
  return canvasTexture(`attr|court-p|${L.toFixed(1)}|${W.toFixed(1)}`, 1024, Math.round(1024 * (W / L)), (g, w, h) => {
    g.fillStyle = "#2f7dbf";
    g.fillRect(0, 0, w, h);
    const m = 0.5, sx = w / L, sz = h / W;
    g.strokeStyle = "#f4f7fa";
    g.lineWidth = Math.max(2, 0.06 * sx);
    g.strokeRect(m * sx, m * sz, w - 2 * m * sx, h - 2 * m * sz);
    g.beginPath(); g.moveTo(w / 2, m * sz); g.lineTo(w / 2, h - m * sz); g.stroke();
    for (const s of [-1, 1]) {
      const lx = w / 2 + s * 6.95 * sx;
      g.beginPath(); g.moveTo(lx, m * sz); g.lineTo(lx, h - m * sz); g.stroke();
    }
    g.beginPath(); g.moveTo(w / 2 - 6.95 * sx, h / 2); g.lineTo(w / 2 + 6.95 * sx, h / 2); g.stroke();
  });
}

export const COURT_P_HEIGHT = 4.0;
export function buildPadel(b: Building, _ctx: BuildCtx): THREE.Object3D {
  const { g, L, W } = boxGroup(b);
  g.add(flat(L, W, padelTexture(L, W)));
  const glass = mat("#bcd3e0", { opacity: 0.22, rough: 0.1, side: THREE.DoubleSide });
  const dark = mat("#1e2229", { rough: 0.5, metal: 0.3 });
  const hx = L / 2 - 0.45, hz = W / 2 - 0.45;
  // glass walls 3 m high (a back wall each end, side walls partly open in the middle as on a real court)
  for (const s of [-1, 1]) {
    const back = new THREE.Mesh(new THREE.PlaneGeometry(2 * hz, 3), glass);
    back.rotation.y = Math.PI / 2;
    back.position.set(s * hx, 1.5, 0);
    g.add(back);
    for (const t of [-1, 1]) {
      const side = new THREE.Mesh(new THREE.PlaneGeometry(4.0, 3), glass);
      side.position.set(s * (hx - 2.0), 1.5, t * hz);
      g.add(side);
    }
    for (const t of [-1, 1]) {
      const p = box(0.14, 3.3, 0.14, dark);
      p.position.set(s * hx, 0, t * hz);
      g.add(p);
    }
  }
  // mesh above the glass at the ends and a net
  const net = new THREE.Mesh(new THREE.PlaneGeometry(2 * hz, 0.9), mat("#1f3b2d", { opacity: 0.55, side: THREE.DoubleSide }));
  net.rotation.y = Math.PI / 2;
  net.position.set(0, 0.45 + 0.0, 0);
  g.add(net);
  for (const t of [-1, 1]) {
    const post = box(0.1, 1.0, 0.1, dark);
    post.position.set(0, 0, t * hz);
    g.add(post);
  }
  g.add(fence(L, W, COURT_P_HEIGHT, 0.12, 0.12));
  return g;
}

// ---------- nib-140: Energy Games roller rink ----------

export const RINK_HEIGHT = 4.1;
export function buildRollerRink(b: Building, ctx: BuildCtx): THREE.Object3D {
  const out = new THREE.Group();
  const { g, L, W } = boxGroup(b);
  out.add(g);
  const rx = L / 2 - 1.2, rz = W / 2 - 1.2, ch = 3.0; // octagon-like floor: a rectangle with cut corners
  const shape = new THREE.Shape([
    new THREE.Vector2(-rx + ch, -rz), new THREE.Vector2(rx - ch, -rz), new THREE.Vector2(rx, -rz + ch), new THREE.Vector2(rx, rz - ch),
    new THREE.Vector2(rx - ch, rz), new THREE.Vector2(-rx + ch, rz), new THREE.Vector2(-rx, rz - ch), new THREE.Vector2(-rx, -rz + ch),
  ]);
  const floorGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.14, bevelEnabled: false });
  floorGeo.rotateX(-Math.PI / 2);
  g.add(new THREE.Mesh(floorGeo, mat("#e8eaec", { rough: 0.35 })));
  // boards: 1.2 m glass panels with a rail on the shape's outline
  const pts = shape.getPoints();
  const glass = mat("#cfe6ee", { opacity: 0.3, rough: 0.1, side: THREE.DoubleSide });
  const rail = mat("#2a2d34", { rough: 0.5, metal: 0.3 });
  for (let i = 0; i < pts.length - 1; i++) {
    const a = pts[i], c = pts[i + 1];
    const len = Math.hypot(c.x - a.x, c.y - a.y);
    if (len < 0.1) continue;
    const mx = (a.x + c.x) / 2, mz = (a.y + c.y) / 2, ang = Math.atan2(c.y - a.y, c.x - a.x);
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(len, 1.1), glass);
    panel.position.set(mx, 0.14 + 0.55, mz);
    panel.rotation.y = -ang;
    panel.userData.noShadow = true;
    g.add(panel);
    const top = box(len, 0.06, 0.08, rail);
    top.position.set(mx, 1.28, mz);
    top.rotation.y = -ang;
    g.add(top);
    const post = box(0.14, 1.3, 0.14, rail);
    post.position.set(a.x, 0.14, a.y);
    g.add(post);
  }
  // DJ drum with a mirror ball on a pole in the middle
  g.add(cyl(1.5, 0.64, mat("#15161c", { rough: 0.5 }), 20));
  const pole = cyl(0.08, 1.9, rail, 8);
  pole.position.y = 0.64;
  g.add(pole);
  const ball = new THREE.Mesh(new THREE.SphereGeometry(1.05, 14, 10), mat("#d7dbe2", { rough: 0.1, metal: 0.9, flat: true }));
  ball.position.y = 3.0;
  g.add(ball);
  // neon strip around the drum and the "ENERGY GAMES" board on the boards of the long side
  const ring = new THREE.Mesh(new THREE.TorusGeometry(1.5, 0.05, 6, 28), glow("#ff2fa8", 1.2));
  ring.rotation.x = Math.PI / 2;
  ring.position.y = 0.66;
  g.add(ring);
  const board = sign("ENERGY GAMES", 7, 0.9, { bg: "#15161c", fg: "#ff2fa8", lit: true });
  board.position.set(0, 0.14 + 0.62, rz + 0.03);
  g.add(board);
  const board2 = board.clone();
  board2.position.z = -rz - 0.03;
  board2.rotation.y = Math.PI;
  g.add(board2);
  for (const s of ctx.logos.placedSigns("nib-140")) out.add(s);
  return out;
}

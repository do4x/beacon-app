// nib-002 Hype Play: the inflatable play area at the south entrance (grey dome with "hyPe", neon obstacle course,
// slides, climbing wall, grey astronaut balloon, ticket kiosk). Appearance from `Imagine intrare nibiru.webp` and the
// official 3D screenshots (33) and (34); the layout follows the positions the official map's code gives its parts.
import * as THREE from "three";
import { bearingGroup } from "../../frame.ts";
import { box, canvasTexture, cyl, glow, mat, sign } from "../../kit.ts";
import type { Building, BuildCtx } from "../../types.ts";
import { quad, triangle } from "./geom.ts";

const PINK = "#ff2fa8", YELLOW = "#f2ee2a", GREEN = "#3dff7a", CYAN = "#1fd3ff", BLUE = "#2c3fb0", NAVY = "#1a2060", GREY = "#9aa1ab";

/** Place an object at (a, l) of the Hype Play frame: a = along the long axis (north-north-east), l = across (east-south-east). */
function put<T extends THREE.Object3D>(g: THREE.Object3D, o: T, a: number, l: number, y = 0, rotDeg = 0): T {
  o.position.set(-l, y, a);
  o.rotation.y = rotDeg * (Math.PI / 180);
  g.add(o);
  return o;
}

const stripeTex = (a: string, b: string, n = 6) =>
  canvasTexture(`attr|hype-stripe|${a}|${b}|${n}`, 128, 128, (g, w, h) => {
    g.fillStyle = a; g.fillRect(0, 0, w, h);
    g.fillStyle = b;
    for (let i = 0; i < n; i += 2) g.fillRect(0, (i * h) / n, w, h / n);
  });
const checkerTex = canvasTexture("attr|hype-check", 128, 128, (g, w, h) => {
  for (let y = 0; y < 8; y++) for (let x = 0; x < 8; x++) { g.fillStyle = (x + y) % 2 ? "#f4f4f4" : "#15151a"; g.fillRect((x * w) / 8, (y * h) / 8, w / 8, h / 8); }
});
const waveTex = canvasTexture("attr|hype-wave", 256, 128, (g, w, h) => {
  const cols = ["#ff2fa8", "#ffb12a", "#f2ee2a", "#3dff7a", "#1fd3ff", "#7a4dff"];
  const bw = h / cols.length;
  cols.forEach((c, i) => {
    g.fillStyle = c;
    g.beginPath();
    g.moveTo(0, i * bw);
    for (let x = 0; x <= w; x += 8) g.lineTo(x, i * bw + Math.sin(x / 22 + i) * 5 + 6);
    g.lineTo(w, (i + 1) * bw + 10); g.lineTo(0, (i + 1) * bw + 10); g.closePath(); g.fill();
  });
});

/** Silver geodesic-looking dome ("iglu"), Ø 19.4 m, 9 m high, with the dark skirt and a small entrance porch. */
function dome(): THREE.Group {
  const g = new THREE.Group();
  const geo = new THREE.SphereGeometry(9.7, 28, 14, 0, Math.PI * 2, 0, Math.PI / 2);
  geo.scale(1, 0.93, 1);
  const shell = new THREE.Mesh(geo, mat("#b6bcc5", { rough: 0.5, metal: 0.25, flat: true }));
  shell.position.y = 0.6;
  g.add(shell);
  g.add(cyl(9.8, 0.7, mat("#2b2d36", { rough: 0.7 }), 28));
  const porch = cyl(1.9, 3.0, mat("#d9dce1", { rough: 0.6 }), 14);
  porch.position.set(0, 0, 9.4);
  g.add(porch);
  const hy = sign("hyPe play", 5.2, 2.4, { bg: null, fg: "#ffffff", lit: true });
  hy.position.set(0, 5.2, 8.2);
  hy.rotation.x = -0.45;
  g.add(hy);
  return g;
}

/** Inflatable block: a rounded bouncy body with neon arches. `len` along its local z. */
function course(len: number, w: number, h: number, body: THREE.Material, arches: string[], archR: number): THREE.Group {
  const g = new THREE.Group();
  const b = box(w, h, len, body);
  g.add(b);
  // inflated rims along both long edges
  for (const s of [-1, 1]) {
    const rim = new THREE.Mesh(new THREE.CylinderGeometry(0.45, 0.45, len, 8), mat(NAVY, { rough: 0.5 }));
    rim.rotation.x = Math.PI / 2;
    rim.position.set(s * (w / 2), h, 0);
    g.add(rim);
  }
  const n = Math.max(2, Math.floor(len / 4));
  for (let i = 0; i < n; i++) {
    const c = arches[i % arches.length];
    const arch = new THREE.Mesh(new THREE.TorusGeometry(archR, 0.36, 8, 18, Math.PI), glow(c, 0.5));
    arch.position.set(0, h, -len / 2 + (len * (i + 0.5)) / n);
    arch.rotation.y = 0;
    g.add(arch);
  }
  return g;
}

function slide(w: number, run: number, rise: number, tex: THREE.Texture): THREE.Group {
  const g = new THREE.Group();
  const m = mat("#ffffff", { map: tex, rough: 0.6, side: THREE.DoubleSide });
  // ramp from (0, 0, 0) up to (0, rise, -run)
  const ramp = quad([-w / 2, 0, 0], [w / 2, 0, 0], [w / 2, rise, -run], [-w / 2, rise, -run], m);
  g.add(ramp);
  for (const s of [-1, 1]) {
    const side = triangle([s * w / 2, 0, 0], [s * w / 2, 0, -run], [s * w / 2, rise, -run], mat(NAVY, { side: THREE.DoubleSide }));
    g.add(side);
    const rail = new THREE.Mesh(new THREE.CylinderGeometry(0.28, 0.28, Math.hypot(run, rise), 8), mat(NAVY, { rough: 0.5 }));
    rail.position.set(s * w / 2, rise / 2 + 0.3, -run / 2);
    rail.rotation.x = Math.PI / 2 - Math.atan2(rise, run);
    g.add(rail);
  }
  const tower = box(w + 0.8, rise, 2.4, mat(BLUE, { rough: 0.6 }));
  tower.position.set(0, 0, -run - 1.0);
  g.add(tower);
  return g;
}

function astronaut(): THREE.Group {
  const g = new THREE.Group();
  const suit = mat("#9ba2ac", { rough: 0.45 }), dark = mat("#2a3140", { rough: 0.4 });
  const legs = [-0.9, 0.9].map((x) => {
    const l = new THREE.Mesh(new THREE.CapsuleGeometry(0.85, 2.0, 5, 10), suit);
    l.position.set(x, 1.9, 0);
    g.add(l);
    return l;
  });
  void legs;
  const torso = new THREE.Mesh(new THREE.CapsuleGeometry(1.8, 1.9, 6, 12), suit);
  torso.position.set(0, 5.0, 0);
  g.add(torso);
  for (const s of [-1, 1]) {
    const arm = new THREE.Mesh(new THREE.CapsuleGeometry(0.7, 1.9, 5, 10), suit);
    arm.position.set(s * 2.7, 5.2, 0);
    arm.rotation.z = s * 0.25;
    g.add(arm);
  }
  const helmet = new THREE.Mesh(new THREE.SphereGeometry(1.7, 16, 12), suit);
  helmet.position.set(0, 7.5, 0);
  g.add(helmet);
  const visor = new THREE.Mesh(new THREE.SphereGeometry(1.25, 14, 10, -Math.PI / 2 - 1.0, 2.0, 0.5, 1.9), dark);
  visor.position.set(0, 7.5, 0.55);
  g.add(visor);
  return g;
}

function climbWall(): THREE.Group {
  const g = new THREE.Group();
  const body = box(6.5, 4.8, 2.6, mat("#e9e9ef", { rough: 0.6 }));
  g.add(body);
  const holds = canvasTexture("attr|hype-holds", 128, 128, (c, w, h) => {
    c.fillStyle = "#ffffff"; c.fillRect(0, 0, w, h);
    const cols = [PINK, YELLOW, GREEN, CYAN, "#ff7a1f"];
    for (let i = 0; i < 26; i++) { c.fillStyle = cols[i % cols.length]; c.beginPath(); c.arc(((i * 37) % 120) + 4, ((i * 53) % 120) + 4, 5, 0, 7); c.fill(); }
  });
  const face = new THREE.Mesh(new THREE.PlaneGeometry(6.2, 4.4), mat("#ffffff", { map: holds }));
  face.position.set(0, 2.4, 1.31);
  g.add(face);
  const top = new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.5, 6.5, 8), mat(NAVY));
  top.rotation.z = Math.PI / 2;
  top.position.set(0, 4.8, 0);
  g.add(top);
  return g;
}

function kiosk(w: number, d: number, h: number, text: string, neon: string): THREE.Group {
  const g = new THREE.Group();
  g.add(box(w, h, d, mat("#15161c", { rough: 0.6 })));
  const roof = box(w + 0.4, 0.2, d + 0.4, mat("#0d0d12"));
  roof.position.y = h;
  g.add(roof);
  const s = sign(text, w * 0.9, h * 0.36, { bg: "#0b0b10", fg: neon, lit: true });
  s.position.set(0, h * 0.82, d / 2 + 0.02);
  g.add(s);
  const counter = box(w * 0.7, 0.12, 0.5, mat("#2a2c36"));
  counter.position.set(0, 1.05, d / 2 + 0.25);
  g.add(counter);
  return g;
}

export const HYPE_HEIGHT = 9.0;

export function buildHypePlay(b: Building, ctx: BuildCtx): THREE.Object3D {
  const out = new THREE.Group();
  // long axis of the official box: its angle is counter-clockwise from east, compass = 90 - angle
  const bearing = 90 - (b.cutie.unghi_deg + b.rotire_deg) + 180;
  const g = bearingGroup(b.cutie.cx, b.cutie.cy, bearing); // +Z = along the long axis, towards the north-north-east
  out.add(g);
  // the layout numbers below were worked out for a = north-north-east; flip them if the box angle is mirrored
  const dir = Math.cos((bearing - 24.13) * (Math.PI / 180)) < 0 ? -1 : 1;
  const A = (a: number, l: number): [number, number] => [a * dir, l * dir];

  put(g, dome(), ...A(40.7, -19.9));

  // neon obstacle course (ninja warrior) along the west side
  const ninja = course(24, 4.6, 3.4, mat(BLUE, { rough: 0.55 }), [PINK, GREEN, YELLOW, CYAN], 2.1);
  put(g, ninja, ...A(-8, -18), 0, 0);
  // big bouncy castle with neon balls
  const castle = new THREE.Group();
  castle.add(box(12, 4.8, 9, mat(BLUE, { rough: 0.55 })));
  const band = box(12.1, 1.1, 9.1, mat("#ffffff", { map: stripeTex(PINK, "#6b2bff", 4) }));
  band.position.y = 1.2;
  castle.add(band);
  for (const [x, z, c] of [[-5.2, -3.8, YELLOW], [5.2, -3.8, GREEN], [-5.2, 3.8, GREEN], [5.2, 3.8, YELLOW]] as [number, number, string][]) {
    const ball = new THREE.Mesh(new THREE.SphereGeometry(1.55, 14, 10), glow(c, 0.5));
    ball.position.set(x, 5.8, z);
    castle.add(ball);
    const post = cyl(0.8, 5.5, mat(NAVY), 10);
    post.position.set(x, 0, z);
    castle.add(post);
  }
  const arch = new THREE.Mesh(new THREE.TorusGeometry(3.4, 0.55, 8, 20, Math.PI), glow(CYAN, 0.5));
  arch.position.set(0, 4.8, 0);
  castle.add(arch);
  put(g, castle, ...A(17.9, 6.9), 0, 8);
  // slide trio in the middle
  const s1 = slide(3.2, 13, 5.2, waveTex);
  put(g, s1, ...A(-2, 0), 0, 0);
  const s2 = slide(3.2, 13, 5.2, checkerTex);
  put(g, s2, ...A(-2, 4.2), 0, 0);
  const s3 = slide(3.2, 13, 5.2, stripeTex("#f2c418", "#15151a", 10));
  put(g, s3, ...A(-2, 8.4), 0, 0);
  // climbing wall, cabin, astronaut balloon, reception kiosk, help desk
  put(g, climbWall(), ...A(39.5, 8.7), 0, 90);
  const cab = box(4.2, 3.0, 4.2, mat("#d9d9e2", { rough: 0.6 }));
  put(g, cab, ...A(26.6, 13.5), 0, 15);
  const roof = box(4.8, 0.3, 4.8, mat(NAVY));
  roof.position.y = 3.0;
  cab.add(roof);
  put(g, astronaut(), ...A(31, -3), 0, 0);
  put(g, kiosk(8.7, 2.6, 3.2, "WELCOME TO hyPe play", PINK), ...A(46.2, -6.8), 0, 0);
  put(g, kiosk(4.2, 2.0, 2.6, "HELP DESK", CYAN), ...A(-20, -24), 0, 90);
  // the official sign, held up on two posts at the west edge (its official place is 6.7 m up on the footprint edge)
  for (const s of ctx.logos.placedSigns("nib-002")) {
    out.add(s);
    const p = s.position.clone();
    for (const dz of [-1.0, 1.0]) {
      const post = cyl(0.1, p.y + 1.0, mat("#2b2d36", { rough: 0.5 }), 8);
      post.position.set(p.x, 0, p.z + dz);
      out.add(post);
    }
  }
  return out;
}

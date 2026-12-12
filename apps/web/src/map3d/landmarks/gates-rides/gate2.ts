// nib-008 Poarta Acces 2 and its forecourt: the two white gable tents over the ticket lanes, the NIBIRU lattice sphere
// in its red fountain basin and the crowd barriers of the queue. From the drone photo "Imagine intrare nibiru"
// (dusk, from the south) and the official screenshot (33).
// Tents: two white tents side by side along the long axis of the footprint, ridges across it (north-south), so the
// roof line seen from the south is an "M": eaves 4.2 m, ridges 6.4 m (= the official height). Open sides, aluminium
// posts and gable frames, turnstile lanes underneath.
import * as THREE from "three";
import { bearingGroup, P } from "../../frame.ts";
import { box, glow, mat, rand, sign } from "../../kit.ts";
import type { BuildCtx, Building } from "../../types.ts";
import { barGeo, boxAt, centred, merged, put, strokeText, tubeGeo } from "./util.ts";
import { barrierTex } from "./gate1.ts";

const EAVE = 4.2, RIDGE = 6.4;

/** Crowd-barrier panels along a polyline of festival-frame points (one merged mesh). Panels about 2.5 x 1.1 m. */
function barrierLine(points: THREE.Vector3[], fence: THREE.Material): THREE.Mesh {
  const geos: THREE.BufferGeometry[] = [];
  for (let k = 0; k < points.length - 1; k++) {
    const a = points[k], b = points[k + 1];
    const len = Math.hypot(b.x - a.x, b.z - a.z), n = Math.max(1, Math.round(len / 2.5));
    const ang = -Math.atan2(b.z - a.z, b.x - a.x);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      const p = new THREE.PlaneGeometry(len / n - 0.05, 1.1);
      p.rotateY(ang);
      p.translate(a.x + (b.x - a.x) * t, 0.6, a.z + (b.z - a.z) * t);
      geos.push(p);
    }
  }
  return merged(geos, fence);
}

export const fenceMat = () => mat("#b9bec6", { rough: 0.4, metal: 0.6, map: barrierTex(), alphaTest: 0.5, side: THREE.DoubleSide });

export function buildGate2(b: Building, _ctx: BuildCtx): THREE.Object3D {
  const { g, f } = centred(b); // +X along the front (east), +Z out of the front (south, outside)
  const L = f.box.lenLong, D = f.box.lenShort;
  const W = L / 2, hd = D / 2 + 0.25; // each tent W wide; the roof overhangs the gable ends a little
  const canvas = mat("#f4f4f1", { rough: 0.7, side: THREE.DoubleSide });
  const alu = mat("#d9dde2", { rough: 0.35, metal: 0.6 });

  const quad = (a: THREE.Vector3, b: THREE.Vector3, c: THREE.Vector3, d: THREE.Vector3) => {
    const q = new THREE.BufferGeometry();
    q.setAttribute("position", new THREE.Float32BufferAttribute([a, b, c, a, c, d].flatMap((v) => [v.x, v.y, v.z]), 3));
    q.setAttribute("uv", new THREE.Float32BufferAttribute([0, 0, 1, 0, 1, 1, 0, 0, 1, 1, 0, 1], 2));
    q.computeVertexNormals();
    return q;
  };
  const roof: THREE.BufferGeometry[] = [];
  const v = (x: number, y: number, z: number) => new THREE.Vector3(x, y, z);
  for (const cx of [-W / 2, W / 2]) {
    for (const s of [-1, 1]) {
      const ex = cx + (s * (W / 2 + 0.1)), ey = EAVE - 0.07;
      // two roof planes per tent
      roof.push(quad(v(ex, ey, hd), v(cx, RIDGE, hd), v(cx, RIDGE, -hd), v(ex, ey, -hd)));
      // PVC skirt under both gable edges
      for (const z of [-hd, hd]) roof.push(quad(v(ex, ey, z), v(cx, RIDGE, z), v(cx, RIDGE - 0.45, z), v(ex, ey - 0.45, z)));
    }
  }
  g.add(merged(roof, canvas));
  // aluminium frame: posts on the three eave lines, gable frames (rafters), eave beams, ridge beams
  const frame: THREE.BufferGeometry[] = [];
  const zs = [-D / 2, 0, D / 2];
  for (const x of [-W, 0, W]) {
    for (const z of zs) frame.push(boxAt(0.14, EAVE, 0.22, x, EAVE / 2, z));
    frame.push(boxAt(0.12, 0.25, D, x, EAVE - 0.12, 0));
  }
  for (const cx of [-W / 2, W / 2]) {
    for (const z of zs) for (const s of [-1, 1]) frame.push(barGeo(new THREE.Vector3(cx + (s * W) / 2, EAVE - 0.1, z), new THREE.Vector3(cx, RIDGE - 0.15, z), 0.12, 0.22));
    frame.push(boxAt(0.12, 0.2, D, cx, RIDGE - 0.2, 0));
    // gable-end middle posts (front and back)
    for (const z of [-D / 2, D / 2]) frame.push(boxAt(0.1, RIDGE - 0.2, 0.14, cx, (RIDGE - 0.2) / 2, z));
  }
  g.add(merged(frame, alu));
  // lamps under the ridges
  for (const cx of [-W / 2, W / 2]) put(g, box(0.25, 0.08, D - 1, glow("#fff1d6", 1.4)), cx, RIDGE - 0.45, 0);

  // turnstile lanes running north-south through each tent: barrier dividers, scanner posts
  const fence = fenceMat();
  const lanes: THREE.Vector3[][] = [];
  const posts: THREE.BufferGeometry[] = [];
  const green: THREE.BufferGeometry[] = [];
  for (const cx of [-W / 2, W / 2]) {
    for (let i = 0; i <= 5; i++) {
      const x = cx - 5.4 + i * 2.16;
      lanes.push([new THREE.Vector3(x, 0, -2.6), new THREE.Vector3(x, 0, 2.6)]);
      if (i < 5) {
        posts.push(boxAt(0.3, 1.15, 0.3, x + 0.35, 0.575, 0.3));
        green.push(boxAt(0.32, 0.06, 0.32, x + 0.35, 1.18, 0.3));
        posts.push(boxAt(0.05, 0.05, 0.9, x + 0.85, 0.95, 0.3, 0, Math.PI / 2, 0));
      }
    }
  }
  const lg = new THREE.Group();
  for (const l of lanes) lg.add(barrierLine(l, fence));
  g.add(lg);
  g.add(merged(posts, mat("#5c626b", { rough: 0.5, metal: 0.5 })));
  g.add(merged(green, glow("#3dff8a", 1.4)));
  // control tables at the back of each tent
  for (const cx of [-W / 2, W / 2]) for (const s of [-1, 1]) put(g, box(1.8, 0.75, 0.7, mat("#2a2d35")), cx + s * 3.2, 0, -3.4);

  // signs: pink panels on the west side, red "OBIECTE INTERZISE" board by the south-west post
  for (const z of [-2.2, 1.2]) {
    const p = sign("NIBIRU", 1.9, 1.6, { bg: "#e0359a", fg: "#ffffff", lit: true });
    put(g, p, -L / 2 - 0.15, 2.0, z, 0, -Math.PI / 2, 0);
    put(g, box(0.06, 1.2, 0.06, alu), -L / 2 - 0.15, 0, z);
  }
  const forb = new THREE.Group();
  forb.add(put(new THREE.Group(), sign("OBIECTE INTERZISE", 1.5, 0.35, { bg: "#c4141e", fg: "#ffffff" }), 0, 2.15, 0.03));
  forb.add(put(new THREE.Group(), new THREE.Mesh(new THREE.PlaneGeometry(1.5, 1.6), mat("#d0202a", { rough: 0.6 })), 0, 1.15, 0.02));
  forb.add(box(1.6, 2.4, 0.04, mat("#30333a")));
  put(g, forb, -L / 2 + 2.2, 0, D / 2 + 1.4);
  return g;
}

// ---------- the NIBIRU lattice sphere (extra, official position) ----------

const SPH_E = 75.6, SPH_N = -223.9;

/** NIBIRU sphere in its fountain basin: a woven lattice of flat bars, 8.8 m across, lit magenta, with "NIBIRU". */
export function buildNibiruSphere(_ctx: BuildCtx): THREE.Object3D {
  const g = bearingGroup(SPH_E, SPH_N, 187); // +Z looks south (the lettering faces away from the gate)
  const R = 4.4, C = 4.9; // radius, centre height
  // basin: concrete kerb, lit red water, small jets, stainless handrail
  const kerb = new THREE.Mesh(new THREE.RingGeometry(5.95, 6.65, 64), mat("#c9cbcf", { rough: 0.8 }));
  kerb.rotation.x = -Math.PI / 2; kerb.position.y = 0.5; g.add(kerb);
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(6.65, 6.65, 0.5, 64, 1, true), mat("#b6b9be", { rough: 0.8 })).translateY(0.25));
  g.add(new THREE.Mesh(new THREE.CylinderGeometry(5.95, 5.95, 0.5, 64, 1, true), mat("#8f9399", { rough: 0.8, side: THREE.BackSide })).translateY(0.25));
  const water = new THREE.Mesh(new THREE.CircleGeometry(5.95, 64), glow("#ff2048", 0.9));
  water.rotation.x = -Math.PI / 2; water.position.y = 0.38; water.userData.noShadow = true; g.add(water);
  const jets: THREE.BufferGeometry[] = [];
  for (let i = 0; i < 10; i++) {
    const a = (i / 10) * Math.PI * 2 + 0.2, r = 5.1;
    const j = new THREE.CylinderGeometry(0.03, 0.1, 1.5, 6, 1, true); j.translate(r * Math.cos(a), 0.38 + 0.75, r * Math.sin(a)); jets.push(j);
  }
  const jm = merged(jets, mat("#ffe8f0", { opacity: 0.6, rough: 0.2 })); jm.userData.noShadow = true; g.add(jm);
  const rail: THREE.BufferGeometry[] = [];
  const tr = new THREE.TorusGeometry(6.45, 0.03, 4, 96); tr.rotateX(Math.PI / 2); tr.translate(0, 1.5, 0); rail.push(tr);
  for (let i = 0; i < 24; i++) { const a = (i / 24) * Math.PI * 2; rail.push(tubeGeo(new THREE.Vector3(6.45 * Math.cos(a), 0.5, 6.45 * Math.sin(a)), new THREE.Vector3(6.45 * Math.cos(a), 1.5, 6.45 * Math.sin(a)), 0.025, 4)); }
  g.add(merged(rail, mat("#dfe3e8", { rough: 0.25, metal: 0.8 })));
  // sphere: about 820 straight flat bars tangent to the sphere, random directions (woven look), two tones
  const rnd = rand(8008);
  const pink: THREE.BufferGeometry[] = [], purple: THREE.BufferGeometry[] = [];
  const n = 820, ga = Math.PI * (3 - Math.sqrt(5));
  const up = new THREE.Vector3(0, 1, 0);
  for (let i = 0; i < n; i++) {
    const y = 1 - (2 * (i + 0.5)) / n, rr = Math.sqrt(1 - y * y), th = i * ga;
    const nrm = new THREE.Vector3(rr * Math.cos(th), y, rr * Math.sin(th));
    const t1 = new THREE.Vector3().crossVectors(nrm, Math.abs(y) > 0.95 ? new THREE.Vector3(1, 0, 0) : up).normalize();
    const t2 = new THREE.Vector3().crossVectors(nrm, t1);
    const a = rnd() * Math.PI;
    const dir = t1.multiplyScalar(Math.cos(a)).add(t2.multiplyScalar(Math.sin(a)));
    const len = 0.9 + rnd() * 0.6;
    const c = nrm.clone().multiplyScalar(R - 0.05);
    const bar = new THREE.BoxGeometry(len, 0.05, 0.2); // long along X, thin across, deep radially
    const basis = new THREE.Matrix4().makeBasis(dir, nrm.clone().cross(dir).normalize(), nrm);
    bar.applyMatrix4(basis);
    bar.translate(c.x, c.y + C, c.z);
    (y < -0.1 || rnd() < 0.3 ? pink : purple).push(bar);
  }
  g.add(merged(pink, glow("#ff4fae", 0.75)));
  g.add(merged(purple, glow("#b45cf0", 0.6)));
  put(g, new THREE.Mesh(new THREE.CylinderGeometry(0.5, 0.8, 0.5, 12), mat("#6d6f75")), 0, 0.65, 0);
  // "NIBIRU" channel letters curved round the front of the sphere: white faces, orange halo behind
  const bend = (geo: THREE.BufferGeometry, rad: number) => {
    const p = geo.attributes.position;
    for (let i = 0; i < p.count; i++) {
      const x = p.getX(i), z = p.getZ(i), th = x / rad, r = rad + z;
      p.setXYZ(i, r * Math.sin(th), p.getY(i), r * Math.cos(th));
    }
    geo.computeVertexNormals();
    return geo;
  };
  const face = strokeText("NIBIRU", 2.2, 0.3, 0.25, 0.34);
  const halo = strokeText("NIBIRU", 2.2, 0.44, 0.1, 0.34);
  const base = 3.5 - 1.15;
  const fm = new THREE.Mesh(bend(face.geo, R + 0.75), glow("#fff4e6", 2.2)); fm.position.y = base; fm.userData.noShadow = true; g.add(fm);
  const hm = new THREE.Mesh(bend(halo.geo, R + 0.5), glow("#ff7a1a", 1.8)); hm.position.y = base; hm.userData.noShadow = true; g.add(hm);
  return g;
}

// ---------- crowd barriers of the queue (extra, estimated from the drone photo) ----------

export function buildGate2Barriers(_ctx: BuildCtx): THREE.Object3D {
  const root = new THREE.Group();
  const fence = fenceMat();
  const line = (pts: [number, number][]) => root.add(barrierLine(pts.map(([e, n]) => P(e, n)), fence));
  // queue corridor from the east tent southwards, past the east side of the sphere basin
  line([[85.2, -211.8], [84.0, -224], [81.2, -256]]);
  line([[93.2, -213.5], [92.0, -224], [89.2, -256]]);
  line([[99.5, -214.8], [98.4, -230], [96.0, -256]]);
  // lines west of the basin towards the Help Desk
  line([[63.5, -209.8], [60.0, -222], [52.0, -236]]);
  line([[68.5, -216.0], [66.0, -228]]);
  // purple banners with the astronaut on poles along the east fence
  const pole = mat("#3a3d44", { rough: 0.5, metal: 0.5 });
  for (const [e, n] of [[101, -222], [100, -236], [98.6, -250]]) {
    const gg = bearingGroup(e, n, 270);
    gg.add(box(0.1, 4.2, 0.1, pole));
    put(gg, sign("NIBIRU", 1.2, 2.6, { bg: "#3b1a6e", fg: "#ff6fc4", lit: true }), 0, 2.7, 0.08);
    root.add(gg);
  }
  return root;
}

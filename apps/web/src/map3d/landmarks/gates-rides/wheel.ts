// nib-006 Ferris Wheel. From "Imagine roata" (sunset, from the south lawn), "Imagine roata + emag" (day) and the
// drone photos: a white wheel with 18 closed glass gondolas, double rim with a blue LED line, two inner rings, ladder
// spokes with an orange LED line each, a blue LED disc on the hub, two white A-frames. Size measured from the photo
// camera poses (data/map3d/photo-poses.json: "Imagine roata" 57 m away, "Imagine roata + emag" 46 m away) and the
// footprint (long side 22.56 m = the diameter): rim radius 10.6 m, hub at 14 m, top of the rim 24.6 m (official
// height 9.6 m). 18 gondolas (20 degrees apart, counted on "Imagine roata + emag"), each about 0.2 of the radius wide.
// The wheel plane follows the long side of the official footprint (as in the official widget). It turns slowly.
import * as THREE from "three";
import { box, canvasTexture, glow, mat } from "../../kit.ts";
import type { BuildCtx, Building } from "../../types.ts";
import { mergeStatic } from "../../kit.ts";
import { barGeo, boxAt, centred, merged, put, tubeGeo } from "./util.ts";
import { barrierTex } from "./gate1.ts";

const R = 10.6, HUB = 14, N = 18, RIM_Z = 1.1, PERIOD = 150;

/** Gondola texture atlas: u 0 … 0.75 windows (white frame, blue glass), 0.75 … 0.8 LED strip, 0.8 … 1 plain white. */
const cabinTex = () => canvasTexture("wheel-cabin", 256, 128, (g, w, h) => {
  const W = w * 0.75;
  g.fillStyle = "#9ec4dc"; g.fillRect(0, 0, W, h);
  const grd = g.createLinearGradient(0, 0, 0, h);
  grd.addColorStop(0, "rgba(255,255,255,0.35)"); grd.addColorStop(0.5, "rgba(255,255,255,0)"); grd.addColorStop(1, "rgba(40,70,100,0.35)");
  g.fillStyle = grd; g.fillRect(0, 0, W, h);
  g.fillStyle = "#f4f6f8";
  for (let i = 0; i <= 8; i++) g.fillRect((i * W) / 8 - 3, 0, 6, h); // posts of the 8 sides
  g.fillRect(0, 0, W, 10); g.fillRect(0, h - 22, W, 22); g.fillRect(0, h * 0.52, W, 5); // top, sill, rail
  g.fillStyle = "#4f8dff"; g.fillRect(W, 0, w * 0.05, h);
  g.fillStyle = "#f4f6f8"; g.fillRect(w * 0.8, 0, w * 0.2, h);
});

/** One gondola as a single geometry, hanging from its pivot at the origin. */
function cabinGeometry(): THREE.BufferGeometry {
  const parts: THREE.BufferGeometry[] = [];
  const uvTo = (g: THREE.BufferGeometry, u: number) => { const uv = g.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setXY(i, u, 0.5); return g; };
  const body = new THREE.CylinderGeometry(1.12, 1.05, 2.0, 8, 1, true);
  { const uv = body.attributes.uv; for (let i = 0; i < uv.count; i++) uv.setX(i, uv.getX(i) * 0.75); }
  body.rotateY(Math.PI / 8);
  body.translate(0, -1.55, 0);
  parts.push(body);
  const roof = new THREE.CylinderGeometry(0.75, 1.2, 0.32, 8); roof.rotateY(Math.PI / 8); roof.translate(0, -0.42, 0); parts.push(uvTo(roof, 0.9));
  const led = new THREE.CylinderGeometry(1.2, 1.2, 0.1, 8, 1, true); led.rotateY(Math.PI / 8); led.translate(0, -0.6, 0); parts.push(uvTo(led, 0.775));
  const floor = new THREE.CylinderGeometry(1.08, 0.7, 0.3, 8); floor.rotateY(Math.PI / 8); floor.translate(0, -2.7, 0); parts.push(uvTo(floor, 0.9));
  const ledB = new THREE.CylinderGeometry(1.06, 1.06, 0.08, 8, 1, true); ledB.rotateY(Math.PI / 8); ledB.translate(0, -2.58, 0); parts.push(uvTo(ledB, 0.775));
  const hanger = new THREE.BoxGeometry(0.2, 0.4, 1.9); hanger.translate(0, -0.2, 0); parts.push(uvTo(hanger, 0.9));
  const geo = merged(parts.map((p) => p.index ? p.toNonIndexed() : p), mat("#fff")).geometry;
  geo.scale(0.9, 0.85, 0.9); // about 2 m wide and 2.4 m tall, as on the photos
  return geo;
}

export function buildWheel(b: Building, _ctx: BuildCtx): THREE.Object3D {
  const { g, f } = centred(b); // +X along the long side (east-south-east), +Z out of the front (south-south-west)
  const white = mat("#f1f3f5", { rough: 0.4, metal: 0.25 });
  const grey = mat("#cfd3d8", { rough: 0.45, metal: 0.35 });

  // ---------- the turning part, built around the hub (origin) ----------
  const rot = new THREE.Group();
  const whites: THREE.BufferGeometry[] = [];
  for (const z of [-RIM_Z, RIM_Z]) {
    const rim = new THREE.TorusGeometry(R, 0.17, 6, 144); rim.translate(0, 0, z); whites.push(rim);
    const r2 = new THREE.TorusGeometry(R * 0.62, 0.09, 5, 96); r2.translate(0, 0, z); whites.push(r2);
    const r3 = new THREE.TorusGeometry(R * 0.36, 0.08, 5, 64); r3.translate(0, 0, z); whites.push(r3);
  }
  const orange: THREE.BufferGeometry[] = [];
  for (let i = 0; i < N; i++) {
    const a = (i / N) * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), tx = -s, ty = c;
    for (const z of [-RIM_Z, RIM_Z]) {
      // ladder spoke: two tubes and rungs
      for (const k of [-0.22, 0.22]) whites.push(tubeGeo(new THREE.Vector3(1.0 * c + k * tx, 1.0 * s + k * ty, z * 0.75), new THREE.Vector3(R * c + k * tx * 0.4, R * s + k * ty * 0.4, z), 0.065, 5));
      for (let r = 2.6; r < R - 0.8; r += 1.8) whites.push(tubeGeo(new THREE.Vector3(r * c - 0.2 * tx, r * s - 0.2 * ty, z * (0.75 + (0.25 * r) / R)), new THREE.Vector3(r * c + 0.2 * tx, r * s + 0.2 * ty, z * (0.75 + (0.25 * r) / R)), 0.035, 4));
      // orange LED line along the spoke, on the outer side of each rim plane
      orange.push(barGeo(new THREE.Vector3(1.6 * c, 1.6 * s, z * 0.8 + Math.sign(z) * 0.09), new THREE.Vector3((R - 0.4) * c, (R - 0.4) * s, z + Math.sign(z) * 0.09), 0.07, 0.05));
    }
    // cabin axle between the rims, diagonal ties
    whites.push(tubeGeo(new THREE.Vector3(R * c, R * s, -RIM_Z), new THREE.Vector3(R * c, R * s, RIM_Z), 0.09, 6));
    const a2 = ((i + 0.5) / N) * Math.PI * 2;
    whites.push(tubeGeo(new THREE.Vector3(R * c, R * s, -RIM_Z), new THREE.Vector3(R * Math.cos(a2), R * Math.sin(a2), RIM_Z), 0.04, 4));
  }
  rot.add(merged(whites, white));
  rot.add(merged(orange, glow("#ff8a3c", 1.6)));
  const blueLed: THREE.BufferGeometry[] = [];
  for (const z of [-RIM_Z, RIM_Z]) { const t = new THREE.TorusGeometry(R + 0.2, 0.06, 4, 144); t.translate(0, 0, z + Math.sign(z) * 0.1); blueLed.push(t); }
  rot.add(merged(blueLed, glow("#56b4ff", 1.8)));
  // hub drum and the blue LED discs
  const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.0, 1.0, 2.9, 20), grey); drum.rotation.x = Math.PI / 2; rot.add(drum);
  const discTex = canvasTexture("wheel-hub-disc", 128, 128, (c, w, h) => {
    c.fillStyle = "#2d55d8"; c.fillRect(0, 0, w, h);
    c.fillStyle = "#cfe0ff";
    for (let y = 4; y < h; y += 8) for (let x = 4; x < w; x += 8) if (Math.hypot(x - w / 2, y - h / 2) < w / 2 - 4) { c.beginPath(); c.arc(x, y, 2.2, 0, Math.PI * 2); c.fill(); }
  });
  for (const z of [-1, 1]) {
    const d = new THREE.Mesh(new THREE.CylinderGeometry(1.65, 1.65, 0.14, 40), glow("#ffffff", 1.4, { map: discTex }));
    d.rotation.x = Math.PI / 2; d.position.z = z * (RIM_Z + 0.35); d.userData.noShadow = true; rot.add(d);
  }
  const turning = mergeStatic(rot);
  turning.position.set(0, HUB, 0);
  g.add(turning);

  // ---------- gondolas (one instanced mesh; they stay upright) ----------
  const cabins = new THREE.InstancedMesh(cabinGeometry(), glow("#ffffff", 0.45, { map: cabinTex() }), N);
  cabins.frustumCulled = false;
  g.add(cabins);
  const m4 = new THREE.Matrix4();
  const place = (th: number) => {
    for (let i = 0; i < N; i++) {
      const a = th + (i / N) * Math.PI * 2;
      m4.makeTranslation(R * Math.cos(a), HUB + R * Math.sin(a), 0);
      cabins.setMatrixAt(i, m4);
    }
    cabins.instanceMatrix.needsUpdate = true;
  };
  const angle = (t: number) => Math.PI / 2 - (t / PERIOD) * Math.PI * 2; // a gondola at the top at t = 0, turning clockwise seen from the front
  place(angle(0));
  turning.rotation.z = angle(0) - Math.PI / 2;
  turning.userData.tick = (t: number) => { const th = angle(t); turning.rotation.z = th - Math.PI / 2; place(th); };

  // ---------- static frame: axle, two A-frames, side braces, base ----------
  const frame: THREE.BufferGeometry[] = [];
  frame.push(tubeGeo(new THREE.Vector3(0, HUB, -2.7), new THREE.Vector3(0, HUB, 2.7), 0.38, 12));
  for (const z of [-2.5, 2.5]) {
    const top = new THREE.Vector3(0, HUB, z);
    for (const s of [-1, 1]) frame.push(barGeo(top, new THREE.Vector3(s * 6.8, 0.7, z * 1.35), 0.55, 0.55));
    frame.push(boxAt(9.6, 0.4, 0.4, 0, 4.4, z * 1.25));
    frame.push(barGeo(new THREE.Vector3(0, HUB - 1.5, z), new THREE.Vector3(0, 0.7, z * 2.7), 0.36, 0.36));
  }
  g.add(merged(frame, white));
  // trailer chassis, ballast feet, boarding platform with steps and rails
  g.add(put(new THREE.Group(), box(16, 0.7, 7.4, mat("#3b3e46", { rough: 0.8 }))));
  for (const [x, z] of [[-7.2, -3.4], [7.2, -3.4], [-7.2, 3.4], [7.2, 3.4], [0, -6.8], [0, 6.8]] as const) put(g, box(1.6, 0.3, 1.6, mat("#55585f")), x, 0, z);
  put(g, box(5.2, 0.85, 3.2, mat("#8d929b", { rough: 0.6, metal: 0.3 })), 0, 0, 4.9);
  for (let i = 0; i < 4; i++) put(g, box(2.4, 0.21 * (i + 1), 0.32, mat("#8d929b")), 0, 0, 6.66 + (3 - i) * 0.32);
  const rail = mat("#e8eaee", { rough: 0.4, metal: 0.5 });
  for (const x of [-2.55, 2.55]) put(g, box(0.06, 1.05, 3.2, rail), x, 0.85, 4.9);
  // pay booth and the crowd barriers around the footprint
  put(g, box(1.8, 2.5, 1.6, mat("#e9e3f0", { rough: 0.6 })), 7.6, 0, 4.6);
  put(g, box(1.95, 0.12, 1.75, mat("#c63c8a")), 7.6, 2.5, 4.6);
  const fence = mat("#b9bec6", { rough: 0.4, metal: 0.6, map: barrierTex(), alphaTest: 0.5, side: THREE.DoubleSide });
  const hw = f.box.lenLong / 2 - 0.2, hd = f.box.lenShort / 2 - 0.2;
  for (const [x0, z0, x1, z1] of [[-hw, -hd, hw, -hd], [hw, -hd, hw, hd], [hw, hd, 2.8, hd], [-2.8, hd, -hw, hd], [-hw, hd, -hw, -hd]] as const) {
    const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 2.3));
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n, p = new THREE.Mesh(new THREE.PlaneGeometry(len / n, 1.1), fence);
      put(g, p, x0 + (x1 - x0) * t, 0.6, z0 + (z1 - z0) * t, 0, -Math.atan2(z1 - z0, x1 - x0), 0);
    }
  }
  return g;
}

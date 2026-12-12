// Extra in front of the Center Stage: two 30 m lattice towers with a pair of cables between them and a small rocket
// riding the cables. The official map hard-codes them (official screenshot 32); there is no real photo of them.
import * as THREE from "three";
import { P } from "../../frame.ts";
import { box, cyl, mat } from "../../kit.ts";
import type { BuildCtx, ExtraDef } from "../../types.ts";
import { V, bars, latticeTower, put } from "./common.ts";
import type { Seg } from "./common.ts";

/** Official positions of the two towers (metres east, north), from the map's own layout. */
const A: [number, number] = [147.65, 71.63], B: [number, number] = [160.78, -19.68];
const H = 30;

function build(_ctx: BuildCtx): THREE.Object3D {
  const g = new THREE.Group();
  const steel = mat("#3a3f47", { rough: 0.5, metal: 0.6 }), yellow = mat("#c9a227", { rough: 0.7 }), rail = mat("#2b2f38", { rough: 0.7 });
  const top = 1.95;
  for (const [e, n] of [A, B]) {
    const t = new THREE.Group();
    t.position.copy(P(e, n));
    t.add(latticeTower(H, 3.9, top, steel, 6, 0.13));
    t.add(put(box(top * 1.7, 0.3, top * 1.7, yellow), 0, H, 0));
    const r = top * 0.85;
    const segs: Seg[] = [];
    for (const [x, z] of [[-r, -r], [r, -r], [r, r], [-r, r]]) segs.push([V(x, H + 0.3, z), V(x, H + 1.3, z)]);
    for (const y of [H + 0.8, H + 1.3]) segs.push([V(-r, y, -r), V(r, y, -r)], [V(r, y, -r), V(r, y, r)], [V(r, y, r), V(-r, y, r)], [V(-r, y, r), V(-r, y, -r)]);
    t.add(bars(segs, 0.04, rail));
    g.add(t);
  }
  // two parallel cables with a 3 % sag
  const dx = B[0] - A[0], dn = B[1] - A[1], span = Math.hypot(dx, dn), sag = 0.03 * span;
  const px = -dn / span, pn = dx / span;
  const at = (k: number, off: number, drop = 0) => P(A[0] + dx * k + px * off, A[1] + dn * k + pn * off, H + 0.2 - Math.sin(Math.PI * k) * sag - drop);
  const cable: Seg[] = [];
  for (const off of [-0.5, 0.5]) for (let i = 0; i < 18; i++) cable.push([at(i / 18, off), at((i + 1) / 18, off)]);
  g.add(bars(cable, 0.05, mat("#141416", { rough: 0.6 }), 5));

  // the rocket, hanging under the cables at 35 % of the span and pointing along them
  const rocket = new THREE.Group();
  const white = mat("#e8eaee", { rough: 0.5 }), red = mat("#d23b34", { rough: 0.6 });
  const body = cyl(0.38, 2, white, 12);
  body.rotation.z = -Math.PI / 2; // axis along +X
  rocket.add(put(body, -1, 0, 0));
  const nose = new THREE.Mesh(new THREE.ConeGeometry(0.38, 0.8, 12), red);
  nose.rotation.z = -Math.PI / 2;
  rocket.add(put(nose, 1.4, 0, 0));
  const tail = new THREE.Mesh(new THREE.CylinderGeometry(0.24, 0.38, 0.4, 12), mat("#9aa0a8", { rough: 0.5, metal: 0.4 }));
  tail.rotation.z = Math.PI / 2;
  rocket.add(put(tail, -1.2, 0, 0));
  for (let i = 0; i < 3; i++) {
    const a = (i / 3) * Math.PI * 2 + Math.PI / 2;
    const fin = new THREE.Mesh(new THREE.BoxGeometry(0.55, 0.5, 0.06), red);
    fin.position.set(-0.85, Math.sin(a) * 0.5, Math.cos(a) * 0.5);
    fin.rotation.x = -a + Math.PI / 2;
    rocket.add(fin);
  }
  const port = new THREE.Mesh(new THREE.SphereGeometry(0.15, 10, 8), mat("#35d0ff", { rough: 0.3 }));
  rocket.add(put(port, 0.5, 0.05, 0.33));
  const hang: Seg[] = [];
  for (const x of [-0.5, 0.5]) for (const z of [-0.5, 0.5]) hang.push([V(x, 0.3, 0), V(x, 0.95, z)]);
  rocket.add(bars(hang, 0.03, mat("#141416")));
  rocket.position.copy(at(0.35, 0, 0.95));
  rocket.rotation.y = Math.atan2(dn, dx); // +X of the rocket along the cable
  g.add(rocket);
  return g;
}

export const cableTowers: ExtraDef = {
  id: "x-turnuri-cablu",
  nume: "Turnuri cu cablu și rachetă (în fața Center Stage)",
  build,
  pozitie: "oficială",
  sursa: "capturi oficiale",
  inaltime_m: 31.3,
  nota: "Două turnuri zăbrelite de 30 m la (147,7; 71,6) și (160,8; −19,7), cabluri cu săgeată 3 % și o rachetă la 35 % din deschidere, după harta oficială.",
};

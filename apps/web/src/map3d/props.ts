// The official map's point objects: the planets and domes (data.sfere) and the totems, ATM and lockers (data.recuzita).
// Models live in landmarks/attractions/ (planets.ts, props-models.ts). These functions never throw: anything that
// fails or is unknown gets a simple stand-in of the right size.
import * as THREE from "three";
import { P, bearingGroup } from "./frame.ts";
import { box, cyl, mat } from "./kit.ts";
import { geodesicDome, planet, skinFor } from "./landmarks/attractions/planets.ts";
import { atm, locker, totemH1, totemV2 } from "./landmarks/attractions/props-models.ts";
import type { BuildCtx, Prop, Sphere } from "./types.ts";

export function buildSphere(s: Sphere, _ctx: BuildCtx): THREE.Object3D {
  const h = s.inaltime_m ?? 3;
  try {
    if (s.tip === "dome") {
      // official inaltime_m of a dome = its radius (a hemisphere as tall as it is)
      const d = geodesicDome(h);
      d.position.copy(P(s.x, s.y, 0));
      d.rotation.y = (s.rotire_deg ?? 0) * (Math.PI / 180);
      return d;
    }
    // official inaltime_m of a sphere = its diameter
    const p = planet(h, skinFor(s.culoare, h, s.id), s.culoare ?? "#999999");
    p.position.copy(P(s.x, s.y, 0));
    return p;
  } catch (e) {
    console.error(`[map3d] sphere ${s.id}:`, e);
    const m = new THREE.Mesh(new THREE.SphereGeometry(h / 2, 20, 12), mat(s.culoare ?? "#d9d9d9", { rough: 0.8 }));
    m.position.copy(P(s.x, s.y, h / 2));
    return m;
  }
}

/** Totem labels and logo ids (the official logo set has eMAG and Hype Play; VOYO gets plain lettering). */
const TOTEM_LABEL: Record<string, string> = { "tot-emag": "eMAG", "tot-voyo": "VOYO", "tot-hype": "HYPE PLAY" };

export function buildProp(p: Prop, ctx: BuildCtx): THREE.Object3D {
  try {
    if (p.tip === "totem") {
      // the official map turns a totem's screen towards fata_deg
      const g = bearingGroup(p.x, p.y, p.fata_deg);
      const label = TOTEM_LABEL[p.id] ?? p.nume.replace(/^Totem\s*/i, "");
      g.add(p.model === "v2" ? totemV2(ctx, p.id, label) : totemH1(ctx, p.id, label));
      return g;
    }
    if (p.tip === "atm" || p.tip === "locker") {
      // the official map draws the ATM screen and the locker doors on the side opposite fata_deg
      const g = bearingGroup(p.x, p.y, p.fata_deg + 180);
      g.add(p.tip === "atm" ? atm() : locker());
      return g;
    }
  } catch (e) {
    console.error(`[map3d] prop ${p.id}:`, e);
  }
  // unknown type (or a failure above): a simple post
  const g = bearingGroup(p.x, p.y, p.fata_deg ?? 0);
  g.add(cyl(0.08, 1.4, mat("#5b6270"), 8));
  const head = box(0.5, 0.35, 0.08, mat("#3d4a5c"));
  head.position.y = 1.2;
  g.add(head);
  return g;
}

/** Height of a prop in metres (for the scene report). */
export const propHeight = (p: Prop): number =>
  p.tip === "totem" ? (p.model === "v2" ? 1.94 : 1.1) : p.tip === "atm" ? 2.2 : p.tip === "locker" ? 1.85 : 1.55;

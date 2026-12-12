// Brand signs and name signs of the generic models. Official logo panels keep their official place; the ones that the
// official layout hangs inside the footprint are brought to the surface of the wall, the ones that float in front of
// it get two posts.
import * as THREE from "three";
import { mat, sign } from "../kit.ts";
import type { SignOpts } from "../kit.ts";
import { bx, inRing, pane } from "./util.ts";
import type { Fr } from "./util.ts";

export interface SignSpan { u: number; w: number; y: number; h: number; z: number; front: boolean }

/**
 * Hangs every official logo panel of the building and of its floors. Returns where they are (so awnings and
 * openings can leave them free). `ownIds` are the ids to look up (the building and its floors).
 */
export function addLogoSigns(fr: Fr): SignSpan[] {
  const { b, ctx, front } = fr;
  const spans: SignSpan[] = [];
  const ids = [b.id, ...fr.floors.map((f) => f.id).filter((x): x is string => !!x)];
  const dark = mat("#1d1d22", { rough: 0.8 });
  const done = new Set<string>();
  for (const id of ids) {
    const signs = ctx.logos.signs(id);
    let placed = 0;
    for (const s of signs) {
      const e = s.centru[0] - front.mx, n = s.centru[1] - front.my;
      const u = e * front.ex + n * front.ey;
      let z = e * front.nx + n * front.ny;
      const y = s.centru[2];
      const nu = s.normala[0] * front.ex + s.normala[1] * front.ey;
      const nz = s.normala[0] * front.nx + s.normala[1] * front.ny;
      // the official map stacks a floor panel exactly over the ground panel: keep one of them
      if (spans.some((p) => Math.abs(p.u - u) < 0.3 && Math.abs(p.y - y) < 1.0 && Math.abs(p.z - z) < 0.6 && Math.abs(p.w - s.latime_m) < 0.8 && id !== b.id)) continue;
      const key = `${Math.round(u * 10)}|${Math.round(y * 10)}|${Math.round(z * 10)}`;
      if (done.has(key)) continue;
      done.add(key);
      const mesh = ctx.logos.plane(id, s.latime_m, s.inaltime_m);
      if (!mesh) continue;
      let uu = u;
      const facingFront = nz > 0.6;
      if (facingFront) {
        if (z < 0.04) z = 0.04;
      } else {
        // march outwards until the panel is clear of the footprint and of the floors
        const inside = (a: number, c: number) => inRing(fr.lr, a, c) || fr.floors.some((f) => inRing(f.lr, a, c));
        let k = 0;
        while (inside(uu, z) && k++ < 60) { uu += nu * 0.05; z += nz * 0.05; }
        uu += nu * 0.04; z += nz * 0.04;
      }
      mesh.position.set(uu, y, z);
      mesh.rotation.y = Math.atan2(nu, nz);
      fr.g.add(mesh);
      if (facingFront && z > 0.4) {
        // a sign standing in front of the footprint: two posts and a dark back board
        const w = s.latime_m, h = s.inaltime_m;
        bx(fr.g, uu - w / 2 - 0.05, uu - w / 2 + 0.03, 0, y + h / 2 + 0.1, z - 0.1, z - 0.02, dark);
        bx(fr.g, uu + w / 2 - 0.03, uu + w / 2 + 0.05, 0, y + h / 2 + 0.1, z - 0.1, z - 0.02, dark);
        bx(fr.g, uu - w / 2 - 0.03, uu + w / 2 + 0.03, y - h / 2 - 0.03, y + h / 2 + 0.03, z - 0.05, z - 0.015, dark);
      } else if (!facingFront || z > 0.1) {
        const w = s.latime_m, h = s.inaltime_m;
        pane(fr.g, w, h, uu - nu * 0.01, y, z - nz * 0.02, dark, Math.atan2(nu, nz) + Math.PI).userData.noShadow = true;
      }
      spans.push({ u: uu, w: s.latime_m, y, h: s.inaltime_m, z, front: facingFront });
      placed++;
    }
    // a logo exists but the official map hangs no panel: put it over the front door
    if (!placed && id === b.id && ctx.logos.has(id)) {
      const w = Math.min(2.4, fr.len * 0.5), h = 1.3;
      const mesh = ctx.logos.plane(id, w, h);
      if (mesh) {
        const y = Math.min(fr.h - 0.8, 2.6);
        mesh.position.set(0, y, 0.04);
        fr.g.add(mesh);
        spans.push({ u: 0, w, y, h, z: 0.04, front: true });
      }
    }
  }
  return spans;
}

/** A name sign on the front wall, centred at u. */
export function textSign(fr: Fr, text: string, u: number, y: number, w: number, h: number, o: SignOpts = {}, z = 0.035): THREE.Mesh {
  const s = sign(text, w, h, o);
  s.position.set(u, y, z);
  fr.g.add(s);
  return s;
}

/** Display name (upper case, short) for a text sign. */
export function shortName(name: string | null): string {
  const n = (name ?? "").replace(/\s*\/\s*.*$/, "").replace(/\s*\+\s*.*$/, "").trim();
  return n.toUpperCase();
}

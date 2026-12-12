// Open areas (court, skate park, track, dedicated areas, fenced perimeter) and the plain-box fallback used when
// nothing else applies or a model fails. Landmark agents normally override the special ones.
import * as THREE from "three";
import { P, buildingFrame, frontGroup } from "../frame.ts";
import { mat, prism, shade, sign, slab, wall } from "../kit.ts";
import type { Building, BuildCtx } from "../types.ts";

/** Official models that are open areas, not solid buildings. */
const FLAT: Record<string, { ground: string; fence: number; fenceColor: string }> = {
  perimeter: { ground: "", fence: 2.0, fenceColor: "#e84a9c" },
  dedicat: { ground: "#8f8f8a", fence: 0, fenceColor: "" },
  court_b: { ground: "#c9603a", fence: 3.0, fenceColor: "#2e2e34" },
  court_p: { ground: "#2f6fb8", fence: 3.0, fenceColor: "#2e2e34" },
  skate: { ground: "#d7d2c8", fence: 1.1, fenceColor: "#f1f1f1" },
  track: { ground: "#3a3a40", fence: 0.5, fenceColor: "#d83a3a" },
};

export const isOpenArea = (model: string) => !!FLAT[model];

/** A flat slab on the footprint with a fence round it. */
export function openArea(b: Building): THREE.Object3D {
  const g = new THREE.Group();
  const open = FLAT[b.model ?? ""];
  if (!open) return g;
  if (open.ground) g.add(slab(b.poligon, 0.09, mat(open.ground, { rough: 1 })));
  if (open.fence) g.add(wall(b.poligon.map(([e, n]) => P(e, n)), open.fence, 0.08, mat(open.fenceColor, { rough: 0.8, opacity: b.model?.startsWith("court") ? 0.35 : 1 }), true));
  return g;
}

/** Last resort: a plain box of the official footprint and height with its name on the front. Never throws. */
export function fallbackBox(b: Building, ctx: BuildCtx): THREE.Object3D {
  const g = new THREE.Group();
  try {
    const f = buildingFrame(b);
    const h = f.height;
    const color = ({ f: "#d98a4e", b: "#7c5ac2", s: "#d9d0c9", r: "#4f8fd6", l: "#b05fbf" } as Record<string, string>)[b.categorie ?? ""] ?? "#d9d0c9";
    g.add(prism(b.poligon, 0, h, mat(color)));
    g.add(prism(b.poligon, h, h + 0.1, mat(shade(color, -0.35))));
    if (b.nume && f.front.len > 2.2) {
      const front = frontGroup(f.front);
      const w = Math.min(f.front.len * 0.8, 7);
      const s = ctx.logos.plane(b.id, w, 0.9) ?? sign(b.nume, w, Math.min(0.7, w / 5));
      s.position.set(0, Math.min(h - 0.55, 2.9), 0.04);
      front.add(s);
      g.add(front);
    }
  } catch {
    // an odd building without a usable footprint: an empty group is still better than a crash
  }
  return g;
}

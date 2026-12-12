// Promenade decor seen in the real photos but not in the official building list. Positions are estimated from the
// photos, each one relative to a nearby official building (its front frame), and listed as "estimată din fotografii".
import * as THREE from "three";
import { buildingFrame, frontGroup, P } from "../../frame.ts";
import { beam, canvasTexture, glow, mat, sign } from "../../kit.ts";
import type { BuildCtx, ExtraDef } from "../../types.ts";
import { C, blk, placeOn, solid, txt, FACE } from "./parts.ts";

const DS = THREE.DoubleSide;

/** A group in the front frame of an official building (so the decor keeps its place relative to it). */
function frameOf(ctx: BuildCtx, id: string): THREE.Group {
  const b = ctx.byId.get(id);
  if (!b) return new THREE.Group();
  return frontGroup(buildingFrame(b).front);
}

/** A white lamp / camera pole with a head, optionally carrying CCTV boxes. Returns the top of the pole. */
function pole(g: THREE.Object3D, x: number, z: number, h: number, color = "#e9eaec", cams = false): THREE.Vector3 {
  const m = solid(color, { metal: 0.3 });
  const p = new THREE.Mesh(new THREE.CylinderGeometry(0.07, 0.11, h, 8), m);
  p.position.set(x, h / 2, z);
  g.add(p);
  const arm = new THREE.Mesh(new THREE.BoxGeometry(0.9, 0.08, 0.08), m);
  arm.position.set(x + 0.4, h - 0.1, z);
  g.add(arm);
  const head = new THREE.Mesh(new THREE.BoxGeometry(0.5, 0.1, 0.22), glow("#fff3d0", 1.6));
  head.position.set(x + 0.85, h - 0.18, z);
  head.userData.noShadow = true;
  g.add(head);
  if (cams) for (const dx of [-0.18, 0.18]) blk(g, solid("#d8d9dc"), [x + dx - 0.1, x + dx + 0.1], [h - 0.5, h - 0.3], [z - 0.1, z + 0.3]);
  return new THREE.Vector3(x, h, z);
}

/** A string of light bulbs hanging in a shallow curve between two points. */
function stringLights(g: THREE.Object3D, a: THREE.Vector3, b: THREE.Vector3, sag = 0.9): void {
  const n = Math.max(4, Math.round(a.distanceTo(b) / 1.4));
  const pts: THREE.Vector3[] = [];
  for (let i = 0; i <= n; i++) {
    const t = i / n;
    const p = a.clone().lerp(b, t);
    p.y -= Math.sin(Math.PI * t) * sag;
    pts.push(p);
  }
  const wire = solid("#2a2a2e");
  const bulb = glow("#ffe7a8", 1.4);
  const geo = new THREE.OctahedronGeometry(0.07, 0);
  for (let i = 0; i < pts.length - 1; i++) g.add(beam(pts[i], pts[i + 1], 0.01, wire, 3));
  for (let i = 1; i < pts.length - 1; i++) {
    const m = new THREE.Mesh(geo, bulb);
    m.position.copy(pts[i]).add(new THREE.Vector3(0, -0.08, 0));
    m.userData.noShadow = true;
    g.add(m);
  }
}

/** A crowd-control barrier run (steel frame panels of 2.5 m, 1.1 m high) from (x0, z0) to (x1, z1). */
function barrierRun(g: THREE.Object3D, x0: number, z0: number, x1: number, z1: number): void {
  const tex = canvasTexture("barrier-bars", 64, 64, (c, w, h) => {
    c.strokeStyle = "#b9bec4"; c.lineWidth = 4;
    c.strokeRect(2, 2, w - 4, h - 4);
    for (let x = 8; x < w - 4; x += 9) { c.beginPath(); c.moveTo(x, 4); c.lineTo(x, h - 4); c.stroke(); }
  });
  const m = mat("#ffffff", { map: tex, alphaTest: 0.4, side: DS });
  const len = Math.hypot(x1 - x0, z1 - z0), n = Math.max(1, Math.round(len / 2.5));
  const ang = -Math.atan2(z1 - z0, x1 - x0), foot = solid("#9aa0a6", { metal: 0.4 });
  for (let i = 0; i < n; i++) {
    const t = (i + 0.5) / n;
    const panel = new THREE.Mesh(new THREE.PlaneGeometry(len / n - 0.05, 1.05), m);
    panel.position.set(x0 + (x1 - x0) * t, 0.62, z0 + (z1 - z0) * t);
    panel.rotation.y = ang;
    panel.userData.noShadow = true;
    g.add(panel);
    const f = new THREE.Mesh(new THREE.BoxGeometry(0.05, 0.05, 0.6), foot);
    f.position.set(x0 + (x1 - x0) * (i / n), 0.03, z0 + (z1 - z0) * (i / n));
    f.rotation.y = ang;
    g.add(f);
  }
}

/** White concrete bench: a slab on two end blocks, 2 x 0.5 x 0.45 m. */
function bench(g: THREE.Object3D, x: number, z: number, ry = 0, len = 2): void {
  const grp = new THREE.Group();
  const m = solid("#ece9e2", { rough: 0.9 });
  blk(grp, m, [-len / 2, len / 2], [0.33, 0.45], [-0.25, 0.25]);
  blk(grp, m, [-len / 2 + 0.1, -len / 2 + 0.3], [0, 0.33], [-0.2, 0.2]);
  blk(grp, m, [len / 2 - 0.3, len / 2 - 0.1], [0, 0.33], [-0.2, 0.2]);
  grp.position.set(x, 0, z);
  grp.rotation.y = ry;
  g.add(grp);
}

const out = (e: Omit<ExtraDef, "pozitie" | "sursa"> & { sursa?: ExtraDef["sursa"] }): ExtraDef => ({ pozitie: "estimată din fotografii", sursa: "fotografii", ...e });

export const decorExtras: ExtraDef[] = [
  out({
    id: "extra-chiosc-coca-cola",
    nume: "Chioșc Coca-Cola",
    inaltime_m: 3.5,
    nota: "Perete roșu cu vârf ondulat și casă portocalie cu logo script, din poza «promenada în care se vede și ieșirea». Poziție estimată lângă Top-up 13 / BAR 15 (nu există punct oficial).",
    build: () => {
      const g = new THREE.Group();
      g.position.copy(P(121, -133));
      g.rotation.y = -Math.PI / 2 * 0; // front towards the south-west promenade
      const shape = new THREE.Shape();
      shape.moveTo(0, 0);
      shape.lineTo(6, 0);
      for (let i = 0; i <= 24; i++) { const x = 6 - i * 0.25; shape.lineTo(x, 2.6 + 0.55 * Math.sin(x * 1.3) + 0.2); }
      shape.lineTo(0, 0);
      const wallGeo = new THREE.ExtrudeGeometry(shape, { depth: 0.3, bevelEnabled: false });
      const wall = new THREE.Mesh(wallGeo, solid("#d4202a"));
      wall.position.set(-3, 0, -1.6);
      g.add(wall);
      blk(g, solid("#f06a1c"), [-0.2, 3.0], [0, 2.9], [-1.5, 1.4]);
      blk(g, solid("#fbe9d0"), [0.3, 2.5], [1.0, 1.1], [1.2, 1.5]);
      blk(g, glow("#fff0d8", 0.8), [0.4, 2.4], [1.1, 2.3], [1.38, 1.42]);
      txt(g, "Coca-Cola", 2.6, 0.7, 1.4, 2.55, 1.43, { fg: "#ffffff", weight: 700 });
      txt(g, "Coca-Cola", 4.0, 0.6, -0.9, 1.5, -1.27, { fg: "#ffffff", weight: 700 });
      return g;
    },
  }),
  out({
    id: "extra-sfera-info",
    nume: "Sferă albă de informare",
    inaltime_m: 4.6,
    nota: "Balon sferic alb ~4,5 m cu text roz (poza «cu spectacol pe promenadă»). Poziție estimată din direcția și mărimea aparentă în poza «cu spectacol pe promenadă» (aprox. 35 m la VSV de punctul de vedere, în piațeta din fața Pizza Mafia); incertitudine câțiva metri.",
    build: () => {
      const g = new THREE.Group();
      g.position.copy(P(-61, 40));
      const s = new THREE.Mesh(new THREE.SphereGeometry(2.25, 24, 16), glow("#f4f6fb", 0.35));
      s.position.y = 2.35;
      g.add(s);
      blk(g, solid("#8a8d93"), [-0.6, 0.6], [0, 0.3], [-0.6, 0.6]);
      for (const ry of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) {
        const t = sign("INFO", 2.0, 0.6, { bg: null, fg: "#e0407a" });
        t.position.set(Math.sin(ry) * 2.27, 2.5, Math.cos(ry) * 2.27);
        t.rotation.y = ry;
        g.add(t);
      }
      return g;
    },
  }),
  out({
    id: "extra-stalpi-lumini-pizza",
    nume: "Stâlpi cu ghirlande, zona Pizza Mafia",
    inaltime_m: 8,
    nota: "Stâlp alb ~7 m cu camere CCTV în fața terasei Pizza Mafia și stâlpii vecini legați cu șiruri de beculețe (pozele Pizza Mafia / food zone).",
    build: (ctx) => {
      const g = frameOf(ctx, "nib-041");
      const a = pole(g, -7.0, 9.0, 7.2, "#f2f2f2", true);
      const b = pole(g, 5.0, 13.0, 8.0, "#9aa0a6");
      const c = pole(g, -17.0, 12.0, 8.0, "#9aa0a6");
      const d = pole(g, -6.0, 24.0, 8.0, "#9aa0a6");
      stringLights(g, a, b, 1.1);
      stringLights(g, a, c, 1.1);
      stringLights(g, a, d, 1.4);
      stringLights(g, c, d, 1.4);
      return g;
    },
  }),
  out({
    id: "extra-stalpi-lumini-food",
    nume: "Stâlpi de lumină, zona KFC / Dabo",
    inaltime_m: 8,
    nota: "Stâlp gri ~8 m lângă Dabo și al doilea lângă KFC, cu șiruri de beculețe (poza promenada zona cu mâncare).",
    build: (ctx) => {
      const g = frameOf(ctx, "nib-252");
      const a = pole(g, -1.5, 4.5, 8.0, "#8d9096");
      const b = pole(g, -14.0, 9.0, 8.0, "#8d9096");
      stringLights(g, a, b, 1.2);
      return g;
    },
  }),
  out({
    id: "extra-jardiniera-rotunda",
    nume: "Jardinieră rotundă cu bancă",
    inaltime_m: 3.4,
    nota: "Tambur de beton alb ~2,6 m cu inel de bancă din lemn și arbuști ~3 m. Poziție din poza promenada zona cu mâncare: pe raza din punctul de vedere prin colțul stânga-față al KFC, la ~18 m de aparat (≈ 24 m în fața KFC).",
    build: (ctx) => {
      const g = frameOf(ctx, "nib-284");
      const c = new THREE.Group();
      c.position.set(3.8, 0, 23.7);
      g.add(c);
      const drum = new THREE.Mesh(new THREE.CylinderGeometry(1.3, 1.3, 0.6, 24), solid("#e8e5de", { rough: 0.9 }));
      drum.position.y = 0.3;
      c.add(drum);
      const seat = new THREE.Mesh(new THREE.RingGeometry(1.3, 2.0, 28), mat("#b86a3a", { side: DS, rough: 0.7 }));
      seat.rotation.x = -Math.PI / 2;
      seat.position.y = 0.46;
      c.add(seat);
      const base = new THREE.Mesh(new THREE.CylinderGeometry(1.9, 1.9, 0.44, 24), solid("#e8e5de", { rough: 0.9 }));
      base.position.y = 0.22;
      c.add(base);
      // a tall leafy shrub: a stack of lumpy foliage blobs in two greens, a few red and yellow flower dots
      const leaf = [solid("#4a7d34", { rough: 1 }), solid("#5f9440", { rough: 1 })];
      const blobs: number[][] = [[0, 1.0, 0, 0.8], [0.35, 1.5, 0.2, 0.7], [-0.4, 1.8, -0.1, 0.7], [0.1, 2.3, 0.1, 0.65], [-0.2, 2.8, 0.1, 0.5], [0.45, 2.2, -0.35, 0.5], [-0.55, 1.1, 0.4, 0.55], [0.5, 0.9, 0.5, 0.45]];
      blobs.forEach(([x, y, z, r], i) => {
        const blob = new THREE.Mesh(new THREE.IcosahedronGeometry(r, 1), leaf[i % 2]);
        blob.position.set(x, 0.5 + y, z);
        blob.scale.y = 1.1;
        c.add(blob);
      });
      const flowers = [solid("#d8283a"), solid("#f2c230")];
      for (let i = 0; i < 9; i++) {
        const a = i * 2.4, f = new THREE.Mesh(new THREE.IcosahedronGeometry(0.11, 0), flowers[i % 2]);
        f.position.set(Math.cos(a) * 0.85, 0.9 + (i % 5) * 0.45, Math.sin(a) * 0.85);
        c.add(f);
      }
      return g;
    },
  }),
  out({
    id: "extra-bariere-food",
    nume: "Bariere de public, zona KFC / Dabo",
    inaltime_m: 1.1,
    nota: "Panouri de oțel de 2,5 m în fața părții din dreapta a KFC și a stânga lui Dabo (poza promenada zona cu mâncare).",
    build: (ctx) => {
      const g = frameOf(ctx, "nib-252");
      // KFC's front line lies about 2.6 m ahead of Dabo's, so the run stays 1.7 m in front of KFC and bends in towards Dabo
      barrierRun(g, -10.0, 4.4, -2.6, 4.4);
      barrierRun(g, -2.6, 4.4, -1.0, 2.4);
      barrierRun(g, -1.0, 2.4, 1.5, 2.4);
      return g;
    },
  }),
  out({
    id: "extra-bariere-cartofisserie",
    nume: "Bariere și bănci, zona Cartofisserie",
    inaltime_m: 1.1,
    nota: "Rânduri de bariere în jurul stratelor plantate din fața Cartofisserie și două bănci albe de beton (poza promenada zona cu mâncare unde se vede cartofiseria).",
    build: (ctx) => {
      const g = frameOf(ctx, "nib-183");
      barrierRun(g, -8, 17, 12, 17);
      barrierRun(g, -8, 17, -8, 22);
      barrierRun(g, 12, 17, 18, 13);
      barrierRun(g, -4, 9, 4, 9);
      bench(g, 2.5, 6.5, 0, 2.2);
      bench(g, 13.0, 11.5, 0.3, 2.2);
      return g;
    },
  }),
  out({
    id: "extra-banci-promenada-center-stage",
    nume: "Bănci albe de beton, promenada spre Center Stage",
    inaltime_m: 0.45,
    nota: "Rând de bănci albe de beton (2 x 0,5 x 0,45 m) la marginea stratului plantat (poza «promenada unde se vede și Center Stage»). Poziții din punctul de vedere al pozei (102, -78) și mărimea aparentă; ~5 bănci pe piațetă, incertitudine câțiva metri.",
    build: () => {
      const g = new THREE.Group();
      // long axis across the line of sight (bearing ~148 degrees); the row climbs north-east towards the stage
      for (let t = 2; t <= 6; t++) {
        const e = 106.5 + Math.sin((50 * Math.PI) / 180) * 3.8 * t, n = -76.5 + Math.cos((50 * Math.PI) / 180) * 3.8 * t;
        bench(g, e, -n, -1.0, 2.0);
      }
      return g;
    },
  }),
];
void C; void placeOn; void FACE;

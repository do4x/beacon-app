// 3D layer of the CCTV planner, drawn inside Map3D through its `overlay` hook: the official buildings extruded to
// their real heights, every camera on its mount, its frustum and what it really sees on the ground.
import * as THREE from "three";
import { CSS2DObject } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import type { Overlay3D } from "./Map3D.tsx";
import type { MultiPoly, Pt } from "../../../../packages/shared/cameras/types.ts";
import type { Plan, PlanCamera } from "../../../../packages/shared/cameras/live.ts";
import { basis } from "../../../../packages/shared/cameras/camera.ts";
import { DEG } from "../../../../packages/shared/cameras/geometry.ts";
import type { HeatRaster } from "../../../../packages/shared/cameras/heatmap.ts";
import { HeatMotion } from "../lib/heatMotion.ts";
import { rasterCanvas } from "../lib/useCameras.ts";
import { buildOfficialBuildings } from "./officialBuildings3D.ts";

export interface Cameras3DState {
  down: ReadonlySet<string>;
  selected: string | null;
  /** Camera under the pointer, here or in the side list. */
  hover: string | null;
  /** Cameras shown even when the markers are off (failed ones, the ones on crowded spots). */
  key: ReadonlySet<string>;
  /** Ground that lost its coverage because of the cameras that are down. */
  lost: MultiPoly;
  /** Everything the working cameras see, as one shape. */
  covered: MultiPoly;
  /** Crowd heatmap lying on the ground, still or moving, or null. */
  heat: HeatRaster | HeatMotion | null;
  /** The coverage grid as an image of the whole grid area (row 0 = north), or null. */
  grid: { canvas: HTMLCanvasElement; opacity: number } | null;
  show: { cams: boolean; fov: boolean; frustums: boolean; blind: boolean; buildings: boolean };
}
export interface Cameras3D {
  update(s: Cameras3DState): void;
  /** Fly to a point given in map metres. */
  focus(x: number, y: number, radius?: number): void;
  dispose(): void;
}


function dotTexture() {
  const c = document.createElement("canvas");
  c.width = c.height = 64;
  const g = c.getContext("2d")!;
  g.beginPath(); g.arc(32, 32, 24, 0, Math.PI * 2);
  g.fillStyle = "#ffffff"; g.fill();
  g.lineWidth = 7; g.strokeStyle = "rgba(10,5,20,0.9)"; g.stroke();
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

export function buildCameras3D(ctx: Overlay3D, plan: Plan, onPick: (id: string | null) => void, onHover: (id: string | null) => void): Cameras3D {
  const U = ctx.unitsPerPx * plan.scene.harta.px_pe_m; // world units per metre
  const W = (x: number, y: number, hM = 0) => { const [px, py] = plan.toPx(x, y); return ctx.toWorld(px, py, hM * U); };
  const root = new THREE.Group();
  ctx.scene.add(root);
  const bin: { dispose(): void }[] = [];
  const keep = <T extends { dispose(): void }>(x: T) => (bin.push(x), x);

  const shapeOf = (poly: Pt[][]) => {
    const pts = (r: Pt[]) => r.map(([x, y]) => { const w = W(x, y); return new THREE.Vector2(w.x, -w.z); });
    const sh = new THREE.Shape(pts(poly[0]));
    for (let i = 1; i < poly.length; i++) sh.holes.push(new THREE.Path(pts(poly[i])));
    return sh;
  };
  /** Flat polygons lying on the map. */
  const flat = (m: MultiPoly, y: number, mat: THREE.Material, order: number, own = true) => {
    const geo = new THREE.ShapeGeometry(m.filter((p) => p[0]?.length >= 3).map(shapeOf));
    const mesh = new THREE.Mesh(own ? keep(geo) : geo, mat);
    mesh.rotation.x = -Math.PI / 2;
    mesh.position.y = y;
    mesh.renderOrder = order;
    return mesh;
  };
  /** Blurred stroke along the edges of flat polygons: a ribbon that fades out on both sides, `half` metres each way. */
  const glow = (m: MultiPoly, y: number, half: number, mat: THREE.Material, order: number, own = true) => {
    const pos: number[] = [], col: number[] = [], idx: number[] = [];
    const steps = [[-1, 0], [-0.75, 0.08], [-0.5, 0.25], [-0.25, 0.45], [0, 0.52], [0.25, 0.45], [0.5, 0.25], [0.75, 0.08], [1, 0]] as const; // [offset, alpha] across the ribbon
    for (const ring of m.flat()) {
      const p = ring.map(([x, yy]) => W(x, yy)).filter((v, i, a) => v.distanceTo(a[(i + 1) % a.length]) > 1e-4);
      if (p.length < 3) continue;
      // A gap narrower than the ribbon would fill up with overlapping glow.
      const area = Math.abs(p.reduce((sum, v, i) => { const o = p[(i + 1) % p.length]; return sum + v.x * o.z - o.x * v.z; }, 0)) / 2;
      if (area < (half * 2 * U) ** 2 * 2) continue;
      const first = pos.length / 3, n = p.length, k = steps.length;
      for (let i = 0; i < n; i++) {
        const a = p[i].clone().sub(p[(i + n - 1) % n]).normalize(), b = p[(i + 1) % n].clone().sub(p[i]).normalize();
        // Mitre join, limited so sharp corners do not shoot out.
        let nx = -(a.z + b.z), nz = a.x + b.x;
        const len = Math.hypot(nx, nz);
        if (len < 1e-3) { nx = -a.z; nz = a.x; } else { nx /= len; nz /= len; }
        const w = (half * U) / Math.max(0.6, nx * -a.z + nz * a.x);
        for (const [o, alpha] of steps) { pos.push(p[i].x + nx * w * o, 0, p[i].z + nz * w * o); col.push(1, 1, 1, alpha); }
        for (let j = 0; j < k - 1; j++) {
          const q = first + i * k + j, r = first + ((i + 1) % n) * k + j;
          idx.push(q, r, q + 1, q + 1, r, r + 1);
        }
      }
    }
    const geo = own ? keep(new THREE.BufferGeometry()) : new THREE.BufferGeometry();
    geo.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
    geo.setAttribute("color", new THREE.Float32BufferAttribute(col, 4));
    geo.setIndex(idx);
    const mesh = new THREE.Mesh(geo, mat);
    mesh.position.y = y;
    mesh.renderOrder = order;
    return mesh;
  };
  // Layers lying on the map: a depth offset keeps them from fighting with the map plane when seen from far away.
  const ground = (color: string, opacity: number) => keep(new THREE.MeshBasicMaterial({ color, transparent: true, opacity, depthWrite: false, side: THREE.DoubleSide, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -16 }));

  // The illustration is very bright: darken it so the coloured layers stay readable (same as the 2D view).
  ctx.tintMap("#857f9c");

  // ---------- official buildings, planets and trees (shared with the main 3D map) ----------
  const buildings = buildOfficialBuildings(plan.scene, ctx.toWorld, ctx.unitsPerPx, keep);
  root.add(buildings);

  // ---------- blind zones ----------
  /** The grey "not covered" patterns of the 2D map, repeated every 2.5 m (ShapeGeometry's UVs are world units). */
  const hatch = (kind: "lines" | "dots") => {
    const c = document.createElement("canvas");
    c.width = c.height = 64;
    const g = c.getContext("2d")!;
    g.fillStyle = "rgba(107,107,120,0.4)"; g.fillRect(0, 0, 64, 64);
    g.fillStyle = g.strokeStyle = "rgba(212,212,222,0.45)"; g.lineWidth = 8;
    if (kind === "lines") for (const o of [-64, 0, 64]) { g.beginPath(); g.moveTo(o - 8, 72); g.lineTo(o + 72, -8); g.stroke(); }
    else for (const x of [16, 48]) for (const y of [16, 48]) { g.beginPath(); g.arc(x, y, 6, 0, Math.PI * 2); g.fill(); }
    const t = keep(new THREE.CanvasTexture(c));
    t.colorSpace = THREE.SRGBColorSpace;
    t.wrapS = t.wrapT = THREE.RepeatWrapping;
    t.repeat.setScalar(1 / (2.5 * U));
    t.anisotropy = 8;
    const m = ground("#ffffff", 1);
    m.map = t;
    return m;
  };
  const blind = new THREE.Group();
  root.add(blind);
  const uncovered = plan.zones.filter((z) => z.motiv === "neacoperit").map((z) => z.poly);
  const shadowed = plan.zones.filter((z) => z.motiv !== "neacoperit").map((z) => z.poly);
  if (uncovered.length) blind.add(flat(uncovered, 0.4, hatch("lines"), 2));
  if (shadowed.length) blind.add(flat(shadowed, 0.5, hatch("dots"), 2));
  const lostMat = ground("#ef4444", 0.62);
  let lostMesh: THREE.Mesh | null = null, lostRef: MultiPoly | null = null;

  // ---------- crowd heatmap: one textured plane under the other ground layers ----------
  const heatMat = ground("#ffffff", 1);
  let heatMesh: THREE.Mesh | null = null, heatRef: HeatRaster | HeatMotion | null = null, unwatch: (() => void) | null = null;
  const dropHeat = () => {
    unwatch?.();
    unwatch = null;
    if (!heatMesh) return;
    root.remove(heatMesh);
    heatMesh.geometry.dispose();
    heatMat.map?.dispose();
    heatMat.map = null;
    heatMesh = null;
  };

  // ---------- coverage grid: a textured plane, like the heatmap ----------
  const gridMat = ground("#ffffff", 1);
  let gridMesh: THREE.Mesh | null = null, gridRef: HTMLCanvasElement | null = null;
  const dropGrid = () => {
    if (!gridMesh) return;
    root.remove(gridMesh);
    gridMesh.geometry.dispose();
    gridMat.map?.dispose();
    gridMat.map = null;
    gridMesh = null;
  };

  // ---------- covered ground, one shape for all the working cameras ----------
  let coveredMeshes: THREE.Mesh[] = [], coveredRef: MultiPoly | null = null;
  const dropCovered = () => {
    for (const m of coveredMeshes) { root.remove(m); m.geometry.dispose(); }
    coveredMeshes = [];
  };

  // ---------- cameras ----------
  const cam = plan.scene.camera;
  const tanH = Math.tan((cam.fov_h_deg / 2) * DEG), tanV = Math.tan((cam.fov_v_deg / 2) * DEG);
  /** The 4 edge rays of the frustum, cut at the ground or at the useful distance. */
  const corners = (c: PlanCamera) => {
    const { f, r, d } = basis(c.yaw, c.tilt);
    return ([[-1, -1], [1, -1], [1, 1], [-1, 1]] as const).map(([a, b]) => {
      const dx = f[0] + a * tanH * r[0] + b * tanV * d[0], dy = f[1] + a * tanH * r[1] + b * tanV * d[1], dz = f[2] + b * tanV * d[2];
      const t = Math.min(dz < -1e-6 ? c.h / -dz : Infinity, cam.distanta_max_m / Math.max(1e-6, Math.hypot(dx, dy)));
      return W(c.x + dx * t, c.y + dy * t, Math.max(0, c.h + dz * t));
    });
  };
  const dot = keep(dotTexture());
  const sprite = (color: string) => keep(new THREE.SpriteMaterial({ map: dot, color, sizeAttenuation: false, depthTest: false, transparent: true }));
  const sOn = sprite("#8fdbe8"), sDown = sprite("#ef4444"), sSel = sprite("#ffffff");
  const head = keep(new THREE.BoxGeometry(0.7 * U, 0.6 * U, 1.5 * U));
  const hOn = keep(new THREE.MeshStandardMaterial({ color: "#e5f9ff", emissive: "#0891b2", emissiveIntensity: 0.6 }));
  const hDown = keep(new THREE.MeshStandardMaterial({ color: "#7f1d1d", emissive: "#ef4444", emissiveIntensity: 0.4 }));
  const lOn = keep(new THREE.LineBasicMaterial({ color: "#8fdbe8", transparent: true, opacity: 0.4 }));
  const lSel = keep(new THREE.LineBasicMaterial({ color: "#ffffff" }));
  const fOn = ground("#4fb3c6", 0.3), fSel = ground("#ffffff", 0.22);
  const gOn = ground("#4fb3c6", 0.6), gSel = ground("#ffffff", 0.9);
  gOn.vertexColors = gSel.vertexColors = true; // the ribbon's fade is in its vertex alpha
  const faceMat = keep(new THREE.MeshBasicMaterial({ color: "#ffffff", transparent: true, opacity: 0.06, depthWrite: false, side: THREE.DoubleSide }));

  const masts: number[] = [];
  const items = plan.cameras.map((c) => {
    const apex = W(c.x, c.y, c.h);
    const base = W(c.x, c.y, 0);
    masts.push(base.x, base.y, base.z, apex.x, apex.y, apex.z);
    const cs = corners(c);
    // Two cameras can share a mount: push each one a little along its own direction so they do not overlap.
    const yr = c.yaw * DEG;
    const out = W(c.x + Math.sin(yr) * 0.9, c.y + Math.cos(yr) * 0.9, c.h);
    const body = new THREE.Mesh(head, hOn);
    body.position.copy(out);
    const { f } = basis(c.yaw, c.tilt);
    body.lookAt(out.clone().add(new THREE.Vector3(f[0], f[2], -f[1])));
    const pin = new THREE.Sprite(sOn);
    pin.position.copy(W(c.x + Math.sin(yr) * 2.2, c.y + Math.cos(yr) * 2.2, c.h + 1.2));
    pin.scale.set(0.016, 0.016, 1);
    pin.renderOrder = 20;
    pin.userData.id = c.id;
    const lines = new THREE.LineSegments(keep(new THREE.BufferGeometry().setFromPoints([apex, cs[0], apex, cs[1], apex, cs[2], apex, cs[3], cs[0], cs[1], cs[1], cs[2], cs[2], cs[3], cs[3], cs[0]])), lOn);
    const fov = c.vizibil.length ? flat(c.vizibil, 0.9, fSel, 3) : null;
    const edge = c.vizibil.length ? glow(c.vizibil, 1, 4, gSel, 3) : null;
    root.add(body, pin, lines);
    if (fov) root.add(fov);
    if (edge) root.add(edge);
    return { c, apex, cs, body, pin, lines, fov, edge };
  });
  const mastGeo = keep(new THREE.BufferGeometry());
  mastGeo.setAttribute("position", new THREE.Float32BufferAttribute(masts, 3));
  root.add(new THREE.LineSegments(mastGeo, keep(new THREE.LineBasicMaterial({ color: "#f5f3ff" }))));

  // ---------- selection: solid frustum + name tag ----------
  const tagEl = document.createElement("div"), hoverEl = document.createElement("div");
  for (const el of [tagEl, hoverEl]) Object.assign(el.style, { padding: "3px 9px", borderRadius: "9999px", background: "#ffffff", color: "#0b0b12", font: "700 12px/1.25 var(--font-space-grotesk), system-ui, sans-serif", whiteSpace: "nowrap", boxShadow: "0 2px 8px rgba(0,0,0,.5)", pointerEvents: "none" });
  const tag = new CSS2DObject(tagEl);
  tag.center.set(0.5, 1.6);
  tag.visible = false;
  Object.assign(hoverEl.style, { background: "rgba(11,11,18,.88)", color: "#ffffff" });
  const hoverTag = new CSS2DObject(hoverEl);
  hoverTag.center.set(0.5, 1.6);
  hoverTag.visible = false;
  root.add(hoverTag);
  root.add(tag);
  let faces: THREE.Mesh | null = null, selected: string | null = null;

  const focus = (x: number, y: number, radius = 45, theta?: number) =>
    ctx.flyTo({ target: W(x, y), dist: Math.max(170, radius * U * 2.6), phi: 0.8, ...(theta === undefined ? {} : { theta }) });

  // ---------- picking ----------
  const ray = new THREE.Raycaster(), ndc = new THREE.Vector2();
  let down: { x: number; y: number } | null = null;
  const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; };
  const hitCam = (x: number, y: number) => {
    const r = ctx.dom.getBoundingClientRect();
    ndc.set(((x - r.left) / r.width) * 2 - 1, -((y - r.top) / r.height) * 2 + 1);
    ray.setFromCamera(ndc, ctx.camera);
    const hit = ray.intersectObjects(items.filter((i) => i.pin.visible).map((i) => i.pin), false)[0];
    return (hit?.object.userData.id as string | undefined) ?? null;
  };
  const onUp = (e: PointerEvent) => {
    if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
    onPick(hitCam(e.clientX, e.clientY));
  };
  // Hover (mouse only), at most once per frame and not while orbiting. The cursor goes on the parent: Map3D resets the canvas's own.
  let frame = 0, over: string | null = null;
  const hoverTo = (id: string | null) => {
    if (id === over) return;
    over = id;
    if (ctx.dom.parentElement) ctx.dom.parentElement.style.cursor = id ? "pointer" : "";
    onHover(id);
  };
  const onMove = (e: PointerEvent) => {
    cancelAnimationFrame(frame);
    if (e.pointerType !== "mouse" || e.buttons) return hoverTo(null);
    frame = requestAnimationFrame(() => hoverTo(hitCam(e.clientX, e.clientY)));
  };
  const onLeave = () => { cancelAnimationFrame(frame); hoverTo(null); };
  ctx.dom.addEventListener("pointermove", onMove);
  ctx.dom.addEventListener("pointerleave", onLeave);
  ctx.dom.addEventListener("pointerdown", onDown);
  ctx.dom.addEventListener("pointerup", onUp);

  return {
    focus,
    update(s) {
      ctx.tintMap(s.show.cams ? "#857f9c" : null); // the dark ground is for reading camera fields
      buildings.visible = s.show.buildings;
      blind.visible = s.show.blind;
      for (const it of items) {
        const off = s.down.has(it.c.id), sel = s.selected === it.c.id, lit = sel || s.hover === it.c.id;
        it.pin.material = sel ? sSel : off ? sDown : sOn;
        it.pin.scale.setScalar(sel ? 0.03 : lit ? 0.024 : 0.016);
        it.pin.visible = it.body.visible = s.show.cams || lit || s.key.has(it.c.id);
        it.pin.renderOrder = sel ? 30 : off ? 25 : 20;
        it.body.material = off ? hDown : hOn;
        it.lines.visible = sel || (s.show.frustums && !off);
        it.lines.material = sel ? lSel : lOn;
        if (it.fov) it.fov.visible = !off && lit; // one field at a time; the rest is the merged coverage
        if (it.edge) it.edge.visible = !off && lit;
      }
      if (s.covered !== coveredRef) {
        coveredRef = s.covered;
        dropCovered();
        if (s.covered.length) {
          coveredMeshes = [flat(s.covered, 0.7, fOn, 3, false), glow(s.covered, 0.8, 3, gOn, 3, false)];
          root.add(...coveredMeshes);
        }
      }
      for (const m of coveredMeshes) m.visible = s.show.fov;
      if (s.lost !== lostRef) {
        lostRef = s.lost;
        if (lostMesh) { root.remove(lostMesh); lostMesh.geometry.dispose(); lostMesh = null; }
        if (s.lost.length) { lostMesh = flat(s.lost, 1.1, lostMat, 4, false); root.add(lostMesh); }
      }
      if (s.heat !== heatRef) {
        heatRef = s.heat;
        dropHeat();
        if (s.heat) {
          const h = s.heat, tex = new THREE.CanvasTexture(h instanceof HeatMotion ? h.canvas : rasterCanvas(h));
          tex.colorSpace = THREE.SRGBColorSpace;
          heatMat.map = tex;
          heatMat.needsUpdate = true;
          heatMesh = new THREE.Mesh(new THREE.PlaneGeometry((h.x1 - h.x0) * U, (h.y1 - h.y0) * U), heatMat);
          heatMesh.rotation.x = -Math.PI / 2; // plane +y -> north
          const c = W((h.x0 + h.x1) / 2, (h.y0 + h.y1) / 2);
          heatMesh.position.set(c.x, 0.3, c.z);
          heatMesh.renderOrder = 1;
          root.add(heatMesh);
          if (h instanceof HeatMotion) unwatch = h.watch(() => { tex.needsUpdate = true; });
        }
      }
      if ((s.grid?.canvas ?? null) !== gridRef) {
        gridRef = s.grid?.canvas ?? null;
        dropGrid();
        if (s.grid) {
          const tex = new THREE.CanvasTexture(s.grid.canvas);
          tex.colorSpace = THREE.SRGBColorSpace;
          tex.anisotropy = 8;
          gridMat.map = tex;
          gridMat.opacity = s.grid.opacity;
          gridMat.needsUpdate = true;
          const w = plan.grid.coloane * plan.grid.celula_m, h = plan.grid.randuri * plan.grid.celula_m;
          gridMesh = new THREE.Mesh(new THREE.PlaneGeometry(w * U, h * U), gridMat);
          gridMesh.rotation.x = -Math.PI / 2; // plane +y -> north
          const c = W(w / 2, h / 2);
          gridMesh.position.set(c.x, 0.35, c.z);
          gridMesh.renderOrder = 1;
          root.add(gridMesh);
        }
      }
      // Name tag of the hovered camera; the selected one has its own.
      const lit = s.hover && s.hover !== s.selected ? items.find((i) => i.c.id === s.hover) : undefined;
      hoverTag.visible = !!lit;
      if (lit) { hoverEl.textContent = `${lit.c.id} · ${lit.c.loc}`; hoverTag.position.copy(lit.apex); }
      if (s.selected !== selected) {
        selected = s.selected;
        if (faces) { root.remove(faces); faces.geometry.dispose(); faces = null; }
        const it = items.find((i) => i.c.id === selected);
        tag.visible = !!it;
        if (it) {
          const [a, b, c, d] = it.cs, p = it.apex;
          faces = new THREE.Mesh(new THREE.BufferGeometry().setFromPoints([p, a, b, p, b, c, p, c, d, p, d, a]), faceMat);
          faces.renderOrder = 6;
          root.add(faces);
          tagEl.textContent = `${it.c.id} · ${it.c.loc}`;
          tag.position.copy(it.apex);
          const y = it.c.yaw * DEG;
          focus(it.c.x + Math.sin(y) * 16, it.c.y + Math.cos(y) * 16, 45, -y); // look the same way the camera looks
        }
      }
    },
    dispose() {
      ctx.dom.removeEventListener("pointerdown", onDown);
      ctx.dom.removeEventListener("pointerup", onUp);
      ctx.dom.removeEventListener("pointermove", onMove);
      ctx.dom.removeEventListener("pointerleave", onLeave);
      onLeave();
      ctx.scene.remove(root);
      ctx.tintMap(null);
      tagEl.remove();
      hoverEl.remove();
      dropGrid();
      lostMesh?.geometry.dispose();
      faces?.geometry.dispose();
      dropHeat();
      dropCovered();
      bin.forEach((x) => x.dispose());
    },
  };
}

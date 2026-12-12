// Assembles the whole festival in the festival frame (metres; see frame.ts): ground, surroundings, trees, every
// official building (hand-made landmark model or the generic one), planets, props and the extra objects.
// Each official structure stays a separate top-level object with its real height, named by its official id.
import * as THREE from "three";
import { mergeGeometries } from "three/examples/jsm/utils/BufferGeometryUtils.js";
import { buildEnvironment } from "./environment.ts";
import { buildGeneric } from "./generic.ts";
import { buildGround } from "./ground.ts";
import { disposeKit, mergeStatic } from "./kit.ts";
import { EXTRAS, LANDMARKS } from "./landmarks/index.ts";
import { createLogos } from "./logos.ts";
import type { Logos } from "./logos.ts";
import { buildProp, buildSphere } from "./props.ts";
import type { BuildCtx, ObjectInfo, SceneData } from "./types.ts";
import { buildTrees } from "./vegetation.ts";

export interface FestivalOpts {
  logos?: Logos;
  /** Build only these ids (buildings, planets, props, extras) plus the ground: fast previews of one model. */
  only?: ReadonlySet<string> | null;
  /** Merge each object's static meshes per material (fewer draw calls). Default true. */
  merge?: boolean;
  /**
   * Also draw the static, opaque parts of all objects together, one mesh per material (far fewer draw calls: for
   * the app, on phones). Every object keeps its place in `objects` and `info` and its moving parts; only the
   * drawing is shared. Default false, so tools can still look at one object at a time.
   */
  batch?: boolean;
}

export interface Festival {
  /** Everything, in the festival frame. Place it with placeFestival(). */
  root: THREE.Group;
  /** Official id (or extra id) -> its object. */
  objects: Map<string, THREE.Object3D>;
  info: ObjectInfo[];
  /** Builders that failed (the generic model was used instead). */
  errors: { id: string; message: string }[];
  /** Call every frame with the time in seconds (moving parts). */
  update(t: number): void;
  dispose(): void;
}

export function buildFestival(data: SceneData, opts: FestivalOpts = {}): Festival {
  const logos = opts.logos ?? createLogos(null, "");
  const ctx: BuildCtx = { data, byId: new Map(data.cladiri.map((b) => [b.id, b])), logos };
  const only = opts.only ?? null;
  const want = (id: string) => !only || only.has(id);
  const root = new THREE.Group();
  root.name = "festival";
  const objects = new Map<string, THREE.Object3D>();
  const info: ObjectInfo[] = [];
  const errors: Festival["errors"] = [];
  const ticks: ((t: number) => void)[] = [];

  const guard = <T>(id: string, make: () => T, fallback: () => T): T => {
    try {
      return make();
    } catch (e) {
      errors.push({ id, message: e instanceof Error ? `${e.message}\n${e.stack ?? ""}` : String(e) });
      console.error(`[map3d] ${id}:`, e);
      return fallback();
    }
  };
  const box = new THREE.Box3();
  const add = (obj: THREE.Object3D, i: Omit<ObjectInfo, "inaltime_m">) => {
    let o = obj;
    o.traverse((c) => { if (typeof c.userData.tick === "function") ticks.push(c.userData.tick as (t: number) => void); });
    if (opts.merge !== false) o = guard(i.id, () => mergeStatic(obj), () => obj as THREE.Group);
    o.name = i.id;
    const top = box.setFromObject(o).max.y; // the root is not placed yet: this is metres above the ground
    const full: ObjectInfo = { ...i, inaltime_m: Number.isFinite(top) ? Math.round(Math.max(0, top) * 100) / 100 : 0 };
    o.userData.info = full;
    objects.set(i.id, o);
    info.push(full);
    root.add(o);
  };

  for (const [name, make] of [["sol", buildGround], ["imprejurimi", buildEnvironment], ["copaci", buildTrees]] as const) {
    if (only && name !== "sol") continue;
    const o = guard<THREE.Object3D>(name, () => make(ctx), () => new THREE.Group());
    o.name = name;
    o.traverse((c) => { if (typeof c.userData.tick === "function") ticks.push(c.userData.tick as (t: number) => void); });
    root.add(o);
  }

  for (const b of data.cladiri) {
    if (!want(b.id)) continue;
    const lm = LANDMARKS.get(b.id);
    const generic = () => buildGeneric(b, ctx);
    let model = lm ? lm.file : "generic";
    const obj = lm
      ? guard(b.id, () => lm.build(b, ctx), () => { model = "generic"; return guard(b.id, generic, () => new THREE.Group()); })
      : guard(b.id, generic, () => new THREE.Group());
    const hand = !!lm && model !== "generic";
    add(obj, {
      id: b.id, nume: b.nume ?? b.id, fel: "cladire", model, pozitie: "oficială",
      sursa: hand ? lm!.sursa : "date oficiale",
      aproximat: hand ? (lm!.aproximat ?? lm!.sursa !== "fotografii") : true,
    });
  }
  for (const s of data.sfere) {
    if (!want(s.id)) continue;
    add(guard(s.id, () => buildSphere(s, ctx), () => new THREE.Group()), { id: s.id, nume: s.tip === "dome" ? "Dom" : "Planetă", fel: "planeta", model: "props", pozitie: "oficială", sursa: "fotografii", aproximat: false });
  }
  for (const p of data.recuzita) {
    if (!want(p.id)) continue;
    add(guard(p.id, () => buildProp(p, ctx), () => new THREE.Group()), { id: p.id, nume: p.nume, fel: "recuzita", model: "props", pozitie: "oficială", sursa: "capturi oficiale", aproximat: true });
  }
  for (const e of EXTRAS) {
    if (!want(e.id)) continue;
    add(guard(e.id, () => e.build(ctx), () => new THREE.Group()), { id: e.id, nume: e.nume, fel: "extra", model: e.file, pozitie: e.pozitie, sursa: e.sursa, aproximat: e.sursa !== "fotografii" });
  }

  // Shadows: everything casts and receives unless marked otherwise.
  root.traverse((o) => {
    const m = o as THREE.Mesh;
    if (!m.isMesh) return;
    const mt = m.material as THREE.Material;
    const seeThrough = !Array.isArray(mt) && mt.transparent && mt.opacity < 0.6;
    m.castShadow = !m.userData.noShadow && !m.userData.noCast && !seeThrough;
    m.receiveShadow = !m.userData.noShadow;
  });

  if (opts.batch) guard("lot", () => batchStatic(root, objects), () => undefined);

  return {
    root, objects, info, errors,
    update(t) { for (const f of ticks) f(t); },
    dispose() {
      root.traverse((o) => {
        const m = o as THREE.Mesh;
        if (m.isMesh || (o as THREE.Line).isLine) m.geometry?.dispose();
        if ((o as THREE.InstancedMesh).isInstancedMesh) (o as THREE.InstancedMesh).dispose();
      });
      logos.dispose();
      disposeKit();
    },
  };
}

/**
 * Draws the static, opaque meshes of all objects together: one mesh per material (and shadow setting), in the
 * festival frame, in a group named "lot". Moving parts, see-through materials, instanced meshes, lines and anything
 * with its own render order stay where they are.
 */
function batchStatic(root: THREE.Group, objects: Map<string, THREE.Object3D>): void {
  root.updateMatrixWorld(true);
  const inv = new THREE.Matrix4().copy(root.matrixWorld).invert();
  const buckets = new Map<string, { m: THREE.Material; cast: boolean; receive: boolean; noShadow: boolean; noCast: boolean; geos: THREE.BufferGeometry[] }>();
  const taken: [THREE.Mesh, string][] = [];
  const walk = (o: THREE.Object3D) => {
    if (!o.visible || o.userData.keep || o.userData.tick) return; // a moving or hand-kept part, with everything under it
    const mesh = o as THREE.Mesh;
    if (mesh.isMesh) {
      const mt = mesh.material;
      const plain = !Array.isArray(mt) && !mt.transparent && mesh.renderOrder === 0 && !(mesh as unknown as THREE.InstancedMesh).isInstancedMesh && !(mesh as unknown as THREE.SkinnedMesh).isSkinnedMesh;
      if (plain) {
        const g = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry.clone();
        g.applyMatrix4(new THREE.Matrix4().multiplyMatrices(inv, mesh.matrixWorld));
        for (const name of Object.keys(g.attributes)) if (!["position", "normal", "uv"].includes(name)) g.deleteAttribute(name);
        if (!g.attributes.normal) g.computeVertexNormals();
        if (!g.attributes.uv) g.setAttribute("uv", new THREE.BufferAttribute(new Float32Array(g.attributes.position.count * 2), 2));
        g.morphAttributes = {};
        const key = `${(mt as THREE.Material).uuid}|${mesh.castShadow ? 1 : 0}${mesh.receiveShadow ? 1 : 0}`;
        const b = buckets.get(key) ?? buckets.set(key, { m: mt as THREE.Material, cast: mesh.castShadow, receive: mesh.receiveShadow, noShadow: !!mesh.userData.noShadow, noCast: !!mesh.userData.noCast, geos: [] }).get(key)!;
        b.geos.push(g);
        taken.push([mesh, key]);
      }
    }
    for (const c of o.children) walk(c);
  };
  for (const o of objects.values()) walk(o);

  const lot = new THREE.Group();
  lot.name = "lot";
  for (const b of buckets.values()) {
    const geo = b.geos.length === 1 ? b.geos[0] : mergeGeometries(b.geos);
    if (!geo) continue; // the pieces stay with their objects
    if (b.geos.length > 1) b.geos.forEach((g) => g.dispose());
    const mesh = new THREE.Mesh(geo, b.m);
    mesh.castShadow = b.cast;
    mesh.receiveShadow = b.receive;
    if (b.noShadow) mesh.userData.noShadow = true;
    if (b.noCast) mesh.userData.noCast = true;
    lot.add(mesh);
    b.geos = [];
  }
  // Only now take the originals out (a bucket that could not be merged keeps its meshes).
  for (const [mesh, key] of taken) {
    if (buckets.get(key)!.geos.length) continue;
    mesh.geometry.dispose();
    for (const c of [...mesh.children]) mesh.parent?.add(c);
    mesh.removeFromParent();
  }
  root.add(lot);
}

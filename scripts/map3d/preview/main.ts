// Preview page of the 3D festival scene (served by scripts/map3d/serve.ts). Two modes:
// - interactive: orbit around the scene in a browser;
// - job: scripts/map3d/shot.ts passes a list of views, the page renders each one and posts the PNG back.
// The world here is the app's map image laid flat, 1 unit = 1 metre: image pixel (px, py) is at (px / s, 0, py / s).
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { DEG, P, buildingFrame, placeFestival } from "../../../apps/web/src/map3d/frame.ts";
import { createLighting } from "../../../apps/web/src/map3d/lighting.ts";
import type { Lighting } from "../../../apps/web/src/map3d/lighting.ts";
import { createLogos } from "../../../apps/web/src/map3d/logos.ts";
import { buildFestival } from "../../../apps/web/src/map3d/scene.ts";
import type { SceneData } from "../../../apps/web/src/map3d/types.ts";

/** One view to render. Positions are official metres [east, north, height]; angles are degrees. */
interface Shot {
  name: string;
  w?: number;
  h?: number;
  hour?: number;
  /** Sky and light: "zi" (plain daylight), "apus" (Nibiru rising from the sea as the sun), "noapte" (stars, Nibiru as the moon). */
  mood?: Mood;
  /** Look at this official id (building, planet, prop or extra)… */
  id?: string;
  /** …or at this point. */
  at?: [number, number, number?];
  /** Compass direction the camera looks towards (0 = north, 90 = east). Default for `id`: straight at its front. */
  az?: number;
  /** Turns the default front view sideways by this many degrees. */
  side?: number;
  /** Camera elevation above the horizon. */
  el?: number;
  /** Distance from the target in metres. */
  dist?: number;
  fov?: number;
  /** Free camera: position and look-at point (used for the real photos' viewpoints). */
  pos?: [number, number, number];
  look?: [number, number, number];
  /** Top-down orthographic view of a rectangle of the map image, in image pixels [x0, y0, x1, y1]. */
  ortho?: [number, number, number, number];
  /** Rendered pixels per image pixel for `ortho`. */
  scale?: number;
}

const hud = document.getElementById("hud")!;
const post = (path: string, body: BodyInit) => fetch(path, { method: "POST", body }).catch(() => undefined);
const log = (msg: string) => { console.log(msg); void post("/__log", msg); };
window.addEventListener("error", (e) => { hud.className = "err"; hud.textContent = e.message; log(`[page error] ${e.message} (${e.filename}:${e.lineno})`); });
window.addEventListener("unhandledrejection", (e) => { hud.className = "err"; hud.textContent = String(e.reason); log(`[page error] ${e.reason?.stack ?? e.reason}`); });

const params = new URLSearchParams(location.search);
type Mood = "zi" | "apus" | "noapte";
const job = (await fetch("/__job").then((r) => r.json()).catch(() => null)) as { shots: Shot[]; only?: string[]; hour?: number; mood?: Mood; merge?: boolean; measure?: boolean; batch?: boolean } | null;
const onlyParam = job?.only ?? params.get("only")?.split(",").filter(Boolean) ?? null;

const data = (await fetch("/map/festival-scene.json").then((r) => r.json())) as SceneData;
const logoIndex = await fetch("/map/logos/index.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);

const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.outputColorSpace = THREE.SRGBColorSpace;
document.body.appendChild(renderer.domElement);

const scene = new THREE.Scene();
const t0 = performance.now();
const festival = buildFestival(data, {
  logos: createLogos(logoIndex, "/map/logos/"),
  only: onlyParam?.length ? new Set(onlyParam) : null,
  merge: (job?.merge ?? params.get("merge") !== "0"),
  batch: job?.batch ?? params.get("batch") === "1",
});
const U = placeFestival(festival.root, data.harta, 1 / data.harta.px_pe_m);
scene.add(festival.root);
// The lighting module may or may not have moods and a sky of its own yet: use them when they exist.
const lighting = createLighting(scene, festival.root, U) as Lighting & { setMood?: (m: Mood) => void; update?: (c: THREE.Camera, t: number) => void };
scene.background = lighting.sky;
const setHour = (h: number) => { lighting.setHour(h); scene.background = lighting.sky; };
const setMood = (m: Mood) => { if (lighting.setMood) lighting.setMood(m); else lighting.setHour(m === "zi" ? 13 : m === "apus" ? 20.3 : 23); scene.background = lighting.sky; };
const startMood = (job?.mood ?? params.get("mood")) as Mood | null;
if (startMood) setMood(startMood);
else setHour(job?.hour ?? Number(params.get("hour") ?? 13));
for (const e of festival.errors) log(`[model error] ${e.id}: ${e.message}`);
log(`[scene] ${festival.info.length} objects, ${festival.errors.length} errors, built in ${Math.round(performance.now() - t0)} ms`);

/** Official metres + height -> world. */
const W = (e: number, n: number, h = 0) => festival.root.localToWorld(P(e, n, h));

function targetOf(s: Shot): { at: THREE.Vector3; az: number | null; size: number } {
  if (s.id) {
    const b = data.cladiri.find((c) => c.id === s.id);
    if (b) {
      const f = buildingFrame(b);
      // camera looks against the front's outward normal
      const az = (Math.atan2(-f.front.nx, -f.front.ny) / DEG + 360) % 360;
      return { at: W(f.box.cx, f.box.cy, f.height * 0.45), az, size: Math.max(f.box.lenLong, f.box.lenShort, f.height) };
    }
    const obj = festival.objects.get(s.id);
    if (obj) {
      const box = new THREE.Box3().setFromObject(obj);
      const size = box.getSize(new THREE.Vector3());
      return { at: box.getCenter(new THREE.Vector3()), az: null, size: Math.max(size.x, size.y, size.z) };
    }
    log(`[shot] unknown id ${s.id}`);
  }
  const [e, n, h] = s.at ?? [0, 0, 0];
  return { at: W(e, n, h ?? 0), az: null, size: 30 };
}

function cameraFor(s: Shot, w: number, h: number): THREE.Camera {
  if (s.ortho) {
    const [x0, y0, x1, y1] = s.ortho, k = 1 / data.harta.px_pe_m;
    const cam = new THREE.OrthographicCamera(((x0 - x1) / 2) * k, ((x1 - x0) / 2) * k, ((y1 - y0) / 2) * k, ((y0 - y1) / 2) * k, 1, 3000);
    cam.position.set(((x0 + x1) / 2) * k, 1000, ((y0 + y1) / 2) * k);
    cam.up.set(0, 0, -1); // image "up"
    cam.lookAt(((x0 + x1) / 2) * k, 0, ((y0 + y1) / 2) * k);
    return cam;
  }
  const cam = new THREE.PerspectiveCamera(s.fov ?? 45, w / h, 0.3, 6000);
  if (s.pos && s.look) {
    cam.position.copy(W(...s.pos));
    cam.lookAt(W(...s.look));
    return cam;
  }
  const t = targetOf(s);
  const az = ((s.az ?? t.az ?? 0) + (s.side ?? 0)) * DEG, el = (s.el ?? 18) * DEG;
  const dist = s.dist ?? t.size * 1.9 + 12;
  // direction the camera looks towards, in the festival frame: east = sin(az), north = cos(az)
  const dir = new THREE.Vector3(Math.sin(az) * Math.cos(el), -Math.sin(el), -Math.cos(az) * Math.cos(el)).transformDirection(festival.root.matrixWorld);
  cam.position.copy(t.at).addScaledVector(dir, -dist * U);
  cam.lookAt(t.at);
  return cam;
}

/**
 * Where each object really stands, measured on its vertices in official metres: the box of the whole model, the box
 * of its base (the part under 0.6 m, which is what touches the ground) and its triangle count. The final check
 * compares the base with the official footprint.
 */
function measureAll() {
  const inv = festival.root.matrixWorld.clone().invert();
  const m = new THREE.Matrix4(), im = new THREE.Matrix4(), v = new THREE.Vector3();
  const out: Record<string, { tot: number[]; baza: number[] | null; h: number; tri: number }> = {};
  for (const [id, obj] of festival.objects) {
    obj.updateWorldMatrix(true, true);
    const all = [Infinity, Infinity, -Infinity, -Infinity], base = [Infinity, Infinity, -Infinity, -Infinity];
    let h = 0, tri = 0;
    obj.traverse((c) => {
      const mesh = c as THREE.InstancedMesh;
      const pos = mesh.isMesh ? (mesh.geometry?.getAttribute("position") as THREE.BufferAttribute | undefined) : undefined;
      if (!pos) return;
      const copies = mesh.isInstancedMesh ? mesh.count : 1;
      tri += ((mesh.geometry.index ? mesh.geometry.index.count : pos.count) / 3) * copies;
      for (let k = 0; k < copies; k++) {
        m.multiplyMatrices(inv, mesh.matrixWorld);
        if (mesh.isInstancedMesh) { mesh.getMatrixAt(k, im); m.multiply(im); }
        for (let i = 0; i < pos.count; i++) {
          v.fromBufferAttribute(pos, i).applyMatrix4(m); // festival frame: x = east, y = up, z = south
          const e = v.x, n = -v.z;
          all[0] = Math.min(all[0], e); all[1] = Math.min(all[1], n); all[2] = Math.max(all[2], e); all[3] = Math.max(all[3], n);
          if (v.y < 0.6) { base[0] = Math.min(base[0], e); base[1] = Math.min(base[1], n); base[2] = Math.max(base[2], e); base[3] = Math.max(base[3], n); }
          h = Math.max(h, v.y);
        }
      }
    });
    const r = (a: number[]) => a.map((x) => Math.round(x * 100) / 100);
    if (Number.isFinite(all[0])) out[id] = { tot: r(all), baza: Number.isFinite(base[0]) ? r(base) : null, h: Math.round(h * 100) / 100, tri: Math.round(tri) };
  }
  return out;
}

const loaded = () => new Promise<void>((resolve) => {
  const m = THREE.DefaultLoadingManager;
  let pending = false;
  m.onStart = () => { pending = true; };
  m.onLoad = () => resolve();
  m.onError = (url) => log(`[load error] ${url}`);
  setTimeout(() => { if (!pending) resolve(); }, 400); // nothing to load
  setTimeout(resolve, 15000);
});

if (job?.shots?.length) {
  await loaded();
  await new Promise((r) => setTimeout(r, 150));
  for (const s of job.shots) {
    const scale = s.scale ?? 1;
    const w = Math.round(s.ortho ? (s.ortho[2] - s.ortho[0]) * scale : s.w ?? 1600);
    const h = Math.round(s.ortho ? (s.ortho[3] - s.ortho[1]) * scale : s.h ?? 900);
    renderer.setPixelRatio(1);
    renderer.setSize(w, h, false);
    if (s.mood) setMood(s.mood);
    else if (s.hour != null) setHour(s.hour);
    festival.update(0);
    const cam = cameraFor(s, w, h);
    cam.updateMatrixWorld(true);
    lighting.update?.(cam, 0);
    renderer.render(scene, cam);
    const blob = await new Promise<Blob | null>((r) => renderer.domElement.toBlob(r, "image/png"));
    if (blob) await post(`/__shot?name=${encodeURIComponent(s.name.endsWith(".png") ? s.name : s.name + ".png")}`, blob);
    else log(`[shot] ${s.name}: could not read the canvas`);
  }
  await post("/__done", JSON.stringify({ info: festival.info, errors: festival.errors, renderer: renderer.info.render, masuri: job.measure ? measureAll() : undefined }));
  hud.textContent = "gata";
} else {
  // interactive
  const cam = new THREE.PerspectiveCamera(45, innerWidth / innerHeight, 0.5, 8000);
  const controls = new OrbitControls(cam, renderer.domElement);
  const start = targetOf({ name: "", id: onlyParam?.[0], at: [-20, -20, 0] });
  controls.target.copy(start.at);
  cam.position.copy(start.at).add(new THREE.Vector3(0, (onlyParam ? start.size * 1.2 : 420) * U, (onlyParam ? start.size * 1.8 : 520) * U));
  controls.maxPolarAngle = 1.5;
  const fit = () => { renderer.setPixelRatio(Math.min(devicePixelRatio, 2)); renderer.setSize(innerWidth, innerHeight); cam.aspect = innerWidth / innerHeight; cam.updateProjectionMatrix(); };
  fit();
  addEventListener("resize", fit);
  hud.textContent = `${festival.info.length} obiecte` + (festival.errors.length ? ` · ${festival.errors.length} erori: ${festival.errors.map((e) => e.id).join(", ")}` : "") + " · ?mood=apus sau ?mood=noapte pentru cer · ?only=nib-350 pentru un singur model";
  if (festival.errors.length) hud.className = "err";
  renderer.setAnimationLoop((now) => { festival.update(now / 1000); controls.update(); lighting.update?.(cam, now / 1000); renderer.render(scene, cam); });
}

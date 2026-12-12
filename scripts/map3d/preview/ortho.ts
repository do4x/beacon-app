// Top-down orthographic rendering of the 3D festival scene, shared by the 2D map page (render2d.ts) and the
// alignment check (align2d.ts). The world is the app's map image laid flat, 1 unit = 1 metre: image pixel (px, py)
// sits at (px / s, 0, py / s) with s = pixels per metre, so a rectangle of image pixels is a rectangle of the world.
import * as THREE from "three";
import { placeFestival } from "../../../apps/web/src/map3d/frame.ts";
import { createLighting } from "../../../apps/web/src/map3d/lighting.ts";
import type { Lighting } from "../../../apps/web/src/map3d/lighting.ts";
import { createLogos } from "../../../apps/web/src/map3d/logos.ts";
import { buildFestival } from "../../../apps/web/src/map3d/scene.ts";
import type { Festival } from "../../../apps/web/src/map3d/scene.ts";
import type { SceneData } from "../../../apps/web/src/map3d/types.ts";

/** Rectangle of the map image in image pixels: [x0, y0, x1, y1]. */
export type RectPx = [number, number, number, number];

export interface TopDown {
  data: SceneData;
  festival: Festival;
  scene: THREE.Scene;
  renderer: THREE.WebGLRenderer;
  /** Largest side of a WebGL render in pixels on this machine. */
  maxSide: number;
  /**
   * Renders a rectangle of the map image seen from straight above, `ss` rendered pixels per image pixel, and returns
   * the WebGL canvas (read it before the next call). `scene` defaults to the festival.
   */
  renderRect(rect: RectPx, ss: number, scene?: THREE.Scene): HTMLCanvasElement;
  /** A scene that holds only `object`, placed exactly like the festival (for alignment markers). */
  markerScene(object: THREE.Object3D): THREE.Scene;
}

export const post = (path: string, body: BodyInit) => fetch(path, { method: "POST", body }).catch(() => undefined);
export const log = (msg: string) => { console.log(msg); void post("/__log", msg); };

/** Resolves when the textures requested so far have loaded (or nothing was requested). */
const texturesLoaded = () => new Promise<void>((resolve) => {
  const m = THREE.DefaultLoadingManager;
  let pending = false;
  m.onStart = () => { pending = true; };
  m.onLoad = () => resolve();
  m.onError = (url) => log(`[load error] ${url}`);
  setTimeout(() => { if (!pending) resolve(); }, 500);
  setTimeout(resolve, 20000);
});

export interface TopDownOpts {
  /** Hour of day for the light (13 = early afternoon daylight). */
  hour: number;
  /** 0..1: how dark the sun's shadows are (1 = as the 3D view draws them). */
  shadow?: number;
  /** Build only these ids plus the ground. */
  only?: string[] | null;
}

export async function createTopDown(o: TopDownOpts): Promise<TopDown> {
  const data = (await fetch("/map/festival-scene.json").then((r) => r.json())) as SceneData;
  const logoIndex = await fetch("/map/logos/index.json").then((r) => (r.ok ? r.json() : null)).catch(() => null);
  const s = data.harta.px_pe_m;

  const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true });
  renderer.setPixelRatio(1);
  renderer.shadowMap.enabled = true;
  renderer.shadowMap.type = THREE.PCFShadowMap;
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  const gl = renderer.getContext();
  const maxSide = Math.min(gl.getParameter(gl.MAX_RENDERBUFFER_SIZE) as number, renderer.capabilities.maxTextureSize);

  const scene = new THREE.Scene();
  const festival = buildFestival(data, { logos: createLogos(logoIndex, "/map/logos/"), only: o.only?.length ? new Set(o.only) : null });
  const U = placeFestival(festival.root, data.harta, 1 / s);
  scene.add(festival.root);
  // Plain daylight, whatever the 3D view's default sky is (the lighting module may or may not have moods yet).
  const lighting = createLighting(scene, festival.root, U) as Lighting & { setMood?: (m: "zi" | "apus" | "noapte") => void; update?: (c: THREE.Camera, t: number) => void };
  if (lighting.setMood) {
    lighting.setMood("zi");
    if (o.hour !== 13) lighting.setHour(o.hour);
  } else lighting.setHour(o.hour);
  scene.background = lighting.sky.clone();
  for (const e of festival.errors) log(`[model error] ${e.id}: ${e.message.split("\n")[0]}`);

  // A map shows the ground only: whatever the lighting adds for the sky (dome, stars, a planet) stays out of it.
  for (const c of scene.children) {
    if (c === festival.root) continue;
    c.traverse((x) => { if ((x as THREE.Mesh).isMesh || (x as THREE.Points).isPoints || (x as THREE.Sprite).isSprite) x.visible = false; });
  }
  scene.fog = null;

  // The sun: its shadow box is refitted to every rendered rectangle, so shadows are sharp everywhere on the map
  // (the 3D view keeps one box over the festival proper, which would leave the parking lots and the camping bare).
  let sun: THREE.DirectionalLight | null = null;
  scene.traverse((x) => { const l = x as THREE.DirectionalLight; if (l.isDirectionalLight && l.castShadow && (!sun || l.intensity > sun.intensity)) sun = l; });
  const theSun = sun as THREE.DirectionalLight | null;
  let sunDir: THREE.Vector3 | null = null;
  if (theSun) {
    scene.updateMatrixWorld(true);
    sunDir = theSun.getWorldPosition(new THREE.Vector3()).sub(theSun.target.getWorldPosition(new THREE.Vector3())).normalize();
    theSun.shadow.map?.dispose();
    theSun.shadow.map = null;
    theSun.shadow.mapSize.setScalar(Math.min(4096, renderer.capabilities.maxTextureSize));
    theSun.shadow.radius = 2.5;
    if (o.shadow != null) theSun.shadow.intensity = o.shadow;
  } else log("[ortho] no shadow-casting sun found: rendering without refitted shadows");

  const fitShadow = (x0: number, z0: number, x1: number, z1: number) => {
    if (!theSun || !sunDir) return;
    const margin = 70, top = 90; // metres: casters this far outside the rectangle / this tall still shade it
    const target = new THREE.Vector3((x0 + x1) / 2, 0, (z0 + z1) / 2);
    theSun.target.position.copy(target);
    theSun.position.copy(target).addScaledVector(sunDir, 900);
    theSun.updateMatrixWorld(true);
    theSun.target.updateMatrixWorld(true);
    const cam = theSun.shadow.camera;
    cam.position.copy(theSun.position);
    cam.lookAt(target);
    cam.updateMatrixWorld(true);
    const inv = cam.matrixWorld.clone().invert();
    const lo = new THREE.Vector3(1e9, 1e9, 1e9), hi = new THREE.Vector3(-1e9, -1e9, -1e9), p = new THREE.Vector3();
    for (const x of [x0 - margin, x1 + margin]) for (const y of [-3, top]) for (const z of [z0 - margin, z1 + margin]) {
      p.set(x, y, z).applyMatrix4(inv);
      lo.min(p);
      hi.max(p);
    }
    cam.left = lo.x; cam.right = hi.x; cam.bottom = lo.y; cam.top = hi.y;
    cam.near = Math.max(1, -hi.z - 5); cam.far = -lo.z + 5;
    cam.updateProjectionMatrix();
  };

  await texturesLoaded();
  await new Promise((r) => setTimeout(r, 150));
  festival.update(0);

  const k = 1 / s; // metres per image pixel
  const camera = new THREE.OrthographicCamera(-1, 1, 1, -1, 0.5, 800);
  camera.up.set(0, 0, -1); // the image's "up"

  const renderRect: TopDown["renderRect"] = (rect, ss, sc = scene) => {
    const [x0, y0, x1, y1] = rect;
    const w = Math.round((x1 - x0) * ss), h = Math.round((y1 - y0) * ss);
    if (w > maxSide || h > maxSide) throw new Error(`rectangle ${w}x${h} is larger than this machine's WebGL limit (${maxSide})`);
    renderer.setSize(w, h, false);
    const cx = ((x0 + x1) / 2) * k, cz = ((y0 + y1) / 2) * k;
    camera.left = ((x0 - x1) / 2) * k; camera.right = ((x1 - x0) / 2) * k;
    camera.top = ((y1 - y0) / 2) * k; camera.bottom = ((y0 - y1) / 2) * k;
    camera.position.set(cx, 400, cz);
    camera.lookAt(cx, 0, cz);
    camera.updateProjectionMatrix();
    camera.updateMatrixWorld(true);
    if (sc === scene) {
      lighting.update?.(camera, 0);
      fitShadow(x0 * k, y0 * k, x1 * k, y1 * k);
    }
    renderer.render(sc, camera);
    return renderer.domElement;
  };

  const markerScene: TopDown["markerScene"] = (object) => {
    const sc = new THREE.Scene();
    sc.background = new THREE.Color("#000000");
    const root = new THREE.Group();
    placeFestival(root, data.harta, 1 / s);
    root.add(object);
    sc.add(root);
    return sc;
  };

  return { data, festival, scene, renderer, maxSide, renderRect, markerScene };
}

/**
 * Draws a canvas rendered at `ss` times the target size into `ctx` at (dx, dy, w, h). For ss = 2 or 4 it halves the
 * image step by step, which averages each 2 x 2 block exactly (a true box filter, whatever the browser's own
 * down-scaling does); other factors use the browser's high-quality scaling.
 */
export function drawDownsampled(ctx: CanvasRenderingContext2D, src: HTMLCanvasElement, ss: number, dx: number, dy: number, w: number, h: number) {
  ctx.imageSmoothingEnabled = true;
  if (ss !== 2 && ss !== 4) {
    ctx.imageSmoothingQuality = "high";
    ctx.drawImage(src, 0, 0, src.width, src.height, dx, dy, w, h);
    return;
  }
  let cur: HTMLCanvasElement = src;
  for (let f = ss; f > 2; f /= 2) {
    const half = document.createElement("canvas");
    half.width = cur.width / 2;
    half.height = cur.height / 2;
    const g = half.getContext("2d")!;
    g.imageSmoothingEnabled = true;
    g.imageSmoothingQuality = "low"; // plain bilinear: at exactly half size it is the mean of the 2 x 2 block
    g.drawImage(cur, 0, 0, cur.width, cur.height, 0, 0, half.width, half.height);
    cur = half;
  }
  ctx.imageSmoothingQuality = "low";
  ctx.drawImage(cur, 0, 0, cur.width, cur.height, dx, dy, w, h);
}

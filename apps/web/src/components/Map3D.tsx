// 3D view of the festival: the real-scale scene from ../map3d (official footprints and positions, models after the
// real photos), laid over the same pixel coordinates as the 2D map, with POIs floating as pins.
// The sky follows the hour: Nibiru rising from the sea as the sun, or a starry night with Nibiru as the moon.
import { useEffect, useRef, useState } from "react";
import * as THREE from "three";
import { OrbitControls } from "three/examples/jsm/controls/OrbitControls.js";
import { CSS2DObject, CSS2DRenderer } from "three/examples/jsm/renderers/CSS2DRenderer.js";
import type { MapCard, Poi, PoiCategory } from "../../../../packages/shared/types.ts";
import { FILTERS, MAP_IMAGE, filterFor } from "../lib/map.ts";
import { api } from "../lib/api.ts";
import { useLang } from "../lib/i18n.ts";
import { buildingFrame, fromPx, placeFestival, pointInRing } from "../map3d/frame.ts";
import { createLighting } from "../map3d/lighting.ts";
import type { Lighting } from "../map3d/lighting.ts";
import { createLogos } from "../map3d/logos.ts";
import type { LogoIndex } from "../map3d/logos.ts";
import { buildFestival } from "../map3d/scene.ts";
import type { Festival } from "../map3d/scene.ts";
import type { SceneData } from "../map3d/types.ts";

type Pt = { x: number; y: number };
const W = MAP_IMAGE.width;
const H = MAP_IMAGE.height;
/** World units per image pixel (kept from the first 3D view, so camera distances and overlays stay valid). */
const K = 1 / 1.4802;
const toWorld = (x: number, y: number, h = 0) => new THREE.Vector3((x - W / 2) * K, h, (y - H / 2) * K);

let poisPromise: Promise<Poi[]> | null = null;
const loadPois = () => (poisPromise ??= api<Poi[]>("/api/pois").catch(() => []));


function pinTexture(color: string, label: string, highlight: boolean) {
  const c = document.createElement("canvas");
  c.width = 128;
  c.height = 160;
  const g = c.getContext("2d")!;
  g.shadowColor = "rgba(0,0,0,.35)";
  g.shadowBlur = 8;
  g.fillStyle = color;
  g.beginPath();
  g.arc(64, 60, 50, Math.PI * 0.8, Math.PI * 2.2);
  g.lineTo(64, 152);
  g.closePath();
  g.fill();
  g.shadowBlur = 0;
  g.lineWidth = highlight ? 10 : 5;
  g.strokeStyle = "#ffffff";
  g.stroke();
  g.fillStyle = "#ffffff";
  g.font = `700 ${label.length > 1 && !/\p{Extended_Pictographic}/u.test(label) ? 40 : 54}px sans-serif`;
  g.textAlign = "center";
  g.textBaseline = "middle";
  g.fillText(label, 64, 62);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

/** HTML name tag floating above a pin (CSS2DRenderer: crisp text, no textures). */
function nameTag(text: string, kind: "target" | "suggestion" | "category", color: string) {
  const div = document.createElement("div");
  div.textContent = text;
  Object.assign(div.style, {
    padding: kind === "target" ? "4px 10px" : "2px 8px",
    borderRadius: "9999px",
    background: kind === "target" ? "#ec1c8c" : "rgba(20,5,31,0.86)",
    border: `1.5px solid ${kind === "target" ? "#ffffff" : color}`,
    color: "#ffffff",
    font: `${kind === "target" ? 700 : 600} ${kind === "target" ? 13 : 11}px/1.25 var(--font-space-grotesk), system-ui, sans-serif`,
    whiteSpace: "nowrap",
    maxWidth: "190px",
    overflow: "hidden",
    textOverflow: "ellipsis",
    boxShadow: "0 2px 8px rgba(0,0,0,.45)",
    pointerEvents: "none",
  });
  const obj = new CSS2DObject(div);
  obj.center.set(0.5, 1); // anchor: bottom-centre of the tag
  return obj;
}

// ---------- the festival scene (shared by every Map3D on the page) ----------

type Mood = "zi" | "apus" | "noapte";
/** The app's sky: a starry night with Nibiru as the moon, otherwise Nibiru rising from the sea as the sun. */
const moodAt = (hour: number): Mood => { const h = ((hour % 24) + 24) % 24; return h >= 21.25 || h < 5.5 ? "noapte" : "apus"; };
/** The sky the user picked with the sunset / night switch, shared by every 3D map; null = follow the hour. */
type SkyPick = "apus" | "noapte" | null;
const SKY_KEY = "nibiru.sky3d";
const readSky = (): SkyPick => {
  try { const v = localStorage.getItem(SKY_KEY); return v === "apus" || v === "noapte" ? v : null; } catch { return null; }
};

/** lighting.ts is growing a mood API; until every build has it, fall back to the hour. */
type Light = Lighting & { setMood?: (m: Mood) => void; update?: (camera: THREE.Camera, t: number) => void; nibiru?: THREE.Vector3 };
/** Opening shot: hold on the sky, then glide to the map view (milliseconds). */
const INTRO_HOLD_MS = 1500;
const INTRO_MOVE_MS = 3200;
/** Top-level parts of the festival that are ground, not models. */
const GROUND_PARTS = new Set(["sol", "imprejurimi"]);
const GROUND_ORDER = -10;
const TINT_ORDER = -5;
/** Pins never climb higher than this, even on the Ferris wheel. */
const MAX_PIN_LIFT_M = 28;

let scenePromise: Promise<{ data: SceneData; logos: LogoIndex | null }> | null = null;
const loadSceneData = () => (scenePromise ??= Promise.all([
  fetch("/map/festival-scene.json").then((r) => { if (!r.ok) throw new Error(`festival-scene.json: HTTP ${r.status}`); return r.json() as Promise<SceneData>; }),
  fetch("/map/logos/index.json").then((r) => (r.ok ? (r.json() as Promise<LogoIndex>) : null)).catch(() => null),
]).then(([data, logos]) => ({ data, logos })).catch((e) => { scenePromise = null; throw e; }));

// ---------- camera views + the official flight (1.4 s, ease-in-out cubic) ----------

type View = { target: THREE.Vector3; dist: number; theta: number; phi: number };
const FLIGHT_MS = 1400;
const easeInOutCubic = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
/** Official "pitch" is the elevation above the horizon; three.js Spherical.phi is measured from straight up. */
const phiFromPitch = (pitch: number) => Math.PI / 2 - pitch;

/** Flat ribbon along a polyline (the route band), joints mitred, lying just above the map. */
function ribbon(points: THREE.Vector3[], halfWidth: number, y: number) {
  const pts = points.filter((p, i) => i === 0 || p.distanceTo(points[i - 1]) > 0.01);
  const pos: number[] = [];
  const idx: number[] = [];
  const perp = (a: THREE.Vector3, b: THREE.Vector3) => { const d = b.clone().sub(a).setY(0).normalize(); return new THREE.Vector3(-d.z, 0, d.x); };
  for (let i = 0; i < pts.length; i++) {
    const nPrev = i > 0 ? perp(pts[i - 1], pts[i]) : null;
    const nNext = i < pts.length - 1 ? perp(pts[i], pts[i + 1]) : null;
    let n = (nPrev && nNext ? nPrev.clone().add(nNext) : (nPrev ?? nNext)!).normalize();
    const cos = nPrev && nNext ? Math.max(0.35, n.dot(nNext)) : 1;
    n = n.multiplyScalar(halfWidth / cos);
    pos.push(pts[i].x + n.x, y, pts[i].z + n.z, pts[i].x - n.x, y, pts[i].z - n.z);
    if (i > 0) { const a = 2 * (i - 1); idx.push(a, a + 1, a + 2, a + 1, a + 3, a + 2); }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute("position", new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

type Props = {
  card?: MapCard | null;
  user?: Pt | null;
  className?: string;
  /** Category filters shown (ids from FILTERS). When omitted, the 3D view shows its own filter bar. */
  active?: Set<string>;
  /** Selected place: pulsing ring + big pin; the camera rotates and zooms in on it. */
  selected?: Poi | null;
  /** A pin was tapped (null = tap on empty ground). */
  onSelect?: (p: Poi | null) => void;
  /** Hour of day for the light (0-24). Defaults to the browser's hour. */
  hour?: number;
  /** Screen position of the selected place (wide screens float the place card next to it). */
  onAnchor?: (pt: { x: number; y: number } | null) => void;
  /** Bump to fly to the user's position ("Locația mea"). */
  focusUserKey?: number;
  /** Bump to fly back to the whole map ("Înapoi pe hartă"). */
  homeKey?: number;
  /**
   * Extra 3D content from another feature (e.g. the CCTV planner on /staff/cameras). Called when the scene is ready
   * and again when the function changes; return a cleanup that removes what was added.
   */
  overlay?: (ctx: Overlay3D) => void | (() => void);
  /** false = hide the festival models and keep only the ground (for an overlay that brings its own volumes). */
  procedural?: boolean;
  /** false = skip the opening shot towards Nibiru (work tools open straight on the map view). */
  intro?: boolean;
};

/** What an overlay gets to draw with. Positions are image pixels, like everywhere else in the app. */
export type Overlay3D = {
  scene: THREE.Scene;
  camera: THREE.PerspectiveCamera;
  /** The WebGL canvas (for picking). */
  dom: HTMLElement;
  /** Image pixel (+ height in world units) -> world position. */
  toWorld: (x: number, y: number, h?: number) => THREE.Vector3;
  /** World units per image pixel. */
  unitsPerPx: number;
  flyTo: (to: Partial<{ target: THREE.Vector3; dist: number; theta: number; phi: number }>) => void;
  /** Darken (multiply) the map image so coloured layers read well on it; null = back to normal. */
  tintMap: (color: THREE.ColorRepresentation | null) => void;
};

type Scene3D = {
  scene: THREE.Scene;
  track: <T extends { dispose: () => void }>(x: T) => T;
  makePin: (x: number, y: number, color: string, label: string, highlight?: boolean) => THREE.Sprite;
  pinLabel: (p: { category: PoiCategory; legend_number?: string | null }) => string;
  view: () => View;
  flyTo: (to: Partial<View>) => void;
  home: () => void;
  setLight: (hour: number) => void;
  /** Sky picked by the user (null = by the hour). */
  setSky: (pick: SkyPick) => void;
  pulses: Set<{ obj: THREE.Object3D; amp: number; speed: number }>;
  setSelectedWorld: (p: THREE.Vector3 | null) => void;
  fitDist: (sx: number, sz: number) => number;
  camera: THREE.PerspectiveCamera;
  dom: HTMLElement;
  /** Puts an object at a map point, `h` world units above the ground or above the roof of the building there. */
  place: (obj: THREE.Object3D, x: number, y: number, h: number) => void;
  /** Camera azimuth (null = no known front) and distance for the building at a map point; null = no building. */
  frontView: (x: number, y: number) => { theta: number | null; dist: number } | null;
  /** Show / hide the festival models (the ground stays). */
  showModels: (on: boolean) => void;
  tintMap: (color: THREE.ColorRepresentation | null) => void;
};

export default function Map3D({ card, user, className, active: activeProp, selected, onSelect, hour, onAnchor, focusUserKey, homeKey, overlay, procedural: showProcedural, intro: introProp }: Props) {
  const host = useRef<HTMLDivElement>(null);
  const tipRef = useRef<HTMLDivElement>(null);
  const { lang, t } = useLang();
  const [sky, setSkyState] = useState<SkyPick>(readSky);
  const [ownActive, setOwnActive] = useState<Set<string>>(() => new Set()); // no category highlighted by default
  const active = activeProp ?? ownActive;
  const activeRef = useRef(active);
  activeRef.current = active;
  const onSelectRef = useRef(onSelect);
  onSelectRef.current = onSelect;
  const onAnchorRef = useRef(onAnchor);
  onAnchorRef.current = onAnchor;
  const introRef = useRef(introProp);
  introRef.current = introProp;
  const groupsRef = useRef(new Map<string, THREE.Group>());
  const s3d = useRef<Scene3D | null>(null);
  const [ready, setReady] = useState(0);

  // Show / hide category pins without rebuilding the scene.
  useEffect(() => {
    for (const [id, g] of groupsRef.current) g.visible = active.has(id);
  }, [active, ready]);

  const toggle = (id: string) =>
    setOwnActive((prev) => {
      const next = new Set(prev);
      if (next.has(id)) next.delete(id);
      else next.add(id);
      return next;
    });

  // ---------- the scene (built once) ----------
  useEffect(() => {
    const el = host.current;
    if (!el) return;
    let disposed = false;
    const disposables: { dispose: () => void }[] = [];
    const track = <T extends { dispose: () => void }>(x: T) => (disposables.push(x), x);

    const renderer = new THREE.WebGLRenderer({ antialias: true });
    renderer.setPixelRatio(Math.min(window.devicePixelRatio, 2));
    renderer.setSize(el.clientWidth, el.clientHeight);
    renderer.shadowMap.enabled = true;
    renderer.shadowMap.type = THREE.PCFShadowMap;
    renderer.outputColorSpace = THREE.SRGBColorSpace;
    renderer.domElement.style.display = "block";
    el.appendChild(renderer.domElement);

    // Name tags (HTML) on top of the WebGL canvas
    const labelRenderer = new CSS2DRenderer();
    labelRenderer.setSize(el.clientWidth, el.clientHeight);
    Object.assign(labelRenderer.domElement.style, { position: "absolute", top: "0", left: "0", pointerEvents: "none" });
    el.appendChild(labelRenderer.domElement);
    const tags: { obj: CSS2DObject; group: THREE.Object3D; w: number }[] = [];

    const scene = new THREE.Scene();
    scene.background = new THREE.Color("#1d0a3a");
    scene.fog = new THREE.Fog("#1d0a3a", 2600, 6500);

    const camera = new THREE.PerspectiveCamera(45, el.clientWidth / el.clientHeight, 5, 20000);
    const controls = new OrbitControls(camera, renderer.domElement);
    controls.enableDamping = true;
    controls.maxPolarAngle = 1.45; // low enough to look at the facades
    controls.minDistance = 30; // about 12 m: close enough to read a stand's sign
    controls.maxDistance = 3800;
    controls.screenSpacePanning = false;

    // Camera as (target, distance, azimuth, polar) so flights can rotate and zoom at the same time.
    const sph = new THREE.Spherical();
    const view = (): View => {
      sph.setFromVector3(camera.position.clone().sub(controls.target));
      return { target: controls.target.clone(), dist: sph.radius, theta: sph.theta, phi: sph.phi };
    };
    const setView = (v: View) => {
      controls.target.copy(v.target);
      camera.position.copy(v.target).add(new THREE.Vector3().setFromSphericalCoords(v.dist, v.phi, v.theta));
    };
    const homeView: View = { target: toWorld(2530, 1150), dist: 2050, theta: 0, phi: phiFromPitch(0.88) };
    setView(homeView);
    controls.update();
    let flight: { t0: number; d0: View; d1: View } | null = null;
    const flyTo = (to: Partial<View>) => {
      const d0 = view();
      const d1 = { ...d0, ...to, target: (to.target ?? d0.target).clone() };
      while (d1.theta - d0.theta > Math.PI) d1.theta -= 2 * Math.PI; // shortest turn
      while (d1.theta - d0.theta < -Math.PI) d1.theta += 2 * Math.PI;
      flight = { t0: performance.now(), d0, d1 };
    };
    const home = () => flyTo(homeView);

    // Opening shot: from the west edge of the festival, low, looking across it to the sea where Nibiru is; then the
    // camera glides to the map view. The map view looks down, so without this the sky would never be seen.
    let intro: { t0: number; p0: THREE.Vector3; q0: THREE.Quaternion; p1: THREE.Vector3; q1: THREE.Quaternion } | null = null;
    /** Someone already steered the camera (a touch, a route, a selected place): no opening shot. */
    let steered = false;
    const endIntro = () => {
      if (!intro) return;
      intro = null;
      controls.enabled = true;
      setView(homeView);
      controls.update();
    };
    const startIntro = (towards: THREE.Vector3, unitsPerMetre: number) => {
      const rise = Math.asin(THREE.MathUtils.clamp(towards.y / (towards.length() || 1), -1, 1)); // the planet's height in the sky
      const d = towards.clone().setY(0).normalize();
      const p0 = toWorld(2505, 1119).addScaledVector(d, -330 * unitsPerMetre).setY(28 * unitsPerMetre);
      const tilt = THREE.MathUtils.clamp(rise - 0.31, -0.07, 0.25); // keep the planet in the upper part of the frame
      camera.position.copy(p0);
      camera.lookAt(p0.clone().addScaledVector(d, 100).setY(p0.y + Math.tan(tilt) * 100));
      const q0 = camera.quaternion.clone();
      setView(homeView);
      camera.lookAt(homeView.target);
      intro = { t0: performance.now(), p0, q0, p1: camera.position.clone(), q1: camera.quaternion.clone() };
      camera.position.copy(p0);
      camera.quaternion.copy(q0);
      controls.enabled = false;
    };

    // Sky, light and the festival itself arrive with the scene data (loader further down).
    const bg = scene.background as THREE.Color;
    const fog = scene.fog as THREE.Fog;
    let lighting: Light | null = null;
    let festival: Festival | null = null;
    let hourNow = new Date().getHours() + new Date().getMinutes() / 60;
    let skyPick: SkyPick = null;
    const applyLight = () => {
      if (!lighting) return;
      const mood = skyPick ?? moodAt(hourNow);
      if (lighting.setMood) lighting.setMood(mood);
      else lighting.setHour(mood === "noapte" ? 23 : 20.3);
    };
    const setLight = (h: number) => { hourNow = h; applyLight(); };
    const setSky = (pick: SkyPick) => { skyPick = pick; applyLight(); };

    // Darkens the ground only (multiply), for overlays that draw coloured layers on it. It is drawn right after the
    // ground and before everything else, without depth: no flicker, and the buildings keep their colours.
    const tint = new THREE.Mesh(
      track(new THREE.PlaneGeometry(1, 1)),
      track(new THREE.MeshBasicMaterial({ color: "#ffffff", blending: THREE.MultiplyBlending, premultipliedAlpha: true, depthTest: false, depthWrite: false, fog: false })),
    );
    tint.rotation.x = -Math.PI / 2;
    tint.renderOrder = TINT_ORDER;
    tint.visible = false;
    scene.add(tint);

    // Pins and name tags stand on the roof of the building they fall in, so the models never hide them.
    let roofAt: (x: number, y: number) => number = () => 0;
    const lifted = new Set<{ obj: THREE.Object3D; x: number; y: number; h: number }>();
    const place = (obj: THREE.Object3D, x: number, y: number, h: number) => {
      obj.position.copy(toWorld(x, y, h + roofAt(x, y)));
      lifted.add({ obj, x, y, h });
    };
    /** How the official map frames the building at a map point: from its front, at a distance that fits it. */
    let frontView: Scene3D["frontView"] = () => null;

    // Pins keep a readable size at any zoom (official: scale with camera distance).
    const pins = new Set<THREE.Sprite>();
    const makePin = (x: number, y: number, color: string, label: string, highlight = false) => {
      const sp = new THREE.Sprite(track(new THREE.SpriteMaterial({ map: track(pinTexture(color, label, highlight)), depthWrite: false })));
      const s = highlight ? 1.5 : 1;
      sp.userData.base = [44 * s, 55 * s];
      sp.scale.set(44 * s, 55 * s, 1);
      sp.center.set(0.5, 0.02);
      place(sp, x, y, highlight ? 16 : 10);
      sp.renderOrder = highlight ? 10 : 5;
      pins.add(sp);
      return sp;
    };
    const pinLabel = (p: { category: PoiCategory; legend_number?: string | null }) => {
      const f = filterFor(p.category);
      return f?.label ?? p.legend_number ?? f?.icon ?? "★";
    };

    const groups = groupsRef.current;
    groups.clear();
    for (const f of FILTERS) {
      const g = new THREE.Group();
      g.visible = activeRef.current.has(f.id);
      groups.set(f.id, g);
      scene.add(g);
    }
    const pickable: THREE.Sprite[] = [];
    loadPois().then((pois) => {
      if (disposed) return;
      for (const p of pois) {
        const f = filterFor(p.category);
        if (!f || p.x == null || p.y == null) continue;
        const group = groups.get(f.id)!;
        const pin = makePin(p.x, p.y, f.color, pinLabel(p));
        pin.userData.poi = p;
        pickable.push(pin);
        group.add(pin);
        const tag = nameTag(p.name, "category", f.color);
        place(tag, p.x, p.y, 68);
        group.add(tag);
        tags.push({ obj: tag, group, w: Math.min(190, p.name.length * 6.6 + 18) });
      }
    });

    // Picking: tap a pin -> select it; tap empty ground -> clear; a drag (orbit) is not a tap. Touching stops a flight.
    const ray = new THREE.Raycaster();
    const ndc = new THREE.Vector2();
    const hitPoi = (clientX: number, clientY: number) => {
      const r = renderer.domElement.getBoundingClientRect();
      ndc.set(((clientX - r.left) / r.width) * 2 - 1, -((clientY - r.top) / r.height) * 2 + 1);
      ray.setFromCamera(ndc, camera);
      const hit = ray.intersectObjects(pickable.filter((s) => s.parent?.visible), false)[0];
      return hit?.object.userData.poi as Poi | undefined;
    };
    let down: { x: number; y: number } | null = null;
    const onDown = (e: PointerEvent) => { down = { x: e.clientX, y: e.clientY }; flight = null; steered = true; endIntro(); };
    const onUp = (e: PointerEvent) => {
      if (!down || Math.hypot(e.clientX - down.x, e.clientY - down.y) > 6) return;
      onSelectRef.current?.(hitPoi(e.clientX, e.clientY) ?? null);
    };
    // Hover (mouse only): the place's name follows the pointer.
    let hoverAt: { x: number; y: number } | null = null;
    const onMove = (e: PointerEvent) => { hoverAt = e.pointerType === "mouse" && !e.buttons ? { x: e.clientX, y: e.clientY } : null; };
    const onLeave = () => { hoverAt = null; if (tipRef.current) tipRef.current.style.display = "none"; };
    renderer.domElement.addEventListener("pointerdown", onDown);
    renderer.domElement.addEventListener("pointerup", onUp);
    renderer.domElement.addEventListener("pointermove", onMove);
    renderer.domElement.addEventListener("pointerleave", onLeave);

    // Declutter: nearest tags first; hide a tag if it would overlap one already placed or is too far away.
    const proj = new THREE.Vector3();
    const declutter = () => {
      const w2 = el.clientWidth / 2, h2 = el.clientHeight / 2;
      const placed: [number, number, number, number][] = [];
      const shown = tags.filter((t) => t.group.visible && t.group.parent);
      const dist = new Map(shown.map((t) => [t, camera.position.distanceTo(t.obj.getWorldPosition(proj))]));
      shown.sort((a, b) => dist.get(a)! - dist.get(b)!);
      for (const t of shown) {
        if (dist.get(t)! > 1500) { t.obj.visible = false; continue; }
        proj.copy(t.obj.getWorldPosition(proj)).project(camera);
        const x = proj.x * w2 + w2, y = -proj.y * h2 + h2;
        const box: [number, number, number, number] = [x - t.w / 2 - 3, y - 22, x + t.w / 2 + 3, y + 2];
        const hit = placed.some((b) => box[0] < b[2] && box[2] > b[0] && box[1] < b[3] && box[3] > b[1]);
        t.obj.visible = !hit;
        if (!hit) placed.push(box);
      }
    };

    // The festival: official footprints and positions, models after the real photos (see ../map3d).
    let showModels = true;
    const groundLayer = new THREE.Group();
    groundLayer.name = "strat-sol";
    groundLayer.renderOrder = GROUND_ORDER;
    const applyModels = () => { if (festival) for (const o of festival.root.children) if (o !== groundLayer) o.visible = showModels; };
    loadSceneData().then(({ data, logos }) => {
      if (disposed) return;
      const f = buildFestival(data, { logos: createLogos(logos, "/map/logos/"), batch: true });
      festival = f;
      const U = placeFestival(f.root, data.harta, K, [W / 2, H / 2]); // world units per metre
      // Ground first, then the tint, then everything else (see the tint above). three.js sorts by the order of the
      // nearest Group, so every Group of the ground gets the same one; the meshes keep their own stacking order.
      for (const o of [...f.root.children]) {
        if (!GROUND_PARTS.has(o.name)) continue;
        o.traverse((c) => { if ((c as THREE.Group).isGroup) c.renderOrder = GROUND_ORDER; });
        groundLayer.add(o);
      }
      f.root.add(groundLayer);
      const fr = data.cadru_extins_px;
      tint.scale.set((fr.x1 - fr.x0) * K * 6, (fr.y1 - fr.y0) * K * 6, 1);
      tint.position.copy(toWorld((fr.x0 + fr.x1) / 2, (fr.y0 + fr.y1) / 2, 0));
      scene.add(f.root);
      applyModels();
      lighting = createLighting(scene, f.root, U);
      applyLight();
      if (introRef.current !== false && !steered) {
        const n = lighting.nibiru;
        // No planet direction from the light module: the sea is to the east.
        startIntro(n && n.lengthSq() > 0.25 ? n : new THREE.Vector3(1, 0, 0).transformDirection(f.root.matrixWorld), U);
      }

      // Roof height (world units) under a map point: the top of the building whose official footprint contains it.
      const boxes = data.cladiri.map((b) => {
        let x0 = Infinity, y0 = Infinity, x1 = -Infinity, y1 = -Infinity;
        for (const [e, n] of b.poligon) { x0 = Math.min(x0, e); x1 = Math.max(x1, e); y0 = Math.min(y0, n); y1 = Math.max(y1, n); }
        return { b, x0, y0, x1, y1, top: -1 };
      });
      const buildingAt = (x: number, y: number) => {
        const [e, n] = fromPx(data.harta, x, y);
        return boxes.find((k) => e >= k.x0 && e <= k.x1 && n >= k.y0 && n <= k.y1 && pointInRing(k.b.poligon, e, n));
      };
      const tops = new Map(f.info.map((i) => [i.id, i.inaltime_m]));
      roofAt = (x, y) => {
        if (!showModels) return 0;
        const k = buildingAt(x, y);
        if (!k) return 0;
        if (k.top < 0) k.top = (tops.get(k.b.id) ?? k.b.inaltime_m ?? 3.6) * U;
        return Math.min(k.top, MAX_PIN_LIFT_M * U);
      };
      frontView = (x, y) => {
        const b = buildingAt(x, y)?.b;
        if (!b) return null;
        // Official rule: distance 2.3 x the footprint's diagonal, between 34 and 170 m.
        const dist = Math.min(170, Math.max(34, 2.3 * Math.hypot(b.cutie.lung, b.cutie.lat))) * U;
        // The side the camera stands on: the official view direction, else the front edge when the place has one.
        const front = b.fata_vedere ?? (b.fata != null || b.categorie != null ? buildingFrame(b).front : null);
        if (!front) return { theta: null, dist };
        const [fe, fn] = Array.isArray(front) ? front : [front.nx, front.ny];
        const d = new THREE.Vector3(fe, 0, -fn).transformDirection(f.root.matrixWorld); // festival frame -> world
        return { theta: Math.atan2(d.x, d.z), dist };
      };
      relift();
    }).catch((e) => console.error("[Map3D] scena festivalului nu s-a încărcat:", e));
    const relift = () => {
      for (const l of lifted) {
        let o: THREE.Object3D | null = l.obj;
        while (o && o !== scene) o = o.parent;
        if (!o) { lifted.delete(l); continue; } // its layer was removed
        l.obj.position.y = l.h + roofAt(l.x, l.y);
      }
    };

    // Pulsing objects (selection ring, user ring): scale = 1 + amp * sin(speed * t)
    const pulses = new Set<{ obj: THREE.Object3D; amp: number; speed: number }>();
    let selectedWorld: THREE.Vector3 | null = null;
    /** Phones: the card is a bottom sheet, so the view slides up to keep the place above it (official: 30 %). */
    let offsetY = 0;

    // Render loop
    const timer = new THREE.Timer();
    let frame = 0;
    const tmp = new THREE.Vector3();
    renderer.setAnimationLoop((now) => {
      timer.update(now);
      const t = timer.getElapsed();
      festival?.update(t);
      for (const p of pulses) { const k = 1 + p.amp * Math.sin(p.speed * now); p.obj.scale.set(k, k, k); }

      if (intro) {
        const k = easeInOutCubic(Math.min(1, Math.max(0, (performance.now() - intro.t0 - INTRO_HOLD_MS) / INTRO_MOVE_MS)));
        camera.position.lerpVectors(intro.p0, intro.p1, k);
        camera.quaternion.slerpQuaternions(intro.q0, intro.q1, k);
        if (k >= 1) endIntro();
      } else if (flight) {
        const k = easeInOutCubic(Math.min(1, (performance.now() - flight.t0) / FLIGHT_MS));
        const { d0, d1 } = flight;
        setView({
          target: d0.target.clone().lerp(d1.target, k),
          dist: d0.dist + (d1.dist - d0.dist) * k,
          theta: d0.theta + (d1.theta - d0.theta) * k,
          phi: d0.phi + (d1.phi - d0.phi) * k,
        });
        if (k >= 1) flight = null;
      }
      if (!intro) controls.update();

      // Near plane follows the zoom: fine depth up close, no flicker on the ground from far away.
      const near = Math.min(40, Math.max(1, camera.position.distanceTo(controls.target) * 0.02));
      if (Math.abs(near - camera.near) > camera.near * 0.05) { camera.near = near; camera.updateProjectionMatrix(); }
      if (lighting) {
        lighting.update?.(camera, t);
        bg.copy(lighting.sky);
        fog.color.copy(lighting.sky);
      }

      const w = el.clientWidth, h = el.clientHeight;
      const wantY = selectedWorld && w < 700 ? 0.12 : 0;
      offsetY += (wantY - offsetY) * 0.16;
      if (Math.abs(wantY - offsetY) < 0.001) offsetY = wantY;
      if (offsetY > 1e-4) camera.setViewOffset(w, h, 0, h * offsetY, w, h);
      else if (camera.view?.enabled) camera.clearViewOffset();

      for (const sp of pins) {
        let o: THREE.Object3D | null = sp;
        while (o && o !== scene) o = o.parent;
        if (!o) { pins.delete(sp); continue; } // its layer was removed
        const k = Math.min(2.2, Math.max(0.55, camera.position.distanceTo(sp.getWorldPosition(tmp)) / 800));
        const [bw, bh] = sp.userData.base as [number, number];
        sp.scale.set(bw * k, bh * k, 1);
      }
      if (++frame % 6 === 0) declutter();
      if (frame % 2 === 0) {
        // Card anchor + hover tooltip
        if (onAnchorRef.current) {
          if (selectedWorld) {
            tmp.copy(selectedWorld).setY(40).project(camera);
            onAnchorRef.current({ x: (tmp.x * 0.5 + 0.5) * w, y: (-tmp.y * 0.5 + 0.5) * h });
          } else onAnchorRef.current(null);
        }
        const tip = tipRef.current;
        if (tip) {
          const poi = hoverAt ? hitPoi(hoverAt.x, hoverAt.y) : undefined;
          renderer.domElement.style.cursor = poi ? "pointer" : "";
          if (poi && hoverAt) {
            const r = el.getBoundingClientRect();
            tip.textContent = poi.name;
            tip.style.display = "block";
            tip.style.left = `${hoverAt.x - r.left}px`;
            tip.style.top = `${hoverAt.y - r.top}px`;
          } else tip.style.display = "none";
        }
      }
      renderer.render(scene, camera);
      labelRenderer.render(scene, camera);
    });

    const ro = new ResizeObserver(() => {
      const w = el.clientWidth, h = el.clientHeight;
      if (!w || !h) return;
      renderer.setSize(w, h);
      labelRenderer.setSize(w, h);
      camera.aspect = w / h;
      camera.updateProjectionMatrix();
    });
    ro.observe(el);

    /** Camera distance that fits a ground box of size (sx, sz) on screen, whatever the aspect (phones are portrait). */
    const fitDist = (sx: number, sz: number) => {
      const vf = THREE.MathUtils.degToRad(camera.fov);
      const hf = 2 * Math.atan(Math.tan(vf / 2) * camera.aspect);
      return (Math.max(sx, sz) / 2) / Math.tan(Math.min(vf, hf) / 2) * 1.12;
    };

    s3d.current = {
      scene, track, makePin, pinLabel, view, setLight, setSky, pulses, fitDist, camera, dom: renderer.domElement,
      flyTo: (to) => { steered = true; endIntro(); flyTo(to); },
      home: () => { steered = true; endIntro(); home(); },
      place, frontView: (x, y) => frontView(x, y),
      showModels: (on) => { showModels = on; applyModels(); relift(); },
      tintMap: (color) => { tint.visible = color != null; if (color != null) (tint.material as THREE.MeshBasicMaterial).color.set(color); },
      setSelectedWorld: (p) => { selectedWorld = p; },
    };
    setReady((n) => n + 1);

    return () => {
      disposed = true;
      s3d.current = null;
      ro.disconnect();
      renderer.domElement.removeEventListener("pointerdown", onDown);
      renderer.domElement.removeEventListener("pointerup", onUp);
      renderer.domElement.removeEventListener("pointermove", onMove);
      renderer.domElement.removeEventListener("pointerleave", onLeave);
      renderer.setAnimationLoop(null);
      controls.dispose();
      lighting?.dispose();
      festival?.dispose();
      disposables.forEach((d) => d.dispose());
      renderer.dispose();
      renderer.domElement.remove();
      labelRenderer.domElement.remove();
    };
  }, []);

  // ---------- light for the hour ----------
  useEffect(() => {
    s3d.current?.setLight(hour ?? new Date().getHours() + new Date().getMinutes() / 60);
  }, [hour, ready]);
  useEffect(() => { s3d.current?.setSky(sky); }, [sky, ready]);
  const shownSky = sky ?? moodAt(hour ?? new Date().getHours() + new Date().getMinutes() / 60);
  const pickSky = (m: "apus" | "noapte") => {
    setSkyState(m);
    try { localStorage.setItem(SKY_KEY, m); } catch { /* storage blocked */ }
  };

  // ---------- overlay from another feature (CCTV planner) ----------
  useEffect(() => {
    s3d.current?.showModels(showProcedural !== false);
  }, [showProcedural, ready]);
  useEffect(() => {
    const a = s3d.current;
    if (!a || !overlay) return;
    return overlay({ scene: a.scene, camera: a.camera, dom: a.dom, toWorld, unitsPerPx: K, flyTo: a.flyTo, tintMap: a.tintMap }) ?? undefined;
  }, [overlay, ready]);

  // ---------- route / chat card: pink band + start/end rings; the camera frames the whole route ----------
  useEffect(() => {
    const a = s3d.current;
    if (!a || !card) return;
    const layer = new THREE.Group();
    card.pois.forEach((p, i) => {
      layer.add(a.makePin(p.x, p.y, i === 0 ? "#ec1c8c" : "#b02ad1", a.pinLabel(p), i === 0));
      const tag = nameTag(p.name, i === 0 ? "target" : "suggestion", "#b02ad1");
      a.place(tag, p.x, p.y, i === 0 ? 100 : 68);
      layer.add(tag);
    });
    const raw = card.route?.points ?? (card.user && card.pois[0] ? [[card.user.x, card.user.y], [card.pois[0].x, card.pois[0].y]] as [number, number][] : null);
    if (raw && raw.length > 1) {
      const pts = raw.map(([x, y]) => toWorld(x, y));
      const halo = new THREE.Mesh(a.track(ribbon(pts, 9, 1.2)), a.track(new THREE.MeshBasicMaterial({ color: "#ff3db8", transparent: true, opacity: 0.24, depthWrite: false, side: THREE.DoubleSide })));
      const core = new THREE.Mesh(a.track(ribbon(pts, 4, 1.6)), a.track(new THREE.MeshBasicMaterial({ color: "#ff3db8", side: THREE.DoubleSide })));
      halo.renderOrder = 7;
      core.renderOrder = 8;
      layer.add(halo, core);
      for (const end of [pts[0], pts[pts.length - 1]]) {
        const ring = new THREE.Mesh(a.track(new THREE.RingGeometry(12, 17, 48)), a.track(new THREE.MeshBasicMaterial({ color: "#ec4aa4", transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })));
        ring.rotation.x = -Math.PI / 2;
        ring.position.copy(end).setY(2);
        ring.renderOrder = 8;
        layer.add(ring);
      }
      // Frame the route (official: distance grows with its size, pitch 0.95-1.1)
      // Frame the whole route (official: pitch 0.95-1.1, distance from its size). Turn so its long side runs
      // along the screen's long side, then pull back until both ends fit.
      const box = new THREE.Box3().setFromPoints(pts);
      const size = box.getSize(new THREE.Vector3());
      const cur = a.view();
      const portrait = (host.current?.clientHeight ?? 1) > (host.current?.clientWidth ?? 1);
      const along = size.x > size.z === portrait ? Math.PI / 2 : 0; // camera azimuth so the long side is "up" on portrait
      let theta = Math.round((cur.theta - along) / Math.PI) * Math.PI + along;
      if (Math.abs(theta - cur.theta) > Math.PI / 2) theta = cur.theta;
      const turned = Math.abs(Math.sin(theta)) > 0.7;
      const [sx, sz] = turned ? [size.z, size.x] : [size.x, size.z];
      a.flyTo({ target: box.getCenter(new THREE.Vector3()).setY(0), theta, dist: Math.max(260, Math.min(3400, a.fitDist(sx, sz * 0.75) + 80)), phi: phiFromPitch(1.0) });
    } else if (card.pois[0]) {
      a.flyTo({ target: toWorld(card.pois[0].x, card.pois[0].y), dist: 420, phi: phiFromPitch(0.92) });
    }
    a.scene.add(layer);
    return () => {
      a.scene.remove(layer);
      layer.traverse((o) => { if (o instanceof CSS2DObject) o.element.remove(); });
    };
  }, [card, ready]);

  // ---------- user marker: blue dot + pulsing ring ----------
  useEffect(() => {
    const a = s3d.current;
    if (!a || !user) return;
    const g = new THREE.Group();
    const dot = new THREE.Mesh(a.track(new THREE.SphereGeometry(9, 24, 16)), a.track(new THREE.MeshStandardMaterial({ color: "#3b82f6", emissive: "#1d4ed8", emissiveIntensity: 0.6 })));
    dot.position.y = 10;
    dot.castShadow = true;
    const ring = new THREE.Mesh(a.track(new THREE.RingGeometry(14, 19, 48)), a.track(new THREE.MeshBasicMaterial({ color: "#d91616", transparent: true, opacity: 0.9, side: THREE.DoubleSide, depthWrite: false })));
    ring.rotation.x = -Math.PI / 2;
    ring.position.y = 2;
    g.add(dot, ring);
    g.position.copy(toWorld(user.x, user.y));
    a.scene.add(g);
    // official: 1 + 0.22 * (0.5 + 0.5 sin(0.005 t)) -> ~ 1.11 ± 0.11
    const pulse = { obj: ring, amp: 0.11, speed: 0.005 };
    a.pulses.add(pulse);
    return () => { a.pulses.delete(pulse); a.scene.remove(g); };
  }, [user?.x, user?.y, ready]);

  // "Locația mea": fly to the user (official: distance 95 m, pitch >= 0.88)
  useEffect(() => {
    const a = s3d.current;
    if (!a || !focusUserKey || !user) return;
    a.flyTo({ target: toWorld(user.x, user.y), dist: 300, phi: Math.min(a.view().phi, phiFromPitch(0.88)) });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [focusUserKey, ready]);

  // "Înapoi pe hartă" / whole map
  useEffect(() => {
    if (homeKey) s3d.current?.home();
  }, [homeKey]);

  // ---------- selection: pulsing pink ring + big pin; the camera rotates to face the place and zooms in ----------
  useEffect(() => {
    const a = s3d.current;
    if (!a || !selected || selected.x == null || selected.y == null) { a?.setSelectedWorld(null); return; }
    const at = toWorld(selected.x, selected.y);
    const g = new THREE.Group();
    const ring = new THREE.Mesh(a.track(new THREE.RingGeometry(26, 32, 56)), a.track(new THREE.MeshBasicMaterial({ color: "#ec4aa4", transparent: true, opacity: 0.85, side: THREE.DoubleSide, depthWrite: false })));
    ring.rotation.x = -Math.PI / 2;
    ring.position.copy(at).setY(2.2);
    const pin = a.makePin(selected.x, selected.y, "#ec1c8c", a.pinLabel(selected), true);
    const tag = nameTag(selected.name, "target", "#ec1c8c");
    a.place(tag, selected.x, selected.y, 100);
    g.add(ring, pin, tag);
    a.scene.add(g);
    const pulse = { obj: ring, amp: 0.07, speed: 0.004 }; // official selection ring: 1 + 0.07 sin(0.004 t)
    a.pulses.add(pulse);
    a.setSelectedWorld(at);
    // Like the official map: turn to the building's front; with no building there, look from the resort's centre side.
    const toCentre = toWorld(2530, 1100).sub(at).setY(0);
    const front = a.frontView(selected.x, selected.y);
    const theta = front?.theta ?? (toCentre.lengthSq() > 1 ? Math.atan2(toCentre.x, toCentre.z) : a.view().theta);
    a.flyTo({ target: at, dist: front?.dist ?? 480, theta, phi: phiFromPitch(0.92) });
    return () => {
      a.pulses.delete(pulse);
      a.scene.remove(g);
      tag.element.remove();
      a.setSelectedWorld(null);
    };
  }, [selected, ready]);

  return (
    <div className={`relative ${className ?? "h-full w-full"}`}>
      <div ref={host} className="h-full w-full overflow-hidden" />
      <div ref={tipRef} style={{ display: "none" }}
        className="pointer-events-none absolute z-20 -translate-x-1/2 -translate-y-[130%] whitespace-nowrap rounded-full bg-night-2/95 px-2.5 py-1 text-xs font-semibold text-white shadow-lg" />
      {/* Own filter bar only when no explorer controls the filters (e.g. the /map3d test page) */}
      {!activeProp && (
        <div className="absolute inset-x-0 top-0 z-10 flex gap-2 overflow-x-auto px-3 py-3 [scrollbar-width:none]">
          {FILTERS.map((f) => {
            const on = active.has(f.id);
            return (
              <button key={f.id} onClick={() => toggle(f.id)} title={f.name} aria-pressed={on}
                className={`flex h-10 shrink-0 items-center gap-1.5 rounded-full px-3 text-sm font-medium shadow-lg transition ${on ? "bg-night-2 text-white" : "bg-night-2/85 text-white/75 hover:text-white"}`}
                style={{ border: `2px solid ${on ? f.color : "rgba(255,255,255,0.12)"}`, boxShadow: on ? `0 0 14px ${f.color}` : undefined }}>
                <span className="text-base leading-none">{f.icon}</span>
                <span className="whitespace-nowrap">{f.short[lang]}</span>
              </button>
            );
          })}
        </div>
      )}
      {/* Sky switch: sunset (Nibiru rising from the sea) or night (stars, Nibiru as the moon). */}
      <div role="group" aria-label={t.explore.sky} className="absolute bottom-3 right-3 z-10 flex rounded-full bg-night-3/95 p-1 text-xs font-semibold shadow-xl">
        {([["apus", "🌅", t.explore.skySunset], ["noapte", "🌙", t.explore.skyNight]] as const).map(([id, icon, label]) => (
          <button key={id} type="button" onClick={() => pickSky(id)} aria-pressed={shownSky === id}
            className={`flex items-center gap-1 rounded-full px-3 py-1.5 transition ${shownSky === id ? "bg-pink-soft text-night" : "text-white/70 hover:text-white"}`}>
            <span aria-hidden>{icon}</span>{label}
          </button>
        ))}
      </div>
    </div>
  );
}

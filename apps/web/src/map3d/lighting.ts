// Light and sky of the scene, in three moods:
//  - "zi":     neutral daylight with soft shadows (the 2D satellite render and the photo comparisons use it);
//  - "apus":   twilight, the pink planet Nibiru half risen out of the sea (east) plays the sun: the key light comes
//              low and warm from its direction, long shadows, a glow path on the water;
//  - "noapte": a starry night, Nibiru high in the sky plays the moon (cool key light from it), glow() materials lit.
// The sky (gradient dome, stars, planet) is made of meshes added to `scene` in their own group, drawn before
// everything else without depth; the ground's horizon haze (env-kit.ts) uses the same colours, so the far ground and
// the sea meet the sky without a seam. scene.background / scene.fog are left to the caller (it copies `sky`).
import * as THREE from "three";
import { createHaze, HAZE_GLSL, setEnvNight, tileNoise } from "./env-kit.ts";
import type { HazeUniforms } from "./env-kit.ts";
import { P } from "./frame.ts";
import { canvasTexture, rand, setGlow } from "./kit.ts";

export type Mood = "zi" | "apus" | "noapte";

export interface Lighting {
  setMood(mood: Mood): void;
  mood: Mood;
  /** Kept for the preview tools: 0-24. Day hours -> "zi" (the sun follows the hour), around sunset -> "apus", night -> "noapte". */
  setHour(hour: number): void;
  /** Horizon colour of the current mood (the app uses it for fog and as fallback background). */
  sky: THREE.Color;
  /** 0 = day, 0.5 = sunset, 1 = night. */
  night: number;
  /** World-space unit direction from the festival towards the planet Nibiru (updated by setMood). */
  nibiru: THREE.Vector3;
  /** Call every frame: keeps the sky dome, stars and planet centred on the camera, fits the shadow box, animates. */
  update(camera: THREE.Camera, tSeconds: number): void;
  dispose(): void;
}

const DEG = Math.PI / 180;
/** Render order of the sky group (the app draws the ground at -10, its overlays at -5). */
const SKY_ORDER = -1000;
/** Compass bearing of the sea seen from the festival: the image's "right" (ESE). */
const SEA_BEARING = 110;

interface MoodDef {
  /** Horizon away from the planet / towards it, a middle band, the upper sky, the zenith (sRGB). */
  horizon: string; horizonToward: string; mid: string; upper: string; zenith: string;
  /** Halo around the planet (sRGB, added) and the glitter column on the far water (linear multiplier of horizonToward). */
  halo: string; streak: number;
  hemiSky: string; hemiGround: string; hemi: number;
  key: string; keyI: number;
  /** Key light direction: compass bearing and elevation (degrees). */
  keyAz: number; keyEl: number;
  /** The planet: bearing, elevation of its centre, angular radius (degrees), brightness; null = not shown. */
  planet: { az: number; el: number; radius: number; bright: number } | null;
  stars: number;
  glow: number;
  night: number;
  shadow: number;
}

const MOODS: Record<Mood, MoodDef> = {
  zi: {
    horizon: "#cfe1ee", horizonToward: "#dde9f1", mid: "#a9cdeb", upper: "#7fb2e2", zenith: "#5b97d6",
    halo: "#2a2620", streak: 0.15,
    hemiSky: "#e6f1ff", hemiGround: "#9a8c70", hemi: 1.15, key: "#fff3dc", keyI: 2.6,
    keyAz: 180, keyEl: 60, planet: null, stars: 0, glow: 0, night: 0, shadow: 1,
  },
  apus: {
    horizon: "#cf93a8", horizonToward: "#ffb07c", mid: "#c0729f", upper: "#6a5aa8", zenith: "#232a66",
    halo: "#7a2c48", streak: 1.0,
    hemiSky: "#c7a6d8", hemiGround: "#6b5560", hemi: 1.25, key: "#ffb48c", keyI: 2.3,
    keyAz: SEA_BEARING - 5, keyEl: 13,
    planet: { az: SEA_BEARING - 5, el: 0.4, radius: 8.5, bright: 1.25 },
    stars: 0.18, glow: 0.5, night: 0.5, shadow: 0.85,
  },
  noapte: {
    horizon: "#252a52", horizonToward: "#3a2d5c", mid: "#151a3c", upper: "#0b1030", zenith: "#050820",
    halo: "#3a1838", streak: 0.55,
    hemiSky: "#5a6ab0", hemiGround: "#23203a", hemi: 0.75, key: "#d7c8ff", keyI: 0.95,
    keyAz: SEA_BEARING + 8, keyEl: 30,
    planet: { az: SEA_BEARING + 8, el: 30, radius: 3.8, bright: 1.0 },
    stars: 1, glow: 1, night: 1, shadow: 0.75,
  },
};

/** Festival-frame unit vector for a compass bearing and an elevation (degrees). x = east, y = up, z = south. */
const dirOf = (az: number, el: number) =>
  new THREE.Vector3(Math.sin(az * DEG) * Math.cos(el * DEG), Math.sin(el * DEG), -Math.cos(az * DEG) * Math.cos(el * DEG));

/** Linear colour from sRGB hex. */
const lin = (hex: string) => new THREE.Color(hex);

// ---------- the planet's texture: pink-magenta marble (photo "Imagine Muzeul planetelor 2") ----------

function planetTexture(): THREE.Texture {
  const W = 512, H = 256;
  const t = canvasTexture("mediu|nibiru", W, H, (g) => {
    const wa = tileNoise(W, H, 301, [[4, 1], [8, 0.6]]), wb = tileNoise(W, H, 302, [[4, 1], [8, 0.6]]);
    const base = tileNoise(W, H, 303, [[6, 1], [12, 0.6], [24, 0.35], [48, 0.2]]);
    const fine = tileNoise(W, H, 304, [[32, 1], [64, 0.5]]);
    const at = (f: Float32Array, x: number, y: number) => {
      const xi = ((Math.floor(x) % W) + W) % W, yi = Math.min(H - 1, Math.max(0, Math.floor(y)));
      return f[yi * W + xi];
    };
    const img = g.createImageData(W, H), d = img.data;
    const deep = [196, 38, 140], mid = [232, 82, 182], light = [248, 150, 214], vein = [255, 214, 240];
    for (let y = 0, i = 0; y < H; y++) for (let x = 0; x < W; x++, i++) {
      const ox = (wa[i] - 0.5) * 140, oy = (wb[i] - 0.5) * 60;
      const v = at(base, x + ox, y + oy);
      const marble = Math.abs(Math.sin((v * 9 + at(fine, x + ox * 0.5, y) * 0.8) * Math.PI));
      const k = Math.min(1, Math.max(0, (v - 0.3) * 2.2));
      let c = k < 0.5 ? deep.map((a, j) => a + (mid[j] - a) * k * 2) : mid.map((a, j) => a + (light[j] - a) * (k - 0.5) * 2);
      const veinK = Math.pow(1 - marble, 6) * 0.85;
      c = c.map((a, j) => a + (vein[j] - a) * veinK);
      const n = 0.94 + fine[i] * 0.12;
      d[i * 4] = Math.min(255, c[0] * n); d[i * 4 + 1] = Math.min(255, c[1] * n); d[i * 4 + 2] = Math.min(255, c[2] * n); d[i * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
  });
  t.wrapS = THREE.RepeatWrapping;
  t.wrapT = THREE.ClampToEdgeWrapping;
  return t;
}

// ---------- shaders ----------

const DOME_VERT = /* glsl */ `
varying vec3 vDir;
void main() {
  vDir = position;
  gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
}
`;
const DOME_FRAG = /* glsl */ `
varying vec3 vDir;
uniform vec3 uMid;
uniform vec3 uUpper;
uniform vec3 uHalo;
uniform float uDiscRad;
uniform vec2 uSea;
${HAZE_GLSL}
void main() {
  vec3 d = normalize(vDir);
  vec3 col;
  if (d.y >= 0.0) {
    float e = d.y;
    col = uHzBase + uHzGlow * pow(hzAz(d), 6.0);
    col = mix(col, uMid, smoothstep(0.0, 0.16, e));
    col = mix(col, uUpper, smoothstep(0.08, 0.45, e));
    col = mix(col, uSkyZen, smoothstep(0.35, 1.0, e));
    float c = clamp(dot(d, uHzSun), -1.0, 1.0);
    col += uHzGlow * (0.35 * pow(max(c, 0.0), 10.0) + 0.6 * pow(max(c, 0.0), 120.0));
    float ang = acos(c);
    col += uHalo * exp(-max(ang - uDiscRad, 0.0) / max(uDiscRad * 0.7, 0.01)) * step(0.0001, uDiscRad);
  } else {
    vec2 h = d.xz / max(length(d.xz), 1e-5);
    float water = smoothstep(-0.2, 0.35, dot(h, uSea));
    col = hzHorizon(d, water);
  }
  gl_FragColor = vec4(col, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

const STAR_VERT = /* glsl */ `
attribute float aSize;
attribute float aBright;
attribute float aPhase;
uniform float uTime;
uniform float uPixel;
varying float vB;
void main() {
  vec4 mv = modelViewMatrix * vec4(position, 1.0);
  gl_Position = projectionMatrix * mv;
  float tw = 0.75 + 0.25 * sin(uTime * (0.8 + aPhase * 1.7) + aPhase * 40.0);
  vB = aBright * tw * smoothstep(0.0, 0.12, normalize(position).y);
  gl_PointSize = aSize * uPixel;
}
`;
const STAR_FRAG = /* glsl */ `
uniform float uStars;
uniform vec3 uTint;
varying float vB;
void main() {
  vec2 p = gl_PointCoord * 2.0 - 1.0;
  float r2 = dot(p, p);
  if (r2 > 1.0) discard;
  float k = exp(-r2 * 3.5) * vB * uStars;
  gl_FragColor = vec4(uTint * k, 1.0);
  #include <colorspace_fragment>
}
`;

const PLANET_VERT = /* glsl */ `
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNv;
void main() {
  vUv = uv;
  vec4 w = modelMatrix * vec4(position, 1.0);
  vWorld = w.xyz;
  vNv = normalize(normalMatrix * normal);
  gl_Position = projectionMatrix * viewMatrix * w;
}
`;
const PLANET_FRAG = /* glsl */ `
uniform sampler2D uMap;
uniform float uBright;
uniform float uLow;
varying vec2 vUv;
varying vec3 vWorld;
varying vec3 vNv;
void main() {
  vec3 d = normalize(vWorld - cameraPosition);
  // It rises out of the sea: nothing below the geometric horizon.
  if (d.y < 0.0) discard;
  vec3 col = texture2D(uMap, vUv).rgb;
  float mu = clamp(vNv.z, 0.0, 1.0);
  col *= 0.72 + 0.28 * pow(mu, 0.6);                    // lit from inside, a little darker at the limb
  col += vec3(0.9, 0.35, 0.6) * pow(1.0 - mu, 3.0) * 0.35; // soft pink rim
  // Near the horizon the air reddens and dims it (twilight only).
  col *= mix(vec3(1.0, 0.62, 0.5), vec3(1.0), mix(1.0, smoothstep(0.0, 0.09, d.y), uLow));
  gl_FragColor = vec4(col * uBright, 1.0);
  #include <tonemapping_fragment>
  #include <colorspace_fragment>
}
`;

// ---------- the lighting ----------

/**
 * Adds the lights and the sky to `scene`. `festival` is the placed festival root (see placeFestival), so the light,
 * its shadow box and the planet follow the festival wherever it sits in the world; `unitsPerMetre` is its scale.
 * Starts in mood "zi".
 */
export function createLighting(scene: THREE.Scene, festival: THREE.Object3D, unitsPerMetre: number): Lighting {
  const U = unitsPerMetre;
  festival.updateWorldMatrix(true, false);
  const toWorldDir = (v: THREE.Vector3) => v.clone().transformDirection(festival.matrixWorld);
  const W = (e: number, n: number, h = 0) => festival.localToWorld(P(e, n, h));
  // The shared horizon haze of the ground (ground.ts creates it); a private one if there is no ground.
  const haze: HazeUniforms = (festival.getObjectByName("sol")?.userData.mediuHaze as HazeUniforms | undefined) ?? createHaze();

  // --- lights ---
  const hemi = new THREE.HemisphereLight("#e6f1ff", "#9a8c70", 1.15);
  const sun = new THREE.DirectionalLight("#fff3dc", 2.6);
  sun.name = "soare";
  sun.castShadow = true;
  sun.shadow.mapSize.set(4096, 4096);
  sun.shadow.bias = -0.0004;
  sun.shadow.normalBias = 0.04 * U;
  sun.shadow.radius = 2;
  scene.add(hemi, sun, sun.target);

  // The area whose shadows matter: the extended map frame (festival, camping, parkings), corners in official metres.
  const FRAME: [number, number][] = [[-670.6, 925.6], [521, 490.5], [210.2, -360.7], [-981.4, 74.4]];
  const centre = W(-230, 280, 0);
  const frameTop = 50; // metres: the tallest things (the Ferris wheel) still cast into the box
  const framePts: THREE.Vector3[] = [];
  for (const [e, n] of FRAME) for (const h of [0, frameTop]) framePts.push(W(e, n, h));
  const groundY = centre.y;

  // --- sky ---
  const sky = new THREE.Group();
  sky.name = "cer";
  sky.renderOrder = SKY_ORDER; // a Group's order sorts everything under it (before the app's ground at -10)
  const seaDir = toWorldDir(dirOf(SEA_BEARING, 0));
  const domeU = {
    ...haze,
    uMid: { value: new THREE.Color() }, uUpper: { value: new THREE.Color() }, uHalo: { value: new THREE.Color() },
    uDiscRad: { value: 0 }, uSea: { value: new THREE.Vector2(seaDir.x, seaDir.z).normalize() },
  };
  const domeMat = new THREE.ShaderMaterial({
    uniforms: domeU, vertexShader: DOME_VERT, fragmentShader: DOME_FRAG,
    side: THREE.BackSide, depthWrite: false, depthTest: false, fog: false,
  });
  const dome = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), domeMat);
  dome.name = "cer-cupola";
  dome.renderOrder = SKY_ORDER;

  // stars: unit directions above the horizon (deterministic)
  const N = 2600, r = rand(4242);
  const sp = new Float32Array(N * 3), ss = new Float32Array(N), sb = new Float32Array(N), sph = new Float32Array(N);
  for (let i = 0; i < N; i++) {
    const y = Math.pow(r(), 0.8) * 0.995 + 0.005, a = r() * Math.PI * 2, rr = Math.sqrt(1 - y * y);
    sp[i * 3] = Math.cos(a) * rr; sp[i * 3 + 1] = y; sp[i * 3 + 2] = Math.sin(a) * rr;
    const m = r();
    ss[i] = 1.2 + Math.pow(m, 6) * 2.6;
    sb[i] = 0.25 + Math.pow(m, 3) * 0.95;
    sph[i] = r();
  }
  const starGeo = new THREE.BufferGeometry();
  starGeo.setAttribute("position", new THREE.BufferAttribute(sp, 3));
  starGeo.setAttribute("aSize", new THREE.BufferAttribute(ss, 1));
  starGeo.setAttribute("aBright", new THREE.BufferAttribute(sb, 1));
  starGeo.setAttribute("aPhase", new THREE.BufferAttribute(sph, 1));
  const starU = { uTime: { value: 0 }, uPixel: { value: 1 }, uStars: { value: 0 }, uTint: { value: new THREE.Color("#fff6ee") } };
  const starMat = new THREE.ShaderMaterial({
    uniforms: starU, vertexShader: STAR_VERT, fragmentShader: STAR_FRAG,
    depthWrite: false, depthTest: false, fog: false, blending: THREE.AdditiveBlending, transparent: false,
  });
  const stars = new THREE.Points(starGeo, starMat);
  stars.name = "cer-stele";
  stars.renderOrder = SKY_ORDER + 1;

  const planetU = { uMap: { value: planetTexture() }, uBright: { value: 1 }, uLow: { value: 0 } };
  const planetMat = new THREE.ShaderMaterial({
    uniforms: planetU, vertexShader: PLANET_VERT, fragmentShader: PLANET_FRAG,
    depthWrite: false, depthTest: false, fog: false,
  });
  const planet = new THREE.Mesh(new THREE.SphereGeometry(1, 64, 32), planetMat);
  planet.name = "cer-nibiru";
  planet.renderOrder = SKY_ORDER + 2;
  planet.rotation.set(0.35, 0, 0.2);

  for (const o of [dome, stars, planet]) { o.frustumCulled = false; o.userData.noShadow = true; o.castShadow = false; o.receiveShadow = false; }
  sky.add(dome, stars, planet);
  scene.add(sky);

  // --- shadow box ---
  const lightCam = new THREE.OrthographicCamera();
  const full = { x0: 0, x1: 0, y0: 0, y1: 0 };
  const tmp = new THREE.Vector3();
  const project = (p: THREE.Vector3) => tmp.copy(p).applyMatrix4(lightCam.matrixWorldInverse);
  let fitKey = "";
  /** Orients the light for the current key direction and sets the box over the whole frame. */
  const aimLight = (dirWorld: THREE.Vector3) => {
    const D = 2500 * U;
    sun.target.position.copy(centre);
    sun.position.copy(centre).addScaledVector(dirWorld, D);
    sun.updateMatrixWorld(true);
    sun.target.updateMatrixWorld(true);
    lightCam.position.copy(sun.position);
    lightCam.lookAt(centre);
    lightCam.updateMatrixWorld(true);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity, z0 = Infinity, z1 = -Infinity;
    for (const p of framePts) {
      const q = project(p);
      x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y); z0 = Math.min(z0, q.z); z1 = Math.max(z1, q.z);
    }
    const m = 30 * U;
    Object.assign(full, { x0: x0 - m, x1: x1 + m, y0: y0 - m, y1: y1 + m });
    const c = sun.shadow.camera;
    c.near = Math.max(1, -z1 - 200 * U);
    c.far = -z0 + 200 * U;
    setBox(full.x0, full.x1, full.y0, full.y1);
  };
  const setBox = (x0: number, x1: number, y0: number, y1: number) => {
    const key = `${x0.toFixed(2)}|${x1.toFixed(2)}|${y0.toFixed(2)}|${y1.toFixed(2)}`;
    if (key === fitKey) return;
    fitKey = key;
    const c = sun.shadow.camera;
    c.left = x0; c.right = x1; c.bottom = y0; c.top = y1;
    c.updateProjectionMatrix();
  };
  /** Shrinks the box to what the camera sees (sharper shadows up close), snapped so it does not shimmer. */
  const ndc = [[-1, -1], [1, -1], [1, 1], [-1, 1], [0, -1], [0, 1]] as const;
  const ray = new THREE.Vector3(), camPos = new THREE.Vector3(), pt = new THREE.Vector3();
  const fitToCamera = (camera: THREE.PerspectiveCamera) => {
    camera.updateMatrixWorld();
    camPos.setFromMatrixPosition(camera.matrixWorld);
    const hgt = Math.max(0.5 * U, camPos.y - groundY);
    const maxD = Math.max(700 * U, hgt * 4);
    let x0 = Infinity, x1 = -Infinity, y0 = Infinity, y1 = -Infinity;
    const add = (p: THREE.Vector3) => {
      for (const h of [0, frameTop * U]) {
        pt.copy(p).setY(groundY + h);
        const q = project(pt);
        x0 = Math.min(x0, q.x); x1 = Math.max(x1, q.x); y0 = Math.min(y0, q.y); y1 = Math.max(y1, q.y);
      }
    };
    add(camPos);
    for (const [nx, ny] of ndc) {
      ray.set(nx, ny, 0.5).unproject(camera).sub(camPos).normalize();
      const flat = Math.hypot(ray.x, ray.z) || 1e-6;
      let dist = ray.y < -1e-4 ? (hgt / -ray.y) * flat : maxD;
      dist = Math.min(dist, maxD);
      add(pt.set(camPos.x + (ray.x / flat) * dist, groundY, camPos.z + (ray.z / flat) * dist).clone());
    }
    x0 = Math.max(x0, full.x0); x1 = Math.min(x1, full.x1); y0 = Math.max(y0, full.y0); y1 = Math.min(y1, full.y1);
    if (!(x1 > x0 && y1 > y0)) { setBox(full.x0, full.x1, full.y0, full.y1); return; }
    // sizes in steps of 20 %, centre on whole texels
    const q = (s: number) => Math.min(Math.pow(1.2, Math.ceil(Math.log(Math.max(s, 40 * U)) / Math.log(1.2))), 1e9);
    const w = Math.min(q(x1 - x0), full.x1 - full.x0), h = Math.min(q(y1 - y0), full.y1 - full.y0);
    const tx = w / sun.shadow.mapSize.x, ty = h / sun.shadow.mapSize.y;
    const cx = Math.round((x0 + x1) / 2 / tx) * tx, cy = Math.round((y0 + y1) / 2 / ty) * ty;
    setBox(cx - w / 2, cx + w / 2, cy - h / 2, cy + h / 2);
  };

  // --- moods ---
  const nibiru = new THREE.Vector3(1, 0, 0).transformDirection(festival.matrixWorld);
  let planetDir = new THREE.Vector3(1, 0, 0);
  let planetRadius = 0;

  const apply = (def: MoodDef, keyDirLocal: THREE.Vector3) => {
    const keyDir = toWorldDir(keyDirLocal);
    hemi.color.set(def.hemiSky);
    hemi.groundColor.set(def.hemiGround);
    hemi.intensity = def.hemi;
    sun.color.set(def.key);
    sun.intensity = def.keyI;
    sun.shadow.intensity = def.shadow;
    aimLight(keyDir);

    const horizon = lin(def.horizon), toward = lin(def.horizonToward);
    const glowCol = new THREE.Color(Math.max(0, toward.r - horizon.r), Math.max(0, toward.g - horizon.g), Math.max(0, toward.b - horizon.b));
    haze.uHzBase.value.copy(horizon);
    haze.uHzGlow.value.copy(glowCol);
    haze.uHzStreak.value.copy(toward).multiplyScalar(def.streak);
    haze.uSkyZen.value.copy(lin(def.zenith));
    domeU.uMid.value.copy(lin(def.mid));
    domeU.uUpper.value.copy(lin(def.upper));
    domeU.uHalo.value.copy(lin(def.halo));
    if (def.planet) {
      planetDir = toWorldDir(dirOf(def.planet.az, def.planet.el));
      planetRadius = def.planet.radius * DEG;
      haze.uHzSun.value.copy(planetDir);
      haze.uHzDisc.value.set("#e8529f").multiplyScalar(def.planet.bright * 0.8);
      haze.uHzDiscCos.value = Math.cos(planetRadius);
      domeU.uDiscRad.value = planetRadius;
      planetU.uBright.value = def.planet.bright;
      planetU.uLow.value = def.planet.el < 10 ? 1 : 0;
      nibiru.copy(planetDir);
    } else {
      planetRadius = 0;
      haze.uHzSun.value.copy(keyDir);
      haze.uHzDisc.value.setRGB(0, 0, 0);
      haze.uHzDiscCos.value = 1;
      domeU.uDiscRad.value = 0;
      nibiru.copy(toWorldDir(dirOf(MOODS.apus.planet!.az, MOODS.apus.planet!.el)));
    }
    planet.visible = !!def.planet;
    starU.uStars.value = def.stars;
    stars.visible = def.stars > 0;
    api.sky.copy(horizon);
    api.night = def.night;
    setGlow(def.glow);
    setEnvNight(def.glow);
  };

  /** The sun of the day by hour (the same path as before the moods: east, south at noon, west). */
  const daySun = (h: number) => {
    const e = Math.sin((Math.PI * (h - 5.75)) / 15);
    const arc = Math.min(Math.PI, Math.max(0, (Math.PI * (h - 5.75)) / 15));
    const el = Math.max(0.16, e) * 1.15;
    const east = Math.cos(arc), north = -0.55 * Math.sin(arc) - 0.1;
    return new THREE.Vector3(east, 0, -north).normalize().multiplyScalar(Math.cos(el)).setY(Math.sin(el));
  };

  const api: Lighting = {
    mood: "zi",
    sky: lin(MOODS.zi.horizon),
    night: 0,
    nibiru,
    setMood(mood) {
      const def = MOODS[mood] ?? MOODS.zi;
      api.mood = MOODS[mood] ? mood : "zi";
      apply(def, api.mood === "zi" ? daySun(13) : dirOf(def.keyAz, def.keyEl));
    },
    setHour(hour) {
      const h = ((hour % 24) + 24) % 24;
      if (h >= 7.5 && h < 19.25) {
        api.mood = "zi";
        apply(MOODS.zi, daySun(h));
      } else api.setMood(h >= 19.25 && h < 21.5 ? "apus" : "noapte");
    },
    update(camera, tSeconds) {
      const cam = camera as THREE.PerspectiveCamera;
      if (!cam.isPerspectiveCamera) {
        sky.visible = false; // a map from above shows the ground only
        setBox(full.x0, full.x1, full.y0, full.y1);
        return;
      }
      sky.visible = true;
      cam.updateMatrixWorld();
      camPos.setFromMatrixPosition(cam.matrixWorld);
      const R = cam.far * 0.6;
      dome.position.copy(camPos);
      dome.scale.setScalar(R);
      stars.position.copy(camPos);
      stars.scale.setScalar(R * 0.97);
      stars.rotation.y = tSeconds * 0.002;
      if (planet.visible) {
        const d = R * 0.9;
        planet.position.copy(camPos).addScaledVector(planetDir, d);
        planet.scale.setScalar(d * Math.sin(planetRadius));
        planet.rotation.y = 0.6 + tSeconds * 0.01;
      }
      starU.uTime.value = tSeconds;
      starU.uPixel.value = Math.max(1, (typeof window !== "undefined" ? window.devicePixelRatio : 1) || 1);
      fitToCamera(cam);
    },
    dispose() {
      scene.remove(hemi, sun, sun.target, sky);
      sun.shadow.map?.dispose();
      hemi.dispose();
      sun.dispose();
      dome.geometry.dispose();
      domeMat.dispose();
      starGeo.dispose();
      starMat.dispose();
      planet.geometry.dispose();
      planetMat.dispose();
    },
  };
  api.setMood("zi");
  return api;
}

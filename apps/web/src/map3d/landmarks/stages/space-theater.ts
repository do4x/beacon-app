// nib-405 Nibiru Space Theater and nib-004 Mina Square.
// Space Theater, after the photos "space-theater-crowd.webp" (night, from the front) and the evening drone shot
// "Captură de ecran 2026-12-12 172131.png": a very wide white screen wall with a white title band carrying
// "NIBIRU SPACE THEATER" in red neon between blue neon lines, side pillars stacked with red/pink neon bars, a low stage
// with a white DJ booth, black light towers, and (official description) five rows of coloured seats. The screen stands
// on the west edge of the official footprint, right in front of the east wall of Mina Square, and faces east-south-east.
// Mina Square is a P+2 building (official data: 10 m) on its own official contour behind the screen; no real photo
// shows it clearly, so its look (light grey box, a painted mural on the west facade towards Kent) follows the official
// 3D screenshots 29 and 31.
import * as THREE from "three";
import { buildingBox, frontEdge, frontGroup } from "../../frame.ts";
import { box, canvasTexture, glow, mat, rand, truss } from "../../kit.ts";
import type { Building, BuildCtx, LandmarkDef } from "../../types.ts";
import { V, along, bars, dots, panel, put } from "./common.ts";
import type { Seg } from "./common.ts";

// ---------- textures ----------

/** Side pillar of the screen: stacked horizontal red / pink neon bars on a dark frame, violet edges. */
function pillarTexture(): THREE.CanvasTexture {
  return canvasTexture("stages|st-pillar", 64, 512, (g, w, h) => {
    g.fillStyle = "#1a0a1c";
    g.fillRect(0, 0, w, h);
    for (let y = 6; y < h - 4; y += 13) {
      g.fillStyle = (y / 13) % 3 < 1 ? "#ff5aa8" : "#ff2a3c";
      g.fillRect(10, y, w - 20, 6);
      g.fillStyle = "rgba(255,230,240,0.85)";
      g.fillRect(14, y + 2, w - 28, 2);
    }
    g.fillStyle = "#8a4dff";
    g.fillRect(0, 0, 5, h);
    g.fillRect(w - 5, 0, 5, h);
  });
}

/** The title band: red neon letters on a white band, blue neon lines above and below. */
function titleTexture(): THREE.CanvasTexture {
  return canvasTexture("stages|st-title", 2048, 160, (g, w, h) => {
    g.fillStyle = "#ece8f4";
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#2f6bff";
    g.fillRect(0, 0, w, 12);
    g.fillRect(0, h - 12, w, 12);
    g.textAlign = "center";
    g.textBaseline = "middle";
    g.font = "800 112px Arial, Helvetica, sans-serif";
    (g as unknown as { letterSpacing: string }).letterSpacing = "10px";
    g.lineJoin = "round";
    g.lineWidth = 14;
    g.strokeStyle = "#ff2a3c";
    g.strokeText("NIBIRU SPACE THEATER", w / 2, h / 2 + 4);
    g.lineWidth = 5;
    g.strokeStyle = "#ffd6dc";
    g.strokeText("NIBIRU SPACE THEATER", w / 2, h / 2 + 4);
  });
}

/** Projection on the screen: a pink-red field with white paint splashes, as in the night photo. */
function screenTexture(): THREE.CanvasTexture {
  return canvasTexture("stages|st-screen", 1024, 256, (g, w, h) => {
    const grad = g.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, "#e2537a");
    grad.addColorStop(0.5, "#f07a9a");
    grad.addColorStop(1, "#d84a72");
    g.fillStyle = grad;
    g.fillRect(0, 0, w, h);
    const r = rand(405);
    g.fillStyle = "rgba(255,246,250,0.92)";
    for (let i = 0; i < 70; i++) {
      const x = w * (0.18 + 0.64 * r()), y = h * (0.2 + 0.7 * r()), s = 6 + r() * 34;
      g.beginPath();
      g.ellipse(x, y, s * (1 + r()), s * (0.5 + r() * 0.6), r() * Math.PI, 0, Math.PI * 2);
      g.fill();
    }
    for (let i = 0; i < 40; i++) {
      g.beginPath();
      g.arc(w * r(), h * r(), 2 + r() * 5, 0, Math.PI * 2);
      g.fill();
    }
  });
}

/** Mural on the west facade of Mina Square (official 3D map): sky gradient, pink sun, navy pillars, green blocks. */
function muralTexture(): THREE.CanvasTexture {
  return canvasTexture("stages|mina-mural", 1024, 224, (g, w, h) => {
    const sky = g.createLinearGradient(0, 0, 0, h);
    sky.addColorStop(0, "#6ec0ec");
    sky.addColorStop(1, "#d8ecf8");
    g.fillStyle = sky;
    g.fillRect(0, 0, w, h);
    g.fillStyle = "#e0359a";
    g.beginPath();
    g.arc(w * 0.62, h * 0.42, h * 0.26, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#1d2a5a";
    for (let i = 0; i < 9; i++) g.fillRect(40 + i * 118, h * 0.3, 18, h * 0.7);
    g.fillRect(0, h * 0.24, w, 12);
    g.fillStyle = "#2fa36b";
    const r = rand(4);
    for (let i = 0; i < 14; i++) g.fillRect(r() * w, h * (0.7 + 0.2 * r()), 30 + r() * 60, h);
    g.fillStyle = "#ffffff";
    g.font = "800 40px Arial, Helvetica, sans-serif";
    g.textAlign = "left";
    g.textBaseline = "middle";
    g.fillText("MINA SQUARE", 40, h * 0.12);
  });
}

// ---------- nib-405 Nibiru Space Theater ----------

/** Heights from the photo (wall width : height ≈ 3.3 : 1 over the 38 m footprint). */
const TOP = 11.5, BAND0 = 8.7, SCREEN0 = 0.35;

function buildSpaceTheater(b: Building, _ctx: BuildCtx): THREE.Object3D {
  const bx = buildingBox(b);
  // the east edge looks over the plaza; the screen stands on the opposite (west) edge and faces it
  const front = frontEdge(b.poligon, bx.ang, [0.94, -0.342]);
  const g = frontGroup(front);
  const D = bx.lenShort, Ws = Math.min(bx.lenLong - 1.2, 37.6), half = Ws / 2;
  const back = -D, face = -D + 0.7; // the wall stands in the first 0.7 m of the footprint
  const frame = mat("#e9e9ec", { rough: 0.6 }), dark = mat("#17171b", { rough: 0.8 }), black = mat("#111114", { rough: 0.6, metal: 0.3 });

  // the wall body, the screen, the title band with its neon lines
  g.add(put(box(Ws, TOP, 0.7, frame), 0, 0, back + 0.35));
  g.add(put(panel(Ws - 2.2, BAND0 - SCREEN0 - 0.25, glow("#ffffff", 1.0, { map: screenTexture() })), 0, SCREEN0 + (BAND0 - SCREEN0 - 0.25) / 2, face + 0.02));
  g.add(put(panel(Ws - 2.4, TOP - BAND0 - 0.5, glow("#ffffff", 1.1, { map: titleTexture() })), 0, BAND0 + (TOP - BAND0 - 0.5) / 2 + 0.05, face + 0.04));
  const blue = glow("#3a6dff", 2.0);
  for (const y of [BAND0 - 0.05, TOP - 0.25]) g.add(put(box(Ws - 2.0, 0.12, 0.12, blue), 0, y, face + 0.08));
  // side pillars with the neon bars (front and inner side), violet edges
  const pil = glow("#ffffff", 1.4, { map: pillarTexture() });
  for (const s of [-1, 1]) {
    const x = s * (half - 0.55);
    g.add(put(box(1.1, TOP + 0.2, 1.3, dark), x, 0, back + 0.65));
    g.add(put(panel(0.95, TOP - 0.2, pil), x, TOP / 2 + 0.1, face + 0.62));
    const side = panel(1.1, TOP - 0.2, pil);
    side.rotation.y = -s * Math.PI / 2;
    g.add(put(side, x - s * 0.56, TOP / 2 + 0.1, face + 0.05));
  }
  // dark roof of the wall and a lip at the top (seen in the drone shot)
  g.add(put(box(Ws + 0.2, 0.25, 1.4, dark), 0, TOP, back + 0.7));
  const edge: THREE.Vector3[] = along([V(-half, TOP + 0.3, face + 0.7), V(half, TOP + 0.3, face + 0.7)], 1.2);

  // low stage with the white DJ booth in the middle of the screen
  const stZ = face + 1.0;
  g.add(put(box(10, 0.5, 2.0, dark), 0, 0, stZ));
  g.add(put(box(2.8, 1.05, 0.9, mat("#f2f3f5", { rough: 0.4 })), 0, 0.5, stZ + 0.1));
  g.add(put(box(2.6, 0.06, 0.7, black), 0, 1.55, stZ + 0.05));
  for (const x of [-4.2, 4.2]) g.add(put(box(0.8, 0.9, 0.7, black), x, 0.5, stZ));

  // four black light towers (official layout), heads lit at the top
  const steel = mat("#1d1e22", { rough: 0.5, metal: 0.5 });
  const heads: THREE.Vector3[] = [];
  for (const [x, z] of [[-(bx.lenLong / 2 - 0.5), face + 2.4], [bx.lenLong / 2 - 0.5, face + 2.4], [-(bx.lenLong / 2 - 0.5), -0.6], [bx.lenLong / 2 - 0.5, -0.6]] as [number, number][]) {
    g.add(truss(V(x, 0, z), V(x, 7.5, z), 0.45, steel));
    g.add(put(box(1.2, 0.12, 1.2, steel), x, 7.4, z));
    for (const ox of [-0.35, 0.35]) heads.push(V(x + ox, 7.25, z + 0.3));
  }
  g.add(dots(heads, 0.16, "#f4f0ff", 2.6));

  // five rows of coloured seats (cubes) facing the screen
  const seatCols = [mat("#2ec4c4", { rough: 0.7 }), mat("#e8681c", { rough: 0.7 }), mat("#f0c018", { rough: 0.7 }), mat("#7cc6f0", { rough: 0.7 })];
  for (let k = 0; k < 5; k++) {
    const z = face + 3.6 + 1.6 * k;
    if (z > -0.4) break;
    for (let i = 0; i < 17; i++) g.add(put(box(0.45, 0.45, 0.45, seatCols[(i + k) % 4]), -16 + 2 * i, 0.06, z));
  }
  // dark deck with pink light strips (night photo), over the footprint in front of the wall
  g.add(put(box(bx.lenLong - 0.4, 0.06, -0.4 - face, mat("#26262b", { rough: 0.9 })), 0, 0, (face - 0.4) / 2));
  const strip = glow("#ff4fb0", 1.6);
  for (let k = 0; k < 4; k++) g.add(put(box(bx.lenLong - 2, 0.02, 0.08, strip), 0, 0.06, face + 2.6 + 2.2 * k));
  g.add(dots(edge, 0.1, "#ff3fd0", 2.2));
  return g;
}

export const spaceTheater: LandmarkDef = {
  build: buildSpaceTheater,
  sursa: "fotografii",
  nota: "Perete-ecran de 37,6 × 11,5 m (oficial 8,3 m; proporția lățime/înălțime ≈ 3,3 din fotografia de noapte), banda albă cu „NIBIRU SPACE THEATER” în neon roșu, stâlpi laterali cu neon, scenă joasă cu pupitru DJ alb. Ecranul stă pe latura vestică a conturului oficial, lipit de peretele estic al Mina Square, cu fața spre est-sud-est. Turnurile de lumini și cele 5 rânduri de scaune după descrierea și dispunerea oficială.",
};

// ---------- nib-004 Mina Square ----------

const MINA_H = 10;

function buildMina(b: Building, ctx: BuildCtx): THREE.Object3D {
  const bx = buildingBox(b);
  // the west facade looks towards Kent; the east wall carries the Space Theater screen
  const front = frontEdge(b.poligon, bx.ang, [-0.94, 0.342]);
  const g = frontGroup(front);
  const W = bx.lenLong, D = bx.lenShort, half = W / 2;
  const wallM = mat("#d9dad6", { rough: 0.85 }), band = mat("#b9bbb8", { rough: 0.8 }), roof = mat("#3a3c40", { rough: 0.95 });
  const glass = mat("#3c4a58", { rough: 0.2, metal: 0.4 });
  const body = MINA_H - 0.6;
  g.add(put(box(W, body, D, wallM), 0, 0, -D / 2));
  g.add(put(box(W - 0.6, 0.05, D - 0.6, roof), 0, body, -D / 2));
  // parapet
  for (const s of [-1, 1]) {
    g.add(put(box(W, 0.6, 0.25, wallM), 0, body, s < 0 ? -0.125 : -D + 0.125));
    g.add(put(box(0.25, 0.6, D, wallM), s * (half - 0.125), body, -D / 2));
  }
  // floor bands of the three storeys on every side
  for (const y of [3.3, 6.6]) {
    g.add(put(box(W + 0.08, 0.25, 0.08, band), 0, y, 0.0));
    g.add(put(box(W + 0.08, 0.25, 0.08, band), 0, y, -D));
    for (const s of [-1, 1]) g.add(put(box(0.08, 0.25, D + 0.08, band), s * half, y, -D / 2));
  }
  // west facade: the mural over the upper floors, shop fronts and glass doors on the ground floor
  g.add(put(panel(W - 1.0, body - 3.6, mat("#ffffff", { map: muralTexture(), rough: 0.8 })), 0, 3.6 + (body - 3.6) / 2, 0.03));
  for (let i = 0; i < 8; i++) {
    const x = -half + 2.8 + i * ((W - 5.6) / 7);
    g.add(put(panel(3.2, 2.6, glass), x, 1.35, 0.03));
    g.add(put(box(3.4, 0.12, 0.12, band), x, 2.7, 0.06));
  }
  // north and south ends: entrance doors and a window band per floor
  for (const s of [-1, 1]) {
    const end = new THREE.Group();
    end.position.set(s * (half + 0.03), 0, -D / 2);
    end.rotation.y = s * Math.PI / 2;
    end.add(put(panel(2.4, 2.4, glass), 0, 1.2, 0));
    for (const y of [4.8, 8.0]) end.add(put(panel(D - 2.4, 1.2, glass), 0, y, 0));
    g.add(end);
  }
  // roof plant
  const plant = mat("#8e9296", { rough: 0.6, metal: 0.3 });
  const r = rand(4004);
  for (let i = 0; i < 5; i++) g.add(put(box(1.6 + r() * 1.4, 1.1, 1.4, plant), -half + 5 + i * ((W - 10) / 4), body, -D / 2 + (r() - 0.5) * 3));
  const rails: Seg[] = [];
  rails.push([V(-half + 0.3, MINA_H + 0.5, -0.3), V(half - 0.3, MINA_H + 0.5, -0.3)]);
  g.add(bars(rails, 0.03, plant));
  // brand logo, on the west facade at the official height (the official panel hangs on the screen side,
  // where the real photos show only the Space Theater screen)
  const sign = ctx.logos.plane(b.id, 1.9, 1.9);
  if (sign) g.add(put(sign, Math.min(half - 2, 0), 7, 0.06));
  return g;
}

export const minaSquare: LandmarkDef = {
  build: buildMina,
  sursa: "capturi oficiale",
  aproximat: true,
  nota: "Clădire P+2 de 10 m pe conturul oficial (cutie gri deschis cu parapet, benzi de etaj, pictură murală pe fațada vestică, spre Kent, ca în harta 3D oficială). Peretele estic poartă ecranul Space Theater. Logo-ul oficial e mutat pe fațada vestică: în fotografii, pe partea ecranului se vede doar Space Theater. Fără fotografie clară a clădirii.",
};

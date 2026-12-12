// Small official props (data.recuzita): self-service totems, the ATM and the lockers. No real photo shows them;
// shapes and sizes follow the official 3D map (totem "h1" = low kiosk with a tilted screen, "v2" = upright
// double-sided screen; ATM; locker wall of 3 x 4 coloured doors). Origin on the ground, front (screen, doors) on +Z.
import * as THREE from "three";
import { box, canvasTexture, glow, mat, sign } from "../../kit.ts";
import type { BuildCtx } from "../../types.ts";

const DARK = "#20242c", PURPLE = "#6d28d9", BEZEL = "#10131a", SCREEN = "#2fd0e0";

function screenTex(title: string) {
  return canvasTexture(`attr|kiosk-screen|${title}`, 128, 192, (g, w, h) => {
    const gr = g.createLinearGradient(0, 0, 0, h);
    gr.addColorStop(0, "#1fb7d8"); gr.addColorStop(1, "#5ee6ef");
    g.fillStyle = gr; g.fillRect(0, 0, w, h);
    g.fillStyle = "#ffffff";
    g.font = "800 22px Arial, Helvetica, sans-serif";
    g.textAlign = "center";
    g.fillText(title, w / 2, 40);
    g.fillStyle = "rgba(255,255,255,0.85)";
    for (let i = 0; i < 3; i++) g.fillRect(18, 70 + i * 34, w - 36, 22);
  });
}

/** Low kiosk with a tilted touch screen (official model "h1"), ~1.1 m. */
export function totemH1(ctx: BuildCtx, logoId: string, label: string): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.8, 0.9, 0.6, mat(DARK)));
  const top = box(0.92, 0.08, 0.72, mat(PURPLE));
  top.position.y = 0.88;
  g.add(top);
  const head = new THREE.Group();
  head.position.set(0, 0.98, 0.03);
  head.rotation.x = 0.42; // screen tilted towards the user in front (+Z)
  const bez = box(0.82, 0.05, 0.6, mat(BEZEL));
  head.add(bez);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.7, 0.48), glow("#ffffff", 0.8, { map: screenTex(label) }));
  scr.rotation.x = -Math.PI / 2;
  scr.position.y = 0.052;
  head.add(scr);
  g.add(head);
  const logo = ctx.logos.plane(logoId, 0.66, 0.5);
  const front = logo ?? sign(label, 0.66, 0.22, { bg: PURPLE });
  front.position.set(0, 0.5, 0.305);
  g.add(front);
  return g;
}

/** Upright double-sided screen totem (official model "v2"), ~1.95 m. */
export function totemV2(ctx: BuildCtx, logoId: string, label: string): THREE.Group {
  const g = new THREE.Group();
  g.add(box(0.9, 0.12, 0.6, mat("#33373f")));
  const body = box(0.72, 1.78, 0.44, mat(DARK));
  body.position.y = 0.07;
  g.add(body);
  const top = box(0.82, 0.1, 0.52, mat(PURPLE));
  top.position.y = 1.84;
  g.add(top);
  for (const s of [1, -1]) {
    const bz = box(0.58, 0.92, 0.06, mat(BEZEL));
    bz.position.set(0, 0.78, s * 0.225);
    g.add(bz);
    const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.78), glow("#ffffff", 0.8, { map: screenTex(label) }));
    scr.position.set(0, 1.24, s * 0.256);
    if (s < 0) scr.rotation.y = Math.PI;
    g.add(scr);
    const logo = ctx.logos.plane(logoId, 0.5, 0.24) ?? sign(label, 0.5, 0.18, { bg: PURPLE });
    logo.position.set(0, 0.42, s * 0.222);
    if (s < 0) logo.rotation.y = Math.PI;
    g.add(logo);
  }
  return g;
}

/** Free-standing ATM, ~2.2 m (dark body, lit screen, pink top light). */
export function atm(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(1.1, 0.12, 0.75, mat("#24272d")));
  const body = box(0.9, 1.86, 0.52, mat("#394650"));
  body.position.y = 0.12;
  g.add(body);
  const face = box(0.8, 1.7, 0.03, mat("#4b5d72"));
  face.position.set(0, 0.2, 0.27);
  g.add(face);
  const scr = new THREE.Mesh(new THREE.PlaneGeometry(0.5, 0.34), glow("#ffffff", 0.8, { map: screenTex("ATM") }));
  scr.position.set(0, 1.5, 0.29);
  g.add(scr);
  const pad = box(0.46, 0.05, 0.16, mat("#1b2130"));
  pad.position.set(0, 1.12, 0.36);
  g.add(pad);
  const hood = box(0.98, 0.2, 0.6, mat("#1b2130"));
  hood.position.y = 1.98;
  g.add(hood);
  const lamp = box(0.72, 0.12, 0.03, glow("#ec4aa4", 1.2));
  lamp.position.set(0, 2.02, 0.31);
  g.add(lamp);
  const label = sign("ATM", 0.5, 0.16, { bg: null, fg: "#ffffff" });
  label.position.set(0, 1.84, 0.291);
  g.add(label);
  return g;
}

/** Locker wall: 3 rows x 4 coloured doors, 2.4 x 1.85 m. */
export function locker(): THREE.Group {
  const g = new THREE.Group();
  g.add(box(2.5, 0.1, 0.61, mat("#24272d")));
  const body = box(2.4, 1.8, 0.55, mat("#323d4b"));
  body.position.y = 0.05;
  g.add(body);
  const cols = ["#2fd0e0", "#ec4aa4", "#f2a133", "#8b5cf6"];
  const dh = (1.8 - 0.16 - 0.24) / 3;
  for (let row = 0; row < 3; row++) {
    for (let c = 0; c < 4; c++) {
      const x = -0.8775 + 0.585 * c, y = 0.24 + row * (dh + 0.06);
      const door = box(0.525, dh, 0.04, mat(cols[c]));
      door.position.set(x, y, 0.295);
      g.add(door);
      const handle = box(0.06, 0.05, 0.05, mat("#11151d"));
      handle.position.set(x + 0.17, y + dh / 2, 0.33);
      g.add(handle);
    }
  }
  const label = sign("LOCKERE", 1.2, 0.16, { bg: null, fg: "#ffffff" });
  label.position.set(0, 1.74, 0.281);
  g.add(label);
  return g;
}

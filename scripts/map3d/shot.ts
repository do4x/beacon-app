// Renders views of the 3D festival scene to PNG files with the installed Chrome / Edge in headless mode
// (no dependencies). Several agents can run it at the same time: each run has its own port and browser profile.
//
//   node scripts/map3d/shot.ts --out <folder> [--only nib-350,nib-053] [--mood zi|apus|noapte] [--hour 13] [--w 1600 --h 900]
//        [--report file.json]  what was built: every object, its source, model errors, draw calls
//        [--measure]           adds to the report where each object really stands (measured on its vertices)
//        [--batch]             draw like the app does: static parts of all objects together, one mesh per material
//        --view "name=fata;id=nib-350"                          straight at the building's front
//        --view "name=lateral;id=nib-350;side=60;el=25;dist=90" turned 60° sideways, 25° above the horizon, 90 m away
//        --view "name=sus;id=nib-350;el=80;dist=120"
//        --view "name=punct;at=-152,97,5;az=200;el=15;dist=80"  look at an official point [east,north,height]; az = compass
//        --view "name=foto;pos=-160,140,1.7;look=-152,97,10;fov=60"   free camera (a real photo's viewpoint)
//        --view "name=plan;ortho=1500,300,3600,1800;scale=0.5"  top-down, a rectangle of the map image in pixels
//        --views views.json                                     the same as a JSON array of objects
//
// --only builds just those ids (plus the ground), which is much faster while working on one model.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startServer } from "./serve.ts";

const args = process.argv.slice(2);
const opt = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
const all = (name: string) => args.flatMap((a, i) => (a === `--${name}` ? [args[i + 1]] : []));
const NUM = new Set(["w", "h", "hour", "az", "side", "el", "dist", "fov", "scale"]);
const LIST = new Set(["at", "pos", "look", "ortho"]);

const parseView = (text: string) => {
  const v: Record<string, unknown> = {};
  for (const part of text.split(";")) {
    const eq = part.indexOf("=");
    if (eq < 0) continue;
    const k = part.slice(0, eq).trim(), val = part.slice(eq + 1).trim();
    v[k] = NUM.has(k) ? Number(val) : LIST.has(k) ? val.split(",").map(Number) : val;
  }
  return v;
};

const shots: Record<string, unknown>[] = all("view").map(parseView);
const viewsFile = opt("views");
if (viewsFile) shots.push(...(JSON.parse(fs.readFileSync(viewsFile, "utf8")) as Record<string, unknown>[]));
if (!shots.length) { console.error("Nicio vedere: folosește --view sau --views (vezi comentariul din capul fișierului)."); process.exit(2); }
for (const s of shots) {
  if (opt("w") && s.w == null) s.w = Number(opt("w"));
  if (opt("h") && s.h == null) s.h = Number(opt("h"));
  if (!s.name) s.name = `vedere-${shots.indexOf(s) + 1}`;
}
const outDir = path.resolve(opt("out") ?? ".map3d-shots");
const only = opt("only")?.split(",").filter(Boolean);
const timeoutMs = Number(opt("timeout") ?? 240) * 1000;

const browser = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
].find((p) => p && fs.existsSync(p));
if (!browser) { console.error("Nu găsesc Chrome sau Edge. Setează CHROME_PATH."); process.exit(2); }

let done: (code: number) => void = () => undefined;
const finished = new Promise<number>((r) => { done = r; });
const saved: string[] = [];
const server = await startServer({
  outDir,
  job: { shots, only, hour: opt("hour") ? Number(opt("hour")) : undefined, mood: opt("mood"), merge: !args.includes("--no-merge"), measure: args.includes("--measure"), batch: args.includes("--batch") },
  onShot: (name, file) => { saved.push(file); console.log(`  ${name}`); },
  onLog: (line) => console.log(line),
  onDone: (report) => {
    const r = report as { errors?: { id: string }[]; renderer?: { calls: number; triangles: number } } | null;
    if (r?.renderer) console.log(`[render] ultimul cadru: ${r.renderer.calls} apeluri de desen, ${r.renderer.triangles} triunghiuri`);
    if (opt("report")) fs.writeFileSync(path.resolve(opt("report")!), JSON.stringify(report, null, 1));
    done(r?.errors?.length ? 3 : 0);
  },
});

const profile = fs.mkdtempSync(path.join(os.tmpdir(), "nibiru-shot-"));
const child = spawn(browser, [
  "--headless=new", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions",
  "--mute-audio", "--hide-scrollbars", "--window-size=1280,800", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader",
  "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
  ...(args.includes("--software") ? ["--use-angle=swiftshader"] : []),
  `http://127.0.0.1:${server.port}/`,
], { stdio: "ignore" });

const timer = setTimeout(() => { console.error(`Timp depășit (${timeoutMs / 1000} s): pagina nu a terminat. Vezi mesajele de mai sus.`); done(1); }, timeoutMs);
const code = await finished;
clearTimeout(timer);
// Stop only the browser this script started (its whole process tree), then drop its temporary profile.
if (child.pid) {
  if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
  else child.kill("SIGKILL");
}
server.close();
for (let i = 0; i < 5; i++) {
  try { fs.rmSync(profile, { recursive: true, force: true }); break; } catch { await new Promise((r) => setTimeout(r, 300)); }
}
console.log(`${saved.length}/${shots.length} imagini în ${outDir}` + (code === 3 ? " (cu erori de model, vezi mai sus)" : ""));
process.exit(code === 3 ? 0 : code);

// Crowd prediction server (Python, LightGBM): `npm run predict`. First time on a computer: `npm run predict:setup`.
// `npm run dev` starts it too, once it is set up. The app works without it, only without predictions.
import { spawn, spawnSync } from "node:child_process";
import { existsSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const self = fileURLToPath(import.meta.url);
const root = path.resolve(path.dirname(self), "..");
const cwd = path.join(root, "beacon-model", "predictie");
const win = process.platform === "win32";
const python = path.join(cwd, ".venv", win ? "Scripts/python.exe" : "bin/python");

export function startPredictor() {
  if (!existsSync(python)) {
    console.log("[predict] predicții oprite: rulează o dată `npm run predict:setup`");
    return null;
  }
  // DEMO: --live-simulat fills the gaps between the camera scenes in beacon-model/heatmaps. With real cameras, drop it
  // and POST each snapshot to http://127.0.0.1:8770/live.
  const args = ["server.py", "--program", path.join(root, "timetables"), "--artisti", path.join(root, "artists"), "--live", "../heatmaps", "--live-simulat"];
  const p = spawn(python, args, { cwd, stdio: "inherit", env: { ...process.env, PYTHONIOENCODING: "utf8" } });
  p.on("error", (err) => console.log(`[predict] nu pornește: ${err.message}`));
  p.on("exit", (code) => { if (code) console.log(`[predict] s-a oprit (cod ${code}); aplicația merge fără predicții`); });
  return p;
}

function run(cmd, args) {
  const r = spawnSync(cmd, args, { cwd, stdio: "inherit" });
  if (r.error) console.error(`Nu pot porni ${cmd}. Instalează Python 3.11 sau mai nou.`);
  if (r.error || r.status) process.exit(1);
}

if (process.argv[1] && path.resolve(process.argv[1]) === self) {
  if (process.argv[2] === "setup") {
    if (!existsSync(python)) run(win ? "python" : "python3", ["-m", "venv", ".venv"]);
    run(python, ["-m", "pip", "install", "-r", "requirements.txt"]);
  } else {
    const p = startPredictor();
    if (!p) process.exit(1);
    p.on("exit", (code) => process.exit(code ?? 0));
    for (const s of ["SIGINT", "SIGTERM"]) process.on(s, () => p.kill());
  }
}

// Runs server + web dev servers (and the prediction server, once set up) in parallel (no extra deps).
import { spawn } from "node:child_process";
import { startPredictor } from "./predict.mjs";
const npm = process.platform === "win32" ? "npm.cmd" : "npm";
const procs = ["apps/server", "apps/web"].map((w) =>
  spawn(npm, ["run", "dev", "-w", w], { stdio: "inherit", shell: process.platform === "win32" }),
);
const predictor = startPredictor(); // optional: when it exits, the app keeps running
const stop = () => { procs.forEach((p) => p.kill()); predictor?.kill(); };
process.on("SIGINT", stop);
process.on("SIGTERM", stop);
procs.forEach((p) => p.on("exit", (code) => { if (code) { stop(); process.exit(code); } }));

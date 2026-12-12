// Opens one of the preview pages (scripts/map3d/preview/*.html) in the installed Chrome / Edge, headless, and waits
// until the page posts /__done. Used by render-2d.ts and check-2d.ts. No dependencies; every run has its own port
// and browser profile, so several can run at the same time.
import { spawn, spawnSync } from "node:child_process";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { startServer } from "./serve.ts";

export interface PageRun {
  /** Page path from the repo root, e.g. "/scripts/map3d/preview/render2d.html". */
  page: string;
  /** Served to the page at /__job. */
  job: unknown;
  /** Folder for the files the page posts to /__shot. */
  outDir: string;
  timeoutMs?: number;
  /** Force software rendering (SwiftShader). */
  software?: boolean;
  quiet?: boolean;
}

export interface PageResult {
  /** What the page posted to /__done (null on timeout). */
  report: unknown;
  /** Files written, in order. */
  saved: string[];
  timedOut: boolean;
}

const BROWSERS = [
  process.env.CHROME_PATH,
  "C:/Program Files/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Google/Chrome/Application/chrome.exe",
  "C:/Program Files (x86)/Microsoft/Edge/Application/msedge.exe",
  "C:/Program Files/Microsoft/Edge/Application/msedge.exe",
  "/usr/bin/google-chrome", "/usr/bin/chromium", "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
];

export async function runPage(o: PageRun): Promise<PageResult> {
  const browser = BROWSERS.find((p) => p && fs.existsSync(p));
  if (!browser) throw new Error("Nu găsesc Chrome sau Edge. Setează CHROME_PATH.");
  const saved: string[] = [];
  let finish: (r: { report: unknown; timedOut: boolean }) => void = () => undefined;
  const finished = new Promise<{ report: unknown; timedOut: boolean }>((r) => { finish = r; });
  const server = await startServer({
    outDir: o.outDir,
    job: o.job,
    onShot: (name, file) => { saved.push(file); if (!o.quiet) console.log(`  ${name}`); },
    onLog: (line) => console.log(line),
    onDone: (report) => finish({ report, timedOut: false }),
  });
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), "nibiru-2d-"));
  const child = spawn(browser, [
    "--headless=new", `--user-data-dir=${profile}`, "--no-first-run", "--no-default-browser-check", "--disable-extensions",
    "--mute-audio", "--hide-scrollbars", "--window-size=1280,800", "--ignore-gpu-blocklist", "--enable-unsafe-swiftshader",
    "--disable-background-timer-throttling", "--disable-renderer-backgrounding", "--disable-backgrounding-occluded-windows",
    ...(o.software ? ["--use-angle=swiftshader"] : []),
    `http://127.0.0.1:${server.port}${o.page}`,
  ], { stdio: "ignore" });
  const timer = setTimeout(() => finish({ report: null, timedOut: true }), o.timeoutMs ?? 600_000);
  const result = await finished;
  clearTimeout(timer);
  // Stop only the browser started here (its whole process tree), then drop its temporary profile.
  if (child.pid) {
    if (process.platform === "win32") spawnSync("taskkill", ["/pid", String(child.pid), "/T", "/F"], { stdio: "ignore" });
    else child.kill("SIGKILL");
  }
  server.close();
  for (let i = 0; i < 5; i++) {
    try { fs.rmSync(profile, { recursive: true, force: true }); break; } catch { await new Promise((r) => setTimeout(r, 300)); }
  }
  return { ...result, saved };
}

/** `--name value` from the command line. */
export const arg = (name: string): string | undefined => {
  const i = process.argv.indexOf(`--${name}`);
  return i >= 0 ? process.argv[i + 1] : undefined;
};

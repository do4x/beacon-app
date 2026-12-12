// SIMULATED CCTV plan on the official map: the files written by `npm run cameras:build` (data/cameras/*.json).
//   GET /api/cameras/scene | cameras | grid | report      (report = coverage_report.json)
//   GET /api/cameras/snapshot                             (crowd snapshot on these cameras: npm run cameras:snapshot)
//   GET /api/cameras/forecast?plus=10 | ?ts=2026-08-22T23:00   (snapshot format without polygons; plus=0 = now)
//   GET /api/cameras/forecast/status                      (nights that can be predicted)
// The plan files are read from disk on every request, so a new build shows up after a page refresh.
import { Router, type Response } from "express";
import { readFile } from "node:fs/promises";
import path from "node:path";
import { z } from "zod";
import { DATA_DIR } from "../env.ts";
import { ForecastError, getForecast, getForecastStatus } from "../forecast.ts";

const FILES: Record<string, string> = { scene: "scene.json", cameras: "cameras.json", grid: "grid.json", report: "coverage_report.json", snapshot: "snapshot.json" };

export const camerasRouter = Router();

const When = z.union([
  z.object({ ts: z.string().regex(/^\d{4}-\d\d-\d\dT\d\d:\d\d$/) }),
  z.object({ plus: z.coerce.number().int().min(0).max(14 * 24 * 60) }),
]);
async function answer(res: Response, load: () => Promise<unknown>) {
  try {
    res.json(await load());
  } catch (err) {
    if (!(err instanceof ForecastError)) throw err;
    res.status(err.status).json({ error: err.message });
  }
}
camerasRouter.get("/cameras/forecast/status", (_req, res) => answer(res, getForecastStatus));
camerasRouter.get("/cameras/forecast", (req, res) => { const at = When.parse(req.query); return answer(res, () => getForecast(at)); });

camerasRouter.get("/cameras/:name", async (req, res) => {
  const file = FILES[String(req.params.name).replace(/\.json$/, "")];
  if (!file) return void res.status(404).json({ error: "unknown file", available: Object.keys(FILES) });
  try {
    res.type("application/json").send(await readFile(path.join(DATA_DIR, "cameras", file), "utf8"));
  } catch {
    res.status(404).json({ error: `data/cameras/${file} lipsește: rulează \`npm run ${file === "snapshot.json" ? "cameras:snapshot" : "cameras:build"}\`` });
  }
});

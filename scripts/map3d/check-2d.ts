// Alignment check of the 2D satellite map. Opens preview/align2d.html in headless Chrome / Edge, which measures how the
// rendered image lines up with the official footprints and the CCTV grid (see align2d.ts for the four measurements),
// and writes the review crops + a JSON with the numbers.
//
//   node scripts/map3d/check-2d.ts [--ids nib-350,nib-156,nib-006,nib-189,nib-117] [--out <folder>] [--diag <folder>]
// (--diag saves, per place, an image of the model silhouette (red) against the footprint (cyan) in that folder)
//
// Run it after `node scripts/map3d/render-2d.ts` (it reads apps/web/public/map/nibiru-satelit-2026.webp).
// Default output folder: D:\Hackstage AI\inventar_harta\verificare\ (aliniere-2d-<id>.png, aliniere-2d.json).
// Exit code 1 if the pipeline (A), the saved image (C) or the georeference (D) is off by one pixel or more. B (how well the
// 3D model fills its official footprint) is reported but is a modelling matter, not an alignment one.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { arg, runPage } from "./headless.ts";
import { ROOT } from "./serve.ts";

const IDS = (arg("ids") ?? "nib-350,nib-156,nib-006,nib-189,nib-117").split(",").map((s) => s.trim()).filter(Boolean);
const outDir = path.resolve(arg("out") ?? "D:/Hackstage AI/inventar_harta/verificare");
const diagOut = arg("diag") ? path.resolve(arg("diag")!) : null;
const image = "/map/nibiru-satelit-2026.webp";
if (!fs.existsSync(path.join(ROOT, "apps/web/public", image))) { console.error(`Lipsește ${image}: rulează întâi node scripts/map3d/render-2d.ts`); process.exit(1); }
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nibiru-aliniere-"));
console.log(`Verific alinierea pentru ${IDS.join(", ")}…`);
const res = await runPage({ page: "/scripts/map3d/preview/align2d.html", job: { ids: IDS, image, diag: !!diagOut }, outDir: tmp, timeoutMs: Number(arg("timeout") ?? 300) * 1000, quiet: true });

interface Result {
  id: string; nume: string;
  footprint: { area_m2: number };
  flat: { dx: number; dy: number; area_ratio: number };
  model: { dx: number; dy: number; bbox_dx: number; bbox_dy: number; iou: number; footprint_covered: number; outside_of_footprint: number; area_ratio: number; empty: boolean };
  saved: { sx: number; sy: number; mad_at_0: number; mad_best: number; flat_crop: boolean };
}
interface Report { ok: boolean; error?: string; imageSize: { width: number; height: number }; frameOk: boolean; georef: { max_diff_px: number; points: number; same_transform_as_scene: boolean }; grid: unknown; results: Result[] }
const report = res.report as Report | null;
let code = 0;
if (res.timedOut || !report?.ok) {
  console.error(res.timedOut ? "Timp depășit: pagina nu a terminat verificarea." : `Verificarea a eșuat: ${report?.error ?? "fără raport"}`);
  code = 1;
} else {
  fs.mkdirSync(outDir, { recursive: true });
  for (const f of res.saved) {
    const name = path.basename(f);
    if (name.startsWith("diag-")) { if (diagOut) { fs.mkdirSync(diagOut, { recursive: true }); fs.copyFileSync(f, path.join(diagOut, name)); } } else fs.copyFileSync(f, path.join(outDir, name));
  }
  fs.writeFileSync(path.join(outDir, "aliniere-2d.json"), JSON.stringify(report, null, 2));
  const n = (v: number, d = 3) => v.toFixed(d).padStart(d + 4);
  console.log(`Imagine ${report.imageSize.width} x ${report.imageSize.height} px, cadrul extins ${report.frameOk ? "se potrivește" : "NU se potrivește"} cu festival-scene.json.`);
  console.log(`Georeferința aplicației (makeGeoref) vs transformarea oficială: ${report.georef.max_diff_px} px max pe ${report.georef.points} colțuri; aceleași numere ca în scenă: ${report.georef.same_transform_as_scene}.`);
  console.log("\nA = conducta de randare (placă plată cu conturul oficial vs același contur prin toPx), decalajul centrelor, px de hartă");
  console.log("B = modelul 3D (siluetă fără umbre vs contur): decalajul centrelor, cât din contur acoperă și cât depășește el conturul (în % din aria conturului)");
  console.log("C = imaginea salvată vs o randare nouă a aceluiași decupaj: deplasarea cu potrivirea cea mai bună (±3 px) și diferența medie MAD (0..255)");
  console.log("id         A dx    A dy |  B dx    B dy  acoperă depășește |  C dx    C dy   MAD(0)  MAD(min)");
  for (const r of report.results) {
    console.log(`${r.id}  ${n(r.flat.dx)} ${n(r.flat.dy)} | ${n(r.model.dx, 2)} ${n(r.model.dy, 2)}  ${(r.model.footprint_covered * 100).toFixed(0).padStart(5)}%  ${(r.model.outside_of_footprint * 100).toFixed(0).padStart(7)}% | ${n(r.saved.sx, 2)} ${n(r.saved.sy, 2)}  ${r.saved.mad_at_0.toFixed(2).padStart(6)}  ${r.saved.mad_best.toFixed(2).padStart(6)}${r.saved.flat_crop ? "  (decupaj fără contrast)" : ""}  ${r.nume}`);
    const bad = [r.flat.dx, r.flat.dy, r.saved.sx, r.saved.sy].some((v) => !(Math.abs(v) < 1));
    if (bad) { code = 1; console.log(`   ^ ${r.id}: un decalaj ajunge la 1 px sau mai mult`); }
  }
  if (!(report.georef.max_diff_px < 0.01) || !report.frameOk || !report.georef.same_transform_as_scene) code = 1;
  console.log(`\nImaginile și ${path.join(outDir, "aliniere-2d.json")} au fost scrise.`);
}
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(code);

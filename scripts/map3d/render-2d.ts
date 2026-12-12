// Renders the 2D "satellite" map of the festival from the 3D scene: an orthographic view from straight above, in
// daylight (13:00) with soft shadows, over the extended frame of the map image (x -864..3840, y -1344..2016 in the
// app's image pixels, 1 output pixel per image pixel), so it overlays exactly on the 3D coordinates, the POIs and the
// heatmap grid. The scene is rendered in tiles at `--ss` times the final size, scaled down and encoded as WebP by the
// installed Chrome / Edge (headless); no dependencies.
//
//   node scripts/map3d/render-2d.ts [--ss 3] [--quality 0.88] [--hour 13] [--shadow 0..1] [--out <file.webp>] [--timeout 600]
//
// Output: apps/web/public/map/nibiru-satelit-2026.webp. Run it again whenever the 3D models change;
// `node scripts/map3d/check-2d.ts` then verifies the alignment.
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import { arg, runPage } from "./headless.ts";
import { ROOT } from "./serve.ts";

const out = path.resolve(arg("out") ?? path.join(ROOT, "apps/web/public/map/nibiru-satelit-2026.webp"));
const num = (name: string) => (arg(name) == null ? undefined : Number(arg(name)));
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), "nibiru-satelit-"));
const t0 = Date.now();
console.log("Randez harta 2D tip satelit din scena 3D…");
const res = await runPage({
  page: "/scripts/map3d/preview/render2d.html",
  job: { ss: num("ss") ?? 3, quality: num("quality") ?? 0.88, hour: num("hour") ?? 13, shadow: num("shadow"), name: "satelit.webp" },
  outDir: tmp,
  timeoutMs: (num("timeout") ?? 600) * 1000,
  software: process.argv.includes("--software"),
  quiet: true,
});
const report = res.report as { ok?: boolean; error?: string; width?: number; height?: number; tiles?: number; ss?: number; objects?: number; errors?: string[]; renderMs?: number; encodeMs?: number; gpu?: string } | null;
const file = path.join(tmp, "satelit.webp");
let code = 0;
if (res.timedOut || !report?.ok || !fs.existsSync(file)) {
  console.error(res.timedOut ? "Timp depășit: pagina nu a terminat randarea." : `Randarea a eșuat: ${report?.error ?? "fără imagine"}`);
  code = 1;
} else {
  fs.mkdirSync(path.dirname(out), { recursive: true });
  fs.copyFileSync(file, out);
  if (report.errors?.length) console.log(`Atenție: ${report.errors.length} modele au căzut pe varianta generică: ${report.errors.join(", ")}`);
  console.log(`${path.relative(ROOT, out)}: ${report.width} x ${report.height} px, ${fs.statSync(out).size} octeți`);
  console.log(`${report.objects} obiecte, ${report.tiles} bucăți la ${report.ss}x, randare ${report.renderMs} ms, WebP ${report.encodeMs} ms, total ${((Date.now() - t0) / 1000).toFixed(1)} s (${report.gpu})`);
}
fs.rmSync(tmp, { recursive: true, force: true });
process.exit(code);

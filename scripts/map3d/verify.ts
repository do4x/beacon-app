// Final check of the rebuilt maps, in one command (no dependencies):
//
//   node scripts/map3d/verify.ts --out <folder> [--photos <folder with the real photos>] [--mood zi]
//
// It writes into <folder>:
//   randari/…png            the 3D scene rendered from the viewpoint of every real photo (data/map3d/photo-poses.json)
//   raport-scena.json       what the scene built: every object, its source, where it really stands (measured)
//   tabel-poi.md            one row per official structure: in 3D, in 2D, position checked, source of its look, pin
//   index.html              the photos next to the renders, the table, and the 2D alignment crops when they exist
//
// "Position checked" is a measurement, not a promise: the base of each built model (its vertices under 0.6 m) is
// compared with the official footprint, and the distance between the two centres is printed in metres.
import { spawnSync } from "node:child_process";
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const repo = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
const args = process.argv.slice(2);
const opt = (name: string) => { const i = args.indexOf(`--${name}`); return i >= 0 ? args[i + 1] : undefined; };
if (!opt("out")) { console.error("Lipsește --out <folder>."); process.exit(2); }
const outDir = path.resolve(opt("out")!);
const photosDir = opt("photos") ? path.resolve(opt("photos")!) : null;
const mood = opt("mood") ?? "zi";
fs.mkdirSync(path.join(outDir, "randari"), { recursive: true });

const readJson = <T>(file: string): T | null => { try { return JSON.parse(fs.readFileSync(file, "utf8")) as T; } catch { return null; } };
type Pt = [number, number];
type Scene = {
  harta: { px_pe_m: number; rotatie_fata_de_nord_deg: number; tx: number; ty: number };
  cadru_extins_px: { x0: number; y0: number; x1: number; y1: number };
  cladiri: { id: string; nume: string | null; inaltime_m: number | null; poligon: Pt[] }[];
  sfere: { id: string; x: number; y: number; tip: string }[];
  recuzita: { id: string; nume: string; x: number; y: number }[];
};
type Pose = { fisier: string; latime_px?: number; inaltime_px?: number; pozitie_m?: number[]; priveste_spre_m?: number[]; fov_vertical_deg?: number; directie_busola_deg?: number; incredere?: string; nota?: string; repere?: { id?: string; nume?: string }[] };
type Info = { id: string; nume: string; fel: string; sursa: string; aproximat: boolean; pozitie: string; model: string };
type Report = { info: Info[]; errors: { id: string; message: string }[]; renderer?: { calls: number; triangles: number }; masuri?: Record<string, { tot: number[]; baza: number[] | null; h: number; tri: number }> };

const scene = readJson<Scene>(path.join(repo, "apps/web/public/map/festival-scene.json"));
if (!scene) { console.error("Nu găsesc apps/web/public/map/festival-scene.json."); process.exit(2); }
const poses = (readJson<{ fotografii?: Pose[] }>(path.join(repo, "data/map3d/photo-poses.json"))?.fotografii ?? []).filter((p) => p.pozitie_m?.length === 3 && p.priveste_spre_m?.length === 3);
const pois = readJson<{ id: string; name: string; x: number | null; y: number | null }[]>(path.join(repo, "data/pois.json")) ?? [];

// POI id -> official id: the side file may be a plain map or wrap one; take the first object whose values are official ids.
const findMap = (v: unknown): Record<string, string> | null => {
  if (!v || typeof v !== "object" || Array.isArray(v)) return null;
  const vals = Object.values(v as Record<string, unknown>);
  if (vals.length && vals.every((x) => typeof x === "string")) return v as Record<string, string>;
  for (const x of vals) { const m = findMap(x); if (m) return m; }
  return null;
};
const poiOfficial = findMap(readJson<unknown>(path.join(repo, "data/map3d/poi-official.json"))) ?? {};
const pinsByOfficial = new Map<string, string[]>();
for (const [poiId, off] of Object.entries(poiOfficial)) {
  const name = pois.find((p) => p.id === poiId)?.name ?? poiId;
  pinsByOfficial.set(off, [...(pinsByOfficial.get(off) ?? []), name]);
}

// ---------- 1. renders from the photos' viewpoints ----------
const slug = (s: string) => s.replace(/\.[a-z0-9]+$/i, "").normalize("NFD").replace(/[̀-ͯ]/g, "").replace(/[^a-z0-9]+/gi, "-").replace(/^-|-$/g, "").toLowerCase();
const views: Record<string, unknown>[] = poses.map((p) => {
  const ratio = p.latime_px && p.inaltime_px ? p.latime_px / p.inaltime_px : 16 / 9;
  const w = ratio >= 1 ? 1600 : Math.round(1200 * ratio), h = ratio >= 1 ? Math.round(1600 / ratio) : 1200;
  return { name: `foto-${slug(p.fisier)}`, pos: p.pozitie_m, look: p.priveste_spre_m, fov: p.fov_vertical_deg ?? 55, w, h };
});
const f = scene.cadru_extins_px;
views.push({ name: "ansamblu", at: [-20, -20, 0], az: 20, el: 38, dist: 520, w: 1600, h: 900 });
views.push({ name: "plan", ortho: [f.x0, f.y0, f.x1, f.y1], scale: 0.4 });
const viewsFile = path.join(outDir, "randari", "vederi.json");
fs.writeFileSync(viewsFile, JSON.stringify(views, null, 1));
const reportFile = path.join(outDir, "raport-scena.json");
const run = spawnSync(process.execPath, [path.join(repo, "scripts/map3d/shot.ts"), "--out", path.join(outDir, "randari"), "--mood", mood, "--measure", "--report", reportFile, "--views", viewsFile, "--timeout", "600"], { cwd: repo, stdio: "inherit" });
if (run.status !== 0) { console.error("Randarea a eșuat; restul verificării nu poate continua."); process.exit(1); }
const report = readJson<Report>(reportFile);
if (!report) { console.error("Lipsește raportul scenei."); process.exit(1); }

// ---------- 2. the table ----------
const th = (scene.harta.rotatie_fata_de_nord_deg * Math.PI) / 180, c = Math.cos(th), s = Math.sin(th);
const toPx = (e: number, n: number): Pt => [scene.harta.tx + scene.harta.px_pe_m * (c * e - s * n), scene.harta.ty - scene.harta.px_pe_m * (s * e + c * n)];
const inFrame = (pts: Pt[]) => pts.every(([e, n]) => { const [x, y] = toPx(e, n); return x >= f.x0 && x <= f.x1 && y >= f.y0 && y <= f.y1; });
const num = (x: number) => x.toFixed(1).replace(".", ",");
const infoById = new Map(report.info.map((i) => [i.id, i]));
const failed = new Set(report.errors.map((e) => e.id));

type Row = { nume: string; id: string; in3d: string; in2d: string; pozitie: string; ok: boolean; sursa: string; aprox: string; model: string; inaltime: string; pin: string };
const rows: Row[] = [];
for (const b of scene.cladiri) {
  const info = infoById.get(b.id), m = report.masuri?.[b.id];
  const xs = b.poligon.map((p) => p[0]), ys = b.poligon.map((p) => p[1]);
  const box = [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)];
  const present = !!info && !!m && m.tri > 0;
  let pozitie = "nemăsurat", ok = false;
  const got = m?.baza ?? m?.tot;
  if (present && got) {
    const d = Math.hypot((got[0] + got[2]) / 2 - (box[0] + box[2]) / 2, (got[1] + got[3]) / 2 - (box[1] + box[3]) / 2);
    const tol = Math.max(1.5, 0.1 * Math.hypot(box[2] - box[0], box[3] - box[1]));
    ok = d <= tol;
    pozitie = ok ? `da (abatere ${num(d)} m)` : `de verificat (abatere ${num(d)} m)`;
  }
  rows.push({
    nume: b.nume ?? "(fără nume)", id: b.id,
    in3d: present ? (failed.has(b.id) ? "da, model simplu (modelul detaliat a dat eroare)" : "da") : "NU",
    in2d: present && inFrame(b.poligon) ? "da" : present ? "în afara cadrului" : "NU",
    pozitie, ok,
    sursa: info?.sursa ?? "—", aprox: info ? (info.aproximat ? "aproximat" : "după fotografii") : "—", model: info?.model ?? "—",
    inaltime: m ? `${num(m.h)} m${b.inaltime_m != null ? ` (oficial ${num(b.inaltime_m)} m)` : ""}` : "—",
    pin: pinsByOfficial.get(b.id)?.join("; ") ?? "—",
  });
}
const point = (id: string, nume: string, x: number, y: number) => {
  const info = infoById.get(id), m = report.masuri?.[id];
  const present = !!info && !!m && m.tri > 0;
  let pozitie = "nemăsurat", ok = false;
  if (present) {
    const d = Math.hypot((m.tot[0] + m.tot[2]) / 2 - x, (m.tot[1] + m.tot[3]) / 2 - y);
    ok = d <= 1.5;
    pozitie = ok ? `da (abatere ${num(d)} m)` : `de verificat (abatere ${num(d)} m)`;
  }
  rows.push({ nume, id, in3d: present ? "da" : "NU", in2d: present && inFrame([[x, y]]) ? "da" : present ? "în afara cadrului" : "NU", pozitie, ok, sursa: info?.sursa ?? "—", aprox: info ? (info.aproximat ? "aproximat" : "după fotografii") : "—", model: info?.model ?? "—", inaltime: m ? `${num(m.h)} m` : "—", pin: pinsByOfficial.get(id)?.join("; ") ?? "—" });
};
for (const sp of scene.sfere) point(sp.id, sp.tip === "dome" ? "Dom" : "Planetă", sp.x, sp.y);
for (const p of scene.recuzita) point(p.id, p.nume, p.x, p.y);
const extras = report.info.filter((i) => i.fel === "extra");

const head = "| Loc | Id oficial | În 3D | În 2D | Poziție verificată | Sursa aspectului | Înălțime model | Pin în aplicație |\n|---|---|---|---|---|---|---|---|\n";
const line = (r: Row) => `| ${r.nume} | ${r.id} | ${r.in3d} | ${r.in2d} | ${r.pozitie} | ${r.sursa}${r.aprox === "aproximat" ? " · aproximat" : ""} | ${r.inaltime} | ${r.pin} |`;
const missing3d = rows.filter((r) => r.in3d === "NU"), toCheck = rows.filter((r) => r.in3d !== "NU" && !r.ok);
const md = `# Verificare finală: fiecare loc din harta oficială

Generat de \`scripts/map3d/verify.ts\`. Scena a construit ${report.info.length} obiecte, cu ${report.errors.length} erori de model.

- Locuri oficiale: ${rows.length} (${scene.cladiri.length} clădiri, ${scene.sfere.length} planete și domuri, ${scene.recuzita.length} obiecte mici).
- Prezente în 3D: ${rows.length - missing3d.length} din ${rows.length}.
- Prezente în 2D (harta 2D este randată de sus din aceeași scenă, în cadrul extins): ${rows.filter((r) => r.in2d === "da").length} din ${rows.length}.
- Poziție verificată prin măsurare (baza modelului față de conturul oficial): ${rows.filter((r) => r.ok).length} din ${rows.length}; de verificat cu ochiul: ${toCheck.length}.
- Aspect după fotografii reale: ${rows.filter((r) => r.aprox === "după fotografii").length}; aproximat: ${rows.filter((r) => r.aprox === "aproximat").length}.
- „Pin în aplicație” lipsește la structurile tehnice (Tehnic, Backstage, Depozitare, Birou, Recepție): ele sunt obiecte pe hartă, nu puncte de interes.

${head}${rows.map(line).join("\n")}

## Obiecte în plus față de lista oficială de clădiri

| Obiect | Id | Poziție | Sursa aspectului |
|---|---|---|---|
${extras.map((e) => `| ${e.nume} | ${e.id} | ${e.pozitie} | ${e.sursa} |`).join("\n") || "| (niciunul) | | | |"}
`;
fs.writeFileSync(path.join(outDir, "tabel-poi.md"), md);

// ---------- 3. the page ----------
const esc = (t: string) => t.replace(/[&<>"]/g, (ch) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[ch]!);
// Relative when both folders are on the same drive (the page then survives being moved together with the photos).
const rel = (file: string) => {
  const r = path.relative(outDir, file);
  return path.isAbsolute(r) ? pathToFileURL(file).href : r.split(path.sep).map(encodeURIComponent).join("/");
};
const pairs = poses.map((p) => {
  const render = path.join(outDir, "randari", `foto-${slug(p.fisier)}.png`);
  const photo = photosDir ? path.join(photosDir, p.fisier) : null;
  const where = p.pozitie_m ? `cameră la ${num(p.pozitie_m[0])} m est, ${num(p.pozitie_m[1])} m nord, ${num(p.pozitie_m[2])} m înălțime` : "";
  return `<section><h3>${esc(p.fisier)}</h3><p>${esc(where)}${p.directie_busola_deg != null ? ` · direcție ${Math.round(p.directie_busola_deg)}°` : ""} · încredere ${esc(p.incredere ?? "?")}${p.nota ? ` · ${esc(p.nota)}` : ""}</p>
<div class="pair"><figure>${photo && fs.existsSync(photo) ? `<img src="${rel(photo)}" alt="">` : `<div class="none">fotografia nu a fost găsită</div>`}<figcaption>fotografia reală</figcaption></figure>
<figure>${fs.existsSync(render) ? `<img src="${rel(render)}" alt="">` : `<div class="none">randare lipsă</div>`}<figcaption>scena 3D din același punct</figcaption></figure></div></section>`;
});
const crops = fs.readdirSync(outDir).filter((n) => /^aliniere.*\.png$/i.test(n)).sort();
const cell = (t: string, bad = false) => `<td${bad ? ' class="bad"' : ""}>${esc(t)}</td>`;
const html = `<!doctype html><html lang="ro"><meta charset="utf-8"><title>Verificare hărți NIBIRU</title>
<style>
body{font:15px/1.45 system-ui,sans-serif;margin:24px;color:#1b1b1f;background:#f6f5f8}h1{font-size:24px}h2{margin-top:40px;font-size:20px}h3{margin:28px 0 4px;font-size:16px}
p{margin:4px 0 10px;color:#444}.pair{display:grid;grid-template-columns:1fr 1fr;gap:10px}figure{margin:0}img{width:100%;display:block;border-radius:6px;background:#ddd}
figcaption{font-size:12px;color:#666;margin-top:3px}.none{padding:60px 10px;text-align:center;background:#e4e2ea;border-radius:6px;color:#666}
table{border-collapse:collapse;width:100%;background:#fff;font-size:13px}th,td{border:1px solid #d9d6e0;padding:4px 7px;text-align:left;vertical-align:top}th{background:#ece9f3;position:sticky;top:0}
.bad{background:#ffe1dc}.sum li{margin:2px 0}.crops{display:grid;grid-template-columns:repeat(auto-fill,minmax(360px,1fr));gap:10px}
</style>
<h1>Verificare finală a hărților NIBIRU</h1>
<ul class="sum"><li>${rows.length - missing3d.length} din ${rows.length} locuri oficiale sunt prezente în 3D; ${rows.filter((r) => r.in2d === "da").length} sunt în cadrul hărții 2D.</li>
<li>Poziție verificată prin măsurare la ${rows.filter((r) => r.ok).length} locuri; ${toCheck.length} de verificat cu ochiul (marcate cu roșu în tabel).</li>
<li>Scena: ${report.info.length} obiecte, ${report.errors.length} erori de model${report.renderer ? `, ${report.renderer.calls} apeluri de desen și ${report.renderer.triangles} triunghiuri în ultima vedere` : ""}.</li></ul>
<h2>Ansamblu</h2><div class="pair"><figure><img src="randari/ansamblu.png" alt=""><figcaption>scena 3D, lumină de zi</figcaption></figure><figure><img src="randari/plan.png" alt=""><figcaption>aceeași scenă văzută de sus (cadrul hărții 2D)</figcaption></figure></div>
<h2>Fotografiile reale lângă scena 3D (${pairs.length})</h2>
${pairs.join("\n") || "<p>Nu există încă poziții estimate pentru fotografii (data/map3d/photo-poses.json).</p>"}
${crops.length ? `<h2>Alinierea 2D cu contururile oficiale și grila camerelor</h2><div class="crops">${crops.map((n) => `<figure><img src="${encodeURIComponent(n)}" alt=""><figcaption>${esc(n)}</figcaption></figure>`).join("")}</div>` : ""}
<h2>Fiecare loc din harta oficială</h2>
<table><tr><th>Loc</th><th>Id oficial</th><th>În 3D</th><th>În 2D</th><th>Poziție verificată</th><th>Sursa aspectului</th><th>Înălțime model</th><th>Pin în aplicație</th></tr>
${rows.map((r) => `<tr>${cell(r.nume)}${cell(r.id)}${cell(r.in3d, r.in3d === "NU")}${cell(r.in2d, r.in2d !== "da")}${cell(r.pozitie, !r.ok)}${cell(r.sursa + (r.aprox === "aproximat" ? " · aproximat" : ""))}${cell(r.inaltime)}${cell(r.pin)}</tr>`).join("\n")}
</table>
<h2>Obiecte în plus față de lista oficială de clădiri</h2>
<table><tr><th>Obiect</th><th>Id</th><th>Poziție</th><th>Sursa aspectului</th></tr>${extras.map((e) => `<tr>${cell(e.nume)}${cell(e.id)}${cell(e.pozitie, e.pozitie !== "oficială")}${cell(e.sursa)}</tr>`).join("") || "<tr><td colspan=4>(niciunul)</td></tr>"}</table>
</html>`;
fs.writeFileSync(path.join(outDir, "index.html"), html);

console.log(`\nVerificare scrisă în ${outDir}`);
console.log(`  în 3D: ${rows.length - missing3d.length}/${rows.length} · poziție verificată: ${rows.filter((r) => r.ok).length}/${rows.length} · de verificat: ${toCheck.length} · lipsă: ${missing3d.length}`);
if (missing3d.length) console.log("  LIPSĂ în 3D: " + missing3d.map((r) => `${r.nume} (${r.id})`).join(", "));
if (toCheck.length) console.log("  De verificat: " + toCheck.map((r) => `${r.nume} (${r.id}): ${r.pozitie}`).join("; "));

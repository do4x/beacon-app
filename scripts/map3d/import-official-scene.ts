// Builds apps/web/public/map/festival-scene.json: everything the 3D scene needs from the official NIBIRU map
// (https://nibiru.net/harta, the 3D widget): building footprints with height, type, facing side and rotation,
// upper floors, trees, planets, ground surfaces, totems and props. The widget ships this inside its JavaScript
// bundle; it is parsed as *data* (no eval, nothing is executed).
//
//   node scripts/map3d/import-official-scene.ts --from widget-chunk.js   parse a saved copy of the widget chunk
//   node scripts/map3d/import-official-scene.ts                          download from nibiru.net
//
// data/cameras/official-map.json (the CCTV planner's input) comes from the same widget through
// scripts/cameras/import-official-map.ts and is not touched here; this script checks that both agree.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const OUT = path.join(ROOT, "apps/web/public/map/festival-scene.json");
const SITE = "https://nibiru.net";
const UA = { "user-agent": "Mozilla/5.0 (map import)" };

// ---------- safe parser for JS data literals (objects, arrays, strings, numbers, !0 / !1) ----------

function parseLiteral(src: string, start: number): { value: unknown; end: number } {
  let i = start;
  const fail = (m: string): never => { throw new Error(`${m} at ${i}: …${src.slice(Math.max(0, i - 30), i + 30)}…`); };
  const ws = () => { while (i < src.length && /\s/.test(src[i])) i++; };
  const str = () => {
    const q = src[i++];
    let out = "";
    while (i < src.length && src[i] !== q) {
      let c = src[i++];
      if (c === "\\") {
        c = src[i++];
        if (c === "n") out += "\n";
        else if (c === "t") out += "\t";
        else if (c === "u") { out += String.fromCharCode(parseInt(src.slice(i, i + 4), 16)); i += 4; }
        else if (c === "x") { out += String.fromCharCode(parseInt(src.slice(i, i + 2), 16)); i += 2; }
        else out += c;
      } else {
        if (q === "`" && c === "$" && src[i] === "{") fail("template interpolation (code, not data)");
        out += c;
      }
    }
    i++;
    return out;
  };
  const value = (): unknown => {
    ws();
    const c = src[i];
    if (c === "{") {
      i++;
      const o: Record<string, unknown> = {};
      ws();
      while (src[i] !== "}") {
        ws();
        let k: string;
        if (src[i] === '"' || src[i] === "'") k = str();
        else {
          const m = /^[A-Za-z_$][\w$]*|^\d+(\.\d+)?/.exec(src.slice(i, i + 80));
          if (!m) fail("key expected");
          k = m![0];
          i += k.length;
        }
        ws();
        if (src[i] !== ":") fail("':' expected");
        i++;
        o[k] = value();
        ws();
        if (src[i] === ",") i++;
        ws();
      }
      i++;
      return o;
    }
    if (c === "[") {
      i++;
      const a: unknown[] = [];
      ws();
      while (src[i] !== "]") {
        a.push(value());
        ws();
        if (src[i] === ",") i++;
        ws();
      }
      i++;
      return a;
    }
    if (c === '"' || c === "'" || c === "`") return str();
    if (c === "!" && (src[i + 1] === "0" || src[i + 1] === "1")) { i += 2; return src[i - 1] === "0"; }
    if (src.startsWith("null", i)) { i += 4; return null; }
    if (src.startsWith("void 0", i)) { i += 6; return null; }
    if (src.startsWith("true", i)) { i += 4; return true; }
    if (src.startsWith("false", i)) { i += 5; return false; }
    const m = /^-?(0x[0-9a-fA-F]+|(\d+\.?\d*|\.\d+)([eE][+-]?\d+)?)/.exec(src.slice(i, i + 40));
    if (!m) fail("unsupported token (code, not data)");
    i += m![0].length;
    return Number(m![0]);
  };
  const v = value();
  return { value: v, end: i };
}

/** Parses the array literal that contains the first match of `marker` (which must sit at the array's first element). */
function arrayAt(src: string, marker: string): unknown[] | null {
  const at = src.indexOf(marker);
  if (at < 0) return null;
  const open = src.lastIndexOf("[", at);
  if (open < 0 || at - open > 4) return null;
  return parseLiteral(src, open).value as unknown[];
}

/** Every object literal `{"nib-…": <value>, …}` whose values all match `valueRe` (a regex source for one value). */
function tablesOf<T>(src: string, valueRe: string): Record<string, T>[] {
  const re = new RegExp(`\\{(?:"nib-\\d+":${valueRe},?)+\\}`, "g");
  const out: Record<string, T>[] = [];
  for (const m of src.matchAll(re)) out.push(parseLiteral(src, m.index).value as Record<string, T>);
  return out;
}

// ---------- download ----------

async function text(url: string): Promise<string> {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.text();
}

/** The widget is a lazily loaded chunk: follow chunk references from the page until one contains the map features. */
async function downloadWidget(): Promise<string> {
  const html = await text(`${SITE}/harta`);
  const seen = new Set<string>();
  let queue = [...new Set(html.match(/\/_next\/static\/chunks\/[\w.~-]+\.js/g) ?? [])];
  for (let depth = 0; depth < 3 && queue.length; depth++) {
    const next: string[] = [];
    for (const p of queue) {
      if (seen.has(p)) continue;
      seen.add(p);
      const js = await text(SITE + p);
      if (js.includes('kind:"building"') && js.includes('type:"Feature"')) return js;
      for (const m of js.match(/static\/chunks\/[\w.~-]+\.js/g) ?? []) next.push("/_next/" + m);
    }
    queue = [...new Set(next)];
  }
  throw new Error("Could not find the map widget chunk on nibiru.net/harta (the site may have changed).");
}

// ---------- convert ----------

type LonLat = [number, number];
interface Feature {
  properties: Record<string, unknown> & {
    id?: string; kind?: string; type?: string; name?: string; class?: string; height_m?: number; model?: string | null;
    face?: string; rot_deg?: number; note?: string; color?: string | number; rotation?: number;
    stack?: { p: Record<string, unknown>; ring: LonLat[] }[];
  };
  geometry: { type: "Polygon" | "Point"; coordinates: unknown };
}

const fromArg = process.argv.indexOf("--from");
const src = fromArg > 0 ? fs.readFileSync(process.argv[fromArg + 1], "utf8") : await downloadWidget();

const features = arrayAt(src, '{type:"Feature",properties:') as Feature[] | null;
if (!features) throw new Error("Feature list not found in the widget.");

// Local projection used by the widget: [(lon - lon0) * 111320 * cos(lat0), (lat - lat0) * 111320]
const pm = /\(\w-(\d+\.\d+)\)\*\w+,\(\w-(\d+\.\d+)\)\*111320\]/.exec(src);
if (!pm) throw new Error("Projection origin not found in the widget.");
const lon0 = Number(pm[1]);
const lat0 = Number(pm[2]);
const kx = 111320 * Math.cos((lat0 * Math.PI) / 180);
const r2 = (n: number) => Math.round(n * 100) / 100;
const toM = (c: LonLat): LonLat => [r2((c[0] - lon0) * kx), r2((c[1] - lat0) * 111320)];
const signedArea = (r: LonLat[]) => { let a = 0; for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += r[j][0] * r[i][1] - r[i][0] * r[j][1]; return a / 2; };
/** GeoJSON ring (closed) -> open ring in metres, without consecutive duplicates, counter-clockwise seen from above. */
const ring = (coords: LonLat[], ccw = true): LonLat[] => {
  const out: LonLat[] = [];
  for (const c of coords) {
    const p = toM(c);
    const last = out[out.length - 1];
    if (!last || last[0] !== p[0] || last[1] !== p[1]) out.push(p);
  }
  if (out.length > 1 && out[0][0] === out[out.length - 1][0] && out[0][1] === out[out.length - 1][1]) out.pop();
  if (ccw && signedArea(out) < 0) out.reverse();
  return out;
};

/**
 * The widget's oriented box of a footprint: centre, the angle of its longest edge (taken in the ring's original order,
 * which is what decides the default front side) and the extent along / across that angle.
 */
const orientedBox = (coords: LonLat[]) => {
  const t = coords.map((c): LonLat => [(c[0] - lon0) * kx, (c[1] - lat0) * 111320]);
  let n = 0, i = 0;
  for (const p of t) { n += p[0]; i += p[1]; }
  n /= t.length; i /= t.length;
  let best = 0, ang = 0;
  for (let e = 0; e < t.length - 1; e++) {
    const dx = t[e + 1][0] - t[e][0], dy = t[e + 1][1] - t[e][1], len = Math.hypot(dx, dy);
    if (len > best) { best = len; ang = Math.atan2(dy, dx); }
  }
  const c = Math.cos(ang), s = Math.sin(ang);
  let a0 = 1e9, a1 = -1e9, b0 = 1e9, b1 = -1e9;
  for (const p of t) {
    const u = (p[0] - n) * c + (p[1] - i) * s, v = -(p[0] - n) * s + (p[1] - i) * c;
    a0 = Math.min(a0, u); a1 = Math.max(a1, u); b0 = Math.min(b0, v); b1 = Math.max(b1, v);
  }
  const d = (a0 + a1) / 2, u = (b0 + b1) / 2;
  return { cx: r2(n + d * c - u * s), cy: r2(i + d * s + u * c), unghi_deg: Math.round((ang * 180 / Math.PI) * 1000) / 1000, lung: r2(a1 - a0), lat: r2(b1 - b0) };
};

// Orientation tables of the widget. The front of a building is the footprint edge whose outward normal best matches
// its "face": a compass letter, a unit vector [east, north], or by default the perpendicular of the longest edge.
const faceLetters: Record<string, string> = Object.assign({}, ...tablesOf<string>(src, '"[NESW]"'));
const VEC = "\\[-?[\\d.]+,-?[\\d.]+\\]";
// Face vectors: the table that is followed by the set of ids for which the widget ignores the vector.
const vecRe = new RegExp(`(\\{(?:"nib-\\d+":${VEC},?)+\\}),\\w+=new Set\\(\\[((?:"nib-\\d+",?)+)\\]\\);try\\{for\\(let \\w+ in \\w+\\)\\w+\\.has\\(\\w+\\)\\|\\|\\(\\w+\\[\\w+\\]=\\w+\\[\\w+\\]\\)`).exec(src);
const faceVectors: Record<string, [number, number]> = vecRe ? (parseLiteral(src, vecRe.index).value as Record<string, [number, number]>) : {};
const skipVectors = new Set(vecRe ? vecRe[2].match(/nib-\d+/g) : []);
// Side the official map turns the camera to when a place is selected (its visible front), for a few landmarks.
const viewRe = new RegExp(`\\{N:\\[0,1\\],S:\\[0,-1\\],E:\\[1,0\\],W:\\[-1,0\\]\\},\\w+=(\\{(?:"nib-\\d+":${VEC},?)+\\})`).exec(src);
const viewFronts: Record<string, [number, number]> = viewRe ? (parseLiteral(src, viewRe.index + viewRe[0].length - viewRe[1].length).value as Record<string, [number, number]>) : {};
const rotAt = src.search(/\{(?:"nib-\d+":-?\d+(?:\.\d+)?,?)+\};function \w+\(\w,\w\)\{return \w+&&null!=\w+\[\w\]&&\(\w\.ang\+=/);
const rotTable: Record<string, number> = rotAt >= 0 ? (parseLiteral(src, rotAt).value as Record<string, number>) : {};
/** Category letter per building as the widget styles them: f = food, b = bar/drinks, s = shop, r = brand stand, l = lounge/venue. */
const categories: Record<string, string> = Object.assign({}, ...tablesOf<string>(src, '"[lsfrb]"'));

const colorOf = (c: unknown): string | null =>
  typeof c === "number" ? "#" + c.toString(16).padStart(6, "0") : typeof c === "string" && c ? c : null;

const cladiri = [];
const copaci = [];
const sfere = [];
const suprafete = [];
for (const f of features) {
  const p = f.properties;
  if (p.kind === "building" && f.geometry.type === "Polygon") {
    const id = p.id!;
    const rings = f.geometry.coordinates as LonLat[][];
    const vec = !skipVectors.has(id) ? faceVectors[id] : undefined;
    cladiri.push({
      id,
      nume: p.name ?? null,
      clasa: p.class ?? null,
      inaltime_m: p.height_m ?? null,
      model: p.model ?? null,
      categorie: categories[id] ?? null,
      fata: vec ?? p.face ?? faceLetters[id] ?? null,
      rotire_deg: p.rot_deg ?? rotTable[id] ?? 0,
      fata_vedere: viewFronts[id] ?? null,
      nota: p.note ?? null,
      cutie: orientedBox(rings[0]),
      poligon: ring(rings[0]),
      etaje: (p.stack ?? []).map((s) => ({
        id: (s.p.id as string | undefined) ?? null,
        nume: (s.p.name as string | undefined) ?? p.name ?? null,
        inaltime_m: (s.p.height_m as number | undefined) ?? null,
        poligon: ring(s.ring),
      })),
    });
  } else if (p.kind === "prop3d" && f.geometry.type === "Point") {
    const [x, y] = toM(f.geometry.coordinates as LonLat);
    const base = { x, y, tip: p.type, inaltime_m: p.height_m ?? null, culoare: colorOf(p.color), rotire_deg: p.rotation ?? 0 };
    if (p.type === "tree" || p.type === "tree2") copaci.push(base);
    else sfere.push({ id: p.id, ...base });
  } else if (p.kind === "surface" && f.geometry.type === "Polygon") {
    suprafete.push({ id: p.id, tip: p.type, nota: p.note ?? null, poligon: (f.geometry.coordinates as LonLat[][]).map((r) => ring(r, false)) });
  }
}

type Prop = { id: string; name: string; kind?: string; type?: string; x: number; y: number; face?: number };
const recuzita = [
  ...((arrayAt(src, '{id:"tot-') as Prop[] | null) ?? []).map((t) => ({ id: t.id, nume: t.name, tip: "totem", model: t.type ?? null, x: r2(t.x), y: r2(t.y), fata_deg: t.face ?? 0 })),
  ...((arrayAt(src, '{id:"atm",name:') as Prop[] | null) ?? []).map((t) => ({ id: t.id, nume: t.name, tip: t.kind ?? "recuzita", model: null, x: r2(t.x), y: r2(t.y), fata_deg: t.face ?? 0 })),
];

// The alignment of the official metres on the app's map image (measured for the CCTV planner): same numbers here,
// so the browser can place the scene without loading the planner's config.
const cfg = JSON.parse(fs.readFileSync(path.join(ROOT, "data/cameras/config.json"), "utf8")).harta;

const out = {
  sursa: `${SITE}/harta — widgetul 3D oficial (geometria e inclusă în codul public al paginii)`,
  atribuire: "Date hartă © NIBIRU; fundal © colaboratorii OpenStreetMap (ODbL), conform widgetului oficial",
  extras_la: new Date().toISOString().slice(0, 10),
  nota: "Coordonate în metri locali ai hărții oficiale: x = est, y = nord, față de proiectie.lon0/lat0. Poligoanele clădirilor sunt inele deschise, în sens trigonometric. `fata` = latura din față: literă (N/E/S/W), vector unitar [est, nord] sau null (implicit: perpendiculara pe latura cea mai lungă); `cutie` = cutia orientată a conturului (centru, unghiul laturii celei mai lungi față de est, în sens trigonometric, lungime de-a lungul și de-a latul); `rotire_deg` se adaugă la acel unghi; `fata_vedere` = direcția [est, nord] spre care harta oficială întoarce camera când selectezi locul (doar la câteva repere).",
  proiectie: { lon0, lat0, metri_pe_grad_lon: r2(kx), metri_pe_grad_lat: 111320 },
  harta: { latime_px: cfg.latime_px, inaltime_px: cfg.inaltime_px, px_pe_m: cfg.px_pe_m, rotatie_fata_de_nord_deg: cfg.rotatie_fata_de_nord_deg, tx: cfg.tx, ty: cfg.ty },
  /** Old frame (0..latime_px, 0..inaltime_px) plus the margins that hold the parking lots, the bus stop and the camping at their real positions. */
  cadru_extins_px: { x0: -864, y0: -1344, x1: cfg.latime_px, y1: cfg.inaltime_px },
  cladiri,
  copaci,
  sfere,
  suprafete,
  recuzita,
};
fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify(out) + "\n");
console.log(`festival-scene.json: ${cladiri.length} clădiri (${cladiri.reduce((s, c) => s + c.etaje.length, 0)} etaje, ${cladiri.filter((c) => c.fata).length} cu față, ${cladiri.filter((c) => c.fata_vedere).length} cu față de vedere, ${cladiri.filter((c) => c.rotire_deg).length} cu rotire, ${cladiri.filter((c) => c.categorie).length} cu categorie), ${copaci.length} copaci, ${sfere.length} sfere/domuri, ${suprafete.length} suprafețe, ${recuzita.length} recuzită → ${path.relative(ROOT, OUT)} (${Math.round(fs.statSync(OUT).size / 1024)} KB)`);

// ---------- cross-check against the CCTV planner's copy ----------
const camPath = path.join(ROOT, "data/cameras/official-map.json");
if (fs.existsSync(camPath)) {
  const cam = JSON.parse(fs.readFileSync(camPath, "utf8")) as { cladiri: { id: string; poligon: LonLat[] }[] };
  const mine = new Map(cladiri.map((c) => [c.id, c]));
  let moved = 0, missing = 0;
  for (const b of cam.cladiri) {
    const m = mine.get(b.id);
    if (!m) { missing++; continue; }
    const key = (r: LonLat[]) => r.map((p) => p.join(",")).sort().join(";");
    if (key(b.poligon) !== key(m.poligon)) moved++;
  }
  const extra = cladiri.length - (cam.cladiri.length - missing);
  console.log(moved || missing || extra
    ? `ATENȚIE: diferă față de data/cameras/official-map.json — ${moved} contururi schimbate, ${missing} lipsă, ${extra} noi.`
    : "Verificat: aceleași clădiri și contururi ca în data/cameras/official-map.json.");
}

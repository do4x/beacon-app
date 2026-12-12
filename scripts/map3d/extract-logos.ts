// Extracts the brand logos of the official NIBIRU map (https://nibiru.net/harta, the 3D widget) into
// apps/web/public/map/logos/: one image per brand + index.json (which building shows which logo, and where the
// official map hangs its sign). The widget ships the logos inside its JavaScript bundle as base64 images; the bundle
// is parsed as *data* (no eval, nothing is executed).
//
//   node scripts/map3d/extract-logos.ts                 download from nibiru.net
//   node scripts/map3d/extract-logos.ts --from file.js  parse a saved copy of the widget chunk
//
// How the widget maps a building to a logo (names are minified, so the tables are found by their shape):
//   logos      { "Pizza Mafia": "data:image/jpeg;base64,…", … }         brand -> square image
//   aliases    { "nib-041": ["Pizza Mafia"], … }                         building -> brand(s), used by the popups
//   byBuilding { "nib-041": "Pizza Mafia", … }                           building -> brand, used when the signs were laid out
//   signs      [{ id, b, x, y, z, ro, p: [12 numbers], n: [12 numbers] }] one square quad per sign, already placed:
//              centre (x east, y north, z up, in the map's local metres), 4 corners relative to it in the order
//              top-left, top-right, bottom-left, bottom-right, and the outward normal.
// Two logos ("No Name Lounge", "La Bâlci") are not images in the bundle: the widget draws them on a canvas at run
// time. They are redrawn here as SVG from that drawing code and marked `sursa: "redesenat"`.
import fs from "node:fs";
import path from "node:path";

const ROOT = path.resolve(import.meta.dirname, "../..");
const OUT_DIR = path.join(ROOT, "apps/web/public/map/logos");
const SITE = "https://nibiru.net";
const UA = { "user-agent": "Mozilla/5.0 (map import)" };

// ---------- safe parser for JS data literals (same as scripts/cameras/import-official-map.ts) ----------

function parseLiteral(src: string, start: number): { value: unknown; end: number } {
  let i = start;
  const fail = (m: string): never => { throw new Error(`${m} at ${i}: …${src.slice(Math.max(0, i - 30), i + 30)}…`); };
  const ws = () => { while (i < src.length && /\s/.test(src[i])) i++; };
  const str = () => {
    const q = src[i++];
    const from = i;
    // Fast path (the base64 images are long): no escapes before the closing quote.
    const close = src.indexOf(q, i);
    if (close > 0) {
      const raw = src.slice(from, close);
      if (!raw.includes("\\") && !(q === "`" && raw.includes("${"))) { i = close + 1; return raw; }
    }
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
        o[k] = value(); // a repeated key keeps its last value, like JavaScript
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

/** Every data literal that starts where `re` matches (`re` must begin with the literal's opening bracket). */
function literalsAt(src: string, re: RegExp): unknown[] {
  const out: unknown[] = [];
  for (const m of src.matchAll(re)) {
    try { out.push(parseLiteral(src, m.index).value); } catch { /* code, not data */ }
  }
  return out;
}

// ---------- download (same as the camera importer) ----------

async function text(url: string): Promise<string> {
  const r = await fetch(url, { headers: UA });
  if (!r.ok) throw new Error(`${url}: HTTP ${r.status}`);
  return r.text();
}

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

// ---------- images ----------

const DATA_URI = /^data:image\/(png|jpeg);base64,([A-Za-z0-9+/]+={0,2})$/; // what the widget itself accepts

/** Pixel size from the file header. */
function imageSize(buf: Buffer, format: string): { w: number; h: number } | null {
  if (format === "png") {
    if (buf.length < 24 || buf.readUInt32BE(0) !== 0x89504e47) return null;
    return { w: buf.readUInt32BE(16), h: buf.readUInt32BE(20) };
  }
  if (format === "jpeg") {
    if (buf[0] !== 0xff || buf[1] !== 0xd8) return null;
    let i = 2;
    while (i + 9 < buf.length) {
      if (buf[i] !== 0xff) { i++; continue; }
      const marker = buf[i + 1];
      if (marker === 0xff) { i++; continue; }
      if (marker >= 0xd0 && marker <= 0xd9) { i += 2; continue; } // no length
      const len = buf.readUInt16BE(i + 2);
      const sof = marker >= 0xc0 && marker <= 0xcf && marker !== 0xc4 && marker !== 0xc8 && marker !== 0xcc;
      if (sof) return { w: buf.readUInt16BE(i + 7), h: buf.readUInt16BE(i + 5) };
      i += 2 + len;
    }
  }
  return null;
}

const slug = (s: string) =>
  s.toLowerCase().normalize("NFD").replace(/[\u0300-\u036f]/g, "").replace(/['’]/g, "").replace(/&/g, " ").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "");
/** Loose name comparison: case, diacritics, spaces and punctuation ignored. */
const key = (s: string) => slug(s).replace(/-/g, "");

// The two logos the widget draws on a 256 x 256 canvas at run time, redrawn as SVG (same shapes, colours, text).
const REDRAWN: Record<string, string> = {
  "No Name Lounge": `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
<rect width="256" height="256" fill="#0e0b16"/>
<path d="M32 14H224Q242 14 242 32V224Q242 242 224 242H32Q14 242 14 224V32Q14 14 32 14Z" fill="none" stroke="rgb(255,45,149)" stroke-opacity="0.22" stroke-width="9"/>
<path d="M32 14H224Q242 14 242 32V224Q242 242 224 242H32Q14 242 14 224V32Q14 14 32 14Z" fill="none" stroke="rgb(255,45,149)" stroke-opacity="0.95" stroke-width="3"/>
<g fill="none" stroke="#ffd36b" stroke-width="5" stroke-linejoin="round"><path d="M98 52H158L128 90Z"/><path d="M128 90V110M112 110H144"/></g>
<circle cx="150" cy="44" r="7" fill="#ffd36b"/>
<text x="128" y="164" text-anchor="middle" fill="#ffffff" font-family="Georgia,serif" font-weight="bold" font-size="43">NO NAME</text>
<text x="133.5" y="206" text-anchor="middle" fill="#ff2d95" font-family="system-ui,Arial,sans-serif" font-weight="bold" font-size="25" letter-spacing="11">LOUNGE</text>
</svg>
`,
  "La Bâlci": (() => {
    const kernel = (x: number, y: number, r: number) =>
      [[-1, -1], [1, -1], [-1, 1], [1, 1]].map(([a, b]) => `<circle cx="${x + a * 0.44 * r}" cy="${y + b * 0.44 * r}" r="${0.58 * r}"/>`).join("") +
      `<rect x="${x - 0.62 * r}" y="${y - 0.62 * r}" width="${1.24 * r}" height="${1.24 * r}"/>`;
    const stripes = [0, 1, 2, 3].map((e) => {
      const n = 78 + (100 * e) / 3, i = n + (128 - n) * 0.16;
      return `<path d="M${n} 140H${n + 15}L${i + 12.9} 232H${i}Z"/>`;
    }).join("");
    return `<svg xmlns="http://www.w3.org/2000/svg" width="256" height="256" viewBox="0 0 256 256">
<rect width="256" height="256" fill="#2b2b2b"/>
<g fill="#f7ee00">${[[98, 46], [158, 46], [68, 100], [128, 100], [188, 100]].map(([x, y]) => kernel(x, y, 25)).join("")}</g>
<g fill="#ff1a1a">${stripes}</g>
<text x="128" y="252" text-anchor="middle" fill="#ff1a1a" font-family="system-ui,Arial,sans-serif" font-weight="bold" font-size="30">LA BÂLCI</text>
</svg>
`;
  })(),
};

// ---------- read the widget ----------

const fromArg = process.argv.indexOf("--from");
const src = fromArg > 0 ? fs.readFileSync(process.argv[fromArg + 1], "utf8") : await downloadWidget();

// brand -> data URI: the object literal with the most image values
type Dict<T> = Record<string, T>;
const isDict = (v: unknown): v is Dict<unknown> => !!v && typeof v === "object" && !Array.isArray(v);
const logoTables = literalsAt(src, /\{(?:"[^"\\]*"|[A-Za-z_$][\w$]*):"data:image\/(?:png|jpeg);base64,/g)
  .filter(isDict)
  .map((o) => Object.entries(o).filter((e): e is [string, string] => typeof e[1] === "string" && e[1].length <= 524288 && DATA_URI.test(e[1])))
  .sort((a, b) => b.length - a.length);
const logoEntries = logoTables[0] ?? [];
if (logoEntries.length < 10) throw new Error("Logo table not found in the widget.");

// which brands the widget draws at run time (they have no image in the bundle)
const drawn = Object.keys(REDRAWN).filter((b) => new RegExp(`\\[${JSON.stringify(b).replace(/[.*+?^${}()|[\]\\]/g, "\\$&")}\\]=\\w+\\.toDataURL\\(`).test(src));

const known = new Set([...logoEntries.map((e) => e[0]), ...drawn]);
const share = (names: string[]) => (names.length ? names.filter((n) => known.has(n)).length / names.length : 0);

// building -> brands (popups); a repeated key keeps its last value
const aliasTables = literalsAt(src, /\{"nib-\d+":\["/g)
  .filter(isDict)
  .map((o) => Object.fromEntries(Object.entries(o).filter((e): e is [string, string[]] => Array.isArray(e[1]) && e[1].every((s) => typeof s === "string"))))
  .filter((o) => share(Object.values(o).flat()) > 0.5)
  .sort((a, b) => Object.keys(b).length - Object.keys(a).length);
const aliases: Dict<string[]> = aliasTables[0] ?? {};

// building -> brand (used when the signs were laid out)
const brandTables = literalsAt(src, /\{"nib-\d+":"/g)
  .filter(isDict)
  .map((o) => Object.fromEntries(Object.entries(o).filter((e): e is [string, string] => typeof e[1] === "string")))
  .filter((o) => share(Object.values(o)) > 0.5)
  .sort((a, b) => Object.keys(b).length - Object.keys(a).length);
const byBuilding: Dict<string> = brandTables[0] ?? {};

// placed signs
interface RawSign { id: string; b: string; x: number; y: number; z: number; ro?: number; p: number[]; n: number[] }
const signTables = literalsAt(src, /\[\{id:"[\w-]+",b:"/g)
  .filter((a): a is RawSign[] => Array.isArray(a) && a.every((r) => isDict(r) && typeof r.id === "string" && typeof r.b === "string" && Array.isArray(r.p) && r.p.length === 12))
  .sort((a, b) => b.length - a.length);
const rawSigns = signTables[0] ?? [];
// The corner order relies on the widget's shared UVs [0,1, 1,1, 0,0, 1,0] (top-left, top-right, bottom-left, bottom-right).
const uvOk = /\[0,1,1,1,0,0,1,0\]/.test(src);
if (rawSigns.length && !uvOk) console.warn("! The shared sign UVs were not found: the corner order of the signs may have changed.");

// official names (buildings + their stacked upper floors) and the totems / props
interface Feature { properties: { id?: string; kind?: string; name?: string; stack?: { p: { id?: string; name?: string } }[] } }
const featureList = literalsAt(src, /\[\{type:"Feature",properties:/g).filter(Array.isArray).sort((a, b) => b.length - a.length)[0] as Feature[] | undefined;
const names: Dict<string> = {};
const baseOf: Dict<string> = {};
for (const f of featureList ?? []) {
  const p = f.properties;
  if (p?.kind !== "building" || !p.id) continue;
  if (p.name) names[p.id] = p.name;
  for (const s of p.stack ?? []) {
    if (!s.p?.id) continue;
    baseOf[s.p.id] = p.id;
    names[s.p.id] = s.p.name ?? p.name ?? "";
  }
}
interface Prop { id: string; name: string }
const props = [
  ...literalsAt(src, /\[\{id:"tot-/g),
  ...literalsAt(src, /\[\{id:"atm",name:/g),
].flatMap((a) => (Array.isArray(a) ? (a as Prop[]) : [])).filter((p) => typeof p?.id === "string" && typeof p?.name === "string");

// ---------- write the images ----------

fs.mkdirSync(OUT_DIR, { recursive: true });
for (const f of fs.readdirSync(OUT_DIR)) if (/\.(jpg|png|svg)$/.test(f)) fs.rmSync(path.join(OUT_DIR, f)); // drop logos that no longer exist

interface Brand { fisier: string; w: number; h: number; sursa: "date" | "redesenat" }
const branduri: Dict<Brand> = {};
const usedFiles = new Set<string>();
const fileFor = (brand: string, ext: string) => {
  const base = slug(brand) || "logo";
  let name = `${base}.${ext}`;
  for (let k = 2; usedFiles.has(name); k++) name = `${base}-${k}.${ext}`;
  usedFiles.add(name);
  return name;
};
let skipped = 0;
for (const [brand, uri] of logoEntries.sort((a, b) => a[0].localeCompare(b[0], "ro"))) {
  const m = DATA_URI.exec(uri)!;
  const buf = Buffer.from(m[2], "base64");
  const size = imageSize(buf, m[1]);
  if (!size || !size.w || !size.h) { skipped++; console.warn(`! ${brand}: not a readable ${m[1]} image, skipped`); continue; }
  const fisier = fileFor(brand, m[1] === "jpeg" ? "jpg" : m[1]);
  fs.writeFileSync(path.join(OUT_DIR, fisier), buf);
  branduri[brand] = { fisier, ...size, sursa: "date" };
}
for (const brand of drawn) {
  if (branduri[brand]) continue;
  const fisier = fileFor(brand, "svg");
  fs.writeFileSync(path.join(OUT_DIR, fisier), REDRAWN[brand]);
  branduri[brand] = { fisier, w: 256, h: 256, sursa: "redesenat" };
}

// ---------- index.json ----------

const r3 = (n: number) => Math.round(n * 1000) / 1000;
interface Semn { brand: string; fisier: string; centru: [number, number, number]; latime_m: number; inaltime_m: number; normala: [number, number]; brand_vechi?: string }
interface Entry { fisier: string; w: number; h: number; brand: string; nume?: string; etaj_al?: string; branduri?: string[]; semne?: Semn[]; sursa?: string }

const semne: Dict<Semn[]> = {};
for (const s of rawSigns) {
  const b = branduri[s.b];
  if (!b) continue;
  const v = (k: number) => [s.p[k * 3], s.p[k * 3 + 1], s.p[k * 3 + 2]];
  const [tl, tr, bl] = [v(0), v(1), v(2)];
  const nl = Math.hypot(s.n[0], s.n[1]) || 1;
  (semne[s.id] ??= []).push({
    brand: s.b,
    fisier: b.fisier,
    centru: [r3(s.x), r3(s.y), r3(s.z)],
    latime_m: r3(Math.hypot(tr[0] - tl[0], tr[1] - tl[1], tr[2] - tl[2])),
    inaltime_m: r3(Math.hypot(bl[0] - tl[0], bl[1] - tl[1], bl[2] - tl[2])),
    normala: [r3(s.n[0] / nl), r3(s.n[1] / nl)],
  });
}

const cladiri: Dict<Entry> = {};
const ids = [...new Set([...Object.keys(aliases), ...Object.keys(byBuilding), ...Object.keys(semne)])].sort();
for (const id of ids) {
  // Popups first (the table the widget keeps up to date), then the sign layout tables.
  const wanted = [...(aliases[id] ?? []), ...(byBuilding[id] ? [byBuilding[id]] : []), ...(semne[id] ?? []).map((s) => s.brand)];
  const list = [...new Set((aliases[id]?.length ? aliases[id] : wanted).filter((b) => branduri[b]))];
  const brand = list[0] ?? wanted.find((b) => branduri[b]);
  if (!brand) continue;
  const b = branduri[brand];
  // A sign laid out for a brand the building no longer has (the popup table is newer): keep the place, show the current logo.
  const placed = semne[id]?.map((s): Semn => (list.includes(s.brand) ? s : { ...s, brand, fisier: b.fisier, brand_vechi: s.brand }));
  cladiri[id] = {
    fisier: b.fisier, w: b.w, h: b.h, brand,
    ...(names[id] ? { nume: names[id] } : {}),
    ...(baseOf[id] ? { etaj_al: baseOf[id] } : {}),
    ...(list.length > 1 ? { branduri: list } : {}),
    ...(placed ? { semne: placed } : {}),
  };
}
// Buildings the widget gives no logo to, but whose official name is exactly a brand that has one.
const byKey = new Map(Object.keys(branduri).map((b) => [key(b), b]));
let byName = 0;
for (const [id, nume] of Object.entries(names)) {
  if (cladiri[id]) continue;
  const brand = byKey.get(key(nume));
  if (!brand) continue;
  const b = branduri[brand];
  cladiri[id] = { fisier: b.fisier, w: b.w, h: b.h, brand, nume, ...(baseOf[id] ? { etaj_al: baseOf[id] } : {}), sursa: "nume" };
  byName++;
}
// Totems and other props: the widget draws them without a logo; matched by name ("Totem eMAG" -> "Emag").
const recuzita: Dict<Entry> = {};
for (const p of props) {
  const brand = byKey.get(key(p.name.replace(/^totem\s+/i, "")));
  if (!brand) continue;
  const b = branduri[brand];
  recuzita[p.id] = { fisier: b.fisier, w: b.w, h: b.h, brand, nume: p.name, sursa: "nume" };
}

const out = {
  sursa: `${SITE}/harta — widgetul 3D oficial (siglele sunt incluse în codul public al paginii)`,
  atribuire: "Siglele sunt mărci ale deținătorilor lor; reproduse așa cum apar pe harta oficială NIBIRU.",
  extras_la: new Date().toISOString().slice(0, 10),
  nota: [
    "cladiri[id] = sigla unei clădiri (sau a unui etaj suprapus: vezi etaj_al). fisier e relativ la acest folder; w, h = pixeli.",
    "branduri = toate brandurile din popup-ul oficial al clădirii, când sunt mai multe.",
    "semne = unde atârnă harta oficială sigla pe clădire: centru [est, nord, înălțime] în metrii locali ai hărții oficiale (aceiași ca în data/cameras/official-map.json), latime_m / inaltime_m ale panoului (pătrat, vertical), normala [est, nord] = direcția în care privește panoul. brand_vechi = harta oficială mai are pe acel panou sigla unui brand care nu mai e în popup-ul clădirii; aici panoul arată sigla actuală.",
    "sursa: lipsă = din tabelele hărții oficiale; \"nume\" = potrivit după numele oficial (harta oficială nu desenează o siglă acolo).",
    "branduri[nume].sursa: \"date\" = imaginea originală din hartă; \"redesenat\" = harta o desenează din cod, refăcută ca SVG.",
    "recuzita = totemuri și alte obiecte, potrivite după nume.",
  ],
  cladiri,
  recuzita,
  branduri,
};
fs.writeFileSync(path.join(OUT_DIR, "index.json"), JSON.stringify(out, null, 1) + "\n");

const withSigns = Object.values(cladiri).filter((c) => c.semne).length;
console.log(
  `logos: ${Object.keys(branduri).length} sigle (${Object.values(branduri).filter((b) => b.sursa === "redesenat").length} redesenate, ${skipped} sărite), ` +
  `${Object.keys(cladiri).length} clădiri/etaje cu siglă (${withSigns} cu semn plasat oficial, ${byName} potrivite după nume), ` +
  `${Object.keys(recuzita).length} obiecte de recuzită → ${path.relative(ROOT, OUT_DIR)}`,
);
const unused = Object.keys(branduri).filter((b) => !Object.values(cladiri).some((c) => c.brand === b || c.branduri?.includes(b)) && !Object.values(recuzita).some((c) => c.brand === b));
if (unused.length) console.log(`sigle fără clădire: ${unused.join(", ")}`);

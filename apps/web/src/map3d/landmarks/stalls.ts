// Hand-made models of the food and brand stalls that appear in the real photos, plus promenade decor.
// `registry` maps an official building id to its model; `extras` are objects that are not official buildings.
// The builders live in ./stalls/ (parts.ts = shared helpers). See ../README.md.
import type { ExtraDef, Registry } from "../types.ts";
import { buildBurgerini, buildDabo, buildKfc } from "./stalls/food-a.ts";
import { buildCartofisserie, buildLaMici, buildSplendidChicken } from "./stalls/food-b.ts";
import { buildAugustRumenit, buildBookZone, buildTuborg } from "./stalls/shops.ts";
import { buildEmag, buildJagermeister, buildRedBull304, buildRedBullBox, buildShaormeria, buildTakis, buildVelo } from "./stalls/brands.ts";
import { decorExtras } from "./stalls/decor.ts";
import { buildPizzaMafia } from "./stalls/pizza.ts";

export const registry: Registry = {
  "nib-041": { build: buildPizzaMafia, sursa: "fotografii", nota: "Aripa din față (P+1) ~6,8 m în fotografie față de 6,4 oficial; corpul din spate ~5,9 m." },
  "nib-284": { build: buildKfc, sursa: "fotografii", nota: "Înălțime modelată ~9,7 m din fotografie (oficial 3,6 m): trei niveluri, coroană din plasă." },
  "nib-252": { build: buildDabo, sursa: "fotografii", nota: "~6,3 m din fotografie (oficial 6,4 cu etaj)." },
  "nib-251": { build: buildBurgerini, sursa: "fotografii", nota: "~6,3 m din fotografie (oficial 6,4 cu etaj)." },
  "nib-183": { build: buildCartofisserie, sursa: "fotografii", nota: "~6,2 m din fotografie (oficial 3,6 m)." },
  "nib-184": { build: buildLaMici, sursa: "fotografii", nota: "~7,1 m cu panoul ridicat, din fotografie (oficial 3,6 m); doar partea din față se vede în poză." },
  "nib-074": { build: buildSplendidChicken, sursa: "fotografii", nota: "~6,5 m cu cușca de plasă, din fotografie (oficial 3,6 m); văzut doar în margine." },
  "nib-211": { build: buildBookZone, sursa: "fotografii", nota: "~4,2 m parapet + umbrele până la ~7 m, din fotografie (oficial 3,6 m / etaj 6,4). A doua umbrelă pusă peste inelul nib-333 (presupunere)." },
  "nib-182": { build: buildAugustRumenit, sursa: "fotografii", aproximat: true, nota: "Se vede doar în fundalul pozei Book Zone; ~7,7 m cu pilonul." },
  "nib-194": { build: buildTuborg, sursa: "fotografii", nota: "~4,8 m din fotografie (oficial 3,6 m)." },
  "nib-310": { build: buildEmag, sursa: "fotografii", nota: "~4,25 m din fotografie (oficial 3,6 m). Literele eMAG pe fațada laterală vizibilă în poză." },
  "nib-304": { build: buildRedBull304, sursa: "fotografii", nota: "Containerul Red Bull din poza cu roata; ~6,4 m (oficial 6,4). Identificare ~80% sigură (poziția oficială + repere din poză)." },
  "nib-191": { build: buildRedBullBox, sursa: "capturi oficiale", nota: "Fără poză: cub bleumarin punctat + logo, ~3,7 m." },
  "nib-153": { build: buildRedBullBox, sursa: "capturi oficiale", nota: "Fără poză: cub bleumarin punctat + logo, ~3,7 m." },
  "nib-314": { build: buildTakis, sursa: "fotografii", aproximat: true, nota: "Parțial/departe în poza cu roata; ~4,5 m cu panoul (oficial 3,6 m)." },
  "nib-141": { build: buildVelo, sursa: "fotografii", aproximat: true, nota: "Doar litere VELO pe cutie neagră în poza roata + emag; ~3,6 m." },
  "nib-193": { build: buildJagermeister, sursa: "fotografii", aproximat: true, nota: "Departe în poza cu spectacolul; ~5,8 m cu panoul înclinat (oficial 3,6 m)." },
  "nib-212": { build: buildShaormeria, sursa: "fotografii", nota: "Din poza de dronă de noapte; ~6,4 m (oficial 3,6 m + etaj 6,4)." },
};
export const extras: ExtraDef[] = [...decorExtras];

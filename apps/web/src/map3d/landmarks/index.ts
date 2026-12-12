// All hand-made landmark models, by official building id, plus the extra objects that are not official buildings.
import type { ExtraDef, LandmarkDef, Registry } from "../types.ts";
import * as stages from "./stages.ts";
import * as gatesRides from "./gates-rides.ts";
import * as attractions from "./attractions.ts";
import * as stalls from "./stalls.ts";
import * as areas from "./areas.ts";

const FILES: [string, { registry: Registry; extras: ExtraDef[] }][] = [
  ["stages", stages], ["gates-rides", gatesRides], ["attractions", attractions], ["stalls", stalls], ["areas", areas],
];

/** id -> landmark model and the file it comes from. */
export const LANDMARKS = new Map<string, LandmarkDef & { file: string }>();
export const EXTRAS: (ExtraDef & { file: string })[] = [];
for (const [file, mod] of FILES) {
  for (const [id, def] of Object.entries(mod.registry)) {
    if (LANDMARKS.has(id)) console.warn(`[map3d] ${id} has two landmark models (${LANDMARKS.get(id)!.file}, ${file}); keeping the first`);
    else LANDMARKS.set(id, { ...def, file });
  }
  for (const e of mod.extras) EXTRAS.push({ ...e, file });
}

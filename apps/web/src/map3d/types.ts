// Data and builder contracts of the 3D festival scene. See README.md in this folder.
import type * as THREE from "three";
import type { Logos } from "./logos.ts";

/** Official metres: [east, north] relative to the official map's projection origin. */
export type Pt = [number, number];
/** Open ring, counter-clockwise seen from above. */
export type Ring = Pt[];
/** Front side of a building: compass letter, unit vector [east, north], or null = perpendicular of the longest edge. */
export type Face = "N" | "E" | "S" | "W" | Pt | null;

export interface Floor { id: string | null; nume: string | null; inaltime_m: number | null; poligon: Ring }

export interface Building {
  id: string;
  nume: string | null;
  /** "P", "P+1", "P+2": ground floor only, one or two floors above. */
  clasa: string | null;
  inaltime_m: number | null;
  /** Special type in the official map: wheel, stage, track, court_b, court_p, skate, perimeter, vending, dedicat. */
  model: string | null;
  /** How the official map styles it: f = food, b = bar/drinks, s = shop, r = brand stand, l = lounge/venue. */
  categorie: string | null;
  fata: Face;
  rotire_deg: number;
  /** Direction [east, north] the official map turns the camera to for this place (a few landmarks only). */
  fata_vedere: Pt | null;
  nota: string | null;
  /** Oriented box: centre, angle of the longest edge (degrees, counter-clockwise from east), size along / across it. */
  cutie: { cx: number; cy: number; unghi_deg: number; lung: number; lat: number };
  poligon: Ring;
  etaje: Floor[];
}

export interface Tree { x: number; y: number; tip: "tree" | "tree2"; inaltime_m: number | null; culoare: string | null; rotire_deg: number }
export interface Sphere { id: string; x: number; y: number; tip: "sphere" | "dome"; inaltime_m: number | null; culoare: string | null; rotire_deg: number }
export type SurfaceType = "iarbă" | "terasă" | "alee" | "piațetă" | "beton" | "nisip" | "sine";
export interface Surface { id: string; tip: SurfaceType; nota: string | null; poligon: Ring[] }
export interface Prop { id: string; nume: string; tip: "totem" | "atm" | "locker" | string; model: string | null; x: number; y: number; fata_deg: number }

/** Alignment of the official metres on the app's map image (the same numbers as data/cameras/config.json → harta). */
export interface MapAlign { latime_px: number; inaltime_px: number; px_pe_m: number; rotatie_fata_de_nord_deg: number; tx: number; ty: number }

/** apps/web/public/map/festival-scene.json (written by scripts/map3d/import-official-scene.ts). */
export interface SceneData {
  harta: MapAlign;
  cadru_extins_px: { x0: number; y0: number; x1: number; y1: number };
  cladiri: Building[];
  copaci: Tree[];
  sfere: Sphere[];
  suprafete: Surface[];
  recuzita: Prop[];
}

// ---------- builders ----------

export interface BuildCtx {
  data: SceneData;
  byId: Map<string, Building>;
  logos: Logos;
}

/** Where the look of a model comes from (the final report lists it per place). */
export type Source = "fotografii" | "capturi oficiale" | "date oficiale";

/** A hand-made model for one official building. `build` returns an object already placed in the festival frame. */
export interface LandmarkDef {
  build(b: Building, ctx: BuildCtx): THREE.Object3D;
  sursa: Source;
  /** true = shape guessed (no real photo); shown as "aproximat" in the final report. Defaults to sursa !== "fotografii". */
  aproximat?: boolean;
  nota?: string;
}
export type Registry = Record<string, LandmarkDef>;

/** An object that is not one of the official buildings (decor, a cable, an inflatable, a prop). */
export interface ExtraDef {
  id: string;
  nume: string;
  build(ctx: BuildCtx): THREE.Object3D;
  /** "oficială" = the position comes from the official map; otherwise it was estimated from the photos. */
  pozitie: "oficială" | "estimată din fotografii";
  sursa: Source;
  inaltime_m: number;
  nota?: string;
}

/** Set by scene.ts on every top-level object of the scene (userData.info). */
export interface ObjectInfo {
  id: string;
  nume: string;
  fel: "cladire" | "extra" | "planeta" | "recuzita";
  sursa: Source;
  aproximat: boolean;
  pozitie: "oficială" | "estimată din fotografii";
  /** Which builder made it: a landmark file or "generic". */
  model: string;
  /** Top of the built model above the ground, in metres (measured on the model, not the official nominal height). */
  inaltime_m: number;
}

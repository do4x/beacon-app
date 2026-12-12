// Brand logos shown on the buildings, taken from the official NIBIRU map (nibiru.net/harta) by
// scripts/map3d/extract-logos.ts into apps/web/public/map/logos/ (index.json + one image per brand).
import * as THREE from "three";

/** Where the official map hangs a building's sign (a square, vertical panel). */
export interface LogoSign {
  brand: string;
  fisier: string;
  /** Panel centre [east, north, height] in the official map's local metres. */
  centru: [number, number, number];
  latime_m: number;
  inaltime_m: number;
  /** Horizontal unit vector [east, north] the panel faces. */
  normala: [number, number];
  /** The official layout still has this (older) brand on the panel; `brand` is the building's current one. */
  brand_vechi?: string;
}

export interface LogoEntry {
  fisier: string;
  w: number;
  h: number;
  brand?: string;
  /** Official name of the building (or of the stacked upper floor). */
  nume?: string;
  /** Set when the id is an upper floor: the id of the building it stands on. */
  etaj_al?: string;
  /** Every brand of the building, when it has more than one. */
  branduri?: string[];
  semne?: LogoSign[];
  /** "nume" = matched by the official name (the official map draws no logo there). */
  sursa?: string;
}

/** apps/web/public/map/logos/index.json */
export interface LogoIndex {
  /** Building id (e.g. "nib-041") or upper-floor id -> its logo image. */
  cladiri: Record<string, LogoEntry>;
  /** Totems and other props (e.g. "tot-emag"), matched by name. */
  recuzita?: Record<string, LogoEntry>;
  /** Every logo by brand name ("Pizza Mafia"). */
  branduri?: Record<string, { fisier: string; w: number; h: number; sursa?: string }>;
}

export interface Logos {
  has(id: string): boolean;
  /**
   * A flat sign with the building's logo: centred on its origin, facing +Z, as large as fits in maxW x maxH metres
   * (aspect kept). null when the building has no logo. Also accepts upper-floor ids and prop ids ("tot-emag").
   */
  plane(id: string, maxW: number, maxH: number): THREE.Mesh | null;
  /** Brands shown for a building (usually one; "nib-274" has two). Empty when it has no logo. */
  brands(id: string): string[];
  /** Same as plane(), for a brand name from index.json's `branduri` ("Emag", "Hype Play", "BT"…), on any object. */
  brandPlane(brand: string, maxW: number, maxH: number): THREE.Mesh | null;
  /** Where the official map hangs the building's signs (official metres, see LogoSign). Empty when unknown. */
  signs(id: string): LogoSign[];
  /**
   * The building's signs exactly where the official map hangs them, ready to add to the festival root: positions in
   * the festival frame (x = east, y = up, z = -north, metres), each panel facing its official direction. The official
   * panels sit on the footprint edge at about 0.7 of the official height, so they suit models that keep that wall.
   */
  placedSigns(id: string): THREE.Mesh[];
  dispose(): void;
}

/** `baseUrl` is the folder that holds index.json and the images (e.g. "/map/logos/"). */
export function createLogos(index: LogoIndex | null, baseUrl: string): Logos {
  const loader = new THREE.TextureLoader();
  const textures = new Map<string, THREE.Texture>();
  const materials = new Map<string, THREE.MeshBasicMaterial>();
  const geometries = new Map<string, THREE.PlaneGeometry>();
  const entries = index?.cladiri ?? {};
  const props = index?.recuzita ?? {};
  const brandFiles = index?.branduri ?? {};
  const entry = (id: string): LogoEntry | undefined => entries[id] ?? props[id];

  const materialFor = (fisier: string) => {
    let mat = materials.get(fisier);
    if (!mat) {
      const tex = loader.load(baseUrl + fisier);
      tex.colorSpace = THREE.SRGBColorSpace;
      tex.anisotropy = 4;
      textures.set(fisier, tex);
      // Unlit, like a printed or backlit sign; the offset keeps it from flickering against the wall behind it.
      mat = new THREE.MeshBasicMaterial({ map: tex, toneMapped: false, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -2 });
      materials.set(fisier, mat);
    }
    return mat;
  };
  const sized = (fisier: string, w: number, h: number) => {
    const key = `${w.toFixed(3)}x${h.toFixed(3)}`;
    let geo = geometries.get(key);
    if (!geo) geometries.set(key, (geo = new THREE.PlaneGeometry(w, h)));
    const mesh = new THREE.Mesh(geo, materialFor(fisier));
    mesh.userData.noShadow = true;
    return mesh;
  };
  const fitted = (e: { fisier: string; w: number; h: number } | undefined, maxW: number, maxH: number) => {
    if (!e || !e.w || !e.h) return null;
    const k = Math.min(maxW / e.w, maxH / e.h);
    return sized(e.fisier, e.w * k, e.h * k);
  };

  return {
    has: (id) => !!entry(id),
    plane: (id, maxW, maxH) => {
      const mesh = fitted(entry(id), maxW, maxH);
      if (mesh) mesh.userData.logoFor = id;
      return mesh;
    },
    brands: (id) => {
      const e = entry(id);
      return e ? (e.branduri ?? (e.brand ? [e.brand] : [])) : [];
    },
    brandPlane: (brand, maxW, maxH) => fitted(brandFiles[brand], maxW, maxH),
    signs: (id) => entries[id]?.semne ?? [],
    placedSigns: (id) =>
      (entries[id]?.semne ?? []).map((s) => {
        const mesh = sized(s.fisier, s.latime_m, s.inaltime_m);
        mesh.position.set(s.centru[0], s.centru[2], -s.centru[1]);
        mesh.rotation.y = Math.atan2(s.normala[0], -s.normala[1]); // +Z of the panel -> (east, -north) of the normal
        mesh.userData.logoFor = id;
        return mesh;
      }),
    dispose() {
      textures.forEach((t) => t.dispose());
      materials.forEach((m) => m.dispose());
      geometries.forEach((g) => g.dispose());
    },
  };
}

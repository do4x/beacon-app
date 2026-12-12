// Model of an official building that has no hand-made landmark model: built from its official footprint, height,
// floors, facing side and type. Everything made here counts as "aproximat" in the final report.
// This file only chooses the type; the models are in generic/ (stall, bar, services, special).
//
// Type rules, first match wins:
//   official special model (court, skate, track, perimeter, dedicated) -> open area; vending -> vending machines
//   name "Top-up n" -> Top-up kiosk; "WC…" -> toilet block; "Cort Medical" -> tent; "Medical" / "MAI" / "Help Desk" -> service kiosk
//   name Tehnic / Backstage / Depozitare / Birou / Receptie -> technical container
//   name "BAR n" / "Cocktail bar", or a big brand drink stand (category b, 6 m deep) -> drink bar
//   "Altos" -> lounge with a sign tower
//   otherwise a container stall chosen by the category letter: f food, b drinks, s shop, r brand stand, l lounge
import * as THREE from "three";
import { buildBar } from "./generic/bar.ts";
import { stallColors } from "./generic/palette.ts";
import { altosTower, buildKiosk, buildTech, buildTent, buildVending, buildWC } from "./generic/services.ts";
import { fallbackBox, isOpenArea, openArea } from "./generic/special.ts";
import { buildStall } from "./generic/stall.ts";
import type { StallKind } from "./generic/stall.ts";
import { makeFr } from "./generic/util.ts";
import type { Building, BuildCtx } from "./types.ts";

export function buildGeneric(b: Building, ctx: BuildCtx): THREE.Object3D {
  try {
    if (b.model && isOpenArea(b.model)) return openArea(b);
    const fr = makeFr(b, ctx);
    const name = (b.nume ?? "").trim();
    if (b.model === "vending") buildVending(fr);
    else if (/^top-?up/i.test(name)) buildKiosk(fr, "topup");
    else if (/^wc/i.test(name)) buildWC(fr);
    else if (/cort medical/i.test(name)) buildTent(fr);
    else if (/^medical$/i.test(name)) buildKiosk(fr, "medical");
    else if (/^mai$/i.test(name)) buildKiosk(fr, "mai");
    else if (/^help desk$/i.test(name)) buildKiosk(fr, "help");
    else if (/^(tehnic|backstage|depozitare|birou|receptie)/i.test(name)) buildTech(fr);
    else if (/^bar \d+/i.test(name) || /cocktail bar/i.test(name)) buildBar(fr);
    else if (b.categorie === "b" && fr.d >= 6 && fr.w >= 9) {
      const c = stallColors(b);
      const brand = /ursus/i.test(name) ? "#c8102e" : c.accent;
      buildBar(fr, { wall: c.body, roof: "#1a1b20", panel: brand, counter: brand });
    } else if (b.id === "nib-046") {
      buildStall(fr, { kind: "lounge", flat: 3.7 });
      altosTower(fr);
    } else {
      let kind: StallKind = b.categorie === "f" ? "food" : b.categorie === "b" ? "drink" : b.categorie === "l" ? "lounge" : "shop";
      if (!b.categorie && /popcorn|dines/i.test(name)) kind = "food";
      buildStall(fr, { kind });
    }
    return fr.root;
  } catch (e) {
    console.error(`[map3d] generic ${b.id}:`, e);
    return fallbackBox(b, ctx);
  }
}

// Hand-made models of the stages and big venues. `registry` maps an official building id to its model; `extras`
// are objects that are not official buildings (cable towers, the Beer Garden dome, the sunshade "flowers").
// The models themselves live in ./stages/. See ../README.md.
import type { ExtraDef, Registry } from "../types.ts";
import { arena, scena02 } from "./stages/scena02.ts";
import { bar16, houseOfGlo, ultraVip } from "./stages/arena-vip.ts";
import { beerDome, beerGarden, scena01, ursusBars } from "./stages/beer-garden.ts";
import { cableTowers } from "./stages/cable-towers.ts";
import { centerStage } from "./stages/center-stage.ts";
import { flowers } from "./stages/flowers.ts";
import { kent, theFool } from "./stages/kent-fool.ts";
import { minaSquare, spaceTheater } from "./stages/space-theater.ts";

export const registry: Registry = {
  "nib-350": centerStage,
  "nib-189": scena02,
  "nib-155": arena,
  "nib-009": ultraVip,
  "nib-010": bar16,
  "nib-011": houseOfGlo,
  "nib-195": scena01,
  "nib-162": beerGarden,
  ...ursusBars,
  "nib-405": spaceTheater,
  "nib-004": minaSquare,
  "nib-404": kent,
  "nib-075": theFool,
};
export const extras: ExtraDef[] = [cableTowers, beerDome, flowers];

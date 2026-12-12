// Hand-made landmark models. `registry` maps an official building id to its model; `extras` are objects that are
// not official buildings (decor, cables, inflatables). See ../README.md.
// This file: the LIDL zip-line towers, the planet park's NIBIRU planet, the sport and play areas, the LIDL store and
// the BT stand. Models are in ./attractions/.
import { bearingGroup } from "../frame.ts";
import type { ExtraDef, Registry } from "../types.ts";
import { buildLidlTower1, buildLidlTower2, buildTower1Sails, buildZipLine, TOWER1_HEIGHT, TOWER2_HEIGHT } from "./attractions/lidl-towers.ts";
import { BT_SPHERE_HEIGHT, BT_STAND_HEIGHT, BUS_BAR_HEIGHT, CRANE_HEIGHT, buildBtSphere, buildBtStand, buildBusBar, buildCrane } from "./attractions/bt.ts";
import { HYPE_HEIGHT, buildHypePlay } from "./attractions/hype.ts";
import { COURT_B_HEIGHT, COURT_P_HEIGHT, RINK_HEIGHT, buildBasketball, buildPadel, buildRollerRink } from "./attractions/sport.ts";
import { ASAP_HEIGHT, LIDL_STORE_HEIGHT, buildAsapLidl, buildLidlStore } from "./attractions/lidl-store.ts";
import { nibiruPlanet } from "./attractions/planets.ts";

export const registry: Registry = {
  "nib-003": {
    build: buildLidlTower1,
    sursa: "fotografii",
    nota: `Coșul LIDL din fotografii: ${TOWER1_HEIGHT.toFixed(1)} m până în vârful cadrului de truss (oficial 9.6 m).`,
  },
  "nib-005": {
    build: buildLidlTower2,
    sursa: "fotografii",
    aproximat: true,
    nota: `Turnul cu cap cub „15 ANI / LIDL” (fotografia Muzeul planetelor 3, de departe): ${TOWER2_HEIGHT.toFixed(1)} m (oficial 9.6 m); punte, pânze, șezlonguri și chioșc după harta 3D oficială.`,
  },
  "nib-002": {
    build: buildHypePlay,
    sursa: "fotografii",
    aproximat: true,
    nota: `Hype Play: domul gri „hyPe” (≈ ${HYPE_HEIGHT.toFixed(0)} m, oficial 9.6 m), traseul gonflabil cu arcade neon, tobogane, perete de cățărare, astronaut gonflabil și chioșcuri după fotografia de la intrare și capturile oficiale (33), (34); amplasarea pieselor după codul hărții oficiale, formele gonflabilelor aproximate.`,
  },
  "nib-053": {
    build: buildLidlStore,
    sursa: "capturi oficiale",
    aproximat: true,
    nota: `Magazinul LIDL: hală albă cu bandă de ferestre pătrate, portic vitrat pe stâlpi în formă de T, sigla LIDL pe colț (${LIDL_STORE_HEIGHT.toFixed(1)} m cu parapetul; oficial 6.4 m). Fără fotografie, după capturile oficiale (31), (32); fața spre scenă, ca în codul hărții oficiale.`,
  },
  "nib-315": {
    build: buildAsapLidl,
    sursa: "capturi oficiale",
    aproximat: true,
    nota: `ASAP Lidl: turn albastru cu dungi roșii/galbene/albastre, portal cu tejghea galbenă; ${ASAP_HEIGHT.toFixed(1)} m (oficial 3.6 m). Forma după modelul hărții oficiale; fără fotografie. Semnul oficial rămâne pe marginea amprentei.`,
  },
  "nib-140": {
    build: buildRollerRink,
    sursa: "capturi oficiale",
    aproximat: true,
    nota: `Pistă de role: podea octogonală cu garduri de sticlă joase, tobă DJ și glob oglindă în mijloc (≈ ${RINK_HEIGHT.toFixed(1)} m cu globul; oficial 4 m). Fără fotografie, după harta 3D oficială.`,
  },
  "nib-145": {
    build: buildBasketball,
    sursa: "capturi oficiale",
    aproximat: true,
    nota: `Teren de baschet pe asfalt închis cu linii galbene, două panouri și gard galben de ${COURT_B_HEIGHT.toFixed(0)} m (oficial 3.6 m). Fără fotografie (captura oficială (23)).`,
  },
  "nib-146": {
    build: buildPadel,
    sursa: "capturi oficiale",
    aproximat: true,
    nota: `Teren de padel albastru cu pereți de sticlă de 3 m și plasă, gard ${COURT_P_HEIGHT.toFixed(0)} m (oficial 3.6 m). Fără fotografie (captura oficială (23)).`,
  },
  "nib-147": {
    build: buildPadel,
    sursa: "capturi oficiale",
    aproximat: true,
    nota: `Al doilea teren de padel, același model ca nib-146 (${COURT_P_HEIGHT.toFixed(0)} m, oficial 3.6 m). Fără fotografie.`,
  },
  "nib-148": {
    build: buildBtStand,
    sursa: "fotografii",
    nota: `Standul BT UNIVERSE din fotografii (containere pe două niveluri, turn de belvedere cu copertină): ${BT_STAND_HEIGHT.toFixed(1)} m până în vârful turnului (oficial 3.6 m).`,
  },
  "nib-149": {
    build: buildBusBar,
    sursa: "fotografii",
    nota: `Barul din autocarul roșu Coca-Cola din fotografia tirolienei, pe amprenta BAR 07; ${BUS_BAR_HEIGHT.toFixed(1)} m (oficial 3.6 m). Autocarul stă pe axa scurtă a amprentei, botul spre sud-sud-vest.`,
  },
};

export const extras: ExtraDef[] = [
  {
    id: "x-sfera-bt",
    nume: "Sfera cu zăbrele BT",
    build: buildBtSphere,
    pozitie: "oficială",
    sursa: "fotografii",
    inaltime_m: BT_SPHERE_HEIGHT,
    nota: "Punct din codul hărții oficiale (−196.4, 84.7). Din fotografii: Ø ≈ 11.5 m cu vârful la ≈ 17 m (harta 3D oficială o desenează cu vârful la 11.8 m).",
  },
  {
    id: "x-macara",
    nume: "Macara cu platformă suspendată",
    build: buildCrane,
    pozitie: "estimată din fotografii",
    sursa: "fotografii",
    inaltime_m: CRANE_HEIGHT,
    nota: "Macara telescopică cu masă suspendată (≈ 33 m), la vest de standul BT; poziția ±15 m pe linia de privire a fotografiei tirolienei.",
  },
  {
    id: "x-tiroliana-lidl",
    nume: "Tiroliana LIDL (cabluri)",
    build: buildZipLine,
    pozitie: "oficială",
    sursa: "fotografii",
    inaltime_m: TOWER2_HEIGHT,
    nota: "Două cabluri între vârfurile de truss ale nib-005 și nib-003 (capete din harta oficială); trec pe lângă fața barului Tuborg.",
  },
  {
    id: "x-panze-lidl-1",
    nume: "Pânze de umbrire LIDL Tower #1",
    build: buildTower1Sails,
    pozitie: "estimată din fotografii",
    sursa: "fotografii",
    inaltime_m: 7.6,
    nota: "Pânze galbene pe stâlpi în jurul coșului LIDL, așezate după fotografia tirolienei.",
  },
  {
    id: "x-planeta-nibiru",
    nume: "Planeta NIBIRU cu litere",
    build: () => {
      const g = bearingGroup(-82.0, 37.0, 45);
      g.add(nibiruPlanet());
      return g;
    },
    pozitie: "oficială",
    sursa: "fotografii",
    inaltime_m: 5.52,
    nota: "Punct din codul hărții oficiale (−82.0, 37.0); balon Ø 5.4 m pe inel jos (oficial: pe soclu de 0.9 m, vârf 6.2 m). Literele privesc spre nord-est (estimat din fotografia cu tobele).",
  },
];

// Hand-made models of the two entrance gates, the Ferris wheel and the amusement park (agent "porti").
// `registry` maps an official building id to its model; `extras` are objects that are not official buildings.
// The model code is in ./gates-rides/. See ../README.md.
import type { ExtraDef, Registry } from "../types.ts";
import { buildAstronaut, buildGate1 } from "./gates-rides/gate1.ts";
import { buildWheel } from "./gates-rides/wheel.ts";
import { buildAlibaba, buildBumperCars, buildGameStall, buildPendulum, buildReboundIsland, buildSmallSwing, buildSwingTower } from "./gates-rides/rides.ts";
import { buildGate2, buildGate2Barriers, buildNibiruSphere } from "./gates-rides/gate2.ts";

export const registry: Registry = {
  "nib-156": {
    build: buildGate1,
    sursa: "fotografii",
    nota: "Arc semicircular LED: rază exterioară 12,5 m (lungimea oficială 25,2 m), deschidere 15,6 × 7,8 m, adâncime 4 m, " +
      "înalt de 12,5 m (13,6 m cu plăcuțele de pe margine); oficial 3,6 m. Afară „NIBIRU FESTIVAL CITY”, înăuntru „NIBIRU SEE YOU TOMORROW”. " +
      "Stă pe amprenta oficială (măsurat pe model: depășește cel mult 0,8 m la colțurile soclului de sud-vest, unde latura de nord-vest a amprentei e cu 0,85 m mai scurtă decât lungimea arcului; fotografia arată arcul cât toată poarta).",
  },
  "nib-006": {
    build: buildWheel,
    sursa: "fotografii",
    nota: "Roată albă cu 18 cabine de sticlă, jantă dublă cu LED albastru, spițe cu LED portocaliu, disc LED albastru la butuc. " +
      "Rază 10,6 m (diametrul = latura lungă a amprentei, 22,6 m), butuc la 14 m, vârf ≈ 24,6 m; oficial 9,6 m. Se rotește încet (o tură în 150 s).",
  },
  "nib-008": {
    build: buildGate2,
    sursa: "fotografii",
    nota: "Două corturi albe în două ape, alăturate pe latura lungă, cu coamele pe direcția nord-sud (din sud linia acoperișului e un „M”): " +
      "streașină 4,2 m, coamă 6,4 m (= oficial 6,4 m). Laturi deschise, stâlpi de aluminiu, culoare cu turnichete, panouri roz și „OBIECTE INTERZISE”. " +
      "În fotografia din dronă corturile par cu 8-10 m mai la nord decât amprenta; am păstrat amprenta oficială.",
  },
  "nib-318": {
    build: buildSwingTower,
    sursa: "fotografii",
    nota: "Pe amprenta „Pendul” fotografiile arată turnul cu scaune pe lanțuri (poziția din „Imagine roata” și „Imagine intrare nibiru astronaut”); " +
      "numele oficial pare al altei ediții. Bază octogonală, turn-zăbrele alb cu miez mov luminat, coroană cu 12 brațe și scaune la ≈ 23 m care se rotește, " +
      "vârf la 31 m (măsurat pe „Imagine roata”: ≈ 30 m); oficial 9,6 m.",
  },
  "nib-320": {
    build: buildPendulum,
    sursa: "fotografii",
    nota: "Pe amprenta rotundă „Enterprise” stă pendulul „XXL”: cadrul în A cu brațul roșu se vede exact acolo în „Imagine roata”, iar „Imagine carusel…” e făcută din gondola lui, " +
      "spre poartă. Două cadre în A albe cu LED verde (deschidere 14,8 m, în amprenta de 18 m), vârf 14,8 m, firma „XXL” până la ≈ 18 m; oficial 9,6 m. " +
      "Brațul se balansează și gondola se rotește.",
  },
  "nib-158": {
    build: buildAlibaba,
    sursa: "capturi oficiale",
    nota: "Magazin de suveniruri (textul hărții oficiale): tarabă lungă cu tejghea, copertină în dungi și frontispiciu „ALIBABA”. Nu apare în fotografii. Înalt 4,5 m; oficial 3,6 m. " +
      "Covorul zburător „1001 NACHTS” din rides-night-crowd nu e pus pe nicio amprentă: în „Imagine roata” nu se vede turnul lui (fotografia e probabil din altă ediție).",
  },
  "nib-319": {
    build: buildSmallSwing,
    sursa: "capturi oficiale",
    nota: "„Fly Tower”: în „Imagine roata” nu se vede nimic înalt pe acest loc, așa că e un carusel mic cu scaune pe lanțuri la înălțimea oficială de 9,6 m (aproximat).",
  },
  "nib-157": {
    build: buildBumperCars,
    sursa: "fotografii",
    aproximat: true,
    nota: "Pista de mașinuțe: acoperiș plat în carouri pe stâlpi la 4,6 m, frontispiciu pictat cu mașini și becuri (văzut în „Imagine carusel…”), " +
      "12 mașinuțe, casă mov, cabină verde. Vârf ≈ 6 m; oficial 3,6 m. Interiorul nu apare în fotografii.",
  },
  "nib-160": {
    build: buildReboundIsland,
    sursa: "capturi oficiale",
    nota: "Insulă gonflabilă (saltea, palmier, tobogan), după nume; nu apare în fotografii. Înaltă ≈ 4,6 m; oficial 3,6 m.",
  },
  "nib-204": {
    build: buildGameStall,
    sursa: "capturi oficiale",
    nota: "Tarabă de joc „Basketball”, același tip ca „Hook a Duck” din fotografie (acoperiș ascuțit în dungi vișinii, tejghea roz, premii); nu apare în fotografii. Vârf 3,6 m (= oficial).",
  },
  "nib-205": {
    build: buildGameStall,
    sursa: "fotografii",
    aproximat: true,
    nota: "Tarabă de joc „Hook a Duck”: firma portocalie „HOOK A DUCK” și acoperișurile ascuțite în dungi vișinii se văd în rides-night-crowd; restul aproximat. Vârf 3,6 m (= oficial).",
  },
  "nib-206": {
    build: buildGameStall,
    sursa: "capturi oficiale",
    nota: "Tarabă de joc „Colours Islands”, același tip ca „Hook a Duck” din fotografie (acoperiș ascuțit în dungi vișinii, tejghea roz, premii); nu apare în fotografii. Vârf 3,6 m (= oficial).",
  },
  "nib-207": {
    build: buildGameStall,
    sursa: "capturi oficiale",
    nota: "Tarabă de joc „Lobster Pot Line”, același tip ca „Hook a Duck” din fotografie (acoperiș ascuțit în dungi vișinii, tejghea roz, premii); nu apare în fotografii. Vârf 3,6 m (= oficial).",
  },
  "nib-208": {
    build: buildGameStall,
    sursa: "capturi oficiale",
    nota: "Tarabă de joc „Ring Toss”, același tip ca „Hook a Duck” din fotografie (acoperiș ascuțit în dungi vișinii, tejghea roz, premii); nu apare în fotografii. Vârf 3,6 m (= oficial).",
  },
  "nib-209": {
    build: buildGameStall,
    sursa: "capturi oficiale",
    nota: "Tarabă de joc „Blockbuster Line”, același tip ca „Hook a Duck” din fotografie (acoperiș ascuțit în dungi vișinii, tejghea roz, premii); nu apare în fotografii. Vârf 3,6 m (= oficial).",
  },
  "nib-210": {
    build: buildGameStall,
    sursa: "capturi oficiale",
    nota: "Tarabă de joc „Basketball”, același tip ca „Hook a Duck” din fotografie (acoperiș ascuțit în dungi vișinii, tejghea roz, premii); nu apare în fotografii. Vârf 3,6 m (= oficial).",
  },
};

export const extras: ExtraDef[] = [
  {
    id: "x-astronaut",
    nume: "Astronaut gonflabil la Poarta Acces 1",
    build: buildAstronaut,
    pozitie: "estimată din fotografii",
    sursa: "fotografii",
    inaltime_m: 10.5,
    nota: "Lângă piciorul de sud-vest al arcului, în fața feței exterioare, între garduri; ține sfera roz „NIBIRU”.",
  },
  {
    id: "x-sfera-nibiru",
    nume: "Sfera NIBIRU cu fântână (Poarta Acces 2)",
    build: buildNibiruSphere,
    pozitie: "oficială",
    sursa: "fotografii",
    inaltime_m: 9.3,
    nota: "Poziția: obiectul fixat în codul hărții oficiale la (75,6; −223,9). Aspect din fotografia din dronă: sferă din bare plate împletite, " +
      "8,8 m diametru, luminată magenta/mov, litere „NIBIRU” spre sud, bazin rotund de 13,3 m cu apă roșie, jeturi și balustradă.",
  },
  {
    id: "x-garduri-poarta-2",
    nume: "Garduri de coadă la Poarta Acces 2",
    build: buildGate2Barriers,
    pozitie: "estimată din fotografii",
    sursa: "fotografii",
    inaltime_m: 4.2,
    nota: "Gardurile au 1,1 m, stâlpii bannerelor 4,2 m. Culoarul de coadă (≈ 8 m lat) de la cortul de est spre sud, pe lângă bazinul sferei, plus liniile de la vest de bazin și trei bannere mov; poziții estimate din fotografia din dronă.",
  },
];

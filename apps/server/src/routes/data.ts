// Read-only reference data for the web app: POIs, zones, walking routes.
// (Positions and zones are edited in data/pois.json and data/zones.json, then `npm run seed`.)
import { Router } from "express";
import { z } from "zod";
import path from "node:path";
import { cache, readJson } from "../data.ts";
import { env, REPO_ROOT } from "../env.ts";
import type { ArtistInfo } from "../../../../packages/shared/lineup.ts";
import type { EventItem } from "../../../../packages/shared/types.ts";
import { walkingRoute } from "../route.ts";

export const dataRouter = Router();

dataRouter.get("/pois", (_req, res) => void res.json(cache.pois));
dataRouter.get("/zones", (_req, res) => void res.json(cache.zones));
dataRouter.get("/events", (_req, res) => void res.json(cache.events)); // mock schedule (data/events.json)

// MOCK artist facts (artists/artisti_pool.json, estimated values), matched to the schedule by name in the lineup strip.
let artists: ArtistInfo[] | null = null;
dataRouter.get("/artists", async (_req, res) => {
  artists ??= (await readJson<ArtistInfo[]>(path.join(REPO_ROOT, "artists", "artisti_pool.json"), [])).map((a) => ({
    artist_id: a.artist_id, nume: a.nume, tip: a.tip ?? null, gen_muzical: a.gen_muzical ?? null, tara: a.tara ?? null,
    fictiv: !!a.fictiv, varsta_medie_public: a.varsta_medie_public ?? null, artist_popularitate: a.artist_popularitate ?? null,
  }));
  res.json(artists);
});

// The programme the crowd predictions are calculated with (timetables/, MOCK), in the format of /events, one entry per night.
// Its three stages are the ones of the prediction model; the app's schedule (/events) has its own artists for some nights.
const STAGE_POI: Record<string, string> = { main_stage: "loc-b", arena: "loc-a", scena_promenada: "loc-c" };
interface Night { noapte_id: string; data: string; eveniment: string; concerte: { concert_id: string; artist: string; scena: string; start: string; final: string }[] }
let program: { data: string; nume: string; concerte: EventItem[] }[] | null = null;
dataRouter.get("/program", async (_req, res) => {
  program ??= (await readJson<Night[]>(path.join(REPO_ROOT, "timetables", "nopti_referinta.json"), [])).map((n) => {
    // Hours before noon belong to the next day.
    const at = (t: string) => { const d = new Date(`${n.data}T00:00:00Z`); if (t < "12:00") d.setUTCDate(d.getUTCDate() + 1); return `${d.toISOString().slice(0, 10)}T${t}:00+03:00`; };
    return {
      data: n.data, nume: n.eveniment,
      concerte: n.concerte.filter((c) => STAGE_POI[c.scena]).map((c) => ({ id: c.concert_id, title: c.artist, artist: c.artist, venue_poi_id: STAGE_POI[c.scena], starts_at: at(c.start), ends_at: at(c.final), genre: null, description: "MOCK — program fictiv pentru demo." })),
    };
  });
  res.json(program);
});

// Walking route between two image-pixel points: /api/route?from=x,y&to=x,y
dataRouter.get("/route", (req, res) => {
  const pt = z.string().regex(/^\d+(\.\d+)?,\d+(\.\d+)?$/).transform((s) => { const [x, y] = s.split(",").map(Number); return { x, y }; });
  const q = z.object({ from: pt, to: pt }).parse(req.query);
  const r = walkingRoute(q.from, q.to);
  res.json(r ? { points: r.points.map(([x, y]) => [Math.round(x), Math.round(y)]), distance_m: Math.round(r.lengthPx * env.pxToM) } : null);
});

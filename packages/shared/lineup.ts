// Live lineup per stage: who is on now, who is next, when each set starts and ends.
// Used by the web dashboard (LineupStrip) and the Expo staff app. Plain data: no React, no browser APIs.
// Source: the MOCK schedule in data/events.json (GET /api/events) + the artist pool (GET /api/artists).
import type { EventItem, Poi } from "./types.ts";

/** Subset of artists/artisti_pool.json that we show (mock / estimated values). */
export interface ArtistInfo {
  artist_id: string;
  nume: string;
  tip: string | null;
  gen_muzical: string | null;
  tara: string | null;
  fictiv: boolean;
  varsta_medie_public: number | null;
  artist_popularitate: number | null;
}

export interface StageSlot {
  event: EventItem;
  start: number;
  end: number;
  /** Extra facts from the artist pool when the name matches (mock data). */
  info: ArtistInfo | null;
}

export interface StageLineup {
  stage: Poi | { id: string; name: string; x: null; y: null; zone_id: null };
  current: StageSlot | null;
  /** 0..1 progress of the current set. */
  progress: number;
  /** Remaining sets in the window, current excluded, in start order. */
  upcoming: StageSlot[];
}

const HOUR = 3600_000;

/** Lineup for every stage that has a set now or starting soon. Stages are sorted: live first, then next start. */
export function buildLineup(events: EventItem[], pois: Poi[], artists: ArtistInfo[], now: number): StageLineup[] {
  const byName = new Map(artists.map((a) => [a.nume.toLowerCase(), a]));
  const slots: StageSlot[] = events
    .map((e) => ({ event: e, start: Date.parse(e.starts_at), end: Date.parse(e.ends_at), info: byName.get(e.artist.toLowerCase()) ?? null }))
    .filter((s) => Number.isFinite(s.start) && Number.isFinite(s.end))
    .sort((a, b) => a.start - b.start);

  // Tonight = sets starting in the next 10 h. Between nights (after closing), look a full day ahead.
  const build = (horizon: number) => {
    const stages = new Map<string, StageLineup>();
    for (const s of slots) {
      if (s.end <= now || s.start > now + horizon) continue;
      const id = s.event.venue_poi_id;
      let st = stages.get(id);
      if (!st) {
        const poi = pois.find((p) => p.id === id);
        st = { stage: poi ?? { id, name: id, x: null, y: null, zone_id: null }, current: null, progress: 0, upcoming: [] };
        stages.set(id, st);
      }
      if (s.start <= now && !st.current) {
        st.current = s;
        st.progress = Math.min(1, Math.max(0, (now - s.start) / (s.end - s.start)));
      } else st.upcoming.push(s);
    }
    return [...stages.values()];
  };
  let list = build(10 * HOUR);
  if (list.length === 0) list = build(24 * HOUR);
  const key = (l: StageLineup) => (l.current ? 0 : 1);
  const nextStart = (l: StageLineup) => l.current?.start ?? l.upcoming[0]?.start ?? Infinity;
  return list.sort((a, b) => key(a) - key(b) || nextStart(a) - nextStart(b) || a.stage.name.localeCompare(b.stage.name));
}

/** "HH:mm" in Europe/Bucharest. */
export function hhmm(ms: number): string {
  return new Intl.DateTimeFormat("ro-RO", { timeZone: "Europe/Bucharest", hour: "2-digit", minute: "2-digit", hour12: false }).format(ms);
}

/** "1 h 15 min", "45 min". */
export function duration(ms: number): string {
  const m = Math.round(ms / 60_000);
  return m >= 60 ? `${Math.floor(m / 60)} h${m % 60 ? ` ${m % 60} min` : ""}` : `${m} min`;
}

/** "în 12 min", "în 1 h 5 min", "acum". */
export function inTime(ms: number, now: number): string {
  return ms <= now ? "acum" : `în ${duration(ms - now)}`;
}

/** Romanian labels for the pool's artist type. */
export const ARTIST_TYPE: Record<string, string> = { headliner: "Headliner", main: "Main act", support: "Support", local: "Artist local" };

/** One colour per stage (POI id), used on the lineup cards and to highlight the stage on the ops map. */
export const STAGE_COLOR: Record<string, string> = {
  "loc-a": "#ec4899", // NIBIRU Arena
  "loc-b": "#8b5cf6", // NIBIRU Central Stage
  "loc-c": "#f59e0b", // Berăria
  "loc-d": "#94a3b8", // The Fool (stand-up)
  "exp-i": "#3b82f6", // NIBIRU Space Theatre
  "music-t": "#84cc16", // The Bus
  "music-r": "#06b6d4", // Eclipse Music Spot
  "music-v": "#f97316", // Piațeta NIBIRU
  "music-s": "#b08968", // Domeniile Mitroi
};
const SPARE = ["#ec4899", "#8b5cf6", "#f59e0b", "#3b82f6", "#84cc16", "#06b6d4", "#f97316"];
export function stageColor(id: string): string {
  if (STAGE_COLOR[id]) return STAGE_COLOR[id];
  let h = 0;
  for (const ch of id) h = (h * 31 + ch.charCodeAt(0)) >>> 0;
  return SPARE[h % SPARE.length];
}

/** Short stage name for tight spots (map labels): "NIBIRU Arena" -> "Arena". */
export function shortStage(name: string): string {
  return name.replace(/^NIBIRU\s+/, "").replace(/\s+(by URSUS|NIBIRU|Stand-up Comedy|Music Spot)$/, "").trim();
}

/** Every stage that has at least one set in the schedule (for the map layer), with its live state. */
export function stagesOf(events: EventItem[], pois: Poi[], now: number): { poi: Poi; color: string; current: EventItem | null; next: EventItem | null }[] {
  const ids = [...new Set(events.map((e) => e.venue_poi_id))];
  return ids.flatMap((id) => {
    const poi = pois.find((p) => p.id === id);
    if (!poi || poi.x == null || poi.y == null) return [];
    const mine = events.filter((e) => e.venue_poi_id === id).sort((a, b) => Date.parse(a.starts_at) - Date.parse(b.starts_at));
    const current = mine.find((e) => Date.parse(e.starts_at) <= now && now < Date.parse(e.ends_at)) ?? null;
    const next = mine.find((e) => Date.parse(e.starts_at) > now) ?? null;
    return [{ poi, color: stageColor(id), current, next }];
  });
}

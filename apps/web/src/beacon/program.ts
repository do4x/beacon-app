// The programme of every festival night that can be picked: the app's own schedule (data/events.json) and, for the nights
// it does not cover, the one the crowd predictions are made with (/api/program). Both are fictional.
import { useEffect, useState } from "react";
import type { ArtistInfo, StageSlot } from "../../../../packages/shared/lineup.ts";
import type { EventItem, Poi } from "../../../../packages/shared/types.ts";
import { api } from "../lib/api.ts";

const HOUR = 3600_000;
interface NightProgram { data: string; concerte: EventItem[] }
export interface Program {
  events: EventItem[]; pois: Poi[]; artists: ArtistInfo[];
  /** Nights whose predictions are calculated with another programme than the one shown. */
  differs: Set<string>;
}

/** A festival-local time without a zone ("2026-08-15T22:30"): the festival is in summer time, as the schedule files. */
export const momentMs = (ts: string) => Date.parse(`${ts.slice(0, 16)}:00+03:00`);
/** The night a moment belongs to, by the date it starts: 01:30 on the 16th is still the night of the 15th. */
export const nightKey = (ms: number) => new Date(ms + 3 * HOUR - 12 * HOUR).toISOString().slice(0, 10);

let loading: Promise<Program> | null = null;
function loadProgram(): Promise<Program> {
  loading ??= Promise.all([
    api<EventItem[]>("/api/events"), api<Poi[]>("/api/pois"),
    api<ArtistInfo[]>("/api/artists").catch(() => []), api<NightProgram[]>("/api/program").catch(() => []),
  ]).then(([own, pois, artists, nights]) => {
    const covered = new Set(own.map((e) => nightKey(Date.parse(e.starts_at))));
    const other = nights.filter((n) => !covered.has(n.data));
    return { events: [...own, ...other.flatMap((n) => n.concerte)], pois, artists, differs: new Set(nights.filter((n) => covered.has(n.data)).map((n) => n.data)) };
  });
  loading.catch(() => { loading = null; });
  return loading;
}
export function useProgram() {
  const [data, setData] = useState<Program | null>(null);
  useEffect(() => {
    let alive = true, timer: ReturnType<typeof setTimeout> | undefined;
    const load = () => { loadProgram().then((d) => { if (alive) setData(d); }, () => { if (alive) timer = setTimeout(load, 5000); }); };
    load();
    return () => { alive = false; clearTimeout(timer); };
  }, []);
  return data;
}

export interface Concert extends StageSlot { stage: Poi | null }
/** The concerts of the night `at` belongs to, in the order they start, and where each one is at that moment. */
export function nightOf(p: Program, at: number) {
  const key = nightKey(at), info = new Map(p.artists.map((a) => [a.nume.toLowerCase(), a])), poi = new Map(p.pois.map((x) => [x.id, x]));
  const all = p.events.map((event): Concert => ({ event, start: Date.parse(event.starts_at), end: Date.parse(event.ends_at), info: info.get(event.artist.toLowerCase()) ?? null, stage: poi.get(event.venue_poi_id) ?? null }))
    .filter((c) => nightKey(c.start) === key).sort((a, b) => a.start - b.start || a.end - b.end);
  return { key, all, now: all.filter((c) => c.start <= at && at < c.end), next: all.filter((c) => c.start > at), over: all.filter((c) => c.end <= at) };
}

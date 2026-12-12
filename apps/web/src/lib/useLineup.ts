// Schedule data for the lineup strip and the stages layer of the ops map (MOCK: data/events.json + artist pool).
import { useEffect, useState } from "react";
import type { EventItem, Poi } from "../../../../packages/shared/types.ts";
import type { ArtistInfo } from "../../../../packages/shared/lineup.ts";
import { api } from "./api.ts";

export type LineupData = { events: EventItem[]; pois: Poi[]; artists: ArtistInfo[] };

export function useLineupData() {
  const [data, setData] = useState<LineupData | null>(null);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () => Promise.all([api<EventItem[]>("/api/events"), api<Poi[]>("/api/pois"), api<ArtistInfo[]>("/api/artists").catch(() => [])])
      .then(([events, pois, artists]) => { if (alive) setData({ events, pois, artists }); })
      .catch(() => { if (alive) timer = setTimeout(load, 5000); });
    load();
    return () => { alive = false; clearTimeout(timer); };
  }, []);
  return data;
}

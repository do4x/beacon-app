// Ops map layer: every stage highlighted in its own colour (same colours as the lineup strip).
// A ring around the stage (filled and solid while a set is live) + a label with the stage and the act on now.
// Must be rendered inside the map (OpsMap children). MOCK schedule (data/events.json).
import L from "leaflet";
import { Fragment, useMemo } from "react";
import { Circle, Marker, Tooltip } from "react-leaflet";
import { hhmm, shortStage, stagesOf } from "../../../../packages/shared/lineup.ts";
import type { LineupData } from "../lib/useLineup.ts";
import { toLatLng } from "../lib/map.ts";

const RADIUS = 56; // image pixels: Space Theatre and Piațeta are ~85 px apart, so their rings touch a little

const esc = (s: string) => s.replace(/[&<>"]/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" })[c]!);

function labelIcon(name: string, color: string, live: string | null) {
  const html = `<div style="transform:translate(-50%,-100%);display:inline-flex;align-items:center;gap:5px;white-space:nowrap;
    padding:2px 8px 2px 6px;border-radius:9999px;background:rgba(12,10,18,.82);border:1.5px solid ${color};
    color:#fff;font:700 11px/16px system-ui,sans-serif;box-shadow:0 2px 6px rgba(0,0,0,.35)">
    <span style="width:8px;height:8px;border-radius:9999px;background:${color};flex:none${live ? ";box-shadow:0 0 0 3px " + color + "55" : ""}"></span>
    ${esc(name)}${live ? `<span style="font-weight:500;opacity:.8">· ${esc(live)}</span>` : ""}</div>`;
  return L.divIcon({ className: "", iconSize: [0, 0], iconAnchor: [0, 0], html });
}

export function StagesLayer({ data, now, onSelect }: { data: LineupData | null; now: number; onSelect?: (stageId: string) => void }) {
  const step = Math.floor(now / 15_000);
  const stages = useMemo(() => (data ? stagesOf(data.events, data.pois, now) : []), [data, step]); // eslint-disable-line react-hooks/exhaustive-deps
  return (
    <>
      {stages.map(({ poi, color, current, next }) => {
        const pos = toLatLng(poi.x!, poi.y!);
        const tip = (
          <Tooltip direction="top" offset={[0, -8]}>
            <b>{poi.name}</b><br />
            {current ? <>Acum: {current.artist} ({hhmm(Date.parse(current.starts_at))}–{hhmm(Date.parse(current.ends_at))})</> : "Pauză"}
            {next && <><br />Urmează: {next.artist} la {hhmm(Date.parse(next.starts_at))}</>}
          </Tooltip>
        );
        const click = onSelect ? { click: () => onSelect(poi.id) } : undefined;
        return (
          <Fragment key={poi.id}>
            <Circle center={pos} radius={RADIUS} eventHandlers={click} bubblingMouseEvents={false}
              pathOptions={{ color, weight: current ? 4 : 2.5, dashArray: current ? undefined : "6 5", fillColor: color, fillOpacity: current ? 0.4 : 0.12 }}>
              {tip}
            </Circle>
            <Marker position={[pos[0] + RADIUS, pos[1]]} icon={labelIcon(shortStage(poi.name), color, current?.artist ?? null)} eventHandlers={click}
              zIndexOffset={current ? 50 : 0} keyboard={false}>
              {tip}
            </Marker>
          </Fragment>
        );
      })}
    </>
  );
}

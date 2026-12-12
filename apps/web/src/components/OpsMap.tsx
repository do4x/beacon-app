// Ops map (zones coloured by live pressure, AI alerts, open incidents, staff layer). Used by the dashboard (/) and /embed/ops.
import type { ReactNode } from "react";
import L from "leaflet";
import { Marker, Polygon, Tooltip } from "react-leaflet";
import type { Alert, Incident, IncidentType, Zone } from "../../../../packages/shared/types.ts";
import { centroid } from "../../../../packages/shared/geo.ts";
import { pressureColor, type ZonePressure } from "../../../../packages/shared/pressure.ts";
import { MapView } from "./MapView.tsx";
import { StaffLayer } from "./StaffChat.tsx";
import { iconHtml, type IconName } from "./Icon.tsx";
import type { Kind } from "./ui.tsx";
import { toLatLng } from "../lib/map.ts";
import type { StaffOps } from "../lib/staffChat.ts";

export const WINDOW_MIN = 5;
/** The festival grounds (the rest of the sheet is the legend, parking and the beach). Same frame as Beacon. */
const GROUNDS: L.LatLngBoundsExpression = [toLatLng(1430, 2000), toLatLng(3620, 300)];
export const TYPE_META: Record<IncidentType, { kind: Kind; icon: IconName; label: string }> = {
  medical: { kind: "medical", icon: "cross", label: "Medical" },
  security: { kind: "securitate", icon: "shield", label: "Securitate" },
  crowd: { kind: "aglomeratie", icon: "users", label: "Aglomerație" },
  lost_person: { kind: "copil_pierdut", icon: "child", label: "Persoană pierdută" },
  technical: { kind: "tehnic", icon: "wrench", label: "Tehnic" },
  cleanliness: { kind: "curatenie", icon: "broom", label: "Curățenie" },
  other: { kind: "altele", icon: "alert", label: "Altele" },
};
export const TEAMS = ["Echipa Medicală", "Securitate A", "Securitate B", "Staff Arena", "Staff Food Corner", "Staff Transport", "Curățenie", "Help Desk"];
export const INTENT_LABEL: Record<string, string> = {
  water: "apă", toilet: "toalete", queue: "cozi", crowd: "aglomerație", safety: "siguranță", medical: "medical", transport: "transport",
  schedule: "program", directions: "direcții", food: "mâncare", drink: "băuturi", lost_found: "pierdute", tickets_payment: "bilete/plată",
  info: "info", complaint: "plângeri", smalltalk: "small talk", other: "altele",
};

export const ago = (iso: string) => {
  const s = Math.max(0, Math.round((Date.now() - Date.parse(iso)) / 1000));
  return s < 60 ? `${s}s` : s < 3600 ? `${Math.round(s / 60)} min` : `${Math.round(s / 3600)} h`;
};

/** A pin in its kind's colour; an urgent or a new one pulses. */
function incidentIcon(i: Incident, isNew: boolean) {
  const meta = TYPE_META[i.type], urgent = i.severity === 3;
  return L.divIcon({
    className: "",
    iconSize: [36, 36],
    iconAnchor: [18, 18],
    html: `<div class="k-${meta.kind}" style="position:relative;width:36px;height:36px">${isNew || urgent ? `<div class="pulse-ring" style="position:absolute;inset:0;border-radius:9999px;background:var(${urgent ? "--c-critical" : "--k"})"></div>` : ""}<div style="position:absolute;inset:2px;border-radius:9999px;background:linear-gradient(140deg,var(--k2),var(--k) 70%);border:2.5px solid #fff;box-shadow:0 4px 12px rgba(0,0,0,.35);display:flex;align-items:center;justify-content:center">${iconHtml(meta.icon, 18, "#fff")}</div></div>`,
  });
}

function alertIcon() {
  const ring = (delay: string) => `<div class="pulse-ring" style="position:absolute;inset:0;border-radius:9999px;border:4px solid var(--k);animation-delay:${delay}"></div>`;
  return L.divIcon({ className: "", iconSize: [70, 70], iconAnchor: [35, 35], html: `<div class="k-aglomeratie" style="position:relative;width:70px;height:70px;pointer-events:none">${ring("0s")}${ring(".8s")}</div>` });
}

export function OpsMap({ zones, pressure, activeAlerts, openIncidents, isNew, staffOps, showStaff, draft, focusZone, focusPoint, focusOverride, onMapClick, scheme, children }: {
  zones: Zone[];
  pressure: Record<string, ZonePressure | undefined>;
  activeAlerts: Alert[];
  openIncidents: Incident[];
  isNew: (id: string) => boolean;
  staffOps: StaffOps | null;
  showStaff: boolean;
  draft: { x: number; y: number } | null;
  focusZone: string | null;
  focusPoint: { x: number; y: number } | null;
  /** Image-pixel points to frame instead of the zone / point (e.g. a camera or a blind zone picked in the cameras panel). */
  focusOverride?: { x: number; y: number }[] | null;
  onMapClick: (p: { x: number; y: number }) => void;
  scheme?: "light" | "dark";
  /** Extra layers drawn under the incidents and staff (the CCTV layer). */
  children?: ReactNode;
}) {
  const ops = { zones, isNew };
  const staff = { ops: staffOps };
  return (
        <MapView scheme={scheme} home={GROUNDS} onMapClick={onMapClick} focusMaxZoom={focusOverride ? 1.25 : 0}
          focus={focusOverride ? focusOverride : focusZone ? ops.zones.find((z) => z.id === focusZone)?.polygon.map(([x, y]) => ({ x, y }))
            : focusPoint ? [{ x: focusPoint.x - 160, y: focusPoint.y - 110 }, { x: focusPoint.x + 160, y: focusPoint.y + 110 }] : undefined}>
          {ops.zones.filter((z) => z.polygon.length >= 3).map((z) => {
            const p = pressure[z.id];
            return (
              <Polygon key={z.id} positions={z.polygon.map(([x, y]) => toLatLng(x, y))}
                pathOptions={{ color: pressureColor(p?.score ?? 0), weight: focusZone === z.id ? 4 : 1.5, fillColor: pressureColor(p?.score ?? 0), fillOpacity: 0.06 + 0.45 * (p?.score ?? 0) }}>
                <Tooltip sticky>
                  <b>{z.name}</b><br />
                  Presiune: {Math.round((p?.score ?? 0) * 100)}% · {p?.messages ?? 0} mesaje / {WINDOW_MIN} min · {p?.openIncidents ?? 0} incidente
                  {p && Object.keys(p.byIntent).length > 0 && <><br />{Object.entries(p.byIntent).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${INTENT_LABEL[k] ?? k} ${v}`).join(", ")}</>}
                </Tooltip>
              </Polygon>
            );
          })}
          {children}
          {activeAlerts.map((a) => {
            const z = ops.zones.find((zz) => zz.id === a.zone_id);
            if (!z || z.polygon.length < 3) return null;
            const c = a.evidence?.anchor ?? centroid(z.polygon);
            return <Marker key={a.id} position={toLatLng(c.x, c.y)} icon={alertIcon()} interactive={false} />;
          })}
          {openIncidents.filter((i) => i.x != null && i.y != null).map((i) => (
            <Marker key={i.id} position={toLatLng(i.x!, i.y!)} icon={incidentIcon(i, ops.isNew(i.id))} zIndexOffset={i.severity * 100}>
              <Tooltip direction="top" offset={[0, -14]}>
                <b>{TYPE_META[i.type].label}</b>{i.severity === 3 ? " · urgent" : ""}<br />{i.description}
              </Tooltip>
            </Marker>
          ))}
          {showStaff && staff.ops && <StaffLayer ops={staff.ops} />}
          {draft && <Marker position={toLatLng(draft.x, draft.y)} icon={L.divIcon({ className: "", iconSize: [18, 18], iconAnchor: [9, 9], html: `<div style="width:18px;height:18px;border-radius:9999px;background:#fff;border:5px solid var(--c-me);box-shadow:0 2px 8px rgba(0,0,0,.35)"></div>` })} />}
        </MapView>
  );
}

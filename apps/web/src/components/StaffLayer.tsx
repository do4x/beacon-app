// The staff on the app's ops map (/embed/ops).
import { Fragment } from "react";
import L from "leaflet";
import { CircleMarker, Polyline, Tooltip } from "react-leaflet";
import { toLatLng } from "../lib/map.ts";
import { DEPT_COLOR, type StaffOps, type StaffPerson } from "../lib/staffChat.ts";

const STATUS: Record<StaffPerson["status"], { label: string; dot: string }> = {
  liber: { label: "Liber", dot: "var(--c-ok)" },
  ocupat: { label: "Ocupat", dot: "var(--c-warn)" },
  pauza: { label: "Pauză", dot: "var(--c-fg3)" },
  offline: { label: "Offline", dot: "var(--c-fg3)" },
};
const deptName = (ops: StaffOps | null, p?: StaffPerson) => ops?.departments.find((d) => d.id === p?.department)?.name ?? p?.department ?? "";

/** Staff dots (colour = department) and dashed lines from each worker to their active task. */
export function StaffLayer({ ops }: { ops: StaffOps }) {
  const pos = new Map(ops.people.map((p) => [p.id, p.last_gps]));
  return (
    <>
      {ops.tasks.filter((t) => t.status === "asignat" && t.x != null && t.y != null).map((t) => (
        <Fragment key={t.id}>
          {t.assignees.filter((a) => a.role === "worker").map((a) => {
            const g = pos.get(a.staff_id);
            return g ? <Polyline key={a.staff_id} positions={[toLatLng(g.x, g.y), toLatLng(t.x!, t.y!)]} interactive={false}
              pathOptions={{ color: a.department ? DEPT_COLOR[a.department] : "#fff", weight: 2.5, dashArray: "2 7", lineCap: "round", opacity: 0.95 }} /> : null;
          })}
        </Fragment>
      ))}
      {ops.people.filter((p) => p.on_shift).map((p) => (
        <CircleMarker key={p.id} center={toLatLng(p.last_gps.x, p.last_gps.y)} radius={p.role === "coordinator" ? 7 : 5}
          pathOptions={{
            color: p.status === "ocupat" ? "#0b0b12" : "#ffffff", weight: p.status === "ocupat" ? 3 : 2,
            fillColor: DEPT_COLOR[p.department], fillOpacity: p.status === "pauza" || p.status === "offline" ? 0.3 : 0.95,
          }}>
          <Tooltip direction="top" offset={L.point(0, -6)}>
            <b>{p.name}</b> · {deptName(ops, p)}{p.role === "coordinator" ? " (coordonator)" : ""}<br />
            {STATUS[p.status].label} · {p.zone_name}{p.active_task_ids.length ? ` · ${p.active_task_ids.join(", ")}` : ""}
          </Tooltip>
        </CircleMarker>
      ))}
    </>
  );
}

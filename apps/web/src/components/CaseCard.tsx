// One card for alerts, incidents and tasks, after the phone's task card (design/beacon-redesign/js/screens/task.js):
// what it is and how urgent, where, the key figures, how far along it is, then one main action.
import type { ReactNode } from "react";
import { Icon, type IconName } from "./Icon.tsx";
import { Avatar, Card, KindBadge, Section, Stats, Steps, Tag, type Kind } from "./ui.tsx";
import { cleanSystem, type StaffTask } from "../lib/staffChat.ts";

/** The stages the server knows. On the way / arrived are steps on the worker's phone only. */
const STAGES = ["Raportat", "Asignat", "Rezolvat"];
/** The phone's walking pace (labels.js WALK_M_PER_MIN). */
const WALK_M_PER_MIN = 75;

export function CaseCard({ kind, icon, label, meta, urgent, isNew, chips, title, onTitle, description, note, children }: {
  kind: Kind; icon: IconName; label: string;
  /** Under the label: when it was reported, its number. */
  meta: string;
  urgent?: boolean; isNew?: boolean;
  chips?: ReactNode;
  title: string; onTitle?: () => void;
  description: string; note?: ReactNode;
  children?: ReactNode;
}) {
  return (
    <Card signal={urgent ? "crit" : isNew ? kind : undefined} className="!p-[18px]">
      <div className="flex items-center gap-3">
        <KindBadge kind={kind} icon={icon} solid />
        <div className="min-w-0 flex-1">
          <p className="t-heading truncate">{label}</p>
          <p className="t-foot truncate tabular-nums text-fg3">{meta}</p>
        </div>
        {urgent && <Tag tone="critical" live>Urgent</Tag>}
      </div>
      {onTitle
        ? <button onClick={onTitle} title="Arată pe hartă" className="t-title mt-3 flex max-w-full items-center gap-1.5 text-left hover:underline"><span className="truncate">{title}</span><Icon name="pin" size={16} className="text-fg3" /></button>
        : <h3 className="t-title mt-3 truncate">{title}</h3>}
      <p className="mt-0.5 text-[14.5px] leading-snug text-fg2">{description}</p>
      {note && <div className="t-foot mt-1 text-fg3">{note}</div>}
      {chips && <div className="mt-3 flex flex-wrap gap-1.5 empty:hidden">{chips}</div>}
      {children}
    </Card>
  );
}

/** Figures, progress and team of the staff task behind a case. */
export function CaseProgress({ task, kind }: { task: StaffTask; kind: Kind }) {
  const workers = task.assignees.filter((a) => a.role === "worker");
  const nearest = workers.reduce<number | null>((m, a) => (a.distance_m == null ? m : Math.min(m ?? Infinity, a.distance_m)), null);
  const now = task.status === "rezolvat" ? STAGES.length : workers.length > 0 ? 1 : 0;
  return (
    <div className="mt-4 space-y-4">
      {workers.length > 0 && (
        <Stats items={[
          { v: nearest == null ? "–" : Math.round(nearest), u: nearest == null ? undefined : "m", label: "cel mai aproape" },
          { v: nearest == null ? "–" : Math.max(1, Math.ceil(nearest / WALK_M_PER_MIN)), u: nearest == null ? undefined : "min", label: "pe jos" },
          { v: workers.length, u: task.staff_still_needed > 0 ? `din ${workers.length + task.staff_still_needed}` : undefined, label: "în echipă" },
        ]} />
      )}
      <Steps steps={STAGES} now={now} kind={kind} />
      {task.assignees.length > 0 && (
        <ul aria-label="Echipa" className="flex flex-wrap gap-1.5">
          {task.assignees.map((a) => (
            <li key={a.staff_id} title={a.reason.replace(/_/g, " ")} className="flex items-center gap-1.5 rounded-full bg-soft py-1 pl-1 pr-3 text-[12.5px] font-medium">
              <Avatar name={a.name} dept={a.department} size={24} />
              {a.name}
              {(a.role === "coordinator" || a.distance_m != null) && <span className="tabular-nums text-fg3">{a.role === "coordinator" ? "coordonator" : `${Math.round(a.distance_m!)} m`}</span>}
            </li>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The closed cases, one quiet row each; a row opens to show the text and the history. */
export function DoneList({ items }: { items: { id: string; kind: Kind; icon: IconName; title: string; sub: string; time: string; text: string; events?: StaffTask["events"] }[] }) {
  if (!items.length) return null;
  return (
    <>
      <Section title={`Rezolvate · ${items.length}`} />
      <div className="card overflow-hidden">
        {items.map((x) => (
          <details key={x.id} className="group border-t border-line first:border-t-0">
            <summary className="flex cursor-pointer list-none items-center gap-3 px-4 py-3 hover:bg-soft">
              <KindBadge kind={x.kind} icon={x.icon} size={34} />
              <span className="min-w-0 flex-1">
                <span className="block truncate text-[14px] font-semibold">{x.title}</span>
                <span className="t-foot flex items-center gap-1 text-fg3"><Icon name="check" size={13} className="text-ok-text" /><span className="truncate">{x.sub}</span></span>
              </span>
              <span className="t-foot tabular-nums text-fg3">{x.time}</span>
              <Icon name="right" size={15} className="text-fg3 transition-transform group-open:rotate-90" />
            </summary>
            <div className="space-y-2 pb-4 pl-[62px] pr-4 text-[13px] leading-snug text-fg2">
              <p>{x.text}</p>
              {x.events?.map((e, i) => <p key={i} className="flex gap-2.5 text-fg3"><span className="tabular-nums">{new Date(e.at).toLocaleTimeString("ro-RO", { timeZone: "Europe/Bucharest", hour: "2-digit", minute: "2-digit" })}</span><span>{cleanSystem(e.text)}</span></p>)}
            </div>
          </details>
        ))}
      </div>
    </>
  );
}

// Small pieces the operations screens and sheets share.
import { useRef, useState } from "react";
import type { Alert, Incident } from "../../../../../packages/shared/types.ts";
import { ago as agoReal } from "../../lib/opsLabels.ts";
import { STATUS, ago } from "../labels.ts";
import { sel, useStore } from "../store.ts";
import type { OpsTab } from "../types.ts";
import { Avatar, Chip, Notice } from "../ui.tsx";
import { useOps, type Case } from "./state.tsx";

/** "acum 3 min". Alerts, incidents and messages carry the real clock, staff tasks the demo clock. */
export const since = (x: Pick<Alert | Incident, "created_at">) => { const t = agoReal(x.created_at); return t.endsWith("s") ? "chiar acum" : `acum ${t}`; };
export const caseSince = (c: Case) => (c.incident ? since(c.incident) : ago(c.task!.created_at));

/** Runs a request: waiting, and what went wrong in words. Never two at once. */
export function useAction() {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const live = useRef(false);
  /** True when it worked. */
  const run = async (fn: () => Promise<unknown>) => {
    if (live.current) return false;
    live.current = true;
    setBusy(true);
    setErr(null);
    try { await fn(); return true; } catch (e) { setErr((e as Error).message || "Nu a mers. Încearcă din nou."); return false; } finally { live.current = false; setBusy(false); }
  };
  return { busy, err, run };
}
export const Trouble = ({ text }: { text: string | null }) => (text ? <Notice kind="crit" icon="alert" text={text} style={{ marginTop: 12 }} /> : null);

export function ProfileButton({ tab, size = 40 }: { tab: OpsTab; size?: number }) {
  const { open } = useOps();
  const me = useStore(sel.me);
  const st = me?.on_shift === false ? "offline" : me?.status ?? "offline";
  return <button type="button" className="me-btn" aria-label={me ? `Profil: ${me.name}, ${STATUS[st]?.label}` : "Profil"} onClick={() => open("profile", tab)}><Avatar name={me?.name ?? "?"} dept={me?.department} size={size} status={st} ring /></button>;
}

/** What is unusual about a case. `all`: also the ordinary facts. */
export function CaseChips({ c, all }: { c: Case; all?: boolean }) {
  const t = c.task;
  return <>
    {c.resolved ? <Chip label="Rezolvat" kind="ok" icon="check" /> : null}
    {!c.resolved && c.severity === 3 ? <Chip label="Urgent" kind="crit" dot live /> : null}
    {all && c.severity === 2 ? <Chip label="Nivel mediu" kind="warn" dot /> : null}
    {all && c.severity === 1 ? <Chip label="Minor" tone="plain" dot /> : null}
    {t?.queued_at && t.status === "in_coada" ? <Chip label="În coadă" kind="warn" icon="clock" /> : null}
    {all && !c.resolved && t?.escalated ? <Chip label={`Escaladat · nivel ${t.escalation_level}`} kind="warn" icon="alert" /> : null}
    {all && t?.from_queue ? <Chip label="Preluat din coadă" tone="plain" icon="clock" /> : null}
  </>;
}

/** Who is on it, in one line. */
export const teamLine = (c: Case) =>
  c.resolved ? (c.task?.resolved_by_name ? `Rezolvat de ${c.task.resolved_by_name}` : "Rezolvat")
    : c.workers.length ? `${c.workers[0].name}${c.workers.length > 1 ? ` și încă ${c.workers.length - 1}` : ""}`
      : c.assigning ? "Se asignează automat…" : "Nimeni pe caz";

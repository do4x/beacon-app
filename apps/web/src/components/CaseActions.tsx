// Who handles a case and what can be done next, shared by the incident and task cards:
// nobody on it -> "Preia cazul" / "Deleagă cazul"; at least one person -> "Rezolvă".
import { useState } from "react";
import { delegateOptions, fitWarning, missingPeople, unavailableReason, type AssignNeed } from "../../../../packages/shared/assign.ts";
import type { StaffOps } from "../lib/staffChat.ts";
import { Button, SELECT } from "./ui.tsx";

export function CaseActions({ ops, me, need, workerIds, assigned, missing, assigning, dark = false, onAssign, onResolve }: {
  ops: StaffOps | null;
  me: string;
  need: AssignNeed;
  workerIds: string[];
  assigned: boolean;
  /** People still needed (0 = complete team). */
  missing: number;
  /** Just reported: the dispatcher is still looking for someone. */
  assigning: boolean;
  /** On the black hero card. */
  dark?: boolean;
  onAssign: (staffId: string) => Promise<unknown>;
  onResolve: () => Promise<unknown>;
}) {
  const [picking, setPicking] = useState(false);
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const muted = dark ? "text-white/70" : "text-fg3";
  const warn = dark ? "text-fill" : "text-warn-text";

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setErr(null);
    try { await fn(); setPicking(false); setChoice(""); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };

  if (assigning && !assigned) return <p role="status" className={`text-[13px] ${muted}`}>Se asignează automat…</p>;

  const deptName = (id: string) => ops?.departments.find((d) => d.id === id)?.name ?? id;
  const meP = ops?.people.find((p) => p.id === me);
  const meBusy = meP ? unavailableReason(meP) : null;
  const meWarning = meP && !meBusy ? fitWarning(meP, need, deptName) : null;
  const { suitable, others } = picking ? delegateOptions(ops?.people ?? [], need, [...workerIds, me]) : { suitable: [], others: [] };
  const chosen = [...suitable, ...others].find((p) => p.id === choice);
  const chosenWarning = chosen && fitWarning(chosen, need, deptName);
  const canDelegate = !assigned || missing > 0;

  return (
    <div className="space-y-2">
      {picking ? (
        <>
          <select value={chosen ? choice : ""} aria-label="Cui delegi cazul" onChange={(e) => setChoice(e.target.value)} className={`${SELECT} w-full`}>
            <option value="" disabled>{suitable.length + others.length ? "Alege un coleg liber" : "Niciun coleg liber acum"}</option>
            {suitable.length > 0 && <optgroup label="Potriviți, cei mai apropiați primii">{suitable.map((p) => <option key={p.id} value={p.id}>{p.name} · {deptName(p.department)}</option>)}</optgroup>}
            {others.length > 0 && <optgroup label="Alți colegi liberi">{others.map((p) => <option key={p.id} value={p.id}>{p.name} · {deptName(p.department)}</option>)}</optgroup>}
          </select>
          {chosenWarning && <p className={`text-xs ${warn}`}>Atenție: {chosenWarning}.</p>}
          <div className="flex gap-2">
            <Button icon="send" className="flex-1" disabled={busy || !chosen} onClick={() => run(() => onAssign(choice))}>Deleagă</Button>
            <Button variant={dark ? "glass" : "soft"} disabled={busy} onClick={() => { setPicking(false); setErr(null); }}>Renunță</Button>
          </div>
        </>
      ) : (
        <>
          <div className="flex gap-2">
            {assigned
              ? <Button variant={dark ? "accent" : "ink"} icon="check" className="flex-1" disabled={busy} onClick={() => run(onResolve)}>Rezolvă</Button>
              : <Button className="flex-1" disabled={busy || !meP || !!meBusy} onClick={() => run(() => onAssign(me))}>Preia cazul</Button>}
            {canDelegate && <Button variant={dark ? "glass" : "soft"} icon="users" className="flex-1" disabled={busy || !ops} onClick={() => setPicking(true)}>Deleagă cazul</Button>}
          </div>
          {!assigned && meP && meBusy && <p className={`text-xs ${muted}`}>{meP.name} nu poate prelua: {meBusy}.</p>}
          {!assigned && meP && meWarning && <p className={`text-xs ${warn}`}>Atenție, {meP.name}: {meWarning}.</p>}
        </>
      )}
      {assigned && missing > 0 && <p className={`text-xs ${warn}`}>Echipă incompletă: {missingPeople(missing)}.</p>}
      {err && <p role="alert" className={`text-xs ${dark ? "text-fill" : "text-critical-text"}`}>{err}</p>}
    </div>
  );
}

// Who handles a case and what can be done next (mirror of apps/web/src/components/CaseActions.tsx):
// nobody on it -> "Preia cazul" / "Deleagă cazul"; at least one person -> "Rezolvă".
import { useState } from "react";
import { View } from "react-native";
import { delegateOptions, fitWarning, missingPeople, unavailableReason, type AssignNeed } from "../../../../../packages/shared/assign.ts";
import { Btn, Select, T } from "../../components/ui.tsx";
import type { StaffOps } from "../../lib/staff.ts";
import { C } from "../../theme.ts";

const WARN = "#fef08a";

export function CaseActions({ ops, me, need, workerIds, assigned, missing, assigning, onAssign, onResolve }: {
  ops: StaffOps | null; me: string; need: AssignNeed; workerIds: string[]; assigned: boolean; missing: number; assigning: boolean;
  onAssign: (staffId: string) => Promise<unknown>; onResolve: () => Promise<unknown>;
}) {
  const [picking, setPicking] = useState(false);
  const [choice, setChoice] = useState("");
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);

  const run = async (fn: () => Promise<unknown>) => {
    setBusy(true);
    setErr(null);
    try { await fn(); setPicking(false); setChoice(""); } catch (e) { setErr((e as Error).message); }
    setBusy(false);
  };

  if (assigning && !assigned) return <T dim size={12}>Se asignează automat…</T>;

  const deptName = (id: string) => ops?.departments.find((d) => d.id === id)?.name ?? id;
  const meP = ops?.people.find((p) => p.id === me);
  const meBusy = meP ? unavailableReason(meP) : null;
  const meWarning = meP && !meBusy ? fitWarning(meP, need, deptName) : null;
  const { suitable, others } = picking ? delegateOptions(ops?.people ?? [], need, [...workerIds, me]) : { suitable: [], others: [] };
  const all = [...suitable, ...others];
  const chosen = all.find((p) => p.id === choice);
  const chosenWarning = chosen && fitWarning(chosen, need, deptName);

  return (
    <View style={{ gap: 6 }}>
      {picking ? (
        <>
          <Select title="Cui delegi cazul" value={chosen ? choice : ""} onChange={setChoice} options={[
            { value: "", label: all.length ? "Alege un coleg liber" : "Niciun coleg liber acum" },
            ...suitable.map((p) => ({ value: p.id, label: `${p.name} · ${deptName(p.department)}`, group: "Potriviți, cei mai apropiați primii" })),
            ...others.map((p) => ({ value: p.id, label: `${p.name} · ${deptName(p.department)}`, group: "Alți colegi liberi" })),
          ]} />
          {chosenWarning && <T size={12} color={WARN}>Atenție: {chosenWarning}.</T>}
          <View style={{ flexDirection: "row", gap: 6 }}>
            <Btn small style={{ flex: 1 }} title="Deleagă" disabled={busy || !chosen} onPress={() => void run(() => onAssign(choice))} />
            <Btn small kind="ghost" title="Renunță" disabled={busy} onPress={() => { setPicking(false); setErr(null); }} />
          </View>
        </>
      ) : (
        <>
          <View style={{ flexDirection: "row", gap: 6 }}>
            {assigned
              ? <Btn small kind="green" style={{ flex: 1 }} title="Rezolvă" disabled={busy} onPress={() => void run(onResolve)} />
              : <Btn small style={{ flex: 1 }} title="Preia cazul" disabled={busy || !meP || !!meBusy} onPress={() => void run(() => onAssign(me))} />}
            {(!assigned || missing > 0) && <Btn small kind="ghost" style={{ flex: 1 }} title="Deleagă cazul" disabled={busy || !ops} onPress={() => setPicking(true)} />}
          </View>
          {!assigned && meP && meBusy && <T dim size={12}>{meP.name} nu poate prelua: {meBusy}.</T>}
          {!assigned && meP && meWarning && <T size={12} color={WARN}>Atenție, {meP.name}: {meWarning}.</T>}
        </>
      )}
      {assigned && missing > 0 && <T size={12} color={WARN}>Echipă incompletă: {missingPeople(missing)}.</T>}
      {err && <T size={12} color={C.red}>{err}</T>}
    </View>
  );
}

// Alerts, incidents and fan signals tabs (same content as the web /staff right panel).
import { useState } from "react";
import { FlatList, Pressable, View } from "react-native";
import { INCIDENT_TYPES, type Alert, type FanMessage, type Incident } from "../../../../../packages/shared/types.ts";
import { reassignments } from "../../../../../packages/shared/assign.ts";
import { Btn, Card, Empty, Pill, Select, T } from "../../components/ui.tsx";
import { INCIDENT_META, INTENT_LABEL, TEAMS, ago, type StaffOps, type StaffTask } from "../../lib/staff.ts";
import { C, SEV_COLOR } from "../../theme.ts";
import { CaseActions } from "./CaseActions.tsx";

const SOURCE_LABEL: Record<Incident["source"], string> = { fan_report: "Fan (raport din aplicație)", ai_alert: "AI (automat)", staff: "Staff" };
const AUTO_ASSIGN_MS = 10_000; // a new incident without a task yet: the dispatcher is still working on it

function AssignResolve({ status, assignedTo, defaultTeam, onAssign, onResolve }: {
  status: string; assignedTo: string | null; defaultTeam: string; onAssign: (t: string) => void; onResolve: () => void;
}) {
  const [team, setTeam] = useState(assignedTo && TEAMS.includes(assignedTo) ? assignedTo : defaultTeam);
  if (status === "resolved") return <T size={12} color="#34d399">✓ Rezolvat{assignedTo ? ` · ${assignedTo}` : ""}</T>;
  return (
    <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
      <Select style={{ flex: 1 }} title="Echipa" value={team} onChange={setTeam} options={TEAMS.map((x) => ({ value: x, label: x }))} />
      <Btn small kind={status === "assigned" ? "ghost" : "pink"} title={status === "assigned" ? "Reasignează" : "Asignează"} onPress={() => onAssign(team)} />
      <Btn small kind="green" title="Rezolvă" onPress={onResolve} />
    </View>
  );
}

export function AlertsTab({ alerts, zoneName, onFocusZone, onPatch, onDispatch }: {
  alerts: Alert[]; zoneName: (id: string | null) => string; onFocusZone: (id: string) => void;
  onPatch: (id: string, b: { status?: string; assigned_to?: string | null }) => void;
  onDispatch: (id: string) => Promise<void>;
}) {
  const [sending, setSending] = useState<string | null>(null);
  return (
    <FlatList data={alerts} keyExtractor={(a) => a.id} contentContainerStyle={{ padding: 12, gap: 10 }}
      ListEmptyComponent={<Empty text="Nicio alertă. Motorul de semnale verifică zonele la fiecare 30 s." />}
      renderItem={({ item: a }) => {
        const ev = a.evidence;
        const defaultTeam = a.kind.includes("medical") ? "Echipa Medicală" : a.kind.includes("safety") ? "Securitate A" : a.kind.includes("transport") ? "Staff Transport" : a.zone_id === "arena" ? "Staff Arena" : "Staff Food Corner";
        return (
          <Card style={{ opacity: a.status === "resolved" ? 0.55 : 1, gap: 6 }}>
            <View style={{ flexDirection: "row", alignItems: "center", gap: 8 }}>
              <Pill text={(a.kind === "crowd_forecast" ? "predicție aglomerație" : a.kind.replace(/_/g, " ")).toUpperCase()} color="rgba(236,28,140,0.3)" fg={C.pinkSoft} />
              <Pressable onPress={() => a.zone_id && onFocusZone(a.zone_id)} style={{ flex: 1 }}>
                <T size={12} bold numberOfLines={1} style={{ textDecorationLine: "underline" }}>{zoneName(a.zone_id)} ↗</T>
              </Pressable>
              <T dim size={11}>{ago(a.created_at)}</T>
            </View>
            <T bold>{a.message}</T>
            {ev?.summary && <T dim size={12}>📊 {ev.summary}</T>}
            <View style={{ backgroundColor: C.night, borderRadius: 8, padding: 8 }}>
              <T size={12}><T dim size={12}>Acțiune sugerată: </T>{a.suggested_action}</T>
            </View>
            {a.assigned_to && a.status !== "resolved" && <T size={12} color="#fef08a">→ {a.assigned_to}</T>}
            {a.kind === "crowd_forecast" && a.status !== "resolved" ? (
              <View style={{ flexDirection: "row", gap: 6 }}>
                <Btn small title="Trimite echipa" disabled={sending === a.id} onPress={async () => { setSending(a.id); await onDispatch(a.id); setSending(null); }} />
                <Btn small kind="ghost" title="Ignoră" onPress={() => onPatch(a.id, { status: "resolved" })} />
              </View>
            ) : (
              <AssignResolve status={a.status} assignedTo={a.assigned_to ?? null} defaultTeam={defaultTeam}
                onAssign={(team) => onPatch(a.id, { status: "assigned", assigned_to: team })} onResolve={() => onPatch(a.id, { status: "resolved" })} />
            )}
          </Card>
        );
      }} />
  );
}

export function IncidentsTab({ incidents, zoneName, taskByIncident, ops, me, onOpenChannel, onFocusPoint, onAssign, onResolve }: {
  incidents: Incident[]; zoneName: (id: string | null) => string; taskByIncident: Map<string, StaffTask>; ops: StaffOps | null; me: string;
  onOpenChannel: (id: string) => void; onFocusPoint: (p: { x: number; y: number }) => void;
  onAssign: (id: string, staffId: string) => Promise<unknown>; onResolve: (id: string) => Promise<unknown>;
}) {
  const [status, setStatus] = useState<"active" | "all">("active");
  const [type, setType] = useState<string>("all");
  const shown = incidents.filter((i) => (status === "all" || i.status !== "resolved") && (type === "all" || i.type === type));
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flexDirection: "row", gap: 8, padding: 10, borderBottomWidth: 1, borderColor: C.line }}>
        <Select style={{ flex: 1 }} title="Status" value={status} onChange={setStatus} options={[{ value: "active", label: "Active" }, { value: "all", label: "Toate (și rezolvate)" }]} />
        <Select style={{ flex: 1 }} title="Tip" value={type} onChange={setType}
          options={[{ value: "all", label: "Toate tipurile" }, ...INCIDENT_TYPES.map((t) => ({ value: t, label: `${INCIDENT_META[t].icon} ${INCIDENT_META[t].label}` }))]} />
      </View>
      <FlatList data={shown} keyExtractor={(i) => i.id} contentContainerStyle={{ padding: 12, gap: 10 }}
        ListEmptyComponent={<Empty text="Niciun incident. Atinge harta (tab-ul Hartă) pentru a adăuga unul." />}
        renderItem={({ item: i }) => {
          const task = taskByIncident.get(i.id);
          const meta = INCIDENT_META[i.type] ?? INCIDENT_META.other;
          const done = i.status === "resolved";
          const workers = (task?.assignees ?? []).filter((a) => a.role === "worker");
          // No task (the server restarted): the names synced on the incident row are all we know.
          const names = task ? workers.map((a) => a.name).join(", ") : i.assigned_to;
          const assigning = task ? task.status === "in_coada" && !task.queued_at : Date.now() - Date.parse(i.created_at) < AUTO_ASSIGN_MS;
          return (
            <Card style={{ opacity: i.status === "resolved" ? 0.55 : 1, gap: 6 }}>
              <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
                <T>{meta.icon}</T>
                <T bold size={13}>{meta.label}</T>
                <Pill text={`S${i.severity}`} color={SEV_COLOR[i.severity]} fg={C.night} />
                <T dim size={11} style={{ marginLeft: "auto" }}>{ago(i.created_at)}</T>
              </View>
              <T>{i.description}</T>
              <T dim size={12}>📍 {zoneName(i.zone_id)}</T>
              <View style={{ flexDirection: "row", alignItems: "flex-end", gap: 6, backgroundColor: C.night, borderRadius: 8, padding: 8 }}>
                <View style={{ flex: 1, gap: 2 }}>
                  <T size={12}><T dim size={12}>Se ocupă: </T><T size={12} bold color={names ? C.text : "#fef08a"}>{names || "Nimeni încă"}</T></T>
                  <T size={12}><T dim size={12}>Raportat de: </T>{task?.reporter_name ?? SOURCE_LABEL[i.source]}</T>
                  <T size={12}><T dim size={12}>Concurență: </T>{task ? reassignments(task.concurrency.moves) : "–"}</T>
                </View>
                {task?.channel_id && <Btn small kind="ghost" title="💬 Chat" onPress={() => onOpenChannel(task.channel_id!)} />}
              </View>
              {i.x != null && i.y != null && i.status !== "resolved" && <Btn small kind="ghost" title="📍 Pe hartă" onPress={() => onFocusPoint({ x: i.x!, y: i.y! })} />}
              {done ? <T size={12} color="#34d399">✓ Rezolvat{task?.resolved_by_name ? ` de ${task.resolved_by_name}` : ""}</T>
                : <CaseActions ops={ops} me={me} need={task ?? i} workerIds={workers.map((a) => a.staff_id)} assigned={!!names} missing={task && names ? task.staff_still_needed : 0}
                    assigning={assigning} onAssign={(id) => onAssign(i.id, id)} onResolve={() => onResolve(i.id)} />}
            </Card>
          );
        }} />
    </View>
  );
}

export function SignalsTab({ messages, zoneName }: { messages: FanMessage[]; zoneName: (id: string | null) => string }) {
  return (
    <FlatList data={messages.slice(0, 150)} keyExtractor={(m) => m.id} contentContainerStyle={{ padding: 12, gap: 6 }}
      ListHeaderComponent={<T dim size={12} style={{ marginBottom: 6 }}>Fiecare mesaj al unui fan e un senzor: intenție, urgență și zonă.</T>}
      ListEmptyComponent={<Empty text="Încă nu sunt mesaje de la fani." />}
      renderItem={({ item: m }) => (
        <View style={{ backgroundColor: C.night3, borderRadius: 10, padding: 10, gap: 4 }}>
          <View style={{ flexDirection: "row", alignItems: "center", gap: 6 }}>
            <Pill text={INTENT_LABEL[m.intent ?? "other"] ?? String(m.intent)} color={m.urgency && m.urgency >= 2 ? "rgba(239,68,68,0.3)" : undefined} />
            <T dim size={11}>urg {m.urgency ?? "?"}</T>
            <T dim size={11} numberOfLines={1} style={{ flex: 1 }}>{zoneName(m.zone_id)}</T>
            <T dim size={11}>{ago(m.created_at)}</T>
          </View>
          <T size={13}>{m.text}</T>
        </View>
      )} />
  );
}

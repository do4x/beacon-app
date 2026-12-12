import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { INCIDENT_TYPES, type Alert, type Incident, type IncidentType, type Zone } from "../../../../packages/shared/types.ts";
import { pointInPolygon } from "../../../../packages/shared/geo.ts";
import { zonePressure } from "../../../../packages/shared/pressure.ts";
import { INTENT_LABEL, OpsMap, SEV_COLOR, TEAMS, TYPE_META, WINDOW_MIN, ago } from "../components/OpsMap.tsx";
import { api } from "../lib/api.ts";
import { useOpsData } from "../lib/useOpsData.ts";
import { DemoPanel } from "../components/DemoPanel.tsx";
import { Icon, type IconName } from "../components/Icon.tsx";
import { Badge, Button, Card, Chip, Empty, IconButton, IconTile, SELECT, Tag, type Tone } from "../components/ui.tsx";
import { useTheme } from "../lib/theme.ts";
import { ChatPanel, IdentityPicker, TasksPanel } from "../components/StaffChat.tsx";
import { useMyChannels, useStaffIdentity, useStaffOps, type StaffTask } from "../lib/staffChat.ts";
import { CamerasLayers2D, CamerasLegend, CamerasPanel, CamerasToolbar, useCameras } from "../components/CamerasLayer.tsx";

const Map3D = lazy(() => import("../components/Map3D.tsx"));
const NO_FILTERS = new Set<string>();
const TABS = [
  { id: "chat", label: "Chat", icon: "chat" },
  { id: "alerts", label: "Alerte", icon: "alert" },
  { id: "incidents", label: "Incidente", icon: "flame" },
  { id: "tasks", label: "Sarcini", icon: "task" },
  { id: "cameras", label: "Camere", icon: "camera" },
  { id: "signals", label: "Semnale", icon: "signal" },
] as const satisfies readonly { id: string; label: string; icon: IconName }[];
type Tab = (typeof TABS)[number]["id"];
const ALERT_META: Record<string, { icon: IconName; label: string; tone: Tone }> = {
  crowd_forecast: { icon: "clock", label: "Predicție aglomerație", tone: "accent" },
  crowd: { icon: "users", label: "Aglomerație", tone: "warn" },
  water: { icon: "drop", label: "Apă / căldură", tone: "sky" },
  toilet: { icon: "broom", label: "Toalete", tone: "sky" },
  queue: { icon: "users", label: "Cozi", tone: "warn" },
  safety: { icon: "shield", label: "Siguranță", tone: "critical" },
  medical: { icon: "cross", label: "Medical", tone: "critical" },
  transport_surge: { icon: "bus", label: "Transport", tone: "sky" },
  spike: { icon: "signal", label: "Val de mesaje", tone: "warn" },
  fan_reports: { icon: "megaphone", label: "Rapoarte de la fani", tone: "warn" },
};

export function Staff() {
  const { scheme, toggle: toggleTheme } = useTheme();
  const ops = useOpsData();
  const demo = new URLSearchParams(window.location.search).has("demo");
  const [tab, setTabState] = useState<Tab>(() => TABS.find((t) => t.id === new URLSearchParams(window.location.search).get("tab"))?.id ?? "alerts");
  // Crowd heatmap + CCTV layer (simulated plan) and the 2D / 3D view of the ops map. The heatmap is on from the start, like in Beacon.
  const [camsOn, setCamsOn] = useState(true);
  const [mode, setMode] = useState<"2d" | "3d">("2d");
  const cams = useCameras(camsOn || mode === "3d", tab !== "cameras");
  const heatOn = camsOn && cams.layers.heat;
  const camerasOn = camsOn && cams.layers.cams;
  const showHeat = (on: boolean) => { cams.setLayers((l) => ({ ...l, heat: on, fov: !on && l.cams, blind: !on && l.cams })); setCamsOn(on || camerasOn); };
  const showCameras = (on: boolean) => { cams.setLayers((l) => ({ ...l, cams: on, fov: on && !l.heat, blind: on && !l.heat, grid: on ? l.grid : "off", suggestions: on && l.suggestions })); setCamsOn(on || heatOn); };
  const setTab = (t: Tab) => { setTabState(t); if (t === "cameras" && !camerasOn) showCameras(true); };
  const [opsFocusAt, setOpsFocusAt] = useState(0);
  const staff = useStaffOps();
  const [me, setMe] = useStaffIdentity();
  const myChannels = useMyChannels(me);
  const [openChannel, setOpenChannel] = useState<string | null>(null);
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number } | null>(null);
  const [showStaff, setShowStaff] = useState(true);
  const unread = myChannels.channels.reduce((n, c) => n + (c.archived ? 0 : c.unread ?? 0), 0);
  const taskByIncident = useMemo(() => new Map((staff.ops?.tasks ?? []).filter((t) => t.incident_id).map((t) => [t.incident_id!, t])), [staff.ops]);
  const activeTasks = (staff.ops?.tasks ?? []).filter((t) => t.status !== "rezolvat").length;
  const goChannel = (id: string) => { setOpenChannel(id); setTab("chat"); };
  const focusOn = (p: { x: number; y: number }) => { setFocusZone(null); setFocusPoint(p); };
  const [draft, setDraft] = useState<{ x: number; y: number } | null>(null);
  const [filter, setFilter] = useState<{ status: "active" | "all"; type: IncidentType | "all" }>({ status: "active", type: "all" });
  const [focusZone, setFocusZone] = useState<string | null>(null);
  useEffect(() => { setOpsFocusAt(Date.now()); }, [focusZone, focusPoint]);
  // The camera panel moves the map too (camera, blind zone, suggestion): the most recent request wins.
  const camFocus = camsOn && cams.focus && cams.focusPts && cams.focus.key > opsFocusAt ? cams.focusPts : null;
  const [, tick] = useState(0);
  useEffect(() => { const id = setInterval(() => tick((n) => n + 1), 1000); return () => clearInterval(id); }, []);

  const recent = useMemo(() => ops.messages.filter((m) => Date.now() - Date.parse(m.created_at) < WINDOW_MIN * 60_000), [ops.messages, Math.floor(Date.now() / 5000)]); // eslint-disable-line react-hooks/exhaustive-deps
  const pressure = useMemo(() => Object.fromEntries(ops.zones.map((z) => [z.id, zonePressure(z.id, recent, ops.incidents)])), [ops.zones, recent, ops.incidents]);
  const zoneName = (id: string | null) => ops.zones.find((z) => z.id === id)?.name ?? "—";

  // KPIs
  const openIncidents = ops.incidents.filter((i) => i.status !== "resolved");
  const responded = ops.incidents.filter((i) => i.assigned_at || i.resolved_at);
  const avgResponse = responded.length
    ? responded.reduce((s, i) => s + (Date.parse((i.assigned_at ?? i.resolved_at)!) - Date.parse(i.created_at)), 0) / responded.length / 60_000
    : null;
  const perMin = recent.length / WINDOW_MIN;
  const topIntents = Object.entries(
    ops.messages.filter((m) => Date.now() - Date.parse(m.created_at) < 15 * 60_000 && m.intent && !["smalltalk", "other"].includes(m.intent))
      .reduce<Record<string, number>>((acc, m) => ((acc[m.intent!] = (acc[m.intent!] ?? 0) + 1), acc), {}),
  ).sort((a, b) => b[1] - a[1]).slice(0, 3);
  const activeAlerts = ops.alerts.filter((a) => a.status !== "resolved");
  const clock = ops.serverNow ? new Date(ops.serverNow.demo + (Date.now() - ops.serverNow.real)) : null;

  const incidentsShown = ops.incidents.filter((i) => (filter.status === "all" || i.status !== "resolved") && (filter.type === "all" || i.type === filter.type));

  const badges: Partial<Record<Tab, number>> = { chat: unread, alerts: activeAlerts.length, incidents: openIncidents.length, tasks: activeTasks, cameras: cams.hot.length };

  return (
    <div className="flex h-full flex-col overflow-hidden text-sm">
      {/* Wordmark, KPIs, clock */}
      <header className="flex shrink-0 items-center gap-6 px-5 py-3">
        <h1 className="flex items-baseline gap-1.5 font-display text-[26px] font-extrabold leading-none tracking-tight">Beacon <span className="t-eyebrow text-accent">Staff</span></h1>
        <dl className="hidden min-w-0 flex-1 items-center gap-7 pl-6 md:flex">
          <Kpi label="Incidente" value={String(openIncidents.length)} accent={openIncidents.some((i) => i.severity === 3) ? "text-critical-text" : undefined} />
          <Kpi label="Alerte" value={String(activeAlerts.length)} accent={activeAlerts.length ? "text-accent" : undefined} />
          <Kpi label="Timp de răspuns" value={avgResponse == null ? "–" : `${avgResponse.toFixed(1).replace(".", ",")} min`} />
          <Kpi label="Mesaje / min" value={perMin.toFixed(1).replace(".", ",")} title={`Media pe ultimele ${WINDOW_MIN} min`} />
          <div className="hidden min-w-0 xl:block">
            <dt className="t-eyebrow text-fg3">Ce întreabă fanii</dt>
            <dd className="truncate text-[15px] font-semibold leading-[25px]">{topIntents.length ? topIntents.map(([k, v]) => `${INTENT_LABEL[k] ?? k} ${v}`).join(" · ") : "–"}</dd>
          </div>
        </dl>
        <div className="ml-auto flex items-center gap-3">
          <div className="text-right">
            <p className="t-metric">{clock ? clock.toLocaleTimeString("ro-RO", { timeZone: "Europe/Bucharest", hour: "2-digit", minute: "2-digit" }) : "--:--"}</p>
            <p className={`flex items-center justify-end gap-1.5 text-xs ${ops.mode === "offline" ? "text-critical-text" : "text-fg3"}`} title={ops.mode === "realtime" ? "Date în timp real" : "Date actualizate la câteva secunde"}>
              <span className={`h-2 w-2 rounded-full ${ops.mode === "offline" ? "bg-critical" : ops.mode === "realtime" || ops.mode === "polling" ? "bg-ok" : "bg-warn"}`} />
              {ops.mode === "offline" ? "Server offline" : ops.mode === "realtime" || ops.mode === "polling" ? "Conectat" : "Conectare…"}
            </p>
          </div>
          <IconButton name={scheme === "dark" ? "sun" : "moon"} label={scheme === "dark" ? "Temă de zi" : "Temă de noapte"} onClick={toggleTheme} />
        </div>
      </header>

      <div className="flex min-h-0 flex-1 flex-col gap-3 px-3 pb-3 lg:flex-row">
        {/* Map */}
        <main className="relative isolate min-h-0 min-w-0 flex-[0_0_44%] overflow-hidden rounded-[26px] border border-line lg:flex-1">
          {mode === "2d" ? (
            <OpsMap scheme={scheme} zones={ops.zones} pressure={pressure} activeAlerts={activeAlerts} openIncidents={openIncidents} isNew={ops.isNew}
              staffOps={staff.ops} showStaff={showStaff} draft={draft} focusZone={focusZone} focusPoint={focusPoint} focusOverride={camFocus}
              onMapClick={(p) => { if (camsOn && cams.cellClick(p)) { setTabState("cameras"); return; } setDraft(p); }}>
              {camsOn && <CamerasLayers2D cams={cams} />}
            </OpsMap>
          ) : (
            <Suspense fallback={<div className="grid h-full place-items-center text-fg3">Se încarcă 3D…</div>}>
              {cams.plan ? <Map3D active={NO_FILTERS} overlay={cams.overlay} procedural={false} official={false} /> : <div className="grid h-full place-items-center text-fg3">Se încarcă planul de camere…</div>}
            </Suspense>
          )}

          {/* Map switches */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[1000] flex flex-wrap items-start gap-2 p-4">
            <div className="glass pointer-events-auto flex rounded-full p-1">
              {(["2d", "3d"] as const).map((m) => <Chip key={m} on={mode === m} onClick={() => setMode(m)}>{m.toUpperCase()}</Chip>)}
            </div>
            <div className="glass pointer-events-auto flex max-w-[min(100%,35rem)] flex-wrap items-center gap-1 rounded-[20px] p-1">
              <Chip on={heatOn} onClick={() => showHeat(!heatOn)} icon="flame" title="Densitatea mulțimii (date simulate)">Aglomerație</Chip>
              <Chip on={camerasOn} onClick={() => showCameras(!camerasOn)} icon="camera" title="Camere CCTV (plan simulat)">Camere</Chip>
              {mode === "2d" && <Chip on={showStaff} onClick={() => setShowStaff(!showStaff)} icon="users" title="Personalul pe hartă">Echipa{staff.ops ? ` (${staff.ops.people.filter((p) => p.on_shift).length})` : ""}</Chip>}
              {(camsOn || mode === "3d") && <CamerasToolbar cams={cams} mode={mode} heatChip={false} />}
            </div>
          </div>

          <div className="pointer-events-none absolute bottom-4 left-4 right-20 z-[1000] hidden flex-col items-start gap-2 sm:flex">
            {(heatOn || camerasOn || mode === "3d") && cams.outage && <div className="glass max-w-[34rem] rounded-2xl p-3 text-xs text-fg2"><CamerasLegend cams={cams} mode={mode} /></div>}
            {mode === "2d" && !draft && (
              <p className="glass flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-fg2">
                <Icon name="plus" size={14} />{camsOn && cams.layers.grid !== "off" ? "Click pe o celulă pentru detalii" : "Click pe hartă pentru un incident nou"}
              </p>
            )}
          </div>
          {draft && <IncidentForm draft={draft} zoneName={zoneName} zones={ops.zones} onCancel={() => setDraft(null)} onCreate={async (b) => { await ops.createIncident({ ...b, ...draft }); setDraft(null); setTab("incidents"); }} />}
          {demo && <DemoPanel onChanged={ops.reload} />}
        </main>

        {/* Right panel */}
        <aside className="flex min-h-0 flex-1 flex-col lg:w-[468px] lg:flex-none">
          <nav role="tablist" aria-label="Panou" className="mb-3 flex shrink-0 rounded-[26px] border border-line bg-surface p-1">
            {TABS.map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
                className={`relative flex min-w-0 flex-1 flex-col items-center gap-1 rounded-[22px] py-2 ${tab === t.id ? "bg-accent-soft text-accent" : "text-fg3 hover:text-fg"}`}>
                <span className="relative"><Icon name={t.icon} size={21} /><Badge n={badges[t.id]} className="absolute -top-2 left-3.5" /></span>
                <span className="text-[10.5px] font-bold uppercase tracking-wide">{t.label}</span>
              </button>
            ))}
          </nav>

          <div key={tab} className="rise flex min-h-0 flex-1 flex-col overflow-hidden">
          {!(tab === "chat" && openChannel) && (
            <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-3">
              <h2 className="t-display">{TABS.find((t) => t.id === tab)!.label}</h2>
              {(tab === "tasks" || tab === "chat") && <IdentityPicker ops={staff.ops} me={me} setMe={(id) => { setMe(id); setOpenChannel(null); }} />}
              {tab === "cameras" && <Tag tone="warn">Simulat</Tag>}
            </div>
          )}

          {tab === "alerts" && (
            <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-4">
              {ops.alerts.length === 0 && <Empty>Nicio alertă. Verificăm zonele la fiecare 30 de secunde.</Empty>}
              {ops.alerts.map((a) => (
                <AlertCard key={a.id} a={a} zoneName={zoneName(a.zone_id)} isNew={ops.isNew(a.id)} onFocus={() => { setFocusPoint(null); setFocusZone(focusZone === a.zone_id ? null : a.zone_id); }}
                  onAssign={(team) => ops.patchAlert(a.id, { status: "assigned", assigned_to: team })} onResolve={() => ops.patchAlert(a.id, { status: "resolved" })}
                  onDispatch={async () => { await api(`/api/alerts/${a.id}/dispatch`, { method: "POST" }); ops.reload(); staff.reload(); }} />
              ))}
            </div>
          )}

          {tab === "incidents" && (
            <>
              <div className="flex gap-2 px-4 pb-3">
                <select value={filter.status} aria-label="Stare" onChange={(e) => setFilter({ ...filter, status: e.target.value as "active" | "all" })} className={`${SELECT} flex-1`}>
                  <option value="active">Active</option>
                  <option value="all">Toate, și cele rezolvate</option>
                </select>
                <select value={filter.type} aria-label="Tip" onChange={(e) => setFilter({ ...filter, type: e.target.value as IncidentType | "all" })} className={`${SELECT} flex-1`}>
                  <option value="all">Toate tipurile</option>
                  {INCIDENT_TYPES.map((t) => <option key={t} value={t}>{TYPE_META[t].label}</option>)}
                </select>
              </div>
              <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-4">
                {incidentsShown.length === 0 && <Empty>Niciun incident. Click pe hartă pentru a adăuga unul.</Empty>}
                {incidentsShown.map((i) => (
                  <IncidentCard key={i.id} i={i} zoneName={zoneName(i.zone_id)} isNew={ops.isNew(i.id)} task={taskByIncident.get(i.id)} onOpenChannel={goChannel}
                    onAssign={(team) => ops.patchIncident(i.id, { status: "assigned", assigned_to: team })} onResolve={() => ops.patchIncident(i.id, { status: "resolved" })} />
                ))}
              </div>
            </>
          )}

          {tab === "tasks" && <TasksPanel ops={staff.ops} me={me} onOpenChannel={goChannel} onFocus={focusOn} />}
          {tab === "chat" && (
            <ChatPanel ops={staff.ops} me={me} channels={myChannels.channels} open={openChannel} setOpen={setOpenChannel} reloadChannels={myChannels.reload} />
          )}
          {(tab === "chat" || tab === "tasks") && staff.error && <p className="px-5 py-2 text-xs text-critical-text">Serverul de staff nu răspunde: {staff.error}</p>}

          {tab === "cameras" && <CamerasPanel cams={cams} mode={mode} />}

          {tab === "signals" && (
            <div className="flex-1 overflow-y-auto px-4 pb-4">
              <p className="mb-3 px-1 text-[13px] text-fg3">Fiecare mesaj al unui fan e un senzor: ce vrea, cât de urgent și din ce zonă scrie.</p>
              {ops.messages.length === 0 && <Empty icon="signal">Încă nu sunt mesaje de la fani.</Empty>}
              {ops.messages.length > 0 && (
                <ul className="overflow-hidden rounded-card border border-line bg-surface">
                  {ops.messages.slice(0, 150).map((m) => (
                    <li key={m.id} className="border-t border-line px-4 py-3 first:border-t-0">
                      <div className="flex items-center gap-2 text-xs text-fg3">
                        <Tag tone={m.urgency && m.urgency >= 2 ? "critical" : "neutral"}>{INTENT_LABEL[m.intent ?? "other"] ?? m.intent}</Tag>
                        <span className="truncate">{zoneName(m.zone_id)}</span>
                        <span className="ml-auto tabular-nums">{ago(m.created_at)}</span>
                      </div>
                      <p className="mt-1.5">{m.text}</p>
                    </li>
                  ))}
                </ul>
              )}
            </div>
          )}
          </div>
        </aside>
      </div>
    </div>
  );
}

function Kpi({ label, value, accent, title }: { label: string; value: string; accent?: string; title?: string }) {
  return <div className="shrink-0" title={title}><dt className="t-eyebrow text-fg3">{label}</dt><dd className={`t-metric ${accent ?? ""}`}>{value}</dd></div>;
}

function AssignResolve({ status, assignedTo, defaultTeam, onAssign, onResolve }: { status: string; assignedTo: string | null; defaultTeam: string; onAssign: (t: string) => void; onResolve: () => void }) {
  const [team, setTeam] = useState(assignedTo ?? defaultTeam);
  if (status === "resolved") return <Tag tone="ok" icon="check">Rezolvat{assignedTo ? ` · ${assignedTo}` : ""}</Tag>;
  return (
    <div className="flex items-center gap-2">
      <select value={team} aria-label="Echipa" onChange={(e) => setTeam(e.target.value)} className={`${SELECT} flex-1`}>
        {TEAMS.map((t) => <option key={t}>{t}</option>)}
      </select>
      <Button variant={status === "assigned" ? "soft" : "accent"} onClick={() => onAssign(team)}>{status === "assigned" ? "Reasignează" : "Asignează"}</Button>
      <Button variant="ink" icon="check" onClick={onResolve}>Rezolvă</Button>
    </div>
  );
}

function AlertCard({ a, zoneName, isNew, onFocus, onAssign, onResolve, onDispatch }: { a: Alert; zoneName: string; isNew: boolean; onFocus: () => void; onAssign: (t: string) => void; onResolve: () => void; onDispatch: () => Promise<void> }) {
  const ev = a.evidence ?? { counts: {}, window_min: WINDOW_MIN, message_ids: [] };
  const forecast = a.kind === "crowd_forecast";
  const meta = ALERT_META[a.kind] ?? { icon: "alert" as const, label: a.kind.replace(/_/g, " "), tone: "neutral" as const };
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const defaultTeam = a.kind.includes("medical") ? "Echipa Medicală" : a.kind.includes("safety") ? "Securitate A" : a.kind.includes("transport") ? "Staff Transport" : a.zone_id === "arena" ? "Staff Arena" : "Staff Food Corner";
  const done = a.status === "resolved";
  return (
    <Card className={done ? "opacity-60" : isNew ? "!border-accent" : ""}>
      <div className="flex items-center gap-3">
        <IconTile name={meta.icon} tone={done ? "neutral" : meta.tone} />
        <div className="min-w-0 flex-1">
          <p className="t-eyebrow text-fg3">{meta.label}</p>
          <button onClick={onFocus} title="Arată zona pe hartă" className="t-heading block max-w-full truncate text-left hover:text-accent">{zoneName}</button>
        </div>
        <span className="self-start text-xs tabular-nums text-fg3">{ago(a.created_at)}</span>
      </div>
      <p className="mt-3 text-[15px] font-semibold leading-snug">{a.message}</p>
      {ev.summary && <p className="mt-1 text-[13px] leading-snug text-fg3">{ev.summary}</p>}
      <p className="mt-3 rounded-[14px] bg-soft px-3 py-2.5 text-[13px] leading-snug"><span className="text-fg3">Propunere: </span>{a.suggested_action}</p>
      {a.assigned_to && !done && <p className="mt-2 text-[13px] text-fg2">Asignat: <b className="font-semibold">{a.assigned_to}</b></p>}
      <div className="mt-3">
        {forecast && !done ? (
          <div className="flex items-center gap-2">
            <Button icon="walk" disabled={sending} className="flex-1" onClick={async () => { setSending(true); setErr(null); try { await onDispatch(); } catch (e) { setErr((e as Error).message); } setSending(false); }}>Trimite echipa</Button>
            <Button variant="soft" onClick={onResolve}>Ignoră</Button>
          </div>
        ) : <AssignResolve status={a.status} assignedTo={a.assigned_to ?? null} defaultTeam={defaultTeam} onAssign={onAssign} onResolve={onResolve} />}
      </div>
      {err && <p className="mt-2 text-xs text-critical-text">{err}</p>}
    </Card>
  );
}

const SEV_TONE: Record<number, Tone> = { 1: "neutral", 2: "warn", 3: "critical" };

function IncidentCard({ i, zoneName, isNew, task, onOpenChannel, onAssign, onResolve }: {
  i: Incident; zoneName: string; isNew: boolean; task?: StaffTask; onOpenChannel: (id: string) => void; onAssign: (t: string) => void; onResolve: () => void;
}) {
  const defaultTeam = i.type === "medical" ? "Echipa Medicală" : i.type === "security" || i.type === "lost_person" ? "Securitate A" : i.type === "cleanliness" ? "Curățenie" : "Help Desk";
  const done = i.status === "resolved";
  return (
    <Card className={done ? "opacity-60" : isNew ? "!border-accent" : ""}>
      <div className="flex items-center gap-3">
        <IconTile name={TYPE_META[i.type].icon} tone={done ? "neutral" : SEV_TONE[i.severity]} />
        <div className="min-w-0 flex-1">
          <p className="t-eyebrow text-fg3">{TYPE_META[i.type].label} · {i.source === "fan_report" ? "raport fan" : i.source === "ai_alert" ? "automat" : "staff"}</p>
          <p className="t-heading truncate">{zoneName}</p>
        </div>
        <div className="flex flex-col items-end gap-1 self-start">
          <Tag tone={SEV_TONE[i.severity]} solid={i.severity === 3 && !done}>Nivel {i.severity}</Tag>
          <span className="text-xs tabular-nums text-fg3">{ago(i.created_at)}</span>
        </div>
      </div>
      <p className="mt-3 text-[15px] leading-snug">{i.description}</p>
      {task && (
        <div className="mt-3 flex items-center gap-2 rounded-[14px] bg-soft py-2 pl-3 pr-2 text-[13px]">
          <Icon name={task.status === "in_coada" ? "clock" : "users"} size={17} className="text-fg3" />
          <span className="min-w-0 flex-1 text-fg2">
            {task.status === "in_coada" ? "În coadă: nimeni liber acum"
              : <>{task.assignees.filter((x) => x.role === "worker").map((x) => x.name).join(", ") || i.assigned_to}{task.status === "asignat" && task.staff_still_needed > 0 ? <b className="text-warn-text"> · mai lipsesc {task.staff_still_needed}</b> : ""}</>}
          </span>
          {task.channel_id && <Button variant="ink" icon="chat" className="!h-8 !px-3" onClick={() => onOpenChannel(task.channel_id!)}>Chat</Button>}
        </div>
      )}
      {!task && i.assigned_to && !done && <p className="mt-2 text-[13px] text-fg2">Asignat: <b className="font-semibold">{i.assigned_to}</b></p>}
      <div className="mt-3"><AssignResolve status={i.status} assignedTo={i.assigned_to && TEAMS.includes(i.assigned_to) ? i.assigned_to : null} defaultTeam={defaultTeam} onAssign={onAssign} onResolve={onResolve} /></div>
    </Card>
  );
}

function IncidentForm({ draft, zones, zoneName, onCancel, onCreate }: {
  draft: { x: number; y: number };
  zones: Zone[];
  zoneName: (id: string | null) => string;
  onCancel: () => void;
  onCreate: (b: { type: IncidentType; severity: number; description: string }) => Promise<void>;
}) {
  const [type, setType] = useState<IncidentType>("medical");
  const [severity, setSeverity] = useState(2);
  const [description, setDescription] = useState("");
  const [saving, setSaving] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const zone = zones.find((z) => z.polygon.length >= 3 && pointInPolygon(draft.x, draft.y, z.polygon));
  return (
    <div className="glass rise absolute right-4 top-4 z-[1001] w-[340px] max-w-[calc(100%-2rem)] space-y-3 rounded-card p-4">
      <div className="flex items-start justify-between gap-2">
        <div><p className="t-eyebrow text-fg3">Incident nou</p><p className="t-heading">{zone ? zone.name : zoneName(null)}</p></div>
        <IconButton name="close" label="Anulează" onClick={onCancel} className="!h-8 !w-8" />
      </div>
      <div className="flex flex-wrap gap-1">
        {INCIDENT_TYPES.map((t) => (
          <button key={t} onClick={() => setType(t)} aria-pressed={type === t}
            className={`inline-flex h-8 items-center gap-1.5 rounded-full px-3 text-[13px] font-semibold ${type === t ? "bg-ink text-on-ink" : "bg-sunk text-fg2"}`}>
            <Icon name={TYPE_META[t].icon} size={15} stroke={2.2} />{TYPE_META[t].label}
          </button>
        ))}
      </div>
      <div className="flex gap-1">
        {[1, 2, 3].map((s) => (
          <button key={s} onClick={() => setSeverity(s)} aria-pressed={severity === s} className={`h-9 flex-1 rounded-full text-[13px] font-semibold ${severity === s ? "" : "bg-sunk text-fg2"}`}
            style={severity === s ? { background: SEV_COLOR[s as 1 | 2 | 3], color: s === 3 ? "#fff" : "#0b0b12" } : undefined}>{s === 1 ? "Minor" : s === 2 ? "Mediu" : "Urgent"}</button>
        ))}
      </div>
      <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Ce s-a întâmplat? (opțional)" aria-label="Descriere" className="w-full resize-none rounded-[14px] bg-sunk px-3 py-2 text-sm placeholder:text-fg3" />
      {err && <p className="text-xs text-critical-text">{err}</p>}
      <Button className="w-full !h-11" disabled={saving} icon="send" onClick={async () => {
        setSaving(true);
        try { await onCreate({ type, severity, description: description.trim() || TYPE_META[type].label }); }
        catch (e) { setErr((e as Error).message); setSaving(false); }
      }}>Raportează</Button>
    </div>
  );
}

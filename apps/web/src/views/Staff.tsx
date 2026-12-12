import { Suspense, lazy, useEffect, useMemo, useState } from "react";
import { INCIDENT_TYPES, type Alert, type Incident, type IncidentType, type Zone } from "../../../../packages/shared/types.ts";
import { pointInPolygon } from "../../../../packages/shared/geo.ts";
import { zonePressure } from "../../../../packages/shared/pressure.ts";
import { INTENT_LABEL, OpsMap, TEAMS, TYPE_META, WINDOW_MIN, ago } from "../components/OpsMap.tsx";
import { api } from "../lib/api.ts";
import { useOpsData } from "../lib/useOpsData.ts";
import { DemoPanel } from "../components/DemoPanel.tsx";
import { LineupStrip } from "../components/LineupStrip.tsx";
import { StagesLayer } from "../components/StagesLayer.tsx";
import { useLineupData } from "../lib/useLineup.ts";
import { Icon, type IconName } from "../components/Icon.tsx";
import { CaseCard, CaseProgress, DoneList } from "../components/CaseCard.tsx";
import { Badge, Button, Chip, Empty, Fig, IconButton, KindBadge, SELECT, Segmented, Tag, type Kind } from "../components/ui.tsx";
import { useTheme } from "../lib/theme.ts";
import { CaseActions } from "../components/CaseActions.tsx";
import { CaseNote, ChatPanel, IdentityPicker, TaskChips, TasksPanel } from "../components/StaffChat.tsx";
import { clockTime, useMyChannels, useStaffIdentity, useStaffOps, staffApi, type StaffOps, type StaffTask } from "../lib/staffChat.ts";
import { CamerasLayers2D, CamerasLegend, CamerasPanel, CamerasTime, CamerasViews, LayersMenu, useCameras, type CamView } from "../components/CamerasLayer.tsx";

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
const ALERT_META: Record<string, { icon: IconName; label: string; kind: Kind }> = {
  crowd_forecast: { icon: "clock", label: "Predicție aglomerație", kind: "aglomeratie" },
  crowd: { icon: "users", label: "Aglomerație", kind: "aglomeratie" },
  water: { icon: "drop", label: "Apă / căldură", kind: "toaleta" },
  toilet: { icon: "broom", label: "Toalete", kind: "toaleta" },
  queue: { icon: "users", label: "Cozi", kind: "warn" },
  safety: { icon: "shield", label: "Siguranță", kind: "securitate" },
  medical: { icon: "cross", label: "Medical", kind: "medical" },
  transport_surge: { icon: "bus", label: "Transport", kind: "me" },
  spike: { icon: "signal", label: "Val de mesaje", kind: "warn" },
  fan_reports: { icon: "megaphone", label: "Rapoarte de la fani", kind: "brand" },
};

const INTENT_META: Record<string, { kind: Kind; icon: IconName }> = {
  water: { kind: "toaleta", icon: "drop" }, toilet: { kind: "curatenie", icon: "broom" }, queue: { kind: "aglomeratie", icon: "users" }, crowd: { kind: "aglomeratie", icon: "users" },
  safety: { kind: "securitate", icon: "shield" }, medical: { kind: "medical", icon: "cross" }, transport: { kind: "me", icon: "bus" }, schedule: { kind: "tehnic", icon: "music" },
  directions: { kind: "me", icon: "pin" }, food: { kind: "bar_logistica", icon: "cup" }, drink: { kind: "bar_logistica", icon: "cup" }, complaint: { kind: "warn", icon: "alert" },
  other: { kind: "neutral", icon: "chat" },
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
  const camView = camsOn ? cams.view : null;
  const showView = (v: CamView | null) => { cams.setView(v); setCamsOn(v !== null); };
  const setTab = (t: Tab) => { setTabState(t); if (t === "cameras" && !camView) showView("coverage"); };
  const [opsFocusAt, setOpsFocusAt] = useState(0);
  const staff = useStaffOps();
  const [me, setMe] = useStaffIdentity();
  const myChannels = useMyChannels(me);
  const [openChannel, setOpenChannel] = useState<string | null>(null);
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number } | null>(null);
  const [showStaff, setShowStaff] = useState(true);
  const lineup = useLineupData();
  const [showStages, setShowStages] = useState(true);
  const [stageSelect, setStageSelect] = useState<{ stageId: string; at: number } | null>(null);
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
  const urgentOpen = openIncidents.some((i) => i.severity === 3);
  // The page's glow says the state before a word is read: urgent, something to watch, calm, no data.
  const mood: Kind = ops.mode === "offline" ? "neutral" : urgentOpen ? "crit" : openIncidents.length || activeAlerts.length ? "warn" : "ok";
  const clock = ops.serverNow ? new Date(ops.serverNow.demo + (Date.now() - ops.serverNow.real)) : null;

  const incidentsShown = ops.incidents.filter((i) => (filter.status === "all" || i.status !== "resolved") && (filter.type === "all" || i.type === filter.type));

  const badges: Partial<Record<Tab, number>> = { chat: unread, alerts: activeAlerts.length, incidents: openIncidents.length, tasks: activeTasks, cameras: cams.hot.length };

  return (
    <div className="relative isolate flex h-full flex-col overflow-hidden text-sm">
      <div aria-hidden="true" className={`glow k-${mood} -z-10`} />
      {/* Wordmark, key figures, clock */}
      <header className="flex shrink-0 items-center gap-6 px-5 pb-3 pt-3.5">
        <div>
          <h1 className="t-large">Beacon</h1>
          <p className="t-foot whitespace-nowrap text-fg3">Centru operațional · Date simulate</p>
        </div>
        <dl className="hidden min-w-0 flex-1 items-center pl-4 md:flex">
          <Kpi label="incidente" value={String(openIncidents.length)} accent={urgentOpen ? "text-critical-text" : undefined} />
          <Kpi label="alerte" value={String(activeAlerts.length)} accent={activeAlerts.length ? "text-warn-text" : undefined} />
          <Kpi label="timp de răspuns" value={avgResponse == null ? "–" : avgResponse.toFixed(1).replace(".", ",")} unit={avgResponse == null ? undefined : "min"} />
          <Kpi label="mesaje pe minut" value={perMin.toFixed(1).replace(".", ",")} title={`Media pe ultimele ${WINDOW_MIN} min`} />
          <div className="hidden min-w-0 flex-col-reverse border-l border-line px-5 xl:flex">
            <dt className="t-foot text-fg3">ce întreabă fanii</dt>
            <dd className="truncate text-[15px] font-semibold leading-[26px]">{topIntents.length ? topIntents.map(([k, v]) => `${INTENT_LABEL[k] ?? k} ${v}`).join(" · ") : "–"}</dd>
          </div>
        </dl>
        <div className="ml-auto flex items-center gap-3">
          <a href="/" className="card hidden h-10 items-center !rounded-full px-4 text-[13.5px] font-semibold sm:flex">Ecranele echipei</a>
          <div className="text-right">
            <p className="t-metric">{clock ? clock.toLocaleTimeString("ro-RO", { timeZone: "Europe/Bucharest", hour: "2-digit", minute: "2-digit" }) : "--:--"}</p>
            <p className={`t-foot flex items-center justify-end gap-1.5 ${ops.mode === "offline" ? "text-critical-text" : "text-fg3"}`} title={ops.mode === "realtime" ? "Date în timp real" : "Date actualizate la câteva secunde"}>
              <span className={`h-[7px] w-[7px] rounded-full bg-k ${ops.mode === "offline" ? "k-crit" : ops.mode === "realtime" || ops.mode === "polling" ? "k-ok live-dot" : "k-warn"}`} />
              {ops.mode === "offline" ? "Server offline" : ops.mode === "realtime" || ops.mode === "polling" ? "Conectat" : "Conectare…"}
            </p>
          </div>
          <IconButton name={scheme === "dark" ? "sun" : "moon"} label={scheme === "dark" ? "Temă de zi" : "Temă de noapte"} onClick={toggleTheme} />
        </div>
      </header>

      {/* Who is on each stage now / next: outside the tabs, so it is always on screen (laptop and phone) */}
      <LineupStrip data={lineup} now={clock?.getTime() ?? Date.now()} onFocus={focusOn} select={stageSelect} />

      <div className="flex min-h-0 flex-1 flex-col gap-3 px-3 pb-3 lg:flex-row">
        {/* Map */}
        <main className="relative isolate min-h-0 min-w-0 flex-[0_0_44%] overflow-hidden rounded-[26px] shadow-(--shadow-float) lg:flex-1">
          {mode === "2d" ? (
            <OpsMap scheme={scheme} zones={ops.zones} pressure={pressure} activeAlerts={activeAlerts} openIncidents={openIncidents} isNew={ops.isNew}
              staffOps={staff.ops} showStaff={showStaff} draft={draft} focusZone={focusZone} focusPoint={focusPoint} focusOverride={camFocus}
              onMapClick={(p) => { if (camsOn && cams.cellClick(p)) { setTabState("cameras"); return; } setDraft(p); }}>
              {camsOn && <CamerasLayers2D cams={cams} />}
              {showStages && <StagesLayer data={lineup} now={clock?.getTime() ?? Date.now()} onSelect={(stageId) => setStageSelect({ stageId, at: Date.now() })} />}
            </OpsMap>
          ) : (
            <Suspense fallback={<div className="grid h-full place-items-center text-fg3">Se încarcă 3D…</div>}>
              {cams.plan ? <Map3D active={NO_FILTERS} overlay={cams.overlay} intro={false} /> : <div className="grid h-full place-items-center text-fg3">Se încarcă planul de camere…</div>}
            </Suspense>
          )}

          {/* Map controls: what the map answers, at what time; everything else is behind the layers button */}
          <div className="pointer-events-none absolute inset-x-0 top-0 z-[1000] flex items-start gap-2 p-3.5">
            <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
              <div className="flex flex-wrap gap-2">
                <div role="group" aria-label="Tipul hărții" className="glass pointer-events-auto flex rounded-full p-1">
                  {(["2d", "3d"] as const).map((m) => <Chip key={m} on={mode === m} onClick={() => setMode(m)}>{m.toUpperCase()}</Chip>)}
                </div>
                <div className="glass pointer-events-auto rounded-full p-1"><CamerasViews view={camView} onChange={showView} /></div>
              </div>
              {(camsOn || mode === "3d") && <CamerasTime cams={cams} />}
            </div>
            <LayersMenu cams={cams} mode={mode} camsOn={camsOn || mode === "3d"} own={mode === "3d" ? [] : [
              { label: "Scene", sub: "Cine cântă acum", icon: "music", kind: "tehnic", on: showStages, onToggle: () => setShowStages(!showStages) },
              { label: "Echipa", sub: staff.ops ? `${staff.ops.people.filter((p) => p.on_shift).length} în tură` : undefined, icon: "users", kind: "me", on: showStaff, onToggle: () => setShowStaff(!showStaff) },
            ]} />
          </div>

          <div className="pointer-events-none absolute bottom-4 left-4 right-20 z-[1000] hidden flex-col items-start gap-2 sm:flex">
            {(camView || mode === "3d") && cams.outage && <div className="glass max-w-[34rem] rounded-[20px] px-4 py-3 text-xs text-fg2"><CamerasLegend cams={cams} mode={mode} /></div>}
            {mode === "2d" && !draft && (
              <p className="glass flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs text-fg2">
                <Icon name="plus" size={14} />{camsOn && cams.layers.grid !== "off" && cams.layers.grid !== "rezerva" ? "Click pe o celulă pentru detalii" : "Click pe hartă pentru un incident nou"}
              </p>
            )}
          </div>
          {draft && <IncidentForm draft={draft} zoneName={zoneName} zones={ops.zones} onCancel={() => setDraft(null)} onCreate={async (b) => { await ops.createIncident({ ...b, ...draft, reporter_id: me }); staff.reload(); setDraft(null); setTab("incidents"); }} />}
          {demo && <DemoPanel onChanged={ops.reload} />}
        </main>

        {/* Right panel */}
        <aside className="flex min-h-0 flex-1 flex-col lg:w-[468px] lg:flex-none">
          <nav role="tablist" aria-label="Panou" className="card mb-3 flex shrink-0 !rounded-[26px] p-1">
            {TABS.map((t) => (
              <button key={t.id} role="tab" aria-selected={tab === t.id} onClick={() => setTab(t.id)}
                className={`relative flex min-w-0 flex-1 flex-col items-center gap-1 rounded-[22px] py-2 ${tab === t.id ? "bg-sunk text-fg" : "text-fg3 hover:text-fg"}`}>
                <span className="relative"><Icon name={t.icon} size={21} /><Badge n={badges[t.id]} className="absolute -top-2 left-3.5" /></span>
                <span className="text-[11.5px] font-semibold">{t.label}</span>
              </button>
            ))}
          </nav>

          <div key={tab} className="rise flex min-h-0 flex-1 flex-col overflow-hidden">
          {!(tab === "chat" && openChannel) && (
            <div className="flex shrink-0 items-center justify-between gap-3 px-5 pb-3">
              <h2 className="t-large">{TABS.find((t) => t.id === tab)!.label}</h2>
              {(tab === "incidents" || tab === "tasks" || tab === "chat") && <IdentityPicker ops={staff.ops} me={me} setMe={(id) => { setMe(id); setOpenChannel(null); }} />}
              {tab === "cameras" && <Tag tone="warn">Simulat</Tag>}
            </div>
          )}

          {tab === "alerts" && (
            <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-4">
              {ops.alerts.length === 0 && <Empty>Nicio alertă. Verificăm zonele la fiecare 30 de secunde.</Empty>}
              {activeAlerts.map((a) => (
                <AlertCard key={a.id} a={a} zoneName={zoneName(a.zone_id)} isNew={ops.isNew(a.id)} onFocus={() => { setFocusPoint(null); setFocusZone(focusZone === a.zone_id ? null : a.zone_id); }}
                  onAssign={(team) => ops.patchAlert(a.id, { status: "assigned", assigned_to: team })} onResolve={() => ops.patchAlert(a.id, { status: "resolved" })}
                  onDispatch={async () => { await api(`/api/alerts/${a.id}/dispatch`, { method: "POST" }); ops.reload(); staff.reload(); }} />
              ))}
              {activeAlerts.length === 0 && ops.alerts.length > 0 && <p className="card flex items-center gap-3 p-4 text-[14px] font-medium"><KindBadge kind="ok" icon="check" />Nicio alertă activă. Zonele sunt verificate la fiecare 30 de secunde.</p>}
              <DoneList items={ops.alerts.filter((a) => a.status === "resolved").map((a) => {
                const meta = alertMeta(a.kind);
                return { id: a.id, kind: meta.kind, icon: meta.icon, title: `${meta.label} · ${zoneName(a.zone_id)}`, sub: `Rezolvat${a.assigned_to ? ` · ${a.assigned_to}` : ""}`, time: ago(a.created_at), text: a.message };
              })} />
            </div>
          )}

          {tab === "incidents" && (
            <>
              <div className="flex gap-2 px-4 pb-3">
                <Segmented label="Stare" value={filter.status} onChange={(status) => setFilter({ ...filter, status })} options={[{ value: "active", label: "Active" }, { value: "all", label: "Toate" }]} />
                <select value={filter.type} aria-label="Tip" onChange={(e) => setFilter({ ...filter, type: e.target.value as IncidentType | "all" })} className={`${SELECT} flex-1`}>
                  <option value="all">Toate tipurile</option>
                  {INCIDENT_TYPES.map((t) => <option key={t} value={t}>{TYPE_META[t].label}</option>)}
                </select>
              </div>
              <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-4">
                {incidentsShown.length === 0 && <Empty>Niciun incident. Click pe hartă pentru a adăuga unul.</Empty>}
                {incidentsShown.filter((i) => i.status !== "resolved").map((i) => (
                  <IncidentCard key={i.id} i={i} zoneName={zoneName(i.zone_id)} isNew={ops.isNew(i.id)} task={taskByIncident.get(i.id)} ops={staff.ops} me={me} onOpenChannel={goChannel}
                    onAssign={async (id) => { await staffApi.assignIncident(i.id, id, me); await Promise.all([ops.reload(), staff.reload()]); }}
                    onResolve={async () => { await ops.patchIncident(i.id, { status: "resolved", by: me }); await staff.reload(); }} onFocus={i.x != null && i.y != null ? () => focusOn({ x: i.x!, y: i.y! }) : undefined} />
                ))}
                <DoneList items={incidentsShown.filter((i) => i.status === "resolved").map((i) => {
                  const t = taskByIncident.get(i.id);
                  return { id: i.id, kind: TYPE_META[i.type].kind, icon: TYPE_META[i.type].icon, title: `${TYPE_META[i.type].label} · ${zoneName(i.zone_id)}`, sub: `Rezolvat${t?.resolved_by_name ? ` de ${t.resolved_by_name}` : ""}`, time: ago(i.created_at), text: i.description, events: t?.events };
                })} />
              </div>
            </>
          )}

          {tab === "tasks" && <TasksPanel ops={staff.ops} me={me} onOpenChannel={goChannel} onFocus={focusOn} onChanged={async () => { await Promise.all([ops.reload(), staff.reload()]); }} />}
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
                <ul className="card overflow-hidden">
                  {ops.messages.slice(0, 150).map((m) => {
                    const meta = INTENT_META[m.intent ?? "other"] ?? INTENT_META.other;
                    return (
                      <li key={m.id} className="flex gap-3 border-t border-line px-4 py-3 first:border-t-0">
                        <KindBadge kind={meta.kind} icon={meta.icon} size={36} />
                        <div className="min-w-0 flex-1">
                          <p className="flex items-center gap-2">
                            <span className="t-heading first-letter:uppercase">{INTENT_LABEL[m.intent ?? "other"] ?? m.intent}</span>
                            {!!m.urgency && m.urgency >= 2 && <Tag tone="critical" dot>Urgent</Tag>}
                            <span className="t-foot ml-auto tabular-nums text-fg3">{ago(m.created_at)}</span>
                          </p>
                          <p className="text-[14px] leading-snug text-fg2">{m.text}</p>
                          <p className="t-foot mt-0.5 truncate text-fg3">{zoneName(m.zone_id)}</p>
                        </div>
                      </li>
                    );
                  })}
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

function Kpi({ label, value, unit, accent, title }: { label: string; value: string; unit?: string; accent?: string; title?: string }) {
  return <div className="flex shrink-0 flex-col-reverse border-l border-line px-5" title={title}><dt className="t-foot text-fg3">{label}</dt><dd className={`t-metric ${accent ?? ""}`}><Fig v={value} u={unit} /></dd></div>;
}

const alertMeta = (kind: string) => ALERT_META[kind] ?? { icon: "alert" as const, label: kind.replace(/_/g, " "), kind: "neutral" as const };

function AlertCard({ a, zoneName, isNew, onFocus, onAssign, onResolve, onDispatch }: { a: Alert; zoneName: string; isNew: boolean; onFocus: () => void; onAssign: (t: string) => void; onResolve: () => void; onDispatch: () => Promise<void> }) {
  const meta = alertMeta(a.kind);
  const [sending, setSending] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  const [team, setTeam] = useState(a.assigned_to ?? (a.kind.includes("medical") ? "Echipa Medicală" : a.kind.includes("safety") ? "Securitate A" : a.kind.includes("transport") ? "Staff Transport" : a.zone_id === "arena" ? "Staff Arena" : "Staff Food Corner"));
  const dispatch = async () => { setSending(true); setErr(null); try { await onDispatch(); } catch (e) { setErr((e as Error).message); } setSending(false); };
  return (
    <CaseCard kind={meta.kind} icon={meta.icon} label={meta.label} meta={`acum ${ago(a.created_at)}`} isNew={isNew} title={zoneName} onTitle={onFocus} description={a.message} note={a.evidence?.summary}
      chips={a.assigned_to ? <Tag tone="ok" icon="users">Asignat: {a.assigned_to}</Tag> : undefined}>
      <div className="mt-4 flex gap-3 rounded-2xl bg-soft p-3">
        <span className="orb grid h-7 w-7 shrink-0 place-items-center rounded-full"><Icon name="spark" size={14} /></span>
        <p className="min-w-0 flex-1 text-[13.5px] leading-snug"><b className="block font-semibold">Propunere</b><span className="text-fg2">{a.suggested_action}</span></p>
      </div>
      <div className="mt-4 flex items-center gap-2">
        {a.kind === "crowd_forecast" ? (
          <>
            <Button icon="walk" disabled={sending} className="flex-1" onClick={dispatch}>Trimite echipa</Button>
            <Button variant="soft" onClick={onResolve}>Ignoră</Button>
          </>
        ) : (
          <>
            <select value={team} aria-label="Echipa" onChange={(e) => setTeam(e.target.value)} className={`${SELECT} flex-1`}>
              {TEAMS.map((t) => <option key={t}>{t}</option>)}
            </select>
            <Button variant={a.status === "assigned" ? "soft" : "ink"} onClick={() => onAssign(team)}>{a.status === "assigned" ? "Reasignează" : "Asignează"}</Button>
            <Button variant={a.status === "assigned" ? "ink" : "soft"} icon="check" onClick={onResolve}>Rezolvă</Button>
          </>
        )}
      </div>
      {err && <p role="alert" className="mt-2 text-xs text-critical-text">{err}</p>}
    </CaseCard>
  );
}

const SOURCE_LABEL: Record<Incident["source"], string> = { fan_report: "Fan (raport din aplicație)", ai_alert: "AI (automat)", staff: "Staff" };
const AUTO_ASSIGN_MS = 10_000; // a new incident without a task yet: the dispatcher is still working on it

function IncidentCard({ i, zoneName, isNew, task, ops, me, onOpenChannel, onFocus, onAssign, onResolve }: {
  i: Incident; zoneName: string; isNew: boolean; task?: StaffTask; ops: StaffOps | null; me: string; onFocus?: () => void;
  onOpenChannel: (id: string) => void; onAssign: (staffId: string) => Promise<unknown>; onResolve: () => Promise<unknown>;
}) {
  const workers = (task?.assignees ?? []).filter((x) => x.role === "worker");
  // No task (the server restarted): the names synced on the incident row are all we know.
  const names = task ? workers.map((x) => x.name).join(", ") : i.assigned_to;
  const missing = task && names ? task.staff_still_needed : 0;
  const assigning = task ? task.status === "in_coada" && !task.queued_at : Date.now() - Date.parse(i.created_at) < AUTO_ASSIGN_MS;
  const meta = TYPE_META[i.type];
  return (
    <CaseCard kind={meta.kind} icon={meta.icon} label={meta.label} meta={`${task ? `${clockTime(task.created_at)} · ` : ""}acum ${ago(i.created_at)}`} urgent={i.severity === 3} isNew={isNew}
      title={zoneName} onTitle={onFocus} description={i.description} note={task ? <CaseNote t={task} /> : `Raportat de ${SOURCE_LABEL[i.source]}`}
      chips={<>{i.severity === 2 && <Tag tone="warn" dot>Nivel mediu</Tag>}{i.severity === 1 && <Tag dot>Minor</Tag>}{!task && names && <Tag tone="ok" icon="users">Se ocupă {names}</Tag>}{task && <TaskChips t={task} />}</>}>
      {task && <CaseProgress task={task} kind={meta.kind} />}
      <div className="mt-4">
        <CaseActions ops={ops} me={me} need={task ?? i} workerIds={workers.map((x) => x.staff_id)} assigned={!!names} missing={missing} assigning={assigning}
          onChat={task?.channel_id ? () => onOpenChannel(task.channel_id!) : undefined} onAssign={onAssign} onResolve={onResolve} />
      </div>
    </CaseCard>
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
    <div className="glass rise absolute right-3.5 top-3.5 z-[1001] max-h-[calc(100%-1.75rem)] w-[360px] max-w-[calc(100%-1.75rem)] space-y-4 overflow-y-auto !rounded-[26px] p-5">
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0"><h3 className="t-title">Incident nou</h3><p className="t-foot flex items-center gap-1 text-fg3"><Icon name="pin" size={13} /><span className="truncate">{zone ? zone.name : zoneName(null)}</span></p></div>
        <IconButton name="close" label="Anulează" onClick={onCancel} className="!h-8 !w-8 !bg-sunk !shadow-none" />
      </div>
      <div role="group" aria-label="Tip" className="grid grid-cols-4 gap-1.5">
        {INCIDENT_TYPES.map((t) => (
          <button key={t} onClick={() => setType(t)} aria-pressed={type === t}
            className={`k-${TYPE_META[t].kind} flex min-w-0 flex-col items-center gap-1.5 rounded-2xl px-1 py-2.5 ${type === t ? "card-signal bg-k-tint" : "hover:bg-sunk"}`}>
            <KindBadge kind={TYPE_META[t].kind} icon={TYPE_META[t].icon} size={38} solid={type === t} />
            <span className="w-full text-center text-[11.5px] font-medium leading-tight">{TYPE_META[t].label}</span>
          </button>
        ))}
      </div>
      <Segmented label="Cât de grav" value={String(severity)} onChange={(v) => setSeverity(Number(v))} options={[{ value: "1", label: "Minor" }, { value: "2", label: "Mediu" }, { value: "3", label: "Urgent" }]} wide />
      <textarea value={description} onChange={(e) => setDescription(e.target.value)} rows={2} placeholder="Ce s-a întâmplat? (opțional)" aria-label="Descriere" className="w-full resize-none rounded-2xl bg-sunk px-3.5 py-2.5 text-[14px] outline-none placeholder:text-fg3 focus:ring-2 focus:ring-me" />
      {err && <p role="alert" className="text-xs text-critical-text">{err}</p>}
      <div>
        <Button className="w-full !h-11" disabled={saving} icon="megaphone" onClick={async () => {
          setSaving(true);
          try { await onCreate({ type, severity, description: description.trim() || TYPE_META[type].label }); }
          catch (e) { setErr((e as Error).message); setSaving(false); }
        }}>Raportează</Button>
        <p className="t-foot mt-2 text-center text-fg3">Devine sarcină pentru cel mai apropiat coleg potrivit.</p>
      </div>
    </div>
  );
}

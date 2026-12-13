"use client";
// /operatiuni: four phone screens for whoever runs the night. Alerte, Incidente and Camere on the map, Semnale as a list.
import { useRef, useState } from "react";
import { INTENT_LABEL, INTENT_META, WINDOW_MIN } from "../../lib/opsLabels.ts";
import { Frame, type Tab } from "../Frame.tsx";
import { fmtNum } from "../labels.ts";
import { ChatScreen } from "../screens/ChatScreen.tsx";
import { ProfileSheet } from "../sheets/ProfileSheet.tsx";
import { useStore } from "../store.ts";
import type { OpsTab } from "../types.ts";
import { Chip, Empty, Insight, Kicker, List, Pills, Row, Screen, Tile } from "../ui.tsx";
import { AlertSheet, AlertsSheet, CaseSheet, CasesSheet, NewSheet } from "./CaseSheets.tsx";
import { CameraSheet, CamerasSheet } from "./CameraSheets.tsx";
import { DemoSheet, LayersSheet, LineupSheet, StageSheet } from "./MapSheets.tsx";
import { AlertsScreen, CamerasScreen, IncidentsScreen } from "./OpsMap.tsx";
import { ProfileButton, since } from "./parts.tsx";
import { OpsProvider, useOps } from "./state.tsx";

const TABS: Tab<OpsTab>[] = [
  { key: "alerts", label: "Alerte", icon: "alert", hash: "#alerte", Screen: AlertsScreen, map: true },
  { key: "incidents", label: "Incidente", icon: "flame", hash: "#incidente", Screen: IncidentsScreen, map: true },
  { key: "cameras", label: "Camere", icon: "camera", hash: "#camere", Screen: CamerasScreen, map: true },
  { key: "signals", label: "Semnale", icon: "signal", hash: "#semnale", Screen: SignalsScreen },
];

// ------------------------------------------------------------------ Semnale: what the fans write
function SignalsScreen() {
  const { data, alerts, cases, perMin, zoneName } = useOps();
  const [intent, setIntent] = useState("all");
  const of = (m: { intent: string | null }) => m.intent ?? "other";
  const counts = Object.entries(data.messages.reduce<Record<string, number>>((n, m) => { n[of(m)] = (n[of(m)] ?? 0) + 1; return n; }, {})).sort((a, b) => b[1] - a[1]);
  const top = counts.filter(([k]) => k !== "smalltalk" && k !== "other").slice(0, 3);
  const picked = counts.some(([k]) => k === intent) ? intent : "all";
  const list = data.messages.filter((m) => picked === "all" || of(m) === picked);
  const open = cases.filter((c) => !c.resolved);
  const answered = data.incidents.filter((i) => i.assigned_at || i.resolved_at);
  const response = answered.length ? answered.reduce((n, i) => n + Date.parse((i.assigned_at ?? i.resolved_at)!) - Date.parse(i.created_at), 0) / answered.length / 60_000 : null;
  return (
    <Screen title="Semnale" kicker={<Kicker />} glow={open.some((c) => c.severity === 3) ? "crit" : alerts.length || open.length ? "warn" : "ok"} actions={<ProfileButton tab="signals" />}>
      <div className="tiles two">
        <Tile icon="alert" kind={alerts.length ? "warn" : "ok"} label={alerts.length === 1 ? "alertă activă" : "alerte active"} value={alerts.length} />
        <Tile icon="flame" kind={open.some((c) => c.severity === 3) ? "crit" : open.length ? "warn" : "ok"} label={open.length === 1 ? "caz deschis" : "cazuri deschise"} value={open.length} />
        <Tile icon="clock" kind="me" label="timp de răspuns" value={response == null ? "–" : fmtNum(response, 1)} unit={response == null ? undefined : "min"} />
        <Tile icon="chat" kind="tehnic" label={`mesaje pe minut, ultimele ${WINDOW_MIN}`} value={fmtNum(perMin, 1)} />
      </div>
      {top.length ? <div style={{ marginTop: 12 }}><Insight title={`Fanii scriu mai ales despre ${INTENT_LABEL[top[0][0]] ?? top[0][0]}`} body={top.map(([k, n]) => `${INTENT_LABEL[k] ?? k} ${n}`).join(" · ")} /></div> : null}
      {counts.length > 1 ? <div style={{ margin: "18px 0 10px" }}><Pills label="Despre ce scriu fanii" value={picked} onChange={setIntent} options={[{ value: "all", label: "Toate" }, ...counts.map(([k, n]) => ({ value: k, label: INTENT_LABEL[k] ?? k, n }))]} /></div> : null}
      {list.length ? <List style={{ marginTop: 10 }}>{list.slice(0, 150).map((m) => {
        const meta = INTENT_META[of(m)] ?? INTENT_META.other;
        return <Row key={m.id} static icon={meta.icon} kind={meta.kind} title={m.text} sub={`${INTENT_LABEL[of(m)] ?? of(m)} · ${zoneName(m.zone_id)}`} end={<span className="op-sig"><span className="t-foot c-2 tnum">{since(m).replace("acum ", "")}</span>{(m.urgency ?? 0) >= 2 ? <Chip label="Urgent" kind="crit" /> : null}</span>} />;
      })}</List> : <Empty icon="signal" title="Încă nu sunt mesaje" detail="Fiecare mesaj al unui fan arată ce vrea, cât de urgent e și din ce zonă scrie." />}
    </Screen>
  );
}

function Sheets({ on, alone }: { on: OpsTab; alone: boolean }) {
  const { ui, close } = useOps();
  // With four phones, a sheet belongs to the phone it was opened from.
  const sheet = alone || ui.sheet?.tab === on ? ui.sheet : null;
  const is = (name: string) => ({ open: sheet?.name === name, onClose: close });
  return (
    <>
      <ProfileSheet {...is("profile")} />
      <AlertSheet {...is("alert")} id={useLast(sheet?.name === "alert" ? sheet.id : undefined)} />
      <AlertsSheet {...is("alerts")} />
      <CaseSheet {...is("case")} id={useLast(sheet?.name === "case" ? sheet.id : undefined)} />
      <CasesSheet {...is("cases")} />
      <NewSheet {...is("new")} />
      <LayersSheet {...is("layers")} tab={on} />
      <CamerasSheet {...is("cameras")} />
      <CameraSheet {...is("camera")} id={useLast(sheet?.name === "camera" ? sheet.id : undefined)} />
      <LineupSheet {...is("lineup")} tab={on} />
      <StageSheet {...is("stage")} id={useLast(sheet?.name === "stage" ? sheet.id : undefined)} tab={on} />
      <DemoSheet {...is("demo")} />
    </>
  );
}
/** The last thing shown, so that a closing sheet does not go blank on its way down. */
function useLast(id: string | undefined) {
  const [last, setLast] = useState(id);
  if (id && id !== last) setLast(id);
  return id ?? last;
}

function Phones() {
  const { ui, setTab, use, alerts, cases, cams } = useOps();
  const channel = useStore((s) => s.openChannel);
  // The badge counts the places crowded now, also while the map shows a forecast.
  const crowded = useRef(0);
  if (!cams.forecast.moved && !cams.forecast.busy) crowded.current = cams.hot.length;
  // A conversation covers the phone it was opened from.
  const [chat, setChat] = useState<{ id: string | null; on: OpsTab }>({ id: channel, on: ui.tab });
  if (chat.id !== channel) setChat({ id: channel, on: chat.id && channel ? chat.on : ui.tab });
  return (
    <Frame
      tabs={TABS}
      tab={ui.tab}
      onTab={setTab}
      onUse={use}
      badges={() => ({ alerts: alerts.length, incidents: cases.filter((c) => !c.resolved).length, cameras: crowded.current })}
      cover={(on) => (chat.id && chat.on === on ? <ChatScreen /> : null)}
      sheets={(on, alone) => <Sheets on={on} alone={alone} />}
      toastOn="incidents"
      pulse={ui.pulse}
      link={{ href: "/", label: "Ecranele echipei" }}
    />
  );
}

export default function OpsShell() {
  return <OpsProvider><Phones /></OpsProvider>;
}

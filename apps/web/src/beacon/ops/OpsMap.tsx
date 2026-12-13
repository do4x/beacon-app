"use client";
// Alerte, Incidente, Camere: the same full-screen map as the team's, each with its own question. Glass header on top,
// the crowd's legend under it, round controls, one card at the bottom. Everything else opens in a sheet.
import { Suspense, lazy, useEffect, useMemo, useRef, useState, type CSSProperties, type ReactNode } from "react";
import { pointInPolygon } from "../../../../../packages/shared/geo.ts";
import { hhmm, shortStage, stagesOf } from "../../../../../packages/shared/lineup.ts";
import { pressureColor } from "../../../../../packages/shared/pressure.ts";
import { alertMeta } from "../../lib/opsLabels.ts";
import { COL, REASON, VIEWS, camSpot, fmt, type CamView } from "../../lib/useCameras.ts";
import { serverNow } from "../clock.ts";
import { STATUS, deptMeta } from "../labels.ts";
import { HeatPill, LayersPanel, type LayerChip } from "../HeatTime.tsx";
import { ProgramCard, ProgramLine } from "../ProgramCard.tsx";
import type { Concert } from "../program.ts";
import { MAP, MapView, type Frame, type Pin, type Shape } from "../MapView.tsx";
import { Legend, MateCard } from "../screens/MapScreen.tsx";
import { sel, setState, useScheme, useStore } from "../store.ts";
import type { Point } from "../types.ts";
import { Icon, IconButton, Kicker, Notice, cx } from "../ui.tsx";
import { useOverlays } from "../useOverlays.ts";
import { CamLayer } from "./CamLayer.tsx";
import { AlertCard, Calm, CamerasCard, CaseCard, Deck, DraftCard, ZoneCard, countOf } from "./cards.tsx";
import { ProfileButton } from "./parts.tsx";
import { useOps, type MapTab } from "./state.tsx";

const Map3D = lazy(() => import("../../components/Map3D.tsx"));
const NO_FILTERS = new Set<string>();
const TITLE: Record<MapTab, string> = { alerts: "Alerte", incidents: "Incidente", cameras: "Camere" };
const ALL: Frame = { box: MAP.GROUNDS, minBox: [1100, 800], maxFit: 0.75 };

export const AlertsScreen = () => <OpsMap tab="alerts" />;
export const IncidentsScreen = () => <OpsMap tab="incidents" />;
export const CamerasScreen = () => <OpsMap tab="cameras" />;

function OpsMap({ tab }: { tab: MapTab }) {
  const o = useOps();
  const { cams, data, ui, look, setMap, setUi, open } = o;
  const s = useStore((x) => x);
  const scheme = useScheme();
  const m = ui.maps[tab];
  const [panel, setPanel] = useState<false | "layers" | "program">(false);
  const [stage, setStage] = useState<string | null>(null); // the programme of one stage
  const [concert, setConcert] = useState<Concert | null>(null); // picked in the programme
  const [place, setPlace] = useState<{ at: Point; pad: { top: number; bottom: number }; frame: number; n: number } | null>(null); // its stage, until the map is framed again
  const [dragging, setDragging] = useState(false);
  const { root, topRef, cardRef, pad, clear } = useOverlays(!!panel);
  const is3d = ui.mode3d === tab;
  const me = sel.me(s);
  const myPos = me?.last_gps?.x != null ? me.last_gps : null;
  const openCases = useMemo(() => o.cases.filter((c) => !c.resolved), [o.cases]);
  const items: { id: string }[] = tab === "alerts" ? o.alerts : tab === "incidents" ? openCases : [];
  const at = items.find((x) => x.id === m.item)?.id ?? items[0]?.id ?? null;
  const zone = m.zone ? data.zones.find((z) => z.id === m.zone) ?? null : null;
  const mate = m.mate ? sel.person(s, m.mate) : null;
  const { plan, layers, selected, down } = cams;

  // The layers panel, in the card slot until something on the map is picked.
  const heatOn = tab === "cameras" ? layers.heat : m.heat;
  const picked = useRef<(string | null)[]>([]);
  useEffect(() => {
    const now = [m.item, m.zone, m.mate, selected], before = picked.current;
    picked.current = now;
    if (now.some((x, i) => x && x !== before[i])) setPanel(false); // not when a card closes
  }, [m.item, m.zone, m.mate, selected]);
  const closePanel = () => {
    if (cardRef.current?.contains(document.activeElement)) root.current?.querySelector<HTMLElement>(".op-topbtns button")?.focus({ preventScroll: true });
    setPanel(false);
  };
  const openPanel = () => { if (panel === "layers") return closePanel(); if (m.mate) setMap(tab, { mate: null }); setPanel("layers"); };
  const openProgram = (id: string | null = null) => { if (m.mate) setMap(tab, { mate: null }); setStage(id); setConcert(null); setPanel("program"); };
  const at0 = o.momentOf(tab);
  const pickConcert = (c: Concert) => {
    setConcert(c);
    if (!heatOn && c.end > serverNow()) chips[0].set(true); // the point is to see the crowd expected there
    if (c.stage?.x == null || c.stage.y == null) return;
    const at = { x: c.stage.x, y: c.stage.y };
    if (is3d && plan) { const [x, y] = plan.pxToMap(at.x, at.y); cams.goTo(x, y, 60); return; }
    setPlace((p) => ({ at, pad: clear(), frame: m.frame, n: (p?.n ?? 0) + 1 }));
  };
  const chips: LayerChip[] = [
    { key: "heat", icon: "flame", kind: "aglomeratie", label: "Aglomerație", on: heatOn, set: (heat) => { if (tab === "cameras" || is3d) cams.setLayers((l) => ({ ...l, heat })); if (tab !== "cameras") setMap(tab, { heat }); } },
    ...(is3d ? [] : [
      { key: "team", icon: "users", kind: "me", label: "Echipă", on: m.team, set: (team: boolean) => setMap(tab, { team }) },
      { key: "stages", icon: "music", kind: "tehnic", label: "Scene", on: m.stages, set: (stages: boolean) => setMap(tab, { stages }) },
      { key: "zones", icon: "signal", kind: "warn", label: "Presiune pe zone", on: m.zones, set: (zones: boolean) => setMap(tab, { zones }) },
    ]),
  ];

  // ---------------------------------------------------------------- pins
  // Alerts and open cases on both maps (the other tab's are smaller and lead there), stages, cameras, the new incident.
  const marks: (Point & { key: string; node: ReactNode })[] = [];
  if (m.stages && o.program) for (const st of stagesOf(o.program.events, o.program.pois, at0)) {
    const said = st.current ? `acum ${st.current.artist}` : st.next ? `urmează ${st.next.artist} la ${hhmm(Date.parse(st.next.starts_at))}` : "pauză";
    marks.push({ key: `s${st.poi.id}`, x: st.poi.x!, y: st.poi.y!, node: <button type="button" className={cx("op-stage", st.current && "live")} style={{ "--s": st.color }} aria-label={`${st.poi.name}: ${said}`} onClick={() => open("stage", tab, st.poi.id)}><i /><span>{shortStage(st.poi.name)}</span></button> });
  }
  if (tab !== "cameras") {
    for (const c of openCases) {
      const own = tab === "incidents";
      if (c.x != null && c.y != null) marks.push({ key: `c${c.id}`, x: c.x, y: c.y, node: <button type="button" className={cx("op-pin", `k-${c.kind}`, !own && "small", own && c.id === at && "on", c.severity === 3 && "urgent")} aria-label={`Incident: ${c.label}, ${c.zone}`} onClick={() => { if (!own) o.setTab("incidents"); look("incidents", { item: c.id }); }}><Icon name={c.icon} size={own ? 18 : 14} stroke={2.2} /></button> });
    }
    for (const a of o.alerts) {
      const p = o.alertAt(a), meta = alertMeta(a.kind), own = tab === "alerts";
      if (p) marks.push({ key: `a${a.id}`, x: p.x, y: p.y, node: <button type="button" className={cx("op-pin alert", `k-${meta.kind}`, !own && "small", own && a.id === at && "on")} aria-label={`Alertă: ${meta.label}, ${o.zoneName(a.zone_id)}`} onClick={() => { if (!own) o.setTab("alerts"); look("alerts", { item: a.id }); }}><Icon name={meta.icon} size={own ? 19 : 14} stroke={2.2} /></button> });
    }
  } else if (plan) {
    for (const c of plan.cameras) {
      if (!layers.cams && !cams.key.has(c.id) && c.id !== selected) continue;
      const [x, y] = plan.toPx(...camSpot(c));
      marks.push({ key: c.id, x, y, node: <button type="button" className={cx("op-cam", down.has(c.id) && "off", c.id === selected && "sel")} aria-label={`Camera ${c.id}, ${c.loc}${down.has(c.id) ? ", căzută" : ""}`} aria-pressed={c.id === selected} onClick={() => cams.select(c.id === selected ? null : c.id)}><i style={{ transform: `rotate(${c.yaw}deg)` }} />{c.id === selected ? <span>{c.id}</span> : null}</button> });
    }
    if (layers.suggestions) plan.suggestions.forEach((g, i) => { const [x, y] = plan.toPx(g.x, g.y); marks.push({ key: `g${i}`, x, y, node: <span className="op-sug" role="img" aria-label={`Sugestia ${i + 1}: plus ${fmt(g.castig)} m²`}>{i + 1}</span> }); });
  }
  if (tab === "incidents" && ui.draft) marks.push({ key: "draft", ...ui.draft, node: <span className="op-draft" aria-hidden="true"><Icon name="plus" size={18} stroke={2.6} /></span> });

  const people = useMemo((): Pin[] => (!m.team ? [] : s.ops.people.flatMap((p) => (p.id === s.meId || p.on_shift === false || p.status === "offline" || !p.last_gps ? [] : [{
    id: p.id, x: p.last_gps.x, y: p.last_gps.y, name: p.name, dept: p.department, status: p.status, label: `${p.name}, ${deptMeta(p.department).name}, ${STATUS[p.status]?.label.toLowerCase() ?? ""}`,
  }]))), [s.ops.people, s.meId, m.team]);

  // Who is on the case in front: a dotted line from each of them to it.
  const inFront = tab === "incidents" ? openCases.find((c) => c.id === at) : null;
  const ways = inFront?.x == null || inFront.y == null ? [] : inFront.workers.flatMap((w) => { const p = w.id && sel.person(s, w.id)?.last_gps; return p ? [{ id: w.id!, kind: inFront.kind, points: [[p.x, p.y], [inFront.x!, inFront.y!]] as [number, number][] }] : []; });

  // ---------------------------------------------------------------- areas: the zone in front, or all by their pressure
  const front = tab === "alerts" ? o.alerts.find((a) => a.id === at) ?? null : null;
  const lit = zone?.id ?? (m.all ? null : front?.zone_id);
  const shapes = useMemo(() => data.zones.flatMap((z): Shape[] => {
    if (z.polygon.length < 3 || (!m.zones && z.id !== lit)) return [];
    const p = o.pressure[z.id]?.score ?? 0;
    return [{ key: z.id, points: z.polygon, color: m.zones ? pressureColor(p) : "var(--me)", fill: m.zones ? 0.08 + 0.4 * p : 0.12, strong: z.id === lit }];
  }), [data.zones, m.zones, lit, o.pressure]);

  // ---------------------------------------------------------------- what the map frames
  const placed = place?.frame === m.frame ? place : null;
  const frame = ((): Frame => {
    if (placed) return { pts: [placed.at], minBox: [760, 420], maxFit: 0.7, pad: placed.pad };
    if (tab === "cameras") {
      const f = cams.focus;
      if (m.all || !f || !plan) return ALL;
      const [x0, y0] = plan.toPx(f.x - f.r, f.y + f.r), [x1, y1] = plan.toPx(f.x + f.r, f.y - f.r);
      return { box: { x0, y0, x1, y1 }, minBox: [200, 200], maxFit: 1.4 };
    }
    if (m.point) return { pts: [m.point], maxFit: 0.8 };
    const z = zone ?? (!m.all && front ? data.zones.find((x) => x.id === front.zone_id) : null);
    if (z && z.polygon.length >= 3) return { pts: z.polygon.map(([x, y]) => ({ x, y })), minBox: [700, 560], maxFit: 0.7 };
    const c = tab === "incidents" && !m.all ? openCases.find((x) => x.id === at) : null;
    if (c && c.x != null && c.y != null) {
      const crew = c.workers.flatMap((w) => { const p = w.id && sel.person(s, w.id)?.last_gps; return p ? [p] : []; });
      return { pts: [{ x: c.x, y: c.y }, ...crew], minBox: [760, 620], maxFit: 0.7, pad: { side: 44 } };
    }
    return ALL;
  })();

  const onTap = (p: Point) => {
    if (panel) return closePanel();
    if (mate) return setMap(tab, { mate: null });
    if (tab === "cameras") { cams.select(null); if (!cams.cellClick(p)) cams.setCell(null); return; }
    if (tab === "incidents") return setUi({ draft: ui.draft ? null : p });
    const z = data.zones.find((x) => x.polygon.length >= 3 && pointInPolygon(p.x, p.y, x.polygon));
    if (!z || z.id === m.zone) return setMap(tab, { zone: null });
    const a = o.alerts.find((x) => x.zone_id === z.id);
    look(tab, a ? { item: a.id } : { zone: z.id });
  };

  const reveal = mate?.last_gps ? { x: mate.last_gps.x, y: mate.last_gps.y, key: mate.id } : null;
  const back = m.all && (tab === "cameras" ? selected != null : at != null); // from the whole festival to what is in front

  return <div className={cx("scr-map op-map", `op-${tab}`, is3d && "is3d", dragging && "sliding", panel === "program" && "listing")} ref={root}>
    <div className="mp-top" ref={topRef}>
      <div className="mp-toprow">
        <div className="mp-head glass"><h1 className="mp-title">{TITLE[tab]}</h1><div className="head-kicker"><Kicker /></div></div>
        <div className="op-topbtns">
          <IconButton icon="layers" label="Straturi și ora aglomerației" variant="glass" size={48} iconSize={22} pressed={!!panel} onClick={openPanel} />
          <span className="op-me glass"><ProfileButton tab={tab} size={38} /></span>
        </div>
      </div>
      {tab === "cameras" ? <div className="op-views glass" role="radiogroup" aria-label="Ce arată harta">
        {(Object.keys(VIEWS) as CamView[]).map((v) => <button key={v} type="button" role="radio" aria-checked={cams.view === v} onClick={() => { cams.setView(v); cams.setCell(null); }}>{VIEWS[v].label}</button>)}
      </div> : null}
      {heatOn ? <Legend heat={o.heat} /> : tab === "cameras" ? <PlanLegend /> : null}
      {heatOn ? <HeatPill f={cams.forecast} open={panel === "layers"} onOpen={openPanel} /> : null}
    </div>
    <div className="mp-bottom">
      <div className="op-ctrls">
        {items.length ? <button type="button" className="op-all glass" aria-label={`${countOf(tab, items.length)}. Deschide lista.`} onClick={() => open(tab === "alerts" ? "alerts" : "cases", tab)}>{countOf(tab, items.length)}<Icon name="right" size={15} stroke={2.2} /></button> : <span />}
        <div className="mp-ctrls">
          {tab === "alerts" ? <IconButton icon="music" label="Programul serii" variant="glass" size={48} iconSize={22} pressed={panel === "program"} onClick={() => (panel === "program" ? closePanel() : openProgram())} /> : null}
          {tab === "incidents" ? <IconButton icon="plus" label="Raportează un incident" variant="glass" size={48} iconSize={22} onClick={() => { if (!ui.draft && myPos) setUi({ draft: { x: myPos.x, y: myPos.y } }); open("new", tab); }} /> : null}
          {is3d
            ? <IconButton icon="map" label="Înapoi la harta 2D" variant="glass" size={48} iconSize={22} onClick={() => o.set3d(null)} />
            : <IconButton icon={back ? "locate" : "mapfit"} label={back ? "Arată din nou locul" : "Arată tot festivalul"} variant="glass" size={48} iconSize={22} onClick={() => look(tab, { all: !back })} />}
        </div>
      </div>
      <div className="mp-cardslot" ref={cardRef}>
        {s.notice ? <div className="op-notice"><Notice kind={s.notice.kind} icon={s.notice.icon} text={s.notice.text} action={<IconButton icon="close" label="Închide" size={28} iconSize={15} variant="plain" onClick={() => setState({ notice: null })} />} /></div> : null}
        {panel === "program" ? <ProgramCard program={o.program} at={at0} moved={heatOn && cams.forecast.moved} f={cams.forecast} stage={stage} picked={concert?.event.id ?? null} onStage={setStage} onPick={pickConcert} onInfo={(c) => open("stage", tab, `${c.event.venue_poi_id}|${c.event.id}`)} onBack={() => setPanel("layers")} onClose={closePanel} />
          : panel ? <LayersPanel chips={chips} line={<ProgramLine program={o.program} at={at0} onOpen={() => openProgram()} />} f={cams.forecast} motion={cams.motion} heat={heatOn} more={{ label: "Mai multe: 3D, satelit, camere", open: () => open("layers", tab) }} onDrag={setDragging} onClose={closePanel} />
          : mate ? <MateCard key={mate.id} s={s} p={mate} me={me} task={null} coordinator={false} onClose={() => setMap(tab, { mate: null })} />
          : tab === "cameras" ? <CamerasCard />
            : zone ? <ZoneCard zone={zone} onClose={() => look(tab, {})} />
              : tab === "incidents" && ui.draft ? <DraftCard at={ui.draft} onClose={() => setUi({ draft: null })} />
                : !at ? <Calm tab={tab} />
                  : tab === "alerts" ? <Deck items={o.alerts} at={at} onAt={(id) => look(tab, { item: id })}>{(a) => <AlertCard a={a} />}</Deck>
                    : <Deck items={openCases} at={at} onAt={(id) => look(tab, { item: id })}>{(c) => <CaseCard c={c} />}</Deck>}
      </div>
    </div>
    {is3d
      ? <div className="op-3d"><Suspense fallback={<p className="op-wait">Se încarcă 3D…</p>}>{plan ? <Map3D active={NO_FILTERS} overlay={cams.overlay} intro={false} /> : <p className="op-wait">Se încarcă planul de camere…</p>}</Suspense></div>
      : <MapView
        night={scheme === "dark"}
        satellite={ui.satellite}
        heat={heatOn ? o.heat.image : null}
        motion={heatOn ? cams.motion : null}
        hotspots={o.heat.hotspots.filter((h) => h.max >= o.heat.watch)}
        me={m.team ? myPos : null}
        people={people}
        marks={marks}
        routes={ways}
        shapes={shapes}
        under={tab === "cameras" ? <CamLayer plan={plan} outage={cams.outage} covered={cams.covered} layers={layers} grid={cams.grid} selected={selected} down={down} cell={cams.cell} /> : null}
        selectedId={m.mate}
        reveal={reveal}
        onPerson={(id) => setMap(tab, { mate: id === m.mate ? null : id })}
        onTap={onTap}
        frame={frame}
        frameKey={m.frame * 1000 + (placed?.n ?? 0)}
        pad={pad}
        overscroll={{ top: Math.max(0, (placed?.pad ?? pad).top - 14), bottom: Math.max(0, (placed?.pad ?? pad).bottom - 14) }}
        untitled
        declutter
        label={`Harta festivalului: ${TITLE[tab].toLowerCase()}`}
      />}
  </div>;
}

/** What the colours of the cameras' plan mean: only what is on the map now. */
function PlanLegend() {
  const { cams: { layers, outage, down } } = useOps();
  const items: { label: string; css: CSSProperties }[] = [];
  const add = (on: unknown, label: string, css: CSSProperties) => { if (on) items.push({ label, css }); };
  add(layers.cams, "cameră", { background: COL.camera, borderRadius: 99 });
  add(down.size, "cameră căzută", { background: COL.bad, borderRadius: 99 });
  add(outage?.lostArea, "acoperire pierdută", { background: COL.bad });
  add(layers.fov, "acoperit", { background: COL.covered });
  for (const r of Object.values(REASON)) add(layers.blind, r.label, r.css);
  add(layers.suggestions, "sugestie", { background: "#a4f590" });
  add(layers.grid === "rezerva", "o singură cameră, fără rezervă", { background: "#f59e0b" });
  for (const [label, background] of [["0 camere", "#9494a3"], ["1", "#f59e0b"], ["2", "#84cc16"], ["3+", "#16a34a"]]) add(layers.grid === "redundanta", label, { background });
  add(layers.grid === "calitate", "calitate slabă spre bună", { width: 48, background: "linear-gradient(90deg,hsl(0 85% 50%),hsl(60 85% 50%),hsl(120 85% 50%))" });
  add(layers.grid === "proprietar", "o culoare pentru fiecare cameră", { background: "conic-gradient(#f43f5e,#84cc16,#3b82f6,#f43f5e)" });
  if (!items.length) return null;
  return <div className="mp-legend glass op-legend" role="group" aria-label="Legendă">{items.map((x) => <span key={x.label}><i style={x.css} />{x.label}</span>)}</div>;
}

"use client";
// Tab 2, Hartă: where I am, where my task is and the way there on foot, how crowded the festival is and who is
// around. The official map full-bleed under a small glass header; three glass controls; one card at the bottom:
// my task, a colleague I tapped, or (when I am free) my zone's crowd and the spot to avoid.
import { useState, useEffect, useRef, useMemo } from "react";
import { kindOf, kindMeta, deptMeta, ROLE_WORD, STATUS, STATUS_COLOR, firstName, fmtNum, fmtDist, walkMin, deN } from "../labels.ts";
import { getState, useStore, sel, actions, useScheme } from "../store.ts";
import { cx, Icon, Button, IconButton, Chip, KindBadge, Avatar, Fig, Switch, Kicker } from "../ui.tsx";
import { serverNow } from "../clock.ts";
import { useOverlays } from "../useOverlays.ts";
import { HeatPill, LayersPanel, useHeatAt } from "../HeatTime.tsx";
import { zoneAt, metres } from "../places.ts";
import { MapView, MAP, heatClass } from "../MapView.tsx";
import { ProgramCard, ProgramLine } from "../ProgramCard.tsx";
import { StageAreas, stageMarks } from "../Stages.tsx";
import { momentMs, useProgram, type Concert } from "../program.ts";
import { timeControl } from "../../lib/useForecast.ts";
import type { Person, Task, Route, Hotspot, Heat, State, StaffStatus, Point, MapFocus } from "../types.ts";
import type { Zone } from "../../../../../packages/shared/types.ts";
import type { CrowdClass, Frame, Pad, Pin } from "../MapView.tsx";

// For the web page (web/MapPage.tsx), with the parts below.
export { zoneAt, metres };

export interface CrewMember { id: string; name: string; dept: string | null; status: StaffStatus | null; m: number | null; eta: number | null }
/** A zone's most crowded spot, or no peak above the listing limit. */
type ZoneCrowd = { cls: CrowdClass; peak: number } | { cls: CrowdClass; peak: null; under: number };
type Spot = Hotspot & { m: number | null; zone: string | null };

// ------------------------------------------------------------------ crowd
// The scale's five steps, in order; each has a CSS colour --d-<class> (tokens.css) (MapView's heatClass).
const CLASSES: CrowdClass[] = ['liber', 'aerisit', 'plin', 'monitor', 'risc'];
const crowdLabel = (cls: CrowdClass) => getState().heat.scale[CLASSES.indexOf(cls)]?.label ?? cls;
const shortLabel = (label: string) => label.replace(/ de aglomerare$/, '');

const zoneOf = (p: Person | null) => {
  const list = getState().zones;
  const id = p?.zone_assignment?.current_zone_id;
  return (id && list.find((z) => z.id === id)) || list.find((z) => z.name === p?.zone_name) || zoneAt(p?.last_gps) || null;
};
// A zone's crowd is its worst hotspot. Hotspots are only listed from hotspot_limit up, so a zone without one
// stays under that everywhere: said as such ("fără vârfuri peste 2,5"), not as a class the data cannot tell.
function zoneCrowd(zone: Zone | null): ZoneCrowd | null {
  const { heat } = getState();
  if (!zone) return null;
  const spots = heat.hotspots.filter((h) => zoneAt(h)?.id === zone.id);
  const peak = spots.reduce((m, h) => Math.max(m, h.max), 0);
  return peak ? { peak, cls: heatClass(peak) } : { peak: null, cls: 'aerisit', under: heat.limit };
}

// ------------------------------------------------------------------ what the map shows (phone and web)
// Everything either layout needs: who and what is on the map, what it frames, the open colleague, the layers panel,
// the heatmap's hour, the programme and the stages. The phone screen below and the web page (web/MapPage.tsx) lay the
// same parts out differently.
export interface MapModelOptions {
  /** Guard for the Escape shortcut that closes a colleague's card (the web page is one of several mounted pages). */
  keys?: (e: KeyboardEvent) => boolean;
  /** The clear part of the map now, to bring a picked concert's stage into it (default: the measured overlays). */
  clear?: () => Partial<Pad>;
}
/** What opened a colleague's card: a pin, a crew chip, or a function giving the selector of what did (the web's list). */
export type MateFrom = 'pin' | 'chip' | ((id: string) => string);

export function useMapModel({ keys, clear: clearAt }: MapModelOptions = {}) {
  const s = useStore((x) => x);
  const scheme = useScheme();
  const me = sel.me(s);
  const myPos = me?.last_gps?.x != null ? me.last_gps : null;
  const task = sel.task(s);
  const myTasks = sel.myTasks(s);
  const coordinator = task ? sel.roleOn(task, s.meId) === 'coordinator' : false;
  const k = task ? kindOf(task.type) : null;
  const route = task ? sel.route(s, task) : null;
  const { map } = s;
  const heatOn = map.heat;
  const teamOn = map.team;
  const focus = map.focus;
  // `heat` is the crowd now: what the cards advise. `shown` is the moment picked for the map.
  const heat = s.heat;
  const { forecast, motion, heat: shown } = useHeatAt(heat, heatOn);
  const [panel, setPanel] = useState<false | 'layers' | 'program'>(false);
  const layersOpen = !!panel;
  const setLayersOpen = (on: boolean) => setPanel(on ? 'layers' : false);
  const program = useProgram();
  const [stagesOn, setStagesOn] = useState(false);
  const moved = heatOn && forecast.moved;
  const shownTs = moved ? timeControl(forecast).ts : null;
  const at = shownTs ? momentMs(shownTs) : serverNow();
  const [stage, setStage] = useState<string | null>(null); // the programme of one stage
  const [concert, setConcert] = useState<Concert | null>(null); // picked in the programme
  const [place, setPlace] = useState<{ at: Point; pad: Partial<Pad>; key: number; n: number } | null>(null); // its stage, until the map is framed again
  const [dragging, setDragging] = useState(false);

  const { root, topRef, cardRef, pad, clear } = useOverlays(layersOpen);

  // People: the crew on my task always (part of the task), everyone else on shift with the team layer.
  const workers = (task?.assignees || []).filter((a) => a.role === 'worker' && a.staff_id !== s.meId);
  const crewIds = new Set((task?.assignees || []).map((a) => a.staff_id).filter((id) => id !== s.meId));
  const workerIds = new Set(workers.map((a) => a.staff_id));
  const capturedRoute = (id: string) => {
    const r = task && s.routes[task.id]?.[id];
    return r && r.points.length > 1 ? r : null;
  };
  const mateId = map.mate;
  const people = useMemo(() => {
    const list = s.ops.people
      .filter((p) => p.id !== s.meId && p.on_shift !== false && p.status !== 'offline' && (teamOn || crewIds.has(p.id) || p.id === mateId))
      .flatMap((p): Pin[] => {
        if (!p.last_gps) return [];
        const st = STATUS[p.status]?.label?.toLowerCase() ?? '';
        return [{
          id: p.id,
          x: p.last_gps.x,
          y: p.last_gps.y,
          name: p.name,
          dept: p.department,
          status: p.status,
          crew: crewIds.has(p.id),
          ring: k,
          label: `${p.name}, ${deptMeta(p.department).name}, ${st}${crewIds.has(p.id) ? (coordinator && workerIds.has(p.id) ? ', pe incidentul tău' : ', pe sarcina ta') : ''}`,
        }];
      });
    // Crew above the rest, the open one on top.
    return list.sort((a, b) => (a.crew ? 1 : 0) - (b.crew ? 1 : 0) || (a.id === mateId ? 1 : 0) - (b.id === mateId ? 1 : 0));
  }, [s.ops.people, s.meId, teamOn, task, coordinator, mateId]); // eslint-disable-line react-hooks/exhaustive-deps

  // The coordinator's crew, nearest first, for the row in the card: who is coming and in how many minutes.
  const crew: CrewMember[] = coordinator
    ? workers
        .map((a) => {
          const p = sel.person(s, a.staff_id);
          const m = capturedRoute(a.staff_id)?.distance_m ?? a.distance_m ?? null;
          return { id: a.staff_id, name: p?.name ?? a.name ?? 'Coleg', dept: p?.department ?? a.department, status: p ? (p.on_shift === false ? 'offline' : p.status) : null, m, eta: walkMin(m) };
        })
        .sort((x, y) => (x.m ?? 1e9) - (y.m ?? 1e9))
    : [];

  // A coordinator sees how the workers converge: their captured walking routes, dotted in the task's colour.
  const crewRoutes = coordinator ? workers.flatMap((a) => { const r = capturedRoute(a.staff_id); return r ? [{ id: a.staff_id, points: r.points, kind: k }] : []; }) : [];

  // Hotspots worth a figure on the map, as in the app: the ones to watch (heat.json "watch", 3,5 pers/m²) and up.
  // The heat layer shows the rest by colour; more figures would only crowd the pins.
  const hotspots = shown.hotspots.filter((h) => h.max >= shown.watch);

  // My other open tasks (coordinators often hold two): small pins; tap one to look at it here.
  const otherTasks = myTasks.filter((t) => t.id !== task?.id && t.x != null);
  const marks = otherTasks.map((t) => ({
    key: `t-${t.id}`,
    x: t.x!,
    y: t.y!,
    node: <button
      type="button"
      className={cx('mp-other', `k-${kindOf(t.type)}`)}
      aria-label={`Arată pe hartă: ${kindMeta(t.type).label}, ${t.zone_name}`}
      onClick={() => actions.focusOnMap(t.id)}
    ><Icon name={kindMeta(t.type).icon} size={14} stroke={2.3} /></button>,
  }));

  // The crowd around me, for the card when I have no task: my zone, and the nearest spot to keep away from.
  const myZone = zoneOf(me);
  const crowd = zoneCrowd(myZone);
  const spot = useMemo(() => {
    const watch = heat.watch;
    const list = heat.hotspots.filter((h) => h.max >= watch).map((h) => ({ ...h, m: metres(myPos, h), zone: zoneAt(h)?.name ?? null }));
    list.sort((a, b) => (a.m ?? 1e9) - (b.m ?? 1e9) || b.max - a.max);
    return list[0] ?? null;
  }, [heat, myPos?.x, myPos?.y]); // eslint-disable-line react-hooks/exhaustive-deps

  // What the map frames: the walk to my task (default), me (locate), the festival (overview), a hotspot.
  const showStages = stagesOn || panel === 'program';
  const stageView = { program, at, lit: panel === 'program' ? concert?.event.venue_poi_id ?? stage : null };
  const placed = place?.key === map.frameKey ? place : null;
  const frame = useMemo((): Frame | undefined => {
    if (placed) return { pts: [placed.at], minBox: [760, 420], maxFit: 0.7, pad: placed.pad };
    if (focus === 'me' && myPos) return { box: { x0: myPos.x - 260, x1: myPos.x + 260, y0: myPos.y - 220, y1: myPos.y + 220 }, minBox: [520, 440], maxFit: 0.8 };
    if (focus === 'all') return { box: MAP.GROUNDS, minBox: [1100, 800], maxFit: 0.75 };
    if (focus === 'spot' && spot) return { pts: [myPos, spot].filter(Boolean), minBox: [900, 700], maxFit: 0.75 };
    if (task && coordinator && task.x != null && task.y != null) {
      const pts: Point[] = [{ x: task.x, y: task.y }];
      for (const a of workers) {
        const p = sel.person(s, a.staff_id)?.last_gps;
        if (p?.x != null) pts.push(p);
        const r = capturedRoute(a.staff_id);
        if (r) r.points.forEach(([x, y]) => pts.push({ x, y }));
      }
      return { pts, minBox: [900, 700], maxFit: 0.75, pad: { side: 40 } };
    }
    return undefined; // MapView: my route, else me + task, else me
  }, [placed, focus, myPos?.x, myPos?.y, spot?.x, task?.id, coordinator, s.ops.people]); // eslint-disable-line react-hooks/exhaustive-deps

  const reframe = (f: MapFocus) => actions.setMap({ focus: f, frameKey: getState().map.frameKey + 1 });
  // A new task or another identity starts from the default view: the way to the task, no colleague open.
  const seen = useRef(`${s.meId}|${task?.id ?? ''}`);
  useEffect(() => {
    const key = `${s.meId}|${task?.id ?? ''}`;
    if (seen.current === key) return;
    seen.current = key;
    const m = getState().map;
    if (m.focus !== 'auto' || m.mate) actions.setMap({ focus: 'auto', mate: null });
    setLayersOpen(false);
  }, [s.meId, task?.id]);
  // Closing a card or the menu gives the keyboard focus back to what opened it (after the re-render).
  const refocus = (...sels: string[]) => setTimeout(() => {
    const el = sels.map((q) => root.current?.querySelector<HTMLElement>(q)).find(Boolean);
    el?.focus({ preventScroll: true });
  }, 30);
  const openedFrom = useRef<MateFrom>('pin');
  const openMate = (id: string, from: MateFrom) => {
    openedFrom.current = from;
    setLayersOpen(false);
    actions.setMap({ mate: id });
  };
  const closeMate = () => {
    const inCard = cardRef.current?.contains(document.activeElement);
    const from = openedFrom.current;
    actions.setMap({ mate: null });
    if (inCard && mateId) refocus(typeof from === 'function' ? from(mateId) : from === 'chip' ? `.mp-crew-chip[data-mate="${mateId}"]` : `.mate-btn[data-id="${mateId}"]`, '.map');
  };
  const closeLayers = () => {
    const inMenu = cardRef.current?.contains(document.activeElement);
    setLayersOpen(false);
    if (inMenu) refocus('.mp-layers-wrap button');
  };
  // The panel takes the card's place: an open colleague goes.
  const openLayers = () => {
    if (panel === 'layers') return closeLayers();
    if (mateId) actions.setMap({ mate: null });
    setLayersOpen(true);
  };
  const openProgram = (id: string | null = null) => { setStage(id); setConcert(null); setPanel('program'); };
  const pickConcert = (c: Concert) => {
    setConcert(c);
    if (c.end > serverNow()) actions.setMap({ heat: true }); // the point is to see the crowd expected there
    if (c.stage?.x != null && c.stage.y != null) setPlace((p) => ({ at: { x: c.stage!.x!, y: c.stage!.y! }, pad: (clearAt ?? clear)(), key: map.frameKey, n: (p?.n ?? 0) + 1 }));
  };
  const onTap = () => {
    if (layersOpen) closeLayers();
    else if (mateId) closeMate();
  };
  useEffect(() => {
    if (layersOpen || !mateId) return; // the panel listens for itself
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape' && (!keys || keys(e))) closeMate(); };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }); // eslint-disable-line react-hooks/exhaustive-deps

  const mate = mateId ? sel.person(s, mateId) : null;
  // Opened from a crew chip, the colleague may be off screen or under the card: bring the pin into view.
  const reveal = mate?.last_gps?.x != null ? { x: mate.last_gps.x, y: mate.last_gps.y, key: mate.id } : null;
  // Without a captured walking route the line is a straight estimate: drawn dashed, so it does not pass for a path.
  const estimate = !!route?.points && !(task && s.routes?.[task.id]?.[s.meId]?.points?.length);
  const target = task && k && task.x != null && task.y != null ? { x: task.x, y: task.y, kind: k, urgent: task.priority === 'urgent', label: `Deschide sarcina: ${kindMeta(task.type).label}, ${task.zone_name}` } : null;
  const frameLabel = target ? (coordinator ? 'Arată incidentul și echipa' : 'Arată traseul până la sarcină') : 'Arată tot festivalul';
  const teamCount = s.ops.people.filter((p) => p.id !== s.meId && p.on_shift !== false && p.status !== 'offline' && p.last_gps?.x != null).length;
  const label = task ? `Harta festivalului: tu, ${coordinator ? 'incidentul pe care îl supervizezi' : 'traseul până la sarcină'}${heatOn ? ', aglomerația' : ''}${teamOn ? ', colegii' : ''}` : `Harta festivalului: tu${heatOn ? ', aglomerația' : ''}${teamOn ? ', colegii' : ''}`;
  // On the map: the stages (with the layer, or while the programme is open) under my other tasks.
  const allMarks = showStages ? [...stageMarks(stageView, openProgram), ...marks] : marks;
  const under = showStages ? <StageAreas {...stageView} clear={heatOn} /> : null;

  return {
    s, scheme, me, myPos, task, coordinator, route, map, heatOn, teamOn, heat, shown, forecast, motion, crewIds, people, crew, crewRoutes, hotspots,
    marks: allMarks, under, myZone, crowd, spot, frame, placed, reframe, mate, mateId, reveal, estimate, target, frameLabel, teamCount, label,
    panel, setPanel, layersOpen, program, stagesOn, setStagesOn, moved, at, stage, setStage, concert, setConcert, dragging, setDragging,
    root, topRef, cardRef, pad, openMate, closeMate, closeLayers, openLayers, openProgram, pickConcert, onTap,
  };
}
export type MapModel = ReturnType<typeof useMapModel>;

/** What the bottom card slot holds: the programme, the layers panel, the colleague I picked, my task, else the crowd
 *  around me. */
export function MapCard({ m }: { m: MapModel }) {
  const { s, me, myPos, task, coordinator, route, heatOn, forecast, motion, crew, myZone, crowd, spot, reframe, mate, teamOn, teamCount } = m;
  const { panel, setPanel, program, at, moved, stage, setStage, concert, setConcert, stagesOn, setStagesOn, setDragging, openMate, closeMate, closeLayers, openProgram, pickConcert } = m;
  return panel === 'program'
    ? <ProgramCard program={program} at={at} moved={moved} f={forecast} stage={stage} picked={concert?.event.id ?? null} onStage={(id) => { setStage(id); setConcert(null); }} onPick={pickConcert} onBack={() => setPanel('layers')} onClose={closeLayers} />
    : panel
    ? <LayersPanel line={<ProgramLine program={program} at={at} onOpen={() => openProgram()} />} f={forecast} motion={motion} heat={heatOn} onDrag={setDragging} onClose={closeLayers} chips={[
      { key: 'heat', icon: 'flame', kind: 'aglomeratie', label: 'Aglomerație', on: heatOn, set: (heat) => actions.setMap({ heat }) },
      { key: 'team', icon: 'users', kind: 'me', label: teamCount ? `Echipă ${teamCount}` : 'Echipă', on: teamOn, set: (team) => actions.setMap({ team }) },
      { key: 'stages', icon: 'music', kind: 'tehnic', label: 'Scene', on: stagesOn, set: setStagesOn },
    ]} />
    : mate
    ? <MateCard key={mate.id} s={s} p={mate} me={me} task={task} coordinator={coordinator} onClose={closeMate} />
    : task
      ? <TaskCard key={task.id} task={task} route={route} coordinator={coordinator} crew={crew} onMate={(id) => openMate(id, 'chip')} />
      : me
        ? <IdleCard
          me={me}
          zone={myZone}
          crowd={crowd}
          spot={spot}
          myPos={myPos}
          now={forecast.moved && heatOn}
          onMe={() => reframe('me')}
          onSpot={() => { forecast.setWhen({ plus: 0 }); actions.setMap({ heat: true }); reframe('spot'); }}
        />
        : <div className="mp-card mp-note">
          <span className="t-callout c-2 grow">Contul ales nu mai există pe server. Alege altul din profil.</span>
          <Button title="Profil" variant="secondary" size="sm" onClick={() => actions.openSheet('profile')} />
        </div>;
}

// ------------------------------------------------------------------ the screen (phone)
export function MapScreen() {
  const m = useMapModel();
  const { scheme, myPos, route, map, heatOn, shown, forecast, motion, people, crewRoutes, hotspots, marks, under, frame, placed, reframe, mateId, reveal, estimate, target, coordinator, frameLabel, task, label } = m;
  const { panel, layersOpen, dragging, root, topRef, cardRef, pad, openMate, openLayers, onTap } = m;

  // The overlays come before the map in the DOM, so the keyboard reaches them before the many pins.
  return <div className={cx('scr-map', dragging && 'sliding', panel === 'program' && 'listing')} ref={root}>
    <div className="mp-top" ref={topRef}>
      <div className="mp-toprow">
        <div className="mp-head glass"><h1 className="mp-title">Hartă</h1><div className="head-kicker"><Kicker /></div></div>
        <div className="mp-layers-wrap">
          <IconButton
            icon="layers"
            label="Straturi: aglomerație și echipă"
            variant="glass"
            size={48}
            iconSize={22}
            pressed={layersOpen}
            onClick={openLayers}
          />
        </div>
      </div>
      {heatOn ? <Legend heat={shown} /> : null}
      {heatOn ? <HeatPill f={forecast} open={panel === 'layers'} onOpen={openLayers} /> : null}
    </div>
    <div className="mp-bottom">
      <div className="mp-ctrls">
        <IconButton
          icon={target && !coordinator ? 'route' : 'mapfit'}
          label={frameLabel}
          variant="glass"
          size={48}
          iconSize={22}
          onClick={() => reframe(target ? 'auto' : 'all')}
        />
        {myPos ? <IconButton icon="locate" label="Centrează pe mine" variant="glass" size={48} iconSize={22} onClick={() => reframe('me')} /> : null}
      </div>
      <div className="mp-cardslot" ref={cardRef}>
        <MapCard m={m} />
      </div>
    </div>
    <MapView
      night={scheme === 'dark'}
      heat={heatOn ? shown.image : null}
      motion={heatOn ? motion : null}
      me={myPos}
      target={target}
      route={route?.points}
      routeDashed={estimate}
      routes={crewRoutes}
      people={people}
      hotspots={hotspots}
      marks={marks}
      under={under}
      selectedId={mateId}
      reveal={reveal}
      untitled
      declutter
      onPerson={(id) => (id === mateId ? actions.setMap({ mate: null }) : openMate(id, 'pin'))}
      onTarget={task ? () => actions.focus(task.id) : undefined}
      onTap={onTap}
      frame={frame}
      frameKey={map.frameKey * 1000 + (placed?.n ?? 0)}
      pad={pad}
      overscroll={{ top: Math.max(0, (placed?.pad.top ?? pad.top) - 14), bottom: Math.max(0, (placed?.pad.bottom ?? pad.bottom) - 14) }}
      maxFit={0.95}
      minBox={[340, 300]}
      label={label}
    />
  </div>;
}

/** A figure that counts to its new value, with the heat. */
function Count({ value, digits = 0 }: { value: number; digits?: number }) {
  const ref = useRef<HTMLSpanElement | null>(null);
  const at = useRef(value);
  useEffect(() => {
    const from = at.current, t0 = performance.now(), ms = window.matchMedia('(prefers-reduced-motion: reduce)').matches || document.hidden ? 0 : 400;
    let raf = 0;
    const put = (v: number) => { at.current = v; if (ref.current) ref.current.textContent = fmtNum(digits ? v : Math.round(v), digits); };
    const tick = (now: number) => { const t = Math.min(1, Math.max(0, (now - t0) / ms)); put(t < 1 ? from + (value - from) * t * (2 - t) : value); if (t < 1) raf = requestAnimationFrame(tick); };
    if (ms && from !== value) raf = requestAnimationFrame(tick); else put(value);
    return () => cancelAnimationFrame(raf);
  }, [value, digits]);
  return <span ref={ref} />;
}

// ------------------------------------------------------------------ crowd legend (heat layer on)
export function Legend({ heat }: { heat: Heat }) {
  const spots = heat.hotspots;
  const peakSpot = spots.reduce<Hotspot | null>((m, h) => (!m || h.max > m.max ? h : m), null);
  const peakZone = peakSpot ? zoneAt(peakSpot)?.name : null;
  // Each step: its word and the people per m² behind it (heat.json upTo), as the app's scale "0 1 2 3,5 5+".
  const fmt = (v: number) => fmtNum(v, Number.isInteger(v) ? 0 : 1);
  const steps = heat.scale.slice(0, 5).map((st, i, all) => {
    const lo = i ? all[i - 1].upTo : 0;
    const hi = st.upTo;
    return {
      key: i,
      cls: CLASSES[i],
      label: shortLabel(st.label ?? CLASSES[i]),
      range: lo == null ? '' : hi == null ? `${fmt(lo)}+` : `${fmt(lo)}–${fmt(hi)}`,
      said: lo == null ? '' : hi == null ? `peste ${fmt(lo)}` : i === 0 ? `sub ${fmt(hi)}` : `${fmt(lo)} până la ${fmt(hi)}`,
    };
  });
  const ranges = steps.map((st) => `${st.label}${st.said ? `: ${st.said}` : ''}`);
  return <div className="mp-legend glass" role="group" aria-label="Legenda aglomerației, oameni pe metru pătrat">
    <div className="mp-legend-top">
      {heat.people ? <span className="mp-legend-fig tnum">~<Count value={heat.people} /><span className="unit">oameni</span></span> : null}
      {peakSpot ? <span className="mp-legend-peak">
        {'vârf '}
        <b className="tnum"><Count value={peakSpot.max} digits={1} /></b>
        {' pers/m²'}
        {peakZone ? <><br />{'la '}{peakZone}</> : null}
      </span> : null}
    </div>
    <div className="mp-scale" aria-hidden="true">
      {steps.map((st) => <span key={st.key} className={`mp-step d-${st.cls}`}>
        <i />
        <span className="mp-step-l">{st.label}</span>
        {st.range ? <span className="mp-step-r tnum">{st.range}</span> : null}
      </span>)}
    </div>
    <span className="sr-only">{ranges.join('; ')}.</span>
  </div>;
}

// ------------------------------------------------------------------ bottom cards
export function TaskCard({ task, route, coordinator, crew, onMate }: { task: Task; route: Route | null; coordinator: boolean; crew: CrewMember[]; onMate: (id: string) => void }) {
  const meta = kindMeta(task.type);
  const urgent = task.priority === 'urgent';
  const [dv, du] = fmtDist(route?.m);
  const sub = coordinator
    ? `Supervizezi${route ? ` · la ${dv} ${du} de tine` : ''}`
    : route
      ? `${dv} ${du} · ${route.min} min pe jos`
      : task.x == null
        ? 'Fără locație exactă'
        : 'Calculez traseul…';
  return <div className={cx('mp-card mp-taskcard', `k-${kindOf(task.type)}`, urgent && 'urgent')}>
    <button
      type="button"
      className="mp-task"
      onClick={() => actions.focus(task.id)}
      aria-label={`${meta.label}, ${task.zone_name}${urgent ? ', urgent' : ''}. ${sub}. Deschide sarcina.`}
    >
      <KindBadge type={task.type} size={48} solid />
      <span className="grow">
        <span className="mp-task-k">{meta.label}{urgent ? <Chip label="Urgent" kind="crit" dot live className="mp-urgent" /> : null}</span>
        <span className="mp-task-t">{task.zone_name}</span>
        <span className="mp-task-s tnum">
          {coordinator ? <Icon name="eye" size={15} stroke={2.1} /> : <Icon name="walk" size={15} stroke={2.1} />}
          <span className="ellipsis">{sub}</span>
        </span>
      </span>
      <Icon name="right" size={18} stroke={2} className="chev" />
    </button>
    {coordinator && crew.length
      ? <div className="mp-crew" role="group" aria-label={`Pe incident: ${deN(crew.length, 'coleg', 'colegi')}, cel mai aproape primul`}>
        {crew.map((c) => <button
            key={c.id}
            type="button"
            className="mp-crew-chip"
            data-mate={c.id}
            onClick={() => onMate(c.id)}
            aria-label={`${c.name}${c.eta ? `, la ${c.eta} min de incident` : ''}. Arată detalii.`}
          >
            <Avatar name={c.name} dept={c.dept} size={32} status={c.status} />
            <span className="mp-crew-t">
              <span className="mp-crew-n">{firstName(c.name)}</span>
              <span className="mp-crew-e tnum">{c.eta ? `${c.eta} min` : '–'}</span>
            </span>
          </button>)}
      </div>
      : null}
  </div>;
}

// Each crowd class in the signal colours (tokens.css k-classes), for icon tiles.
const SIGNAL = { liber: 'ok', aerisit: 'ok', plin: 'warn', monitor: 'aglomeratie', risc: 'crit' };
export function IdleCard({ me, zone, crowd, spot, myPos, now, onMe, onSpot }: { /** The map shows another moment: say that the card does not. */ now: boolean; me: Person; zone: Zone | null; crowd: ZoneCrowd | null; spot: Spot | null; myPos: Point | null; onMe: () => void; onSpot: () => void }) {
  const zoneName = zone?.name ?? me.zone_name;
  const near = spot?.m != null && spot.m < 60;
  const [sv, su] = fmtDist(spot?.m);
  return <div className="mp-card mp-idle" role="group" aria-label="Aglomerația din jurul tău">
    <button
      type="button"
      className="mp-row"
      onClick={onMe}
      disabled={!myPos}
      aria-label={`Zona ta: ${zoneName}, ${!crowd ? 'fără date' : crowd.peak !== null ? crowdLabel(crowd.cls) : `fără vârfuri peste ${fmtNum(crowd.under, 1)} oameni pe metru pătrat`}. Centrează harta pe tine.`}
    >
      <span className="mp-row-ic k-me"><Icon name="locate" size={20} stroke={2} /></span>
      <span className="grow">
        <span className="mp-row-t">{now ? 'Zona ta acum: ' : 'Zona ta: '}{zoneName}</span>
        {crowd
          ? <span className="mp-row-s">
            <i className={`mp-dd d-${crowd.cls}`} />
            {crowd.peak !== null ? <>{crowdLabel(crowd.cls)}{' · vârf '}<span className="tnum">{fmtNum(crowd.peak, 1)}</span>{' pers/m²'}</> : <>{'fără vârfuri peste '}<span className="tnum">{fmtNum(crowd.under, 1)}</span>{' pers/m²'}</>}
          </span>
          : <span className="mp-row-s">Fără date de aglomerație</span>}
      </span>
    </button>
    {spot
      ? <button
        type="button"
        className="mp-row"
        onClick={onSpot}
        aria-label={`${near ? 'Ești lângă' : 'Evită'} ${spot.zone ?? 'zona aglomerată'}: ${crowdLabel(heatClass(spot.max))}, ${fmtNum(spot.max, 1)} oameni pe metru pătrat${spot.m != null ? `, la ${sv} ${su}` : ''}. Arată pe hartă.`}
      >
        <span className={`mp-row-ic k-${SIGNAL[heatClass(spot.max)]}`}><Icon name="flame" size={20} stroke={2} /></span>
        <span className="grow">
          <span className="mp-row-t">{near ? 'Ești lângă' : now ? 'Evită acum' : 'Evită'}{' '}{spot.zone ?? 'zona aglomerată'}</span>
          <span className="mp-row-s">
            <i className={`mp-dd d-${heatClass(spot.max)}`} />
            {shortLabel(crowdLabel(heatClass(spot.max)))}
            {' · '}
            <span className="tnum">{fmtNum(spot.max, 1)}</span>
            {' pers/m²'}
          </span>
        </span>
        {spot.m != null ? <span className="mp-row-end"><span className="mp-row-fig tnum">{sv}<span className="unit">{su}</span></span></span> : null}
      </button>
      : null}
  </div>;
}

// A colleague I tapped: who, how far, how busy, and one way to reach them.
const MATE_HINT = { liber: 'Disponibil', ocupat: 'La numărul maxim de sarcini', pauza: 'Nu primește sarcini', offline: 'În afara turei' };
export function MateCard({ s, p, me, task, coordinator, onClose }: { s: State; p: Person; me: Person | null; task: Task | null; coordinator: boolean; onClose: () => void }) {
  const el = useRef<HTMLDivElement | null>(null);
  useEffect(() => { el.current?.focus({ preventScroll: true, focusVisible: false }); }, [p.id]);
  const st = p.on_shift === false ? 'offline' : p.status ?? 'offline';
  const [dv, du] = fmtDist(metres(me?.last_gps, p.last_gps));
  // What they are on: the task they work (else the one they supervise), said from where I stand.
  const on = s.ops.tasks.filter((t) => t.status !== 'rezolvat' && t.assignees?.some((a) => a.staff_id === p.id));
  const doing = on.find((t) => t.id === task?.id) ?? on.find((t) => sel.roleOn(t, p.id) === 'worker') ?? on[0] ?? null;
  const role = ROLE_WORD[p.department] ?? deptMeta(p.department).name;
  const zone = p.zone_name ?? zoneAt(p.last_gps)?.name ?? null;
  let detail = MATE_HINT[st] ?? '';
  if (doing) {
    const sup = sel.roleOn(doing, p.id) === 'coordinator';
    // The task's zone only when it is not theirs (that one is on the line above).
    const what = `${kindMeta(doing.type).label}${doing.zone_name && doing.zone_name !== zone ? `, ${doing.zone_name}` : ''}`;
    detail = doing.id === task?.id ? (sup ? 'Supervizează sarcina ta' : coordinator ? 'Pe incidentul tău' : 'Cu tine pe sarcină') : sup ? `Supervizează: ${what}` : what;
  }
  const write = () => {
    actions.setMap({ mate: null });
    return actions.dm(p.id);
  };
  return <div ref={el} tabIndex={-1} className="mp-card mp-mate" role="dialog" aria-label={`${p.name}, ${role}`}>
    <div className="mp-mate-top">
      <Avatar name={p.name} dept={p.department} size={48} status={st} />
      <div className="grow">
        <div className="t-headline ellipsis">{p.name}</div>
        <div className="t-foot c-2 mp-mate-sub">{[role, zone].filter(Boolean).join(' · ')}</div>
      </div>
      <IconButton icon="close" label="Închide" size={36} iconSize={17} onClick={onClose} />
    </div>
    <div className="mp-mate-foot">
      <div className="mp-mate-fig"><div className="mp-mate-v"><Fig v={dv} u={du} /></div><div className="mp-mate-l">de tine</div></div>
      <div className="mp-mate-fig grow">
        <div className="mp-mate-st"><span className="mp-st-dot" style={{ background: STATUS_COLOR[st] }} />{STATUS[st]?.label ?? st}</div>
        <div className="mp-mate-l mp-mate-d">{detail}</div>
      </div>
      <Button title="Scrie-i" icon="chat" size="sm" className="mp-write" label={`Scrie-i lui ${firstName(p.name)}`} onClick={write} />
    </div>
  </div>;
}

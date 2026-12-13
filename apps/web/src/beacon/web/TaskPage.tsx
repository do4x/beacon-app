"use client";
// Web page 1, Sarcină (design/beacon-redesign/js/web/task.js): the phone's task screen laid out for a wide window.
// The same parts (exported by screens/TaskScreen.tsx) in two columns: what I do on the left (the task, why me, the
// conversation, shortcuts), where and with whom on the right (the live map, the team, the history). Without a task:
// my shift on the left, the numbers, the unread announcement and the map around me on the right.
import { useEffect, useMemo, useRef, useState, type MutableRefObject, type RefObject } from "react";
import { kindOf, kindMeta, deptMeta, STATUS, fmtDist, fmtNum, deN, noEmoji, clockTime, reasonSentence } from "../labels.ts";
import { API_URL } from "../../lib/api.ts";
import { useStore, sel, actions, useScheme } from "../store.ts";
import { cx, Icon, Button, IconButton, Avatar, Badge, KindBadge, Section, Insight, Empty, useTick } from "../ui.tsx";
import { MapView, heatClass, type CrowdClass, type Frame, type MapApi, type Pin } from "../MapView.tsx";
import { useHeatAt } from "../HeatTime.tsx";
import { zoneAt } from "../places.ts";
import { Hero, Links, OtherTasks, Team, History, idleInfo, IdleHero, IdleTiles, Announce, Shortcuts } from "../screens/TaskScreen.tsx";
import { Page, useViewport, useWeb } from "./kit.tsx";
import type { Message, Person, Point, Route, State, Task } from "../types.ts";

// Open a colleague's card on the Hartă page (MapScreen reads map.mate), as the prototype's A.showOnMap.
const showOnMap = (id: string) => { actions.setMap({ mate: id, focus: 'auto' }); actions.setTab('map'); };

// The server's log lines, shortened for a narrow card: no ids, no codes, no capitals. Local events pass through.
const tidy = (raw: string) => {
  const t = noEmoji(raw);
  let m: RegExpMatchArray | null;
  if ((m = t.match(/^Sarcină creată \([^)]*\) în (.+?): (.+)$/))) return `Sarcină creată în ${m[1]}: ${m[2]}`;
  if ((m = t.match(/^Notificate canalele: (.+)$/))) return deN(m[1].split(',').length, 'canal anunțat', 'canale anunțate');
  if ((m = t.match(/^(.+?) \([a-z_]+\) asignat automat: (.+)$/))) {
    const d = m[2].match(/(\d+) m pe jos/);
    return `${m[1]}, asignat automat${d ? ` · ${fmtDist(+d[1]).join(' ')} pe jos` : ''}`;
  }
  if ((m = t.match(/^Coordonator (.+?) adăugat și notificat: (.+)$/))) return `Coordonator adăugat: ${m[1]} (${/^escalad/.test(m[2]) ? 'escaladare' : /urgent/.test(m[2]) ? 'urgență în zonă' : m[2]})`;
  if (/^ESCALADAT: /.test(t)) return `Escaladat: ${t.slice(11)}`;
  return t;
};

const gpsOf = (p: Person | null | undefined): Point | null => (p?.last_gps?.x != null ? p.last_gps : null);

// A map inside a scrolling page: the wheel keeps scrolling the page; pinch (or Ctrl + wheel), double click, the
// buttons and the keyboard zoom.
function useQuietWheel(wrap: RefObject<HTMLDivElement | null>, shown = true) {
  useEffect(() => {
    const el = wrap.current;
    if (!el) return undefined;
    const on = (e: WheelEvent) => { if (!e.ctrlKey && !e.metaKey) e.stopPropagation(); };
    el.addEventListener('wheel', on, { capture: true, passive: true });
    return () => el.removeEventListener('wheel', on, { capture: true });
  }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps
}

// A colleague's pin reached with the keyboard may sit outside the card: the map moves just enough to show it
// (MapView's reveal). A click does not move anything.
function usePinReveal(wrap: RefObject<HTMLDivElement | null>, people: Pin[], shown = true) {
  const [reveal, setReveal] = useState<(Point & { key: string }) | null>(null);
  const list = useRef(people);
  list.current = people;
  useEffect(() => {
    const el = wrap.current;
    if (!el) return undefined;
    const on = (e: FocusEvent) => {
      const b = (e.target as Element | null)?.closest?.('.mate-btn') as HTMLElement | null;
      if (!b || !b.matches(':focus-visible')) return;
      const p = list.current.find((x) => x.id === b.dataset.id);
      if (p) setReveal({ x: p.x, y: p.y, key: `${p.id}|${Date.now()}` });
    };
    el.addEventListener('focusin', on);
    return () => el.removeEventListener('focusin', on);
  }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps
  return reveal;
}

// The glass buttons on a map card. `api` is MapView's handle (zoomBy); `edge` says the map is at its farthest (-1)
// or closest (1) zoom. The spans carry the tooltips for pointer users (the buttons have their aria-label).
function MapControls({ api, edge, onFrame, frameIcon, frameLabel }: { api: MutableRefObject<MapApi | null>; edge: -1 | 0 | 1; onFrame: () => void; frameIcon: string; frameLabel: string }) {
  return <div className="wt-map-ctrls">
    <span title="Mărește (sau Ctrl + rotiță)"><IconButton icon="plus" label="Mărește harta" variant="glass" size={40} iconSize={19} disabled={edge === 1} onClick={() => api.current?.zoomBy(1.4)} /></span>
    <span title="Micșorează (sau Ctrl + rotiță)"><IconButton icon="minus" label="Micșorează harta" variant="glass" size={40} iconSize={19} disabled={edge === -1} onClick={() => api.current?.zoomBy(1 / 1.4)} /></span>
    <span title={frameLabel}><IconButton icon={frameIcon} label={frameLabel} variant="glass" size={40} iconSize={19} onClick={onFrame} /></span>
  </div>;
}
// Room the map keeps clear when it frames something: the controls on the right, the legend at the bottom.
const MAP_PAD = { top: 44, bottom: 68, left: 52, right: 80 };

// ------------------------------------------------------------------ the map beside the task
function TaskMap({ s, me, task, coordinator, route }: { s: State; me: Person; task: Task; coordinator: boolean; route: Route | null }) {
  const scheme = useScheme();
  const wrap = useRef<HTMLDivElement>(null);
  const api = useRef<MapApi | null>(null);
  const [edge, setEdge] = useState<-1 | 0 | 1>(0);
  const [frameKey, setFrameKey] = useState(0);
  const k = kindOf(task.type);
  const located = task.x != null && task.y != null;
  useQuietWheel(wrap, located);
  const myPos = gpsOf(me);
  const captured = (id: string) => {
    const r = s.routes?.[task.id]?.[id];
    return r && r.points.length > 1 ? r : null;
  };
  const estimate = !!route?.points && !captured(s.meId);
  const workers = task.assignees.filter((a) => a.role === 'worker' && a.staff_id !== s.meId);
  const others = task.assignees.filter((a) => a.staff_id !== s.meId);

  const people = useMemo(
    () =>
      others.flatMap((a): Pin[] => {
        const p = sel.person(s, a.staff_id);
        const g = gpsOf(p);
        if (!p || !g || p.on_shift === false) return [];
        return [{
          id: p.id,
          x: g.x,
          y: g.y,
          name: p.name,
          dept: p.department,
          status: p.status,
          crew: true,
          ring: k,
          label: `${p.name}, ${a.role === 'coordinator' ? 'coordonator' : deptMeta(p.department).name}, ${coordinator ? 'pe incidentul tău' : 'pe sarcina ta'}. Arată pe hartă.`,
        }];
      }),
    [s.ops.people, task, s.meId], // eslint-disable-line react-hooks/exhaustive-deps
  );
  const reveal = usePinReveal(wrap, people, located);
  // A coordinator sees how the workers converge: their walking routes, dotted in the task's colour.
  const crewRoutes = coordinator ? workers.flatMap((a) => { const r = captured(a.staff_id); return r ? [{ id: a.staff_id, points: r.points, kind: k }] : []; }) : [];

  // The frame: my way there and the colleagues on the incident who are close by (one far away must not shrink the
  // walk to a dot); a coordinator sees the incident with everyone walking to it.
  const frame = useMemo((): Frame | undefined => {
    if (task.x == null || task.y == null) return undefined;
    const pts: Point[] = [{ x: task.x, y: task.y }];
    if (coordinator) {
      for (const a of workers) {
        const g = gpsOf(sel.person(s, a.staff_id));
        if (g) pts.push(g);
        captured(a.staff_id)?.points.forEach(([x, y]) => pts.push({ x, y }));
      }
      if (myPos) pts.push(myPos);
      return { pts, minBox: [900, 640], maxFit: 0.8 };
    }
    if (route?.points) route.points.forEach(([x, y]) => pts.push({ x, y }));
    else if (myPos) pts.push(myPos);
    for (const p of people) if (Math.hypot(p.x - task.x, p.y - task.y) < 700) pts.push(p);
    return { pts, minBox: [620, 420], maxFit: 0.95 };
  }, [task.id, task.x, task.y, coordinator, route?.points, people, myPos?.x, myPos?.y]); // eslint-disable-line react-hooks/exhaustive-deps

  if (task.x == null || task.y == null)
    return <div className="card wt-noloc">
      <KindBadge kind="neutral" icon="pin" size={56} />
      <h2 className="t-headline">Fără locație exactă</h2>
      <p className="t-callout c-2">Întreabă coordonatorul în chatul incidentului.</p>
      {task.channel_id ? <Button title="Deschide conversația" icon="chat" variant="secondary" size="sm" onClick={() => actions.goToChannel(task.channel_id!)} /> : null}
    </div>;

  const [dv, du] = fmtDist(route?.m);
  const title = coordinator ? 'Incidentul și echipa' : 'Traseul pe jos';
  const sub = coordinator
    ? [route ? `La ${dv} ${du} de tine` : null, workers.length ? `${deN(workers.length, 'coleg', 'colegi')} pe incident` : 'Nimeni asignat încă'].filter(Boolean).join(' · ')
    : route
      ? `${dv} ${du} · ${route.min} min · ${estimate ? 'traseu estimat, în linie dreaptă' : 'pe alei, ocolind zonele aglomerate'}`
      : 'Poziția ta nu e cunoscută încă';
  return <div className={cx('card flush wt-mapcard', `k-${k}`)}>
    <div className="wt-map" ref={wrap}>
      <MapControls api={api} edge={edge} frameIcon="route" frameLabel={coordinator ? 'Arată incidentul și echipa' : 'Arată traseul până la sarcină'} onFrame={() => setFrameKey((n) => n + 1)} />
      <div className="wt-map-legend" aria-hidden="true">
        {myPos ? <span><i className="wt-lg me" />Tu</span> : null}
        <span><i className="wt-lg inc" />Incident</span>
        {people.length ? <span><i className="wt-lg crew" />Echipa</span> : null}
      </div>
      <MapView
        night={scheme === 'dark'}
        me={myPos}
        target={{ x: task.x, y: task.y, kind: k, urgent: task.priority === 'urgent' }}
        route={route?.points}
        routeDashed={estimate}
        routes={crewRoutes}
        people={people}
        onPerson={showOnMap}
        frame={frame}
        frameKey={frameKey}
        pad={MAP_PAD}
        reveal={reveal}
        api={api}
        onZoomEdge={setEdge}
        untitled
        label={coordinator ? `Harta: incidentul din ${task.zone_name} și echipa` : `Harta: traseul tău spre ${task.zone_name}`}
      />
    </div>
    <div className="wt-mapfoot">
      <span className="row-ic k-me"><Icon name={coordinator ? 'eye' : 'navigate'} size={19} stroke={2} /></span>
      <div className="grow">
        <div className="t-headline">{title}</div>
        <div className="t-foot c-2 tnum wt-mapsub">{sub}</div>
      </div>
      <Button title="Deschide harta" icon="openout" variant="secondary" size="sm" onClick={() => actions.setTab('map')} />
    </div>
  </div>;
}

// ------------------------------------------------------------------ the incident's conversation, last lines
// The store loads a conversation's messages only while it is open in Chat; this card reads them from the server
// itself (a plain read, nothing is marked as read), again whenever the channel's last message changes.
function useChannelMessages(s: State, id: string | null | undefined): Message[] {
  const loaded = id ? s.messages[id] : undefined;
  const lastId = id ? sel.lastMessage(s, id)?.id ?? '' : '';
  const [fetched, setFetched] = useState<{ id: string; list: Message[] } | null>(null);
  useEffect(() => {
    if (!id || loaded) return undefined;
    let alive = true;
    fetch(`${API_URL}/api/staff/channels/${encodeURIComponent(id)}/messages?limit=100`)
      .then((r) => (r.ok ? r.json() : null))
      .then((b: { messages?: Message[] } | null) => { if (alive && b?.messages) setFetched({ id, list: b.messages }); })
      .catch(() => {});
    return () => { alive = false; };
  }, [id, lastId, !!loaded]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!id) return [];
  return loaded ?? (fetched?.id === id ? fetched.list : []);
}

function ChatCard({ s, task }: { s: State; task: Task }) {
  const id = task.channel_id;
  const all = useChannelMessages(s, id);
  if (!id || !s.channels[id]) return null;
  const last = all.slice(-3);
  const unread = sel.unreadIn(s, id);
  const open = () => actions.goToChannel(id);
  return <Section title={<span className="wt-sec-t">Chatul incidentului<Badge n={unread} /></span>}>
    <div className={cx('card flush wt-chat', `k-${kindOf(task.type)}`)}>
      {last.length
        ? <ul className="wt-msgs" aria-label="Ultimele mesaje">
          {last.map((m) => {
            if (m.kind === 'system')
              return <li key={m.id} className="wt-msg sys">
                <span className="wt-msg-ic"><Icon name="info" size={17} stroke={2} /></span>
                <span className="grow wt-msg-x">{tidy(m.text)}</span>
                <span className="wt-msg-at tnum">{clockTime(m.created_at)}</span>
              </li>;
            const mine = m.author_id === s.meId;
            const p = sel.person(s, m.author_id);
            const fresh = !mine && !m.read_by?.[s.meId];
            const role = task.assignees.find((a) => a.staff_id === m.author_id)?.role;
            return <li key={m.id} className={cx('wt-msg', fresh && 'fresh')}>
              <Avatar name={p?.name ?? '?'} dept={p?.department} size={36} />
              <div className="grow">
                <div className="wt-msg-h">
                  <span className="wt-msg-n ellipsis">{mine ? 'Tu' : p?.name ?? 'Coleg'}</span>
                  {!mine && role === 'coordinator' ? <span className="wt-msg-r">Coordonator</span> : null}
                  <span className="grow" />
                  {fresh ? <span className="wt-msg-new"><span className="sr-only">necitit</span></span> : null}
                  <span className="wt-msg-at tnum">{clockTime(m.created_at)}</span>
                </div>
                <p className="wt-msg-x selectable">{m.text}</p>
              </div>
            </li>;
          })}
        </ul>
        : <p className="wt-chat-empty t-callout c-2">Niciun mesaj încă. Scrie primul echipei.</p>}
      <div className="wt-chat-foot">
        <span className="t-foot c-2 grow wt-chat-count">{all.length ? <>{deN(all.length, 'mesaj', 'mesaje')}{unread ? <span className="wt-chat-unread">{' · '}{unread === 1 ? 'unul necitit' : `${unread} necitite`}</span> : null}</> : 'Echipa și coordonatorul'}</span>
        <Button title="Deschide conversația" icon="chat" variant="secondary" size="sm" onClick={open} />
      </div>
    </div>
  </Section>;
}

// ------------------------------------------------------------------ with a task
// The two columns rarely have the same height (a coordinator's left one is longer, a task without a location has a
// short right one). Each column tells the CSS how tall it is, and the shorter one stays in view while the longer
// one scrolls on (position: sticky), so the page never ends with half of it empty.
function useColumnHeight(ref: RefObject<HTMLDivElement | null>) {
  useEffect(() => {
    const el = ref.current;
    if (!el || !window.ResizeObserver) return undefined;
    const set = () => el.style.setProperty('--wt-col-h', `${el.offsetHeight}px`);
    const ro = new ResizeObserver(set);
    ro.observe(el);
    set();
    return () => ro.disconnect();
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
}

function TaskBoard({ s, me, task }: { s: State; me: Person; task: Task }) {
  const colA = useRef<HTMLDivElement>(null);
  const colB = useRef<HTMLDivElement>(null);
  useColumnHeight(colA);
  useColumnHeight(colB);
  const role = sel.roleOn(task, s.meId);
  const coordinator = role === 'coordinator';
  const step = sel.step(s, task);
  const route = sel.route(s, task);
  const mine = task.assignees.find((a) => a.staff_id === s.meId);
  const myTasks = sel.myTasks(s);
  const why = mine?.reason ? reasonSentence(mine.reason, mine.role) : null;
  const hasHistory = (task.events ?? []).length > 0;
  return <div className="wt-grid wt-task">
    <div className="wt-col wt-col-a" ref={colA}>
      <div className="wt-s wt-s-hero"><Hero s={s} task={task} step={step} route={route} coordinator={coordinator} mine={mine} /></div>
      {why ? <div className="wt-s wt-s-why"><Insight title={coordinator ? 'Supervizezi acest incident' : 'De ce tu'} body={why} /></div> : null}
      <div className="wt-s wt-s-chat"><ChatCard s={s} task={task} /></div>
      <div className="wt-s wt-s-links"><Links s={s} task={task} coordinator={coordinator} chat={false} /></div>
      {myTasks.length > 1 ? <div className="wt-s wt-s-other"><OtherTasks s={s} task={task} myTasks={myTasks} /></div> : null}
    </div>
    <div className="wt-col wt-col-b" ref={colB}>
      <div className="wt-s wt-s-map"><TaskMap s={s} me={me} task={task} coordinator={coordinator} route={route} /></div>
      <div className={cx('wt-s wt-s-duo', !hasHistory && 'one')}>
        <Team s={s} task={task} />
        <History task={task} fmt={tidy} limit={6} />
      </div>
    </div>
  </div>;
}

// ------------------------------------------------------------------ without a task
// Crowd in my zone, as on the Hartă tab's card: its worst hotspot in the live crowd now (s.heat, never a forecast).
const CLASSES: CrowdClass[] = ['liber', 'aerisit', 'plin', 'monitor', 'risc'];
const CROWD: Record<CrowdClass, string> = { liber: 'liber', aerisit: 'aerisit', plin: 'plin', monitor: 'de monitorizat', risc: 'risc de aglomerare' };
const crowdLabel = (s: State, cls: CrowdClass) => (s.heat.scale[CLASSES.indexOf(cls)]?.label ?? CROWD[cls]).toLowerCase();
const myZone = (s: State, me: Person) => {
  const id = me.zone_assignment?.current_zone_id;
  return (id && s.zones.find((z) => z.id === id)) || s.zones.find((z) => z.name === me.zone_name) || zoneAt(me.last_gps) || null;
};
function zoneCrowd(s: State, me: Person): { cls: CrowdClass; peak: number } | { cls: CrowdClass; peak: null; under: number } | null {
  const zone = myZone(s, me);
  if (!zone) return null;
  const peak = s.heat.hotspots.filter((h) => zoneAt(h)?.id === zone.id).reduce((m, h) => Math.max(m, h.max), 0);
  return peak ? { peak, cls: heatClass(peak) } : { peak: null, cls: 'aerisit', under: s.heat.limit };
}

function IdleMap({ s, me, active }: { s: State; me: Person; active: boolean }) {
  const scheme = useScheme();
  const wrap = useRef<HTMLDivElement>(null);
  const api = useRef<MapApi | null>(null);
  const [edge, setEdge] = useState<-1 | 0 | 1>(0);
  const [frameKey, setFrameKey] = useState(0);
  useQuietWheel(wrap);
  const myPos = gpsOf(me);
  const heatOn = s.map.heat !== false;
  const teamOn = s.map.team !== false;
  // The live crowd, drawn as on the Hartă tab; this card never moves it in time.
  const { motion } = useHeatAt(s.heat, heatOn && active);
  const hotspots = heatOn ? s.heat.hotspots.filter((h) => h.max >= s.heat.watch) : [];
  const zone = myZone(s, me);
  // The frame: my zone with me in it (someone posted at the edge of the grounds still sees the festival, not the
  // lawn behind them); without the zone's outline, the surroundings of where I stand.
  const frame = useMemo((): Frame | undefined => {
    const poly = zone?.polygon;
    if (poly && poly.length > 2) return { pts: [...poly.map(([x, y]) => ({ x, y })), ...(myPos ? [myPos] : [])], minBox: [860, 500], maxFit: 0.85 };
    return myPos ? { box: { x0: myPos.x - 430, x1: myPos.x + 430, y0: myPos.y - 250, y1: myPos.y + 250 }, minBox: [860, 500], maxFit: 0.85 } : undefined;
  }, [zone?.id, myPos?.x, myPos?.y]); // eslint-disable-line react-hooks/exhaustive-deps
  // This card is about my zone: the colleagues in it and around it (the whole team is on the Hartă page). It also
  // keeps the keyboard's way through the card short.
  const near = useMemo(() => {
    const pts = frame?.pts?.filter((p): p is Point => !!p);
    const b = pts?.length ? { x0: Math.min(...pts.map((p) => p.x)), x1: Math.max(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), y1: Math.max(...pts.map((p) => p.y)) } : frame?.box;
    if (!b) return null;
    const mx = Math.max(360, (b.x1 - b.x0) * 0.5);
    const my = Math.max(280, (b.y1 - b.y0) * 0.5);
    return { x0: b.x0 - mx, x1: b.x1 + mx, y0: b.y0 - my, y1: b.y1 + my };
  }, [frame]);
  const people = useMemo(
    (): Pin[] =>
      teamOn
        ? s.ops.people.flatMap((p): Pin[] => {
          const g = gpsOf(p);
          if (p.id === s.meId || p.on_shift === false || p.status === 'offline' || !g) return [];
          if (near && (g.x < near.x0 || g.x > near.x1 || g.y < near.y0 || g.y > near.y1)) return [];
          return [{ id: p.id, x: g.x, y: g.y, name: p.name, dept: p.department, status: p.status, label: `${p.name}, ${deptMeta(p.department).name}, ${STATUS[p.status]?.label?.toLowerCase() ?? ''}. Arată pe hartă.` }];
        })
        : [],
    [s.ops.people, s.meId, teamOn, near],
  );
  const reveal = usePinReveal(wrap, people);
  const crowd = zoneCrowd(s, me);
  const zoneName = zone?.name ?? me.zone_name ?? 'festivalul';
  return <div className="card flush wt-mapcard wt-idlemap">
    <div className="wt-map" ref={wrap}>
      <MapControls api={api} edge={edge} frameIcon="locate" frameLabel="Centrează pe mine" onFrame={() => setFrameKey((n) => n + 1)} />
      <MapView
        night={scheme === 'dark'}
        motion={heatOn ? motion : null}
        hotspots={hotspots}
        me={myPos}
        people={people}
        onPerson={showOnMap}
        frame={frame}
        frameKey={frameKey}
        pad={{ top: 28, bottom: 28, left: 36, right: 72 }}
        reveal={reveal}
        api={api}
        onZoomEdge={setEdge}
        untitled
        declutter
        label={`Harta din jurul tău: ${zoneName}${heatOn ? ', aglomerația' : ''}${teamOn ? ', colegii' : ''}`}
      />
    </div>
    <div className="wt-mapfoot">
      <span className="row-ic k-me"><Icon name="locate" size={19} stroke={2} /></span>
      <div className="grow">
        <div className="t-headline ellipsis">Zona ta: {zoneName}</div>
        <div className="t-foot c-2 wt-mapsub">
          {crowd
            ? <><i className={`wt-dd d-${crowd.cls}`} />{crowd.peak !== null ? <>{crowdLabel(s, crowd.cls)}{' · vârf '}<span className="tnum">{fmtNum(crowd.peak, 1)}</span>{' pers/m²'}</> : <>{'fără vârfuri peste '}<span className="tnum">{fmtNum(crowd.under, 1)}</span>{' pers/m²'}</>}</>
            : myPos ? 'Poziția ta și colegii din jur' : 'Poziția ta nu e cunoscută încă'}
        </div>
      </div>
      <Button title="Deschide harta" icon="openout" variant="secondary" size="sm" onClick={() => actions.setTab('map')} />
    </div>
  </div>;
}

function IdleBoard({ s, me, active }: { s: State; me: Person; active: boolean }) {
  const web = useWeb();
  const info = idleInfo(s, me, web);
  // The ring grows a little with the window, so a tall screen does not leave the card half empty.
  const { h } = useViewport();
  const ring = Math.round(Math.min(264, Math.max(196, 212 + (h - 900) * 0.26)));
  return <div className="wt-grid wt-idle">
    <div className="wt-col wt-col-a">
      <div className="wt-s wt-s-hero"><IdleHero me={me} info={info} ring={ring} /></div>
      <div className="wt-s wt-s-short"><Shortcuts /></div>
    </div>
    <div className="wt-col wt-col-b">
      <div className="wt-s wt-s-tiles"><IdleTiles me={me} info={info} /></div>
      {info.latest ? <div className="wt-s wt-s-news"><Announce s={s} info={info} /></div> : null}
      <div className="wt-s wt-s-map"><IdleMap s={s} me={me} active={active} /></div>
    </div>
  </div>;
}

// ------------------------------------------------------------------ the page
export function TaskPage({ active }: { active: boolean }) {
  const s = useStore((x) => x);
  useTick(20000);
  const me = sel.me(s);
  const task = sel.task(s);
  const glow = !me ? 'neutral' : task ? kindOf(task.type) : me.status === 'liber' && me.on_shift ? 'ok' : me.status === 'ocupat' ? 'warn' : 'neutral';
  const onShift = s.ops.people.filter((p) => p.on_shift).length;

  // Another task (a new one arrived, I picked another, I closed this one) starts from the top.
  const scroll = useRef<HTMLDivElement>(null);
  const view = `${s.meId}|${task?.id ?? ''}`;
  useEffect(() => { if (scroll.current) scroll.current.scrollTop = 0; }, [view]);

  // Someone who holds several incidents (a coordinator, mostly) switches between them from the header.
  const myTasks = sel.myTasks(s);
  const head = !me
    ? null
    : task && myTasks.length > 1
      ? <div className="wt-switch" role="group" aria-label="Sarcinile tale">
        {myTasks.map((t) => <button key={t.id} type="button" className={cx('pill', `k-${kindOf(t.type)}`)} aria-pressed={t.id === task.id} title={`${kindMeta(t.type).label} · ${t.zone_name}`} onClick={() => actions.focus(t.id)}>
          <i className="wt-switch-dot" aria-hidden="true" /><span className="ellipsis">{kindMeta(t.type).label}{' · '}{t.zone_name}</span>
        </button>)}
      </div>
      : <span className="wt-meta"><Icon name="users" size={17} stroke={2} /><span>{deN(onShift, 'om', 'oameni')}{' în tură'}</span></span>;

  return <Page title="Sarcină" glow={glow} actions={head} scrollRef={scroll} className="wt-page">
    <div className="wt">
      {!me
        ? <div className="card wt-nome">
          <Empty icon="person" title="Contul ales nu mai există pe server" detail="Alege altul din profil.">
            <Button title="Profil" icon="person" variant="secondary" size="sm" onClick={() => actions.openSheet('profile')} />
          </Empty>
        </div>
        : task
          ? <TaskBoard key={task.id} s={s} me={me} task={task} />
          : <IdleBoard s={s} me={me} active={active} />}
    </div>
  </Page>;
}

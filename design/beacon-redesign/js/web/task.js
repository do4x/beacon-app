// Web page 1, Sarcină: the phone's task screen laid out for a wide window. The same parts (B.TaskParts, exported
// by js/screens/task.js) in two columns: what I do on the left (the task, why me, the conversation, shortcuts),
// where and with whom on the right (the live map, the team, the history). Without a task: my shift on the left,
// the numbers, the unread announcement and the map around me on the right.
(function () {
  const B = window.B;
  const html = B.html;
  const { useState, useEffect, useRef, useMemo } = window.preactHooks;
  const { Icon, Button, IconButton, Avatar, Badge, KindBadge, Section, Insight } = B;
  const A = B.actions;
  const W = B.Web;
  const P = B.TaskParts;

  if (!window.BEACON_ICONS.minus) Object.assign(window.BEACON_ICONS, { minus: [{ d: 'M5.2 12h13.6' }] });

  // Open a colleague's card on the Hartă tab (the map page reads s.map.mate).
  A.showOnMap = A.showOnMap || ((id) => B.setState((s) => ({ tab: 'map', map: { ...s.map, mate: id, focus: 'auto' } })));

  // The server's log lines, shortened for a narrow card: no ids, no codes, no capitals. Local events pass through.
  const tidy = (raw) => {
    const t = B.noEmoji(raw);
    let m;
    if ((m = t.match(/^Sarcină creată \([^)]*\) în (.+?): (.+)$/))) return `Sarcină creată în ${m[1]}: ${m[2]}`;
    if ((m = t.match(/^Notificate canalele: (.+)$/))) return B.deN(m[1].split(',').length, 'canal anunțat', 'canale anunțate');
    if ((m = t.match(/^(.+?) \([a-z_]+\) asignat automat: (.+)$/))) {
      const d = m[2].match(/(\d+) m pe jos/);
      return `${m[1]}, asignat automat${d ? ` · ${B.dist(+d[1]).join(' ')} pe jos` : ''}`;
    }
    if ((m = t.match(/^Coordonator (.+?) adăugat și notificat: (.+)$/))) return `Coordonator adăugat: ${m[1]} (${/^escalad/.test(m[2]) ? 'escaladare' : /urgent/.test(m[2]) ? 'urgență în zonă' : m[2]})`;
    if (/^ESCALADAT: /.test(t)) return `Escaladat: ${t.slice(11)}`;
    return t;
  };

  const gpsOf = (p) => (p?.last_gps?.x != null ? p.last_gps : null);

  // A map inside a scrolling page: the wheel keeps scrolling the page; pinch (or Ctrl + wheel), double click,
  // the buttons and the keyboard zoom.
  function useQuietWheel(wrap, shown = true) {
    useEffect(() => {
      const el = wrap.current;
      if (!el) return undefined;
      const on = (e) => { if (!e.ctrlKey && !e.metaKey) e.stopPropagation(); };
      el.addEventListener('wheel', on, { capture: true, passive: true });
      return () => el.removeEventListener('wheel', on, { capture: true });
    }, [shown]); // eslint-disable-line react-hooks/exhaustive-deps
  }

  // A colleague's pin reached with the keyboard may sit outside the card: the map moves just enough to show it
  // (B.MapView's reveal). A click does not move anything.
  function usePinReveal(wrap, people) {
    const [reveal, setReveal] = useState(null);
    const list = useRef(people);
    list.current = people;
    useEffect(() => {
      const el = wrap.current;
      if (!el) return undefined;
      const on = (e) => {
        const b = e.target.closest?.('.mate-btn');
        if (!b || !b.matches(':focus-visible')) return;
        const p = list.current.find((x) => x.id === b.dataset.id);
        if (p) setReveal({ x: p.x, y: p.y, key: `${p.id}|${Date.now()}` });
      };
      el.addEventListener('focusin', on);
      return () => el.removeEventListener('focusin', on);
    }, [!!wrap.current]); // eslint-disable-line react-hooks/exhaustive-deps
    return reveal;
  }

  // The glass buttons on a map card. `api` is B.MapView's handle (zoomBy); `edge` says the map is at its farthest
  // (-1) or closest (1) zoom. The spans carry the tooltips for pointer users (the buttons have their aria-label).
  function MapControls({ api, edge, onFrame, frameIcon, frameLabel }) {
    return html`<div class="wt-map-ctrls">
      <span title="Mărește (sau Ctrl + rotiță)"><${IconButton} icon="plus" label="Mărește harta" variant="glass" size=${40} iconSize=${19} disabled=${edge === 1} onClick=${() => api.current?.zoomBy(1.4)} /></span>
      <span title="Micșorează (sau Ctrl + rotiță)"><${IconButton} icon="minus" label="Micșorează harta" variant="glass" size=${40} iconSize=${19} disabled=${edge === -1} onClick=${() => api.current?.zoomBy(1 / 1.4)} /></span>
      <span title=${frameLabel}><${IconButton} icon=${frameIcon} label=${frameLabel} variant="glass" size=${40} iconSize=${19} onClick=${onFrame} /></span>
    </div>`;
  }
  // Room the map keeps clear when it frames something: the controls on the right, the legend at the bottom.
  const MAP_PAD = { top: 44, bottom: 68, left: 52, right: 80 };

  // ------------------------------------------------------------------ the map beside the task
  function TaskMap({ s, me, task, coordinator, route }) {
    const scheme = B.useScheme();
    const wrap = useRef(null);
    const api = useRef(null);
    const [edge, setEdge] = useState(0);
    const [frameKey, setFrameKey] = useState(0);
    const k = B.kind(task.type);
    const located = task.x != null;
    useQuietWheel(wrap, located);
    const myPos = gpsOf(me);
    const captured = (id) => {
      const r = s.routes?.[task.id]?.[id];
      return r?.points?.length > 1 ? r : null;
    };
    const estimate = !!route?.points && !captured(s.meId);
    const workers = task.assignees.filter((a) => a.role === 'worker' && a.staff_id !== s.meId);
    const others = task.assignees.filter((a) => a.staff_id !== s.meId);

    const people = useMemo(
      () =>
        others
          .map((a) => ({ a, p: B.sel.person(s, a.staff_id) }))
          .filter(({ p }) => gpsOf(p) && p.on_shift !== false)
          .map(({ a, p }) => ({
            id: p.id,
            x: p.last_gps.x,
            y: p.last_gps.y,
            name: p.name,
            dept: p.department,
            status: p.status,
            crew: true,
            ring: k,
            label: `${p.name}, ${a.role === 'coordinator' ? 'coordonator' : B.deptMeta(p.department).name}, ${coordinator ? 'pe incidentul tău' : 'pe sarcina ta'}. Arată pe hartă.`,
          })),
      [s.ops.people, task, s.meId], // eslint-disable-line react-hooks/exhaustive-deps
    );
    const reveal = usePinReveal(wrap, people);
    // A coordinator sees how the workers converge: their walking routes, dotted in the task's colour.
    const crewRoutes = coordinator ? workers.map((a) => ({ a, r: captured(a.staff_id) })).filter((x) => x.r).map(({ a, r }) => ({ id: a.staff_id, points: r.points, kind: k })) : [];

    // The frame: my way there and the colleagues on the incident who are close by (one far away must not shrink
    // the walk to a dot); a coordinator sees the incident with everyone walking to it.
    const frame = useMemo(() => {
      if (!located) return undefined;
      const pts = [{ x: task.x, y: task.y }];
      if (coordinator) {
        for (const a of workers) {
          const g = gpsOf(B.sel.person(s, a.staff_id));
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

    if (!located)
      return html`<div class="card wt-noloc">
        <${KindBadge} kind="neutral" icon="pin" size=${56} />
        <h2 class="t-headline">Fără locație exactă</h2>
        <p class="t-callout c-2">Întreabă coordonatorul în chatul incidentului.</p>
        ${task.channel_id ? html`<${Button} title="Deschide conversația" icon="chat" variant="secondary" size="sm" onClick=${() => A.goToChannel(task.channel_id)} />` : null}
      </div>`;

    const [dv, du] = B.dist(route?.m);
    const title = coordinator ? 'Incidentul și echipa' : 'Traseul pe jos';
    const sub = coordinator
      ? [route ? `La ${dv} ${du} de tine` : null, workers.length ? `${B.deN(workers.length, 'coleg', 'colegi')} pe incident` : 'Nimeni asignat încă'].filter(Boolean).join(' · ')
      : route
        ? `${dv} ${du} · ${route.min} min · ${estimate ? 'traseu estimat, în linie dreaptă' : 'pe alei, ocolind zonele aglomerate'}`
        : 'Poziția ta nu e cunoscută încă';
    return html`<div class=${B.cx('card flush wt-mapcard', `k-${k}`)}>
      <div class="wt-map" ref=${wrap}>
        <${MapControls} api=${api} edge=${edge} frameIcon="route" frameLabel=${coordinator ? 'Arată incidentul și echipa' : 'Arată traseul până la sarcină'} onFrame=${() => setFrameKey((n) => n + 1)} />
        <div class="wt-map-legend" aria-hidden="true">
          ${myPos ? html`<span><i class="wt-lg me"></i>Tu</span>` : null}
          <span><i class="wt-lg inc"></i>Incident</span>
          ${people.length ? html`<span><i class="wt-lg crew"></i>Echipa</span>` : null}
        </div>
        <${B.MapView}
          night=${scheme === 'dark'}
          me=${myPos}
          target=${{ x: task.x, y: task.y, kind: k, urgent: task.priority === 'urgent' }}
          route=${route?.points}
          routeDashed=${estimate}
          routes=${crewRoutes}
          people=${people}
          onPerson=${(id) => A.showOnMap(id)}
          frame=${frame}
          frameKey=${frameKey}
          pad=${MAP_PAD}
          reveal=${reveal}
          api=${api}
          onZoomEdge=${setEdge}
          untitled
          label=${coordinator ? `Harta: incidentul din ${task.zone_name} și echipa` : `Harta: traseul tău spre ${task.zone_name}`}
        />
      </div>
      <div class="wt-mapfoot">
        <span class="row-ic k-me"><${Icon} name=${coordinator ? 'eye' : 'navigate'} size=${19} stroke=${2} /></span>
        <div class="grow">
          <div class="t-headline">${title}</div>
          <div class="t-foot c-2 tnum wt-mapsub">${sub}</div>
        </div>
        <${Button} title="Deschide harta" icon="openout" variant="secondary" size="sm" onClick=${() => A.setTab('map')} />
      </div>
    </div>`;
  }

  // ------------------------------------------------------------------ the incident's conversation, last lines
  function ChatCard({ s, task }) {
    const id = task.channel_id;
    if (!id || !s.channels[id]) return null;
    const all = s.messages[id] || [];
    const last = all.slice(-3);
    const unread = B.sel.unreadIn(s, id);
    const open = () => A.goToChannel(id);
    return html`<${Section} title=${html`<span class="wt-sec-t">Chatul incidentului<${Badge} n=${unread} /></span>`}>
      <div class=${B.cx('card flush wt-chat', `k-${B.kind(task.type)}`)}>
        ${last.length
          ? html`<ul class="wt-msgs" aria-label="Ultimele mesaje">
              ${last.map((m) => {
                if (m.kind === 'system')
                  return html`<li key=${m.id} class="wt-msg sys">
                    <span class="wt-msg-ic"><${Icon} name="info" size=${17} stroke=${2} /></span>
                    <span class="grow wt-msg-x">${tidy(m.text)}</span>
                    <span class="wt-msg-at tnum">${B.clockTime(m.created_at)}</span>
                  </li>`;
                const mine = m.author_id === s.meId;
                const p = B.sel.person(s, m.author_id);
                const fresh = !mine && !m.read_by?.[s.meId];
                const role = task.assignees.find((a) => a.staff_id === m.author_id)?.role;
                return html`<li key=${m.id} class=${B.cx('wt-msg', fresh && 'fresh')}>
                  <${Avatar} name=${p?.name ?? '?'} dept=${p?.department} size=${36} />
                  <div class="grow">
                    <div class="wt-msg-h">
                      <span class="wt-msg-n ellipsis">${mine ? 'Tu' : p?.name ?? 'Coleg'}</span>
                      ${!mine && role === 'coordinator' ? html`<span class="wt-msg-r">Coordonator</span>` : null}
                      <span class="grow"></span>
                      ${fresh ? html`<span class="wt-msg-new"><span class="sr-only">necitit</span></span>` : null}
                      <span class="wt-msg-at tnum">${B.clockTime(m.created_at)}</span>
                    </div>
                    <p class="wt-msg-x selectable">${m.text}</p>
                  </div>
                </li>`;
              })}
            </ul>`
          : html`<p class="wt-chat-empty t-callout c-2">Niciun mesaj încă. Scrie primul echipei.</p>`}
        <div class="wt-chat-foot">
          <span class="t-foot c-2 grow wt-chat-count">${all.length ? html`${B.deN(all.length, 'mesaj', 'mesaje')}${unread ? html`<span class="wt-chat-unread"> · ${unread === 1 ? 'unul necitit' : `${unread} necitite`}</span>` : null}` : 'Echipa și coordonatorul'}</span>
          <${Button} title="Deschide conversația" icon="chat" variant="secondary" size="sm" onClick=${open} />
        </div>
      </div>
    </${Section}>`;
  }

  // ------------------------------------------------------------------ with a task
  // The two columns rarely have the same height (a coordinator's left one is longer, a task without a location
  // has a short right one). Each column tells the CSS how tall it is, and the shorter one stays in view while
  // the longer one scrolls on (position: sticky), so the page never ends with half of it empty.
  function useColumnHeight(ref) {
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

  function TaskBoard({ s, me, task }) {
    const colA = useRef(null);
    const colB = useRef(null);
    useColumnHeight(colA);
    useColumnHeight(colB);
    const role = B.sel.roleOn(task, s.meId);
    const coordinator = role === 'coordinator';
    const step = B.sel.step(s, task);
    const route = B.sel.route(s, task);
    const mine = task.assignees.find((a) => a.staff_id === s.meId);
    const myTasks = B.sel.myTasks(s);
    const why = mine?.reason ? B.reasonSentence(mine.reason, role) : null;
    const hasHistory = (task.events ?? []).length > 0;
    return html`<div class="wt-grid wt-task">
      <div class="wt-col wt-col-a" ref=${colA}>
        <div class="wt-s wt-s-hero"><${P.Hero} s=${s} task=${task} step=${step} route=${route} coordinator=${coordinator} mine=${mine} /></div>
        ${why ? html`<div class="wt-s wt-s-why"><${Insight} title=${coordinator ? 'Supervizezi acest incident' : 'De ce tu'} body=${why} /></div>` : null}
        <div class="wt-s wt-s-chat"><${ChatCard} s=${s} task=${task} /></div>
        <div class="wt-s wt-s-links"><${P.Links} s=${s} task=${task} coordinator=${coordinator} chat=${false} /></div>
        ${myTasks.length > 1 ? html`<div class="wt-s wt-s-other"><${P.OtherTasks} s=${s} task=${task} myTasks=${myTasks} /></div>` : null}
      </div>
      <div class="wt-col wt-col-b" ref=${colB}>
        <div class="wt-s wt-s-map"><${TaskMap} s=${s} me=${me} task=${task} coordinator=${coordinator} route=${route} /></div>
        <div class=${B.cx('wt-s wt-s-duo', !hasHistory && 'one')}>
          <${P.Team} s=${s} task=${task} />
          <${P.History} task=${task} fmt=${tidy} limit=${6} />
        </div>
      </div>
    </div>`;
  }

  // ------------------------------------------------------------------ without a task
  // Crowd in my zone: its worst hotspot from heat.json, as on the Hartă tab's card.
  const CROWD = { liber: 'liber', aerisit: 'aerisit', plin: 'plin', monitor: 'de monitorizat', risc: 'risc de aglomerare' };
  function inside(pt, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      if (yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  const myZone = (me) => ((window.BEACON_DATA || {}).zones || []).find((z) => z.name === me.zone_name) ?? null;
  function zoneCrowd(me) {
    const D = window.BEACON_DATA || {};
    const zone = myZone(me);
    const spots = D.heat?.hotspots;
    if (!(zone?.polygon?.length > 2) || !spots) return null;
    const peak = spots.filter((h) => inside(h, zone.polygon)).reduce((m, h) => Math.max(m, h.max), 0);
    return peak ? { peak, cls: B.heatClass(peak) } : { peak: null, cls: 'aerisit', under: D.heat.hotspot_limit ?? 2.5 };
  }

  function IdleMap({ s, me }) {
    const scheme = B.useScheme();
    const wrap = useRef(null);
    const api = useRef(null);
    const [edge, setEdge] = useState(0);
    const [frameKey, setFrameKey] = useState(0);
    useQuietWheel(wrap);
    const myPos = gpsOf(me);
    const heatOn = s.map?.heat !== false;
    const teamOn = s.map?.team !== false;
    const heat = (window.BEACON_DATA || {}).heat;
    const hotspots = heatOn ? (heat?.hotspots || []).filter((h) => h.max >= (heat.watch ?? 3.5)) : [];
    // The frame: my zone with me in it (someone posted at the edge of the grounds still sees the festival, not
    // the lawn behind them); without the zone's outline, the surroundings of where I stand.
    const frame = useMemo(() => {
      const poly = myZone(me)?.polygon;
      if (poly?.length > 2) return { pts: [...poly.map(([x, y]) => ({ x, y })), ...(myPos ? [myPos] : [])], minBox: [860, 500], maxFit: 0.85 };
      return myPos ? { box: { x0: myPos.x - 430, x1: myPos.x + 430, y0: myPos.y - 250, y1: myPos.y + 250 }, minBox: [860, 500], maxFit: 0.85 } : undefined;
    }, [me.zone_name, myPos?.x, myPos?.y]); // eslint-disable-line react-hooks/exhaustive-deps
    // This card is about my zone: the colleagues in it and around it (the whole team is on the Hartă tab). It
    // also keeps the keyboard's way through the card short.
    const near = useMemo(() => {
      const pts = frame?.pts;
      const b = pts?.length ? { x0: Math.min(...pts.map((p) => p.x)), x1: Math.max(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), y1: Math.max(...pts.map((p) => p.y)) } : frame?.box;
      if (!b) return null;
      const mx = Math.max(360, (b.x1 - b.x0) * 0.5);
      const my = Math.max(280, (b.y1 - b.y0) * 0.5);
      return { x0: b.x0 - mx, x1: b.x1 + mx, y0: b.y0 - my, y1: b.y1 + my };
    }, [frame]);
    const people = useMemo(
      () =>
        teamOn
          ? (s.ops.people || [])
              .filter((p) => p.id !== s.meId && p.on_shift !== false && p.status !== 'offline' && gpsOf(p))
              .filter((p) => !near || (p.last_gps.x >= near.x0 && p.last_gps.x <= near.x1 && p.last_gps.y >= near.y0 && p.last_gps.y <= near.y1))
              .map((p) => ({ id: p.id, x: p.last_gps.x, y: p.last_gps.y, name: p.name, dept: p.department, status: p.status, label: `${p.name}, ${B.deptMeta(p.department).name}, ${B.STATUS[p.status]?.label?.toLowerCase() ?? ''}. Arată pe hartă.` }))
          : [],
      [s.ops.people, s.meId, teamOn, near],
    );
    const reveal = usePinReveal(wrap, people);
    const crowd = zoneCrowd(me);
    return html`<div class="card flush wt-mapcard wt-idlemap">
      <div class="wt-map" ref=${wrap}>
        <${MapControls} api=${api} edge=${edge} frameIcon="locate" frameLabel="Centrează pe mine" onFrame=${() => setFrameKey((n) => n + 1)} />
        <${B.MapView}
          night=${scheme === 'dark'}
          heat=${heatOn}
          hotspots=${hotspots}
          me=${myPos}
          people=${people}
          onPerson=${(id) => A.showOnMap(id)}
          frame=${frame}
          frameKey=${frameKey}
          pad=${{ top: 28, bottom: 28, left: 36, right: 72 }}
          reveal=${reveal}
          api=${api}
          onZoomEdge=${setEdge}
          untitled
          declutter
          label=${`Harta din jurul tău: ${me.zone_name ?? 'festivalul'}${heatOn ? ', aglomerația' : ''}${teamOn ? ', colegii' : ''}`}
        />
      </div>
      <div class="wt-mapfoot">
        <span class="row-ic k-me"><${Icon} name="locate" size=${19} stroke=${2} /></span>
        <div class="grow">
          <div class="t-headline ellipsis">Zona ta: ${me.zone_name ?? 'festivalul'}</div>
          <div class="t-foot c-2 wt-mapsub">
            ${crowd
              ? html`<i class=${`wt-dd d-${crowd.cls}`}></i>${crowd.peak ? html`${CROWD[crowd.cls]} · vârf <span class="tnum">${B.num(crowd.peak, 1)}</span> pers/m²` : html`fără vârfuri peste <span class="tnum">${B.num(crowd.under, 1)}</span> pers/m²`}`
              : myPos ? 'Poziția ta și colegii din jur' : 'Poziția ta nu e cunoscută încă'}
          </div>
        </div>
        <${Button} title="Deschide harta" icon="openout" variant="secondary" size="sm" onClick=${() => A.setTab('map')} />
      </div>
    </div>`;
  }

  function IdleBoard({ s, me }) {
    const info = P.idleInfo(s, me);
    // The ring grows a little with the window, so a tall screen does not leave the card half empty.
    const { h } = W.useViewport();
    const ring = Math.round(Math.min(264, Math.max(196, 212 + (h - 900) * 0.26)));
    return html`<div class="wt-grid wt-idle">
      <div class="wt-col wt-col-a">
        <div class="wt-s wt-s-hero"><${P.IdleHero} me=${me} info=${info} ring=${ring} /></div>
        <div class="wt-s wt-s-short"><${P.Shortcuts} /></div>
      </div>
      <div class="wt-col wt-col-b">
        <div class="wt-s wt-s-tiles"><${P.IdleTiles} me=${me} info=${info} /></div>
        ${info.latest ? html`<div class="wt-s wt-s-news"><${P.Announce} s=${s} info=${info} /></div>` : null}
        <div class="wt-s wt-s-map"><${IdleMap} s=${s} me=${me} /></div>
      </div>
    </div>`;
  }

  // ------------------------------------------------------------------ the page
  W.Pages.task = function TaskPage() {
    const s = B.useStore((x) => x);
    B.useTick(20000);
    const me = B.sel.me(s);
    const task = B.sel.task(s);
    const glow = !me ? 'neutral' : task ? B.kind(task.type) : me.status === 'liber' && me.on_shift ? 'ok' : me.status === 'ocupat' ? 'warn' : 'neutral';
    const onShift = s.ops.people.filter((p) => p.on_shift).length;

    // Another task (a new one arrived, I picked another, I closed this one) starts from the top.
    const scroll = useRef(null);
    const view = `${s.meId}|${task?.id ?? ''}`;
    useEffect(() => { if (scroll.current) scroll.current.scrollTop = 0; }, [view]);

    // Someone who holds several incidents (a coordinator, mostly) switches between them from the header.
    const myTasks = B.sel.myTasks(s);
    const actions = !me
      ? null
      : task && myTasks.length > 1
        ? html`<div class="wt-switch" role="group" aria-label="Sarcinile tale">
            ${myTasks.map((t) => html`<button key=${t.id} type="button" class=${B.cx('pill', `k-${B.kind(t.type)}`)} aria-pressed=${String(t.id === task.id)} title=${`${B.kindMeta(t.type).label} · ${t.zone_name}`} onClick=${() => A.focus(t.id)}>
              <i class="wt-switch-dot" aria-hidden="true"></i><span class="ellipsis">${B.kindMeta(t.type).label} · ${t.zone_name}</span>
            </button>`)}
          </div>`
        : html`<span class="wt-meta"><${Icon} name="users" size=${17} stroke=${2} /><span>${B.deN(onShift, 'om', 'oameni')} în tură</span></span>`;

    return html`<${W.Page} title="Sarcină" glow=${glow} actions=${actions} scrollRef=${scroll} class="wt-page">
      <div class="wt">
        ${!me
          ? html`<div class="card wt-nome">
              <${B.Empty} icon="person" title="Contul ales nu mai există pe server" detail="Alege altul din profil.">
                <${Button} title="Profil" icon="person" variant="secondary" size="sm" onClick=${() => A.openSheet('profile')} />
              </${B.Empty}>
            </div>`
          : task
            ? html`<${TaskBoard} key=${task.id} s=${s} me=${me} task=${task} />`
            : html`<${IdleBoard} s=${s} me=${me} />`}
      </div>
    </${W.Page}>`;
  };
})();

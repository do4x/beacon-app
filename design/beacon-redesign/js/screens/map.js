// Tab 2, Hartă: where I am, where my task is and the way there on foot, how crowded the festival is and who is
// around. The official map full-bleed under a small glass header; three glass controls; one card at the bottom:
// my task, a colleague I tapped, or (when I am free) my zone's crowd and the spot to avoid.
(function () {
  const B = window.B;
  const html = B.html;
  const { useState, useEffect, useRef, useMemo, useLayoutEffect } = window.preactHooks;
  const { Icon, IconButton, Button, Chip, KindBadge, Avatar, Switch, Fig, Kicker } = B;
  const A = B.actions;
  const cx = B.cx;

  B.Screens = B.Screens || {};

  // "Fit to screen" corners for the overview control.
  if (!window.BEACON_ICONS.mapfit) {
    Object.assign(window.BEACON_ICONS, {
      mapfit: [{ d: 'M4.6 9.2V6.6a2 2 0 0 1 2-2h2.6M14.8 4.6h2.6a2 2 0 0 1 2 2v2.6M19.4 14.8v2.6a2 2 0 0 1-2 2h-2.6M9.2 19.4H6.6a2 2 0 0 1-2-2v-2.6' }, { dot: [12, 12, 1.7] }],
    });
  }

  // Selected on the map without leaving it (a coordinator's other incident). B.actions.focus opens the Task tab.
  A.focusOnMap = (id) => B.setState((s) => ({ focusId: id, map: { ...s.map, focus: 'auto', mate: null, frameKey: (s.map?.frameKey ?? 0) + 1 } }));

  // ------------------------------------------------------------------ crowd model (assets/heat.json)
  // The capture carries heat.json as BEACON_DATA.heat; this copy of the asset's legend is the fallback.
  const HEAT_FALLBACK = {
    scale: [
      { id: 'lime', label: 'liber', upTo: 1 },
      { id: 'verde', label: 'aerisit', upTo: 2 },
      { id: 'galben', label: 'plin', upTo: 3.5 },
      { id: 'portocaliu', label: 'de monitorizat', upTo: 5 },
      { id: 'rosu', label: 'risc de aglomerare', upTo: null },
    ],
    alert: 5,
    watch: 3.5,
    hotspot_limit: 2.5,
    people: 81277,
    hotspots: [
      { x: 3114, y: 726, max: 6.2 }, { x: 1945, y: 558, max: 3.3 }, { x: 2389, y: 1291, max: 3.2 },
      { x: 2537, y: 1646, max: 3.2 }, { x: 1794, y: 751, max: 3.1 }, { x: 2769, y: 1540, max: 3.1 },
      { x: 3051, y: 1172, max: 3.1 }, { x: 3173, y: 1642, max: 3 }, { x: 2713, y: 927, max: 2.9 },
    ],
  };
  const DATA = () => window.BEACON_DATA || {};
  const heatData = () => (DATA().heat?.scale?.length ? DATA().heat : HEAT_FALLBACK);
  // heat.json's five steps, in order; each has a CSS colour --d-<class> (tokens.css) and a B.heatClass name.
  const CLASSES = ['liber', 'aerisit', 'plin', 'monitor', 'risc'];
  const crowdLabel = (cls) => heatData().scale[CLASSES.indexOf(cls)]?.label ?? HEAT_FALLBACK.scale[CLASSES.indexOf(cls)]?.label ?? cls;
  const shortLabel = (label) => label.replace(/ de aglomerare$/, '');

  const pxToM = () => DATA().meta?.pxToM ?? 0.338;
  const metres = (a, b) => (a && b && a.x != null && b.x != null ? Math.hypot(a.x - b.x, a.y - b.y) * pxToM() : null);

  // Zones come with polygons in map pixels (BEACON_DATA.zones); a point belongs to the polygon it falls in,
  // else to the nearest zone centre.
  function inside(pt, poly) {
    let c = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      if (yi > pt.y !== yj > pt.y && pt.x < ((xj - xi) * (pt.y - yi)) / (yj - yi) + xi) c = !c;
    }
    return c;
  }
  function zoneAt(pt) {
    if (!pt) return null;
    const list = DATA().zones || [];
    const hit = list.find((z) => z.polygon?.length > 2 && inside(pt, z.polygon));
    if (hit) return hit;
    let best = null;
    for (const z of list) {
      if (!z.centroid) continue;
      const d = Math.hypot(z.centroid.x - pt.x, z.centroid.y - pt.y);
      if (!best || d < best.d) best = { z, d };
    }
    return best?.z ?? null;
  }
  const zoneOf = (p) => {
    const list = DATA().zones || [];
    const id = p?.zone_assignment?.current_zone_id;
    return (id && list.find((z) => z.id === id)) || list.find((z) => z.name === p?.zone_name) || zoneAt(p?.last_gps) || (p?.zone_name ? { name: p.zone_name } : null);
  };
  // A zone's crowd is its worst hotspot. Hotspots are only listed from hotspot_limit up, so a zone without one
  // stays under that everywhere: said as such ("fără vârfuri peste 2,5"), not as a class the data cannot tell.
  function zoneCrowd(zone) {
    const heat = heatData();
    if (!zone) return null;
    // Without the zone's outline (or any zone centres to compare with) there is no telling which spots are in it.
    if (!(zone.polygon?.length > 2) && !(DATA().zones || []).some((z) => z.centroid)) return null;
    const spots = (heat.hotspots || []).filter((h) => (zone.polygon?.length > 2 ? inside(h, zone.polygon) : zoneAt(h)?.name === zone.name));
    const peak = spots.reduce((m, h) => Math.max(m, h.max), 0);
    return peak ? { peak, cls: B.heatClass(peak) } : { peak: null, cls: 'aerisit', under: heat.hotspot_limit ?? 2.5 };
  }

  // ------------------------------------------------------------------ what the map shows (phone and web)
  // Everything either layout needs: who and what is on the map, what it frames, the open colleague, the layers
  // menu. The phone screen below and the web page (js/web/map.js) lay the same parts out differently.
  //   keys(e): optional guard for the Escape shortcut (the web page is one of several mounted pages).
  function useMapModel({ keys } = {}) {
    const s = B.useStore((x) => x);
    const scheme = B.useScheme();
    const me = B.sel.me(s);
    const myPos = me?.last_gps?.x != null ? me.last_gps : null;
    const task = B.sel.task(s);
    const myTasks = B.sel.myTasks(s);
    const coordinator = task ? B.sel.roleOn(task, s.meId) === 'coordinator' : false;
    const k = task ? B.kind(task.type) : null;
    const route = task ? B.sel.route(s, task) : null;
    const map = s.map || {};
    const heatOn = map.heat !== false;
    const teamOn = map.team !== false;
    const focus = map.focus ?? 'auto';
    const heat = heatData();
    const [layersOpen, setLayersOpen] = useState(false);
    // The layout's root and the slot that holds the bottom card (focus goes back and forth between them).
    const root = useRef(null);
    const cardRef = useRef(null);

    // People: the crew on my task always (part of the task), everyone else on shift with the team layer.
    const workers = (task?.assignees || []).filter((a) => a.role === 'worker' && a.staff_id !== s.meId);
    const crewIds = new Set((task?.assignees || []).map((a) => a.staff_id).filter((id) => id !== s.meId));
    const workerIds = new Set(workers.map((a) => a.staff_id));
    const capturedRoute = (id) => {
      const r = task && s.routes?.[task.id]?.[id];
      return r?.points?.length > 1 ? r : null;
    };
    const mateId = map.mate ?? null;
    const people = useMemo(() => {
      const list = (s.ops.people || [])
        .filter((p) => p.id !== s.meId && p.on_shift !== false && p.status !== 'offline' && p.last_gps?.x != null && (teamOn || crewIds.has(p.id) || p.id === mateId))
        .map((p) => {
          const st = B.STATUS[p.status]?.label?.toLowerCase() ?? '';
          return {
            id: p.id,
            x: p.last_gps.x,
            y: p.last_gps.y,
            name: p.name,
            dept: p.department,
            status: p.status,
            crew: crewIds.has(p.id),
            ring: k,
            label: `${p.name}, ${B.deptMeta(p.department).name}, ${st}${crewIds.has(p.id) ? (coordinator && workerIds.has(p.id) ? ', pe incidentul tău' : ', pe sarcina ta') : ''}`,
          };
        });
      // Crew above the rest, the open one on top.
      return list.sort((a, b) => (a.crew ? 1 : 0) - (b.crew ? 1 : 0) || (a.id === mateId ? 1 : 0) - (b.id === mateId ? 1 : 0));
    }, [s.ops.people, s.meId, teamOn, task, coordinator, mateId]); // eslint-disable-line react-hooks/exhaustive-deps

    // The coordinator's crew, nearest first, for the row in the card: who is coming and in how many minutes.
    const crew = coordinator
      ? workers
          .map((a) => {
            const p = B.sel.person(s, a.staff_id);
            const m = capturedRoute(a.staff_id)?.distance_m ?? a.distance_m ?? null;
            return { id: a.staff_id, name: p?.name ?? a.name ?? 'Coleg', dept: p?.department ?? a.department, status: p ? (p.on_shift === false ? 'offline' : p.status) : null, m, eta: B.walkMin(m) };
          })
          .sort((x, y) => (x.m ?? 1e9) - (y.m ?? 1e9))
      : [];

    // A coordinator sees how the workers converge: their captured walking routes, dotted in the task's colour.
    const crewRoutes = coordinator ? workers.map((a) => ({ a, r: capturedRoute(a.staff_id) })).filter((x) => x.r).map(({ a, r }) => ({ id: a.staff_id, points: r.points, kind: k })) : [];

    // Hotspots worth a figure on the map, as in the app: the ones to watch (heat.json "watch", 3,5 pers/m²) and up.
    // The heat layer shows the rest by colour; more figures would only crowd the pins.
    const hotspots = (heat.hotspots || []).filter((h) => h.max >= (heat.watch ?? 3.5));

    // My other open tasks (coordinators often hold two): small pins; tap one to look at it here.
    const otherTasks = myTasks.filter((t) => t.id !== task?.id && t.x != null);
    const marks = otherTasks.map((t) => ({
      key: `t-${t.id}`,
      x: t.x,
      y: t.y,
      node: html`<button type="button" class=${cx('mp-other', `k-${B.kind(t.type)}`)} aria-label=${`Arată pe hartă: ${B.kindMeta(t.type).label}, ${t.zone_name}`} onClick=${() => A.focusOnMap(t.id)}>
        <${Icon} name=${B.kindMeta(t.type).icon} size=${14} stroke=${2.3} />
      </button>`,
    }));

    // The crowd around me, for the card when I have no task: my zone, and the nearest spot to keep away from.
    const myZone = zoneOf(me);
    const crowd = zoneCrowd(myZone);
    const spot = useMemo(() => {
      const watch = heat.watch ?? 3.5;
      const list = (heat.hotspots || []).filter((h) => h.max >= watch).map((h) => ({ ...h, m: metres(myPos, h), zone: zoneAt(h)?.name ?? null }));
      list.sort((a, b) => (a.m ?? 1e9) - (b.m ?? 1e9) || b.max - a.max);
      return list[0] ?? null;
    }, [heat, myPos?.x, myPos?.y]); // eslint-disable-line react-hooks/exhaustive-deps

    // What the map frames: the walk to my task (default), me (locate), the festival (overview), a hotspot.
    const frame = useMemo(() => {
      if (focus === 'me' && myPos) return { box: { x0: myPos.x - 260, x1: myPos.x + 260, y0: myPos.y - 220, y1: myPos.y + 220 }, minBox: [520, 440], maxFit: 0.8 };
      if (focus === 'all') return { box: B.MAP.GROUNDS, minBox: [1100, 800], maxFit: 0.75 };
      if (focus === 'spot' && spot) return { pts: [myPos, spot].filter(Boolean), minBox: [900, 700], maxFit: 0.75 };
      if (task && coordinator && task.x != null) {
        const pts = [{ x: task.x, y: task.y }];
        for (const a of workers) {
          const p = B.sel.person(s, a.staff_id)?.last_gps;
          if (p?.x != null) pts.push(p);
          const r = capturedRoute(a.staff_id);
          if (r) r.points.forEach(([x, y]) => pts.push({ x, y }));
        }
        return { pts, minBox: [900, 700], maxFit: 0.75, pad: { side: 40 } };
      }
      return undefined; // MapView: my route, else me + task, else me
    }, [focus, myPos?.x, myPos?.y, spot?.x, task?.id, coordinator, s.ops.people]); // eslint-disable-line react-hooks/exhaustive-deps

    const reframe = (f) => A.setMap({ focus: f, frameKey: (B.getState().map?.frameKey ?? 0) + 1 });
    // A new task or another identity starts from the default view: the way to the task, no colleague open.
    const seen = useRef(`${s.meId}|${task?.id ?? ''}`);
    useEffect(() => {
      const key = `${s.meId}|${task?.id ?? ''}`;
      if (seen.current === key) return;
      seen.current = key;
      const m = B.getState().map || {};
      if ((m.focus && m.focus !== 'auto') || m.mate) A.setMap({ focus: 'auto', mate: null });
      setLayersOpen(false);
    }, [s.meId, task?.id]);
    // Closing a card or the menu gives the keyboard focus back to what opened it (after the re-render).
    const refocus = (...sels) => setTimeout(() => {
      const el = sels.map((q) => root.current?.querySelector(q)).find(Boolean);
      el?.focus({ preventScroll: true });
    }, 30);
    const openedFrom = useRef('pin');
    // from: 'pin' | 'chip', or a function (id) => selector of whatever opened the card (the web's team list).
    const openMate = (id, from) => {
      openedFrom.current = from;
      setLayersOpen(false);
      A.setMap({ mate: id });
    };
    const closeMate = () => {
      const inCard = cardRef.current?.contains(document.activeElement);
      const from = openedFrom.current;
      A.setMap({ mate: null });
      if (inCard) refocus(typeof from === 'function' ? from(mateId) : from === 'chip' ? `.mp-crew-chip[data-mate="${mateId}"]` : `.mate-btn[data-id="${mateId}"]`, '.map');
    };
    const closeLayers = () => {
      const inMenu = root.current?.querySelector('.mp-layers')?.contains(document.activeElement);
      setLayersOpen(false);
      if (inMenu) refocus('.mp-layers-wrap button');
    };
    const onTap = () => {
      if (layersOpen) closeLayers();
      else if (mateId) closeMate();
    };
    useEffect(() => {
      if (!layersOpen && !mateId) return;
      const onKey = (e) => { if (e.key === 'Escape' && (!keys || keys(e))) { if (layersOpen) closeLayers(); else closeMate(); } };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }); // eslint-disable-line react-hooks/exhaustive-deps

    const mate = mateId ? B.sel.person(s, mateId) : null;
    // Opened from a crew chip, the colleague may be off screen or under the card: bring the pin into view.
    const reveal = mate?.last_gps?.x != null ? { x: mate.last_gps.x, y: mate.last_gps.y, key: mate.id } : null;
    // Without a captured walking route the line is a straight estimate: drawn dashed, so it does not pass for a path.
    const estimate = !!route?.points && !(task && s.routes?.[task.id]?.[s.meId]?.points?.length);
    const target = task && task.x != null ? { x: task.x, y: task.y, kind: k, urgent: task.priority === 'urgent', label: `Deschide sarcina: ${B.kindMeta(task.type).label}, ${task.zone_name}` } : null;
    const frameLabel = target ? (coordinator ? 'Arată incidentul și echipa' : 'Arată traseul până la sarcină') : 'Arată tot festivalul';
    const teamCount = (s.ops.people || []).filter((p) => p.id !== s.meId && p.on_shift !== false && p.status !== 'offline' && p.last_gps?.x != null).length;
    const label = task ? `Harta festivalului: tu, ${coordinator ? 'incidentul pe care îl supervizezi' : 'traseul până la sarcină'}${heatOn ? ', aglomerația' : ''}${teamOn ? ', colegii' : ''}` : `Harta festivalului: tu${heatOn ? ', aglomerația' : ''}${teamOn ? ', colegii' : ''}`;

    return {
      s, scheme, me, myPos, task, coordinator, route, map, heatOn, teamOn, heat, crewIds, people, crew, crewRoutes, hotspots, marks,
      myZone, crowd, spot, frame, reframe, mate, mateId, reveal, estimate, target, frameLabel, teamCount, label,
      root, cardRef, layersOpen, setLayersOpen, openMate, closeMate, closeLayers, onTap,
    };
  }

  // ------------------------------------------------------------------ the screen (phone)
  B.Screens.map = function MapScreen() {
    const m = useMapModel();
    const { s, scheme, me, myPos, task, coordinator, route, map, heatOn, teamOn, heat, people, crew, crewRoutes, hotspots, marks } = m;
    const { myZone, crowd, spot, frame, reframe, mate, mateId, reveal, estimate, target, frameLabel, teamCount } = m;
    const { root, cardRef, layersOpen, setLayersOpen, openMate, closeMate, onTap } = m;

    // Overlays measured, so framing keeps the route clear of the header, legend and bottom card.
    const topRef = useRef(null);
    const [pad, setPad] = useState({ top: 150, bottom: 230, side: 28 });
    useLayoutEffect(() => {
      const measure = () => {
        const r = root.current?.getBoundingClientRect();
        if (!r || !r.height) return; // hidden tab
        const k0 = r.height / (root.current.clientHeight || r.height) || 1; // the phone frame may be scaled
        const top = topRef.current ? (topRef.current.getBoundingClientRect().bottom - r.top) / k0 + 14 : 150;
        const card = cardRef.current ? (r.bottom - cardRef.current.getBoundingClientRect().top) / k0 + 14 : 230;
        setPad((p) => (Math.abs(p.top - top) < 2 && Math.abs(p.bottom - card) < 2 ? p : { top: Math.round(top), bottom: Math.round(card), side: 28 }));
      };
      measure();
      const ro = new ResizeObserver(measure);
      [root.current, topRef.current, cardRef.current].forEach((el) => el && ro.observe(el));
      return () => ro.disconnect();
    }, []);

    // The overlays come before the map in the DOM, so the keyboard reaches them before the many pins.
    return html`<div class="scr-map" ref=${root}>
      <div class="mp-top" ref=${topRef}>
        <div class="mp-toprow">
          <div class="mp-head glass">
            <h1 class="mp-title">Hartă</h1>
            <div class="head-kicker"><${Kicker} /></div>
          </div>
          <div class="mp-layers-wrap">
            <${IconButton} icon="layers" label="Straturi: aglomerație și echipă" variant="glass" size=${48} iconSize=${22} pressed=${layersOpen} onClick=${() => { setLayersOpen((o) => !o); }} />
            ${layersOpen ? html`<${Layers} heatOn=${heatOn} teamOn=${teamOn} teamCount=${teamCount} />` : null}
          </div>
        </div>
        ${heatOn ? html`<${Legend} heat=${heat} />` : null}
      </div>

      <div class="mp-bottom">
        <div class="mp-ctrls">
          <${IconButton} icon=${target && !coordinator ? 'route' : 'mapfit'} label=${frameLabel} variant="glass" size=${48} iconSize=${22} onClick=${() => reframe(target ? 'auto' : 'all')} />
          ${myPos ? html`<${IconButton} icon="locate" label="Centrează pe mine" variant="glass" size=${48} iconSize=${22} onClick=${() => reframe('me')} />` : null}
        </div>
        <div class="mp-cardslot" ref=${cardRef}>
          ${mate
            ? html`<${MateCard} key=${mate.id} s=${s} p=${mate} me=${me} task=${task} coordinator=${coordinator} onClose=${closeMate} />`
            : task
              ? html`<${TaskCard} key=${task.id} task=${task} route=${route} coordinator=${coordinator} crew=${crew} onMate=${(id) => openMate(id, 'chip')} />`
              : me
                ? html`<${IdleCard} me=${me} zone=${myZone} crowd=${crowd} spot=${spot} myPos=${myPos} onMe=${() => reframe('me')} onSpot=${() => { A.setMap({ heat: true }); reframe('spot'); }} />`
                : html`<div class="mp-card mp-note">
                    <span class="t-callout c-2 grow">Contul ales nu mai există pe server. Alege altul din profil.</span>
                    <${Button} title="Profil" variant="secondary" size="sm" onClick=${() => A.openSheet('profile')} />
                  </div>`}
        </div>
      </div>

      <${B.MapView}
        night=${scheme === 'dark'}
        heat=${heatOn}
        me=${myPos}
        target=${target}
        route=${route?.points}
        routeDashed=${estimate}
        routes=${crewRoutes}
        people=${people}
        hotspots=${hotspots}
        marks=${marks}
        selectedId=${mateId}
        reveal=${reveal}
        untitled
        declutter
        onPerson=${(id) => (id === mateId ? A.setMap({ mate: null }) : openMate(id, 'pin'))}
        onTarget=${task ? () => A.focus(task.id) : undefined}
        onTap=${onTap}
        frame=${frame}
        frameKey=${map.frameKey}
        pad=${pad}
        overscroll=${{ top: Math.max(0, pad.top - 14), bottom: Math.max(0, pad.bottom - 14) }}
        maxFit=${0.95}
        minBox=${[340, 300]}
        label=${m.label}
      />
    </div>`;
  };

  // ------------------------------------------------------------------ layers menu
  function Layers({ heatOn, teamOn, teamCount }) {
    return html`<div class="mp-layers glass" role="group" aria-label="Straturi">
      <label class="mp-lyr" for="mp-lyr-heat">
        <span class="mp-lyr-ic k-aglomeratie"><${Icon} name="flame" size=${19} stroke=${2} /></span>
        <span class="grow">
          <span class="mp-lyr-t">Aglomerație</span>
          <span class="mp-lyr-s">Densitatea mulțimii</span>
        </span>
        <${Switch} id="mp-lyr-heat" checked=${heatOn} label="Aglomerație" onChange=${(v) => A.setMap({ heat: v })} />
      </label>
      <label class="mp-lyr" for="mp-lyr-team">
        <span class="mp-lyr-ic k-me"><${Icon} name="users" size=${19} stroke=${2} /></span>
        <span class="grow">
          <span class="mp-lyr-t">Echipă</span>
          <span class="mp-lyr-s">${teamCount ? `${B.deN(teamCount, 'coleg', 'colegi')} în tură` : 'Niciun coleg în tură'}</span>
        </span>
        <${Switch} id="mp-lyr-team" checked=${teamOn} label="Echipă" onChange=${(v) => A.setMap({ team: v, ...(v ? {} : { mate: null }) })} />
      </label>
    </div>`;
  }

  // ------------------------------------------------------------------ crowd legend (heat layer on)
  function Legend({ heat }) {
    const spots = heat.hotspots || [];
    const peakSpot = spots.reduce((m, h) => (!m || h.max > m.max ? h : m), null);
    const peakZone = peakSpot ? zoneAt(peakSpot)?.name : null;
    // Each step: its word and the people per m² behind it (heat.json upTo), as the app's scale "0 1 2 3,5 5+".
    const fmt = (v) => B.num(v, Number.isInteger(v) ? 0 : 1);
    const steps = (heat.scale || []).slice(0, 5).map((st, i, all) => {
      const lo = i ? all[i - 1].upTo : 0;
      const hi = st.upTo;
      return {
        key: st.id ?? i,
        cls: CLASSES[i],
        label: shortLabel(st.label ?? CLASSES[i]),
        range: lo == null ? '' : hi == null ? `${fmt(lo)}+` : `${fmt(lo)}–${fmt(hi)}`,
        said: lo == null ? '' : hi == null ? `peste ${fmt(lo)}` : i === 0 ? `sub ${fmt(hi)}` : `${fmt(lo)} până la ${fmt(hi)}`,
      };
    });
    const ranges = steps.map((st) => `${st.label}${st.said ? `: ${st.said}` : ''}`);
    return html`<div class="mp-legend glass" role="group" aria-label="Legenda aglomerației, oameni pe metru pătrat">
      <div class="mp-legend-top">
        ${heat.people ? html`<span class="mp-legend-fig tnum">~${B.num(heat.people)}<span class="unit">oameni</span></span>` : null}
        ${peakSpot ? html`<span class="mp-legend-peak">vârf <b class="tnum">${B.num(peakSpot.max, 1)}</b> pers/m²${peakZone ? html`<br />la ${peakZone}` : null}</span>` : null}
      </div>
      <div class="mp-scale" aria-hidden="true">
        ${steps.map((st) => html`<span key=${st.key} class=${`mp-step d-${st.cls}`}><i></i><span class="mp-step-l">${st.label}</span>${st.range ? html`<span class="mp-step-r tnum">${st.range}</span>` : null}</span>`)}
      </div>
      <span class="sr-only">${ranges.join('; ')}.</span>
    </div>`;
  }

  // ------------------------------------------------------------------ bottom cards
  function TaskCard({ task, route, coordinator, crew, onMate }) {
    const meta = B.kindMeta(task.type);
    const urgent = task.priority === 'urgent';
    const [dv, du] = B.dist(route?.m);
    const sub = coordinator
      ? `Supervizezi${route ? ` · la ${dv} ${du} de tine` : ''}`
      : route
        ? `${dv} ${du} · ${route.min} min pe jos`
        : task.x == null
          ? 'Fără locație exactă'
          : 'Calculez traseul…';
    return html`<div class=${cx('mp-card mp-taskcard', `k-${B.kind(task.type)}`, urgent && 'urgent')}>
      <button type="button" class="mp-task" onClick=${() => A.focus(task.id)} aria-label=${`${meta.label}, ${task.zone_name}${urgent ? ', urgent' : ''}. ${sub}. Deschide sarcina.`}>
        <${KindBadge} type=${task.type} size=${48} solid />
        <span class="grow">
          <span class="mp-task-k">${meta.label}${urgent ? html`<${Chip} label="Urgent" kind="crit" dot live class="mp-urgent" />` : null}</span>
          <span class="mp-task-t">${task.zone_name}</span>
          <span class="mp-task-s tnum">${coordinator ? html`<${Icon} name="eye" size=${15} stroke=${2.1} />` : html`<${Icon} name="walk" size=${15} stroke=${2.1} />`}<span class="ellipsis">${sub}</span></span>
        </span>
        <${Icon} name="right" size=${18} stroke=${2} class="chev" />
      </button>
      ${coordinator && crew.length
        ? html`<div class="mp-crew" role="group" aria-label=${`Pe incident: ${B.deN(crew.length, 'coleg', 'colegi')}, cel mai aproape primul`}>
            ${crew.map((c) => html`<button key=${c.id} type="button" class="mp-crew-chip" data-mate=${c.id} onClick=${() => onMate(c.id)}
                aria-label=${`${c.name}${c.eta ? `, la ${c.eta} min de incident` : ''}. Arată detalii.`}>
              <${Avatar} name=${c.name} dept=${c.dept} size=${32} status=${c.status} />
              <span class="mp-crew-t">
                <span class="mp-crew-n">${B.firstName(c.name)}</span>
                <span class="mp-crew-e tnum">${c.eta ? `${c.eta} min` : '–'}</span>
              </span>
            </button>`)}
          </div>`
        : null}
    </div>`;
  }

  // Each crowd class in the signal colours (tokens.css k-classes), for icon tiles.
  const SIGNAL = { liber: 'ok', aerisit: 'ok', plin: 'warn', monitor: 'aglomeratie', risc: 'crit' };
  function IdleCard({ me, zone, crowd, spot, myPos, onMe, onSpot }) {
    const zoneName = zone?.name ?? me.zone_name ?? 'zona festivalului';
    const near = spot?.m != null && spot.m < 60;
    const [sv, su] = B.dist(spot?.m);
    return html`<div class="mp-card mp-idle" role="group" aria-label="Aglomerația din jurul tău">
      <button type="button" class="mp-row" onClick=${onMe} disabled=${!myPos} aria-label=${`Zona ta: ${zoneName}, ${!crowd ? 'fără date' : crowd.peak ? crowdLabel(crowd.cls) : `fără vârfuri peste ${B.num(crowd.under, 1)} oameni pe metru pătrat`}. Centrează harta pe tine.`}>
        <span class="mp-row-ic k-me"><${Icon} name="locate" size=${20} stroke=${2} /></span>
        <span class="grow">
          <span class="mp-row-t">Zona ta: ${zoneName}</span>
          ${crowd
            ? html`<span class="mp-row-s"><i class=${`mp-dd d-${crowd.cls}`}></i>${crowd.peak ? html`${crowdLabel(crowd.cls)} · vârf <span class="tnum">${B.num(crowd.peak, 1)}</span> pers/m²` : html`fără vârfuri peste <span class="tnum">${B.num(crowd.under, 1)}</span> pers/m²`}</span>`
            : html`<span class="mp-row-s">Fără date de aglomerație</span>`}
        </span>
      </button>
      ${spot
        ? html`<button type="button" class="mp-row" onClick=${onSpot} aria-label=${`${near ? 'Ești lângă' : 'Evită'} ${spot.zone ?? 'zona aglomerată'}: ${crowdLabel(B.heatClass(spot.max))}, ${B.num(spot.max, 1)} oameni pe metru pătrat${spot.m != null ? `, la ${sv} ${su}` : ''}. Arată pe hartă.`}>
            <span class=${`mp-row-ic k-${SIGNAL[B.heatClass(spot.max)]}`}><${Icon} name="flame" size=${20} stroke=${2} /></span>
            <span class="grow">
              <span class="mp-row-t">${near ? 'Ești lângă' : 'Evită'} ${spot.zone ?? 'zona aglomerată'}</span>
              <span class="mp-row-s"><i class=${`mp-dd d-${B.heatClass(spot.max)}`}></i>${shortLabel(crowdLabel(B.heatClass(spot.max)))} · <span class="tnum">${B.num(spot.max, 1)}</span> pers/m²</span>
            </span>
            ${spot.m != null ? html`<span class="mp-row-end"><span class="mp-row-fig tnum">${sv}<span class="unit">${su}</span></span></span>` : null}
          </button>`
        : null}
    </div>`;
  }

  // A colleague I tapped: who, how far, how busy, and one way to reach them.
  const MATE_HINT = { liber: 'Disponibil', ocupat: 'La numărul maxim de sarcini', pauza: 'Nu primește sarcini', offline: 'În afara turei' };
  function MateCard({ s, p, me, task, coordinator, onClose }) {
    const el = useRef(null);
    useEffect(() => { el.current?.focus({ preventScroll: true, focusVisible: false }); }, [p.id]);
    const st = p.on_shift === false ? 'offline' : p.status ?? 'offline';
    const [dv, du] = B.dist(metres(me?.last_gps, p.last_gps));
    // What they are on: the task they work (else the one they supervise), said from where I stand.
    const on = (s.ops.tasks || []).filter((t) => t.status !== 'rezolvat' && t.assignees?.some((a) => a.staff_id === p.id));
    const doing = on.find((t) => t.id === task?.id) ?? on.find((t) => B.sel.roleOn(t, p.id) === 'worker') ?? on[0] ?? null;
    const role = B.ROLE_WORD[p.department] ?? B.deptMeta(p.department).name;
    const zone = p.zone_name ?? zoneAt(p.last_gps)?.name ?? null;
    let detail = MATE_HINT[st] ?? '';
    if (doing) {
      const sup = B.sel.roleOn(doing, p.id) === 'coordinator';
      // The task's zone only when it is not theirs (that one is on the line above).
      const what = `${B.kindMeta(doing.type).label}${doing.zone_name && doing.zone_name !== zone ? `, ${doing.zone_name}` : ''}`;
      detail = doing.id === task?.id ? (sup ? 'Supervizează sarcina ta' : coordinator ? 'Pe incidentul tău' : 'Cu tine pe sarcină') : sup ? `Supervizează: ${what}` : what;
    }
    const write = () => {
      A.setMap({ mate: null });
      A.dm(p.id);
      A.setTab('chat');
    };
    return html`<div ref=${el} tabindex="-1" class="mp-card mp-mate" role="dialog" aria-label=${`${p.name}, ${role}`}>
      <div class="mp-mate-top">
        <${Avatar} name=${p.name} dept=${p.department} size=${48} status=${st} />
        <div class="grow">
          <div class="t-headline ellipsis">${p.name}</div>
          <div class="t-foot c-2 mp-mate-sub">${[role, zone].filter(Boolean).join(' · ')}</div>
        </div>
        <${IconButton} icon="close" label="Închide" size=${36} iconSize=${17} onClick=${onClose} />
      </div>
      <div class="mp-mate-foot">
        <div class="mp-mate-fig">
          <div class="mp-mate-v"><${Fig} v=${dv} u=${du} /></div>
          <div class="mp-mate-l">de tine</div>
        </div>
        <div class="mp-mate-fig grow">
          <div class="mp-mate-st"><span class="mp-st-dot" style=${{ background: B.STATUS_COLOR[st] }}></span>${B.STATUS[st]?.label ?? st}</div>
          <div class="mp-mate-l mp-mate-d">${detail}</div>
        </div>
        <${Button} title="Scrie-i" icon="chat" size="sm" class="mp-write" label=${`Scrie-i lui ${B.firstName(p.name)}`} onClick=${write} />
      </div>
    </div>`;
  }

  // The same parts, for the web layout (js/web/map.js).
  B.MapParts = { useMapModel, Layers, Legend, TaskCard, IdleCard, MateCard, metres, zoneAt };
})();

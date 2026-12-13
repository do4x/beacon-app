// Web page, Hartă: on a wide screen the map is the page. The same parts as the phone screen (js/screens/map.js,
// B.MapParts) float over it as panels: top left the header and the crowd legend, bottom left the context card
// (my task / the crew / my zone / the colleague I picked), on the right the team list, beside it the controls.
(function () {
  const B = window.B;
  const html = B.html;
  const { useState, useEffect, useRef, useMemo, useLayoutEffect } = window.preactHooks;
  const { Icon, IconButton, Button, Avatar, Kicker, Search, Pills, Fig } = B;
  const A = B.actions;
  const cx = B.cx;
  const W = B.Web;
  const P = B.MapParts;

  if (!window.BEACON_ICONS.minus) Object.assign(window.BEACON_ICONS, { minus: [{ d: 'M5.2 12h13.6' }] });

  // Layout figures shared with css/web-map.css (set as custom properties on the root).
  const INSET = 20; // panels to the page edge
  const GAP = 16; // between a panel and what sits beside it
  const CTRL = 48; // the controls column
  const CARD_MAX = 176; // the tallest context card (a colleague, or a coordinator's task with its crew)
  const ROOMY = 1100; // page width from which the team list opens by itself
  const sizes = (w) => ({ col: 380, team: w < ROOMY ? 320 : 340 });

  // One word for the list ("Securitate · Central Stage"); the full role is on the colleague's card.
  const ROLE = { medical: 'Medic', securitate: 'Securitate', curatenie: 'Curățenie', bar_logistica: 'Bar', tehnic: 'Tehnician', coordonare: 'Coordonator' };
  const DEPT_PILL = { medical: 'Medical', securitate: 'Securitate', curatenie: 'Curățenie', bar_logistica: 'Bar', tehnic: 'Tehnic', coordonare: 'Coordonare' };
  const fold = (t = '') => String(t).normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
  const rowSel = (id) => `.wm-person[data-id="${id}"]`;

  // ------------------------------------------------------------------ team panel
  // Everyone on shift who is on the map, nearest first. Picking one is the same as tapping their pin.
  function Team({ m, onPick, onClose }) {
    const { s, myPos, mateId, crewIds, task, coordinator, teamCount } = m;
    const [q, setQ] = useState('');
    const [dept, setDept] = useState('all');
    const listRef = useRef(null);
    const pillsRef = useRef(null);

    const all = useMemo(() => {
      const list = (s.ops.people || [])
        .filter((p) => p.id !== s.meId && p.on_shift !== false && p.status !== 'offline' && p.last_gps?.x != null)
        .map((p) => {
          const zone = p.zone_name ?? P.zoneAt(p.last_gps)?.name ?? null;
          const role = ROLE[p.department] ?? B.deptMeta(p.department).name;
          return { p, zone, role, m: P.metres(myPos, p.last_gps), key: fold(`${p.name} ${role} ${B.deptMeta(p.department).name} ${zone ?? ''}`) };
        });
      return list.sort((a, b) => (a.m ?? 1e9) - (b.m ?? 1e9) || a.p.name.localeCompare(b.p.name, 'ro'));
    }, [s.ops.people, s.meId, myPos?.x, myPos?.y]); // eslint-disable-line react-hooks/exhaustive-deps

    const depts = Object.keys(B.DEPT).filter((d) => all.some((x) => x.p.department === d));
    const active = depts.includes(dept) ? dept : 'all';
    const needle = fold(q.trim());
    const shown = all.filter((x) => (active === 'all' || x.p.department === active) && (!needle || x.key.includes(needle)));
    const filtered = active !== 'all' || !!needle;

    // The colleague picked on the map is brought into view in the list.
    useEffect(() => {
      if (!mateId) return;
      listRef.current?.querySelector(rowSel(mateId))?.scrollIntoView({ block: 'nearest' });
    }, [mateId]);

    // Another search, filter or identity is another list: it starts from the top.
    useLayoutEffect(() => {
      if (listRef.current) listRef.current.scrollTop = 0;
    }, [needle, active, s.meId]);

    // The filter row scrolls sideways. With a mouse: the wheel moves it, as a trackpad would, and an arrow at
    // either end shows there is more and steps through it.
    const [more, setMore] = useState({ start: false, end: false });
    const pillRow = () => pillsRef.current?.querySelector('.pills');
    useEffect(() => {
      const el = pillRow();
      if (!el) return undefined;
      const sync = () => {
        const start = el.scrollLeft > 6;
        const end = el.scrollLeft < el.scrollWidth - el.clientWidth - 6;
        setMore((v) => (v.start === start && v.end === end ? v : { start, end }));
      };
      const onWheel = (e) => {
        if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return;
        el.scrollLeft += e.deltaY;
        e.preventDefault();
      };
      sync();
      el.addEventListener('scroll', sync, { passive: true });
      el.addEventListener('wheel', onWheel, { passive: false });
      const ro = new ResizeObserver(sync);
      ro.observe(el);
      return () => { el.removeEventListener('scroll', sync); el.removeEventListener('wheel', onWheel); ro.disconnect(); };
    }, [depts.length > 1]);
    const stepPills = (dir) => {
      const el = pillRow();
      if (!el) return;
      const calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      el.scrollBy({ left: dir * Math.max(140, el.clientWidth * 0.6), behavior: calm ? 'auto' : 'smooth' });
    };
    // The chosen filter is never left half under an arrow.
    useEffect(() => {
      const el = pillRow();
      const on = el?.querySelector('.pill[aria-pressed=true]');
      if (!on) return;
      const box = el.getBoundingClientRect();
      const r = on.getBoundingClientRect();
      const x0 = r.left - box.left + el.scrollLeft;
      const lo = x0 + r.width + 48 - el.clientWidth; // scrolled at least this far, its end is clear
      const hi = x0 - 48; // at most this far, its start is
      if (el.scrollLeft < lo) el.scrollLeft = lo;
      else if (el.scrollLeft > hi) el.scrollLeft = Math.max(0, hi);
    }, [active]);

    // One stop for Tab (the row last used, else the picked one, else the first); arrows, Home and End walk the list.
    const [cur, setCur] = useState(null);
    const stop = [cur, mateId].find((id) => id && shown.some((x) => x.p.id === id)) ?? shown[0]?.p.id ?? null;
    const onListKey = (e) => {
      const rows = [...listRef.current.querySelectorAll('.wm-person')];
      const i = rows.indexOf(document.activeElement);
      const to = e.key === 'ArrowDown' ? i + 1 : e.key === 'ArrowUp' ? i - 1 : e.key === 'Home' ? 0 : e.key === 'End' ? rows.length - 1 : null;
      if (to == null || !rows.length) return;
      e.preventDefault();
      rows[Math.max(0, Math.min(rows.length - 1, to))].focus();
    };

    const kind = task ? B.kind(task.type) : null;
    // As on the colleague's card: a coordinator's crew is on "my incident", a worker's on "my task".
    const crewWord = coordinator ? 'Pe incident' : 'Pe sarcina ta';
    const crewSaid = coordinator ? 'pe incidentul tău' : 'pe sarcina ta';
    return html`<aside class="wm-team glass" aria-label="Echipa în tură">
      <div class="wm-team-head">
        <div class="grow">
          <h2 class="wm-team-t">Echipă</h2>
          <div class="wm-team-s tnum" aria-live="polite">${filtered ? `${shown.length} din ${B.deN(teamCount, 'coleg', 'colegi')}` : teamCount ? `${B.deN(teamCount, 'coleg', 'colegi')} în tură` : 'Niciun coleg în tură'}</div>
        </div>
        <${IconButton} icon="close" label="Ascunde lista echipei" size=${36} iconSize=${17} onClick=${onClose} />
      </div>
      <div class="wm-team-tools">
        <div onKeyDown=${(e) => { if (e.key === 'Escape' && q) { e.stopPropagation(); setQ(''); } }}>
          <${Search} value=${q} onInput=${setQ} placeholder="Caută un coleg sau o zonă" label="Caută în echipă" />
        </div>
        ${depts.length > 1
          ? html`<div class=${cx('wm-team-pills', more.start && 'more-start', more.end && 'more-end')} ref=${pillsRef}>
              <${Pills} label="Departament" value=${active} onChange=${setDept}
                options=${[{ value: 'all', label: 'Toți' }, ...depts.map((d) => ({ value: d, label: DEPT_PILL[d] ?? B.deptMeta(d).name }))]} />
              ${more.start ? html`<button type="button" class="wm-pills-nav" tabindex="-1" aria-hidden="true" onClick=${() => stepPills(-1)}><${Icon} name="left" size=${15} stroke=${2.3} /></button>` : null}
              ${more.end ? html`<button type="button" class="wm-pills-nav end" tabindex="-1" aria-hidden="true" onClick=${() => stepPills(1)}><${Icon} name="right" size=${15} stroke=${2.3} /></button>` : null}
            </div>`
          : null}
      </div>
      <div class="wm-team-list" ref=${listRef} onKeyDown=${onListKey} role="group" aria-label="Colegi, cei mai aproape întâi">
        ${shown.map(({ p, zone, role, m: dist }) => {
          const st = p.status ?? 'offline';
          const crew = crewIds.has(p.id);
          const lead = crew && B.sel.roleOn(task, p.id) === 'coordinator';
          const [dv, du] = B.dist(dist);
          const sel = p.id === mateId;
          return html`<button key=${p.id} type="button" class=${cx('wm-person', crew && 'crew', crew && kind && `k-${kind}`)} data-id=${p.id} aria-pressed=${String(sel)} tabindex=${p.id === stop ? 0 : -1} onFocus=${() => setCur(p.id)}
              aria-label=${`${p.name}, ${[role, zone].filter(Boolean).join(', ')}, ${(B.STATUS[st]?.label ?? st).toLowerCase()}${dist != null ? `, la ${dv} ${du}` : ''}${crew ? `, ${lead ? 'te coordonează' : crewSaid}` : ''}. ${sel ? 'Ascunde detaliile.' : 'Arată pe hartă.'}`}
              onClick=${() => onPick(p.id)}>
            <${Avatar} name=${p.name} dept=${p.department} size=${40} status=${st} />
            <span class="grow">
              <span class="wm-person-n ellipsis">${p.name}</span>
              <span class="wm-person-s ellipsis" title=${zone ?? undefined}>${[crew ? (lead ? 'Te coordonează' : crewWord) : role, zone].filter(Boolean).join(' · ')}</span>
            </span>
            ${dist != null ? html`<span class="wm-person-d"><${Fig} v=${dv} u=${du} /></span>` : null}
          </button>`;
        })}
        ${shown.length
          ? null
          : html`<div class="wm-team-empty">
              <div class="t-headline">Niciun coleg găsit</div>
              <div class="t-foot c-2">${filtered ? 'Încearcă alt nume sau alt departament.' : 'Nimeni altcineva nu e în tură acum.'}</div>
              ${filtered ? html`<${Button} title="Arată toată echipa" variant="secondary" size="sm" onClick=${() => { setQ(''); setDept('all'); }} />` : null}
            </div>`}
      </div>
    </aside>`;
  }

  // ------------------------------------------------------------------ the page
  W.Pages.map = function MapPage({ active }) {
    const activeRef = useRef(active);
    activeRef.current = active;
    // Escape belongs to this page only while it is the one shown and nothing lies over it: a dialog or the demo
    // menu takes the key first (noted before they close, so one press closes one thing).
    const covered = useRef(false);
    useEffect(() => {
      const note = (e) => { if (e.key === 'Escape') covered.current = !!B.getState().sheet || !!document.querySelector('.web-pop'); };
      window.addEventListener('keydown', note, true);
      return () => window.removeEventListener('keydown', note, true);
    }, []);
    const m = P.useMapModel({ keys: () => activeRef.current && !covered.current && !B.getState().sheet });
    const { s, scheme, me, myPos, task, coordinator, route, map, heatOn, teamOn, heat, people, crew, crewRoutes, hotspots, marks } = m;
    const { myZone, crowd, spot, frame, reframe, mate, mateId, reveal, estimate, target, frameLabel, teamCount } = m;
    const { root, cardRef, layersOpen, setLayersOpen, openMate, closeMate, closeLayers, onTap } = m;

    const topRef = useRef(null);
    const api = useRef(null);
    const [zoomEdge, setZoomEdge] = useState(0);
    // The page's size and the two left blocks, measured: framing keeps the route clear of every panel.
    const [geo, setGeo] = useState({ w: 1176, h: 900, top: 196, bottom: 144 });
    useLayoutEffect(() => {
      const measure = () => {
        const el = root.current;
        if (!el || !el.clientHeight) return; // hidden page
        const t = topRef.current;
        const c = cardRef.current;
        const next = { w: el.clientWidth, h: el.clientHeight, top: t ? t.offsetTop + t.offsetHeight : 0, bottom: c ? el.clientHeight - c.offsetTop : 0 };
        setGeo((g) => (g.w === next.w && g.h === next.h && Math.abs(g.top - next.top) < 2 && Math.abs(g.bottom - next.bottom) < 2 ? g : next));
      };
      measure();
      const ro = new ResizeObserver(measure);
      [root.current, topRef.current, cardRef.current].forEach((el) => el && ro.observe(el));
      return () => ro.disconnect();
    }, []);

    // The team list: open where there is room for it, until I choose otherwise. It needs the team layer.
    const [panel, setPanel] = useState(null);
    const teamOpen = teamOn && (panel ?? geo.w >= ROOMY);
    const dims = sizes(geo.w);

    // Two clear rectangles between the panels: the column between the left blocks and the team list (preferred:
    // nothing ever grows into it), and the band between the legend and the context card.
    const right = (teamOpen ? INSET + dims.team + GAP : INSET) + CTRL + GAP;
    const left = INSET + dims.col;
    const pads = useMemo(
      () => [
        { top: 28, bottom: 28, left: left + GAP + 8, right },
        // Room for the tallest card, so a colleague's card opening never covers what was framed.
        { top: geo.top + GAP, bottom: Math.max(geo.bottom, INSET + CARD_MAX) + GAP, left: 28, right },
      ],
      [left, right, geo.top, geo.bottom],
    );
    // The sheet's side edges may slide under the panels, so what lies near them can be brought into the clear.
    const overscroll = useMemo(() => ({ top: 0, bottom: 0, left: left + GAP, right: teamOpen ? INSET + dims.team + GAP : 0 }), [left, teamOpen, dims.team]);

    // The list opening or closing changes the clear area: frame again, unless I have moved the map myself.
    const mounted = useRef(false);
    useEffect(() => {
      if (!mounted.current) { mounted.current = true; return; }
      if (api.current?.untouched()) A.setMap({ frameKey: (B.getState().map?.frameKey ?? 0) + 1 });
    }, [teamOpen]);

    // A demo scenario starts from a fresh snapshot (B.resetDemo, which is the only thing that replaces s.routes):
    // frame the map again, as on a first visit, even if the scenario shows the same task as before.
    const snapshot = useRef(s.routes);
    useEffect(() => {
      if (snapshot.current === s.routes) return;
      snapshot.current = s.routes;
      A.setMap({ frameKey: (B.getState().map?.frameKey ?? 0) + 1 });
    }, [s.routes]);

    // Keyboard, anywhere on the page: arrows move the map, + and − zoom. (Escape: useMapModel.)
    useEffect(() => {
      if (!active) return undefined;
      const onKey = (e) => {
        if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || B.getState().sheet) return;
        const t = e.target;
        if (t !== document.body && !root.current?.contains(t)) return;
        if (t.closest?.('input, textarea, select, [contenteditable="true"]')) return;
        const k = e.key;
        const step = e.shiftKey ? 240 : 90;
        const arrow = k === 'ArrowLeft' ? [step, 0] : k === 'ArrowRight' ? [-step, 0] : k === 'ArrowUp' ? [0, step] : k === 'ArrowDown' ? [0, -step] : null;
        if (arrow) {
          if (t.closest?.('.wm-team, .mp-layers, [role=radiogroup]')) return; // lists keep their own arrows
          api.current?.panBy(arrow[0], arrow[1]);
        } else if (k === '+' || k === '=') api.current?.zoomBy(1.5);
        else if (k === '-' || k === '_') api.current?.zoomBy(1 / 1.5);
        else return;
        e.preventDefault();
      };
      window.addEventListener('keydown', onKey);
      return () => window.removeEventListener('keydown', onKey);
    }, [active]);

    // A click outside the layers menu closes it (a click on the map already does, through onTap).
    useEffect(() => {
      if (!layersOpen) return undefined;
      const out = (e) => { if (!e.target.closest?.('.mp-layers-wrap, .map')) setLayersOpen(false); };
      document.addEventListener('pointerdown', out);
      return () => document.removeEventListener('pointerdown', out);
    }, [layersOpen]); // eslint-disable-line react-hooks/exhaustive-deps

    const pick = (id) => (id === mateId ? A.setMap({ mate: null }) : openMate(id, rowSel));
    const showTeam = () => { A.setMap({ team: true }); setPanel(true); };

    const context = task
      ? html`<${P.TaskCard} key=${task.id} task=${task} route=${route} coordinator=${coordinator} crew=${crew} onMate=${(id) => openMate(id, 'chip')} />`
      : me
        ? html`<${P.IdleCard} key="idle" me=${me} zone=${myZone} crowd=${crowd} spot=${spot} myPos=${myPos} onMe=${() => reframe('me')} onSpot=${() => { A.setMap({ heat: true }); reframe('spot'); }} />`
        : html`<div key="note" class="mp-card mp-note">
            <span class="t-callout c-2 grow">Contul ales nu mai există pe server. Alege altul din profil.</span>
            <${Button} title="Profil" variant="secondary" size="sm" onClick=${() => A.openSheet('profile')} />
          </div>`;

    // The panels come before the map in the DOM, so the keyboard reaches them before the many pins; the
    // controls before the long team list.
    return html`<div class=${cx('scr-map wm', teamOpen && 'team-open')} ref=${root} style=${{ '--wm-in': `${INSET}px`, '--wm-gap': `${GAP}px`, '--wm-col': `${dims.col}px`, '--wm-team': `${dims.team}px` }}>
      <div class="wm-tl" ref=${topRef}>
        <div class="mp-head glass">
          <h1 class="mp-title">Hartă</h1>
          <div class="head-kicker"><${Kicker} /></div>
        </div>
        ${heatOn ? html`<${P.Legend} heat=${heat} />` : null}
      </div>

      <div class="wm-bl mp-cardslot" ref=${cardRef}>
        ${mate ? html`<${P.MateCard} key=${mate.id} s=${s} p=${mate} me=${me} task=${task} coordinator=${coordinator} onClose=${closeMate} />` : context}
      </div>

      <div class="wm-ctrls">
        <div class="mp-layers-wrap">
          <${IconButton} icon="layers" label="Straturi" variant="glass" size=${CTRL} iconSize=${22} pressed=${layersOpen} onClick=${() => (layersOpen ? closeLayers() : setLayersOpen(true))} />
          ${layersOpen ? html`<${P.Layers} heatOn=${heatOn} teamOn=${teamOn} teamCount=${teamCount} />` : null}
        </div>
        <${IconButton} icon=${target && !coordinator ? 'route' : 'mapfit'} label=${frameLabel} variant="glass" size=${CTRL} iconSize=${22} onClick=${() => reframe(target ? 'auto' : 'all')} />
        ${myPos ? html`<${IconButton} icon="locate" label="Centrează pe mine" variant="glass" size=${CTRL} iconSize=${22} onClick=${() => reframe('me')} />` : null}
        <div class="wm-zoom glass" role="group" aria-label="Zoom">
          <button type="button" class="wm-zoom-b" aria-label="Mărește harta" disabled=${zoomEdge === 1} onClick=${() => api.current?.zoomBy(1.5)}><${Icon} name="plus" size=${20} stroke=${2} /></button>
          <button type="button" class="wm-zoom-b" aria-label="Micșorează harta" disabled=${zoomEdge === -1} onClick=${() => api.current?.zoomBy(1 / 1.5)}><${Icon} name="minus" size=${20} stroke=${2} /></button>
        </div>
      </div>

      ${teamOpen
        ? html`<${Team} m=${m} onPick=${pick} onClose=${() => setPanel(false)} />`
        : html`<button type="button" class="wm-teambtn glass" aria-label=${teamOn ? `Arată lista echipei, ${B.deN(teamCount, 'coleg', 'colegi')} în tură` : 'Arată echipa pe hartă și lista colegilor'} onClick=${showTeam}>
            <${Icon} name="users" size=${20} stroke=${1.9} />
            <span>Echipă</span>
            ${teamCount ? html`<span class="n tnum" aria-hidden="true">${teamCount}</span>` : null}
          </button>`}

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
        pad=${pads}
        overscroll=${overscroll}
        api=${api}
        onZoomEdge=${setZoomEdge}
        maxFit=${0.95}
        minBox=${[340, 300]}
        label=${m.label}
      />
    </div>`;
  };
})();

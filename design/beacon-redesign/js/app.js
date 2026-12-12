// The shell: theme, the phone (framed on wide screens, the whole page on phones), tabs, sheets, the new-task
// toast and the prototype panel. Port target: crowd-ops-mobile/App.js + src/ui/TabBar.js + TaskToast.js.
(function () {
  const B = window.B;
  const html = B.html;
  const { render } = window.preact;
  const { useState, useEffect, useRef } = window.preactHooks;
  const { Icon, KindBadge, Chip, Badge, Sheet, Screen, Empty } = B;
  const A = B.actions;
  const S = (B.Screens = B.Screens || {});
  const SH = (B.Sheets = B.Sheets || {});

  // ------------------------------------------------------------------ theme: Profile → Aspect, else the viewer
  const systemScheme = () => {
    const forced = document.documentElement.getAttribute('data-theme');
    if (forced === 'dark' || forced === 'light') return forced;
    return window.matchMedia?.('(prefers-color-scheme: dark)').matches ? 'dark' : 'light';
  };
  B.setState({ systemScheme: systemScheme() });
  window.matchMedia?.('(prefers-color-scheme: dark)').addEventListener?.('change', () => B.setState({ systemScheme: systemScheme() }));
  const themeObserver = new MutationObserver(() => B.setState({ systemScheme: systemScheme() }));
  themeObserver.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme'] });
  B.useScheme = () => B.useStore((s) => (s.themeMode === 'system' ? s.systemScheme : s.themeMode));

  // ------------------------------------------------------------------ tabs
  const TABS = [
    { key: 'task', label: 'Sarcină', icon: 'task', hash: 'sarcina' },
    { key: 'map', label: 'Hartă', icon: 'map', hash: 'harta' },
    { key: 'chat', label: 'Chat', icon: 'chat', hash: 'chat' },
    { key: 'assistant', label: 'Asistent', icon: 'spark', hash: 'asistent' },
  ];

  // Floating glass bar with a lens that springs to the active tab.
  // `only`: the one screen this phone shows (the dashboard's four phones); else the active tab.
  function TabBar({ only }) {
    const s = B.useStore((x) => ({ tab: only ?? x.tab, tasks: (only ?? x.tab) === 'task' ? 0 : B.sel.myTasks(x).length, unread: B.sel.unread(x) }));
    const i = Math.max(0, TABS.findIndex((t) => t.key === s.tab));
    const badges = { task: s.tasks, chat: s.unread };
    return html`<nav class="tabbar" role="tablist" aria-label="Secțiuni">
      <span class="tab-lens" style=${{ transform: `translateX(${i * 100}%)` }}></span>
      ${TABS.map((t) => html`<button key=${t.key} type="button" role="tab" class="tab" aria-selected=${String(t.key === s.tab)} onClick=${() => A.setTab(t.key)}>
        <${Icon} name=${t.icon} size=${24} stroke=${t.key === s.tab ? 2 : 1.8} />
        <span>${t.label}</span>
        ${badges[t.key] ? html`<span class="badge">${badges[t.key] > 99 ? '99+' : badges[t.key]}</span>` : null}
      </button>`)}
    </nav>`;
  }

  // ------------------------------------------------------------------ new-task toast
  // Drops from the top edge and leaves the same way: flick it up to put it away, tap to open the task.
  function Toast() {
    const toast = B.useStore((x) => x.toast);
    const [on, setOn] = useState(false);
    const [shown, setShown] = useState(null);
    const [dy, setDy] = useState(0);
    const g = useRef(null);
    const timer = useRef(0);
    useEffect(() => {
      if (toast) {
        setShown(toast);
        const id = requestAnimationFrame(() => requestAnimationFrame(() => setOn(true)));
        arm();
        return () => cancelAnimationFrame(id);
      }
      setOn(false);
    }, [toast?.id]); // eslint-disable-line react-hooks/exhaustive-deps
    function arm() {
      clearTimeout(timer.current);
      timer.current = setTimeout(() => A.dismissToast(), 6500);
    }
    if (!shown) return null;
    const down = (e) => { e.currentTarget.setPointerCapture?.(e.pointerId); clearTimeout(timer.current); g.current = { y0: e.clientY, moved: false }; };
    const move = (e) => { if (!g.current) return; const d = e.clientY - g.current.y0; if (Math.abs(d) > 4) g.current.moved = true; setDy(Math.min(18, d)); };
    const up = () => {
      if (!g.current) return;
      const { moved } = g.current;
      g.current = null;
      if (dy < -28) A.dismissToast();
      else if (!moved) { A.focus(shown.id); A.dismissToast(); }
      else arm();
      setDy(0);
    };
    return html`<div class=${B.cx('toast', on && 'on', dy && 'dragging')} style=${{ '--drag': `${dy}px` }} role="alert" aria-live="assertive"
        onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}
        tabindex="0" onKeyDown=${(e) => { if (e.key === 'Enter') { A.focus(shown.id); A.dismissToast(); } if (e.key === 'Escape') A.dismissToast(); }}>
      <${KindBadge} kind=${shown.kind} size=${42} solid />
      <div class="grow">
        <div class="toast-t">${shown.title}</div>
        <div class="toast-s ellipsis">${shown.body}</div>
      </div>
      ${shown.urgent ? html`<${Chip} label="Urgent" kind="crit" dot live />` : html`<${Icon} name="right" size=${18} stroke=${2} style="opacity:.6" />`}
    </div>`;
  }

  // ------------------------------------------------------------------ sheets
  function SheetHost() {
    const sheet = B.useStore((x) => x.sheet);
    return html`${Object.entries(SH).map(([name, C]) => html`<${C} key=${name} open=${sheet?.name === name} onClose=${A.closeSheet} ...${(sheet?.name === name && sheet.props) || {}} />`)}`;
  }

  // Four phones: a sheet opens in the phone it was asked from.
  function OnlySheets({ tab }) {
    const here = B.useStore((x) => (x.sheetTab ?? 'task') === tab);
    return here ? html`<${SheetHost} />` : null;
  }

  // Stubs until a screen file registers itself (each lives in js/screens/*.js).
  const stub = (title, icon) => () => html`<${Screen} title=${title} kicker=${html`<${B.Kicker} />`}><${Empty} icon=${icon} title="În lucru" detail="Ecranul acesta vine în pasul următor." /></${Screen}>`;
  S.map ??= stub('Hartă', 'map');
  S.chat ??= stub('Chat', 'chat');
  S.assistant ??= stub('Asistent', 'spark');
  const stubSheet = (title) => (p) => html`<${Sheet} open=${p.open} onClose=${p.onClose} title=${title}><${Empty} icon="info" title="În lucru" /></${Sheet}>`;
  SH.profile ??= stubSheet('Profil');
  SH.report ??= stubSheet('Raportează');
  SH.newdm ??= stubSheet('Mesaj nou');

  // ------------------------------------------------------------------ the app
  // ------------------------------------------------------------------ the current Expo design, for comparison
  // Screenshots of crowd-ops-mobile (web export, same simulated night) in reference/before/.
  function beforeName(s, scheme) {
    const dark = scheme === 'dark';
    if (s.sheet?.name === 'profile') return ['08-profile-sheet', 'Profil'];
    if (s.sheet?.name === 'report') return ['09-report-sheet', 'Raportează'];
    if (s.tab === 'map') return dark ? ['12-map-dark', 'Hartă'] : ['04-map-heat', 'Hartă'];
    if (s.tab === 'chat') return s.openChannel ? ['06-chat-thread', 'Conversație'] : dark ? ['13-chat-dark', 'Chat'] : ['05-chat-list', 'Chat'];
    if (s.tab === 'assistant') return ['07-assistant', 'Asistent'];
    if (!B.sel.task(s)) return ['10-task-idle', 'Sarcină'];
    return dark ? ['11-task-dark', 'Sarcină'] : ['01-task-active', 'Sarcină'];
  }
  function BeforeShot() {
    const s = B.useStore((x) => x);
    const scheme = B.useScheme();
    if (!s.compare) return null;
    const [name, title] = beforeName(s, scheme);
    return html`<div class="before-shot" role="img" aria-label=${`Designul actual: ${title}`} title="Clic pentru redesign" onClick=${() => B.setState({ compare: false })}>
      <img src=${`reference/before/${name}.png`} alt="" draggable="false" />
    </div>`;
  }

  function App({ framed, only }) {
    const s = B.useStore((x) => ({ tab: only ?? x.tab, openChannel: x.openChannel }));
    const compare = B.useStore((x) => !!x.compare);
    const scheme = B.useScheme();
    const [visited, setVisited] = useState(() => new Set([s.tab]));
    if (!visited.has(s.tab)) setVisited(new Set(visited).add(s.tab));

    // #sarcina, #harta, #chat, #asistent
    useEffect(() => {
      const t = TABS.find((x) => x.key === s.tab);
      if (!B.live && t && location.hash !== `#${t.hash}`) try { history.replaceState(null, '', `#${t.hash}`); } catch (e) { /* sandboxed */ }
    }, [s.tab]);

    useEffect(() => { document.querySelector('meta[name=theme-color]')?.setAttribute('content', scheme === 'dark' ? '#0A0B0F' : '#F3F3F5'); }, [scheme]);

    return html`<div class=${`app theme-${scheme}`} data-tab=${s.tab}>
      ${TABS.map((t) => (visited.has(t.key) ? html`<section key=${t.key} class="screen" hidden=${t.key !== s.tab} aria-hidden=${t.key !== s.tab ? 'true' : undefined}>${html`<${S[t.key]} />`}</section>` : null))}
      ${s.tab === 'chat' && s.openChannel ? null : html`<div class="edge-fade" aria-hidden="true"></div><${TabBar} only=${only} />`}
      ${only ? html`<${OnlySheets} tab=${only} />` : html`<${SheetHost} />`}
      ${!only || only === 'task' ? html`<${Toast} />` : null}
      ${framed ? html`<${BeforeShot} />` : null}
      ${framed && !compare ? html`<div class="home-ind" style=${{ color: scheme === 'dark' ? '#FFF' : '#000' }}></div>` : null}
    </div>`;
  }

  // ------------------------------------------------------------------ prototype panel (wide screens)
  const D = window.BEACON_DATA || {};
  const MY_TASK = () => B.sel.task(B.getState());
  function setupIdle(status) {
    B.resetDemo();
    const s = B.getState();
    const unreadBroadcast = (id) => (s.messages[B.BROADCAST_ID] || []).some((m) => m.author_id !== id && m.kind !== 'system' && !m.read_by?.[id]);
    const free = s.ops.people.filter((p) => p.role !== 'coordinator' && p.on_shift && p.status === 'liber' && !(p.active_task_ids || []).length && !B.sel.myTasks({ ...s, meId: p.id }).length);
    const pick = free.find((p) => unreadBroadcast(p.id) && (D.demoIdentities || []).includes(p.id)) || free.find((p) => unreadBroadcast(p.id)) || free[0];
    if (pick) A.switchMe(pick.id);
    if (status) A.setStatus(status);
  }
  B.SCENARIOS = [
    { id: 'activ', group: 'Sarcină', title: 'Sarcină urgentă', sub: 'Medic, primul pas', kind: 'medical', run: () => B.resetDemo() },
    { id: 'drum', group: 'Sarcină', title: 'Pe drum, apoi rezolvat', sub: 'Glisează pentru a închide', kind: 'medical', run: () => { B.resetDemo(); const t = MY_TASK(); if (t) B.setState((s) => ({ steps: { ...s.steps, [t.id]: 2 } })); } },
    { id: 'coord', group: 'Sarcină', title: 'Coordonator', sub: 'Supervizează incidentul', kind: 'coordonare', run: () => { B.resetDemo(); const t = MY_TASK(); const c = t?.assignees.find((a) => a.role === 'coordinator'); if (c) { A.switchMe(c.staff_id); B.setState({ focusId: t.id }); } } },
    { id: 'liber', group: 'Sarcină', title: 'Liber, fără sarcină', sub: 'Tura, starea, anunț nou', kind: 'ok', run: () => setupIdle() },
    { id: 'pauza', group: 'Sarcină', title: 'În pauză', sub: 'Dispecerul te sare', kind: 'neutral', run: () => setupIdle('pauza') },
    { id: 'nou', group: 'Sarcină', title: 'Sosește o sarcină nouă', sub: 'Banner, vibrație, tab', kind: 'copil_pierdut', run: () => setupIdle() || setTimeout(() => A.simulateTask(), 500) },
    { id: 'harta', group: 'Ecrane', title: 'Hartă și aglomerație', sub: 'Traseu, echipă, densitate', kind: 'me', run: () => { B.resetDemo(); A.setTab('map'); } },
    { id: 'chat', group: 'Ecrane', title: 'Chat', sub: 'Canale după tip', kind: 'securitate', run: () => { B.resetDemo(); A.setTab('chat'); } },
    { id: 'incident', group: 'Ecrane', title: 'Conversația incidentului', sub: 'Echipa și coordonatorul', kind: 'medical', run: () => { B.resetDemo(); const t = MY_TASK(); if (t?.channel_id) A.goToChannel(t.channel_id); } },
    { id: 'dm', group: 'Ecrane', title: 'Mesaj direct', sub: 'Trimis, citit, răspuns', kind: 'me', run: () => { B.resetDemo(); const t = MY_TASK(); const c = t?.assignees.find((a) => a.role === 'coordinator'); A.dm(c?.staff_id ?? 'stf-003'); } },
    { id: 'anunt', group: 'Ecrane', title: 'Anunțuri', sub: '„Am citit” și confirmări', kind: 'brand', run: () => { B.resetDemo(); A.goToChannel(B.BROADCAST_ID); } },
    { id: 'asistent', group: 'Ecrane', title: 'Asistent', sub: 'Răspunsuri și acțiuni', kind: 'brand', run: () => { B.resetDemo(); A.setTab('assistant'); B.preloadAssistant?.(); } },
    { id: 'profil', group: 'Foi', title: 'Profil', sub: 'Stare, aspect, cont de test', kind: 'neutral', run: () => { B.resetDemo(); A.openSheet('profile'); } },
    { id: 'raport', group: 'Foi', title: 'Raportează un incident', sub: 'Tip, detalii, urgent', kind: 'crit', run: () => { B.resetDemo(); A.openSheet('report'); } },
  ];

  function Panel() {
    const mode = B.useStore((x) => x.themeMode);
    const compare = B.useStore((x) => x.compare);
    const scheme = B.useScheme();
    const groups = [...new Set(B.SCENARIOS.map((x) => x.group))];
    return html`<aside class=${`panel theme-${scheme}`} style="background:none;color:var(--page-ink)" aria-label="Prototip">
      <div>
        <h1>Beacon</h1>
        <p>Redesign pentru aplicația de staff NIBIRU. Totul e clicabil: alege o situație sau folosește aplicația direct.</p>
      </div>
      ${groups.map((gname) => html`<div class="group" key=${gname}>
        <h2>${gname}</h2>
        ${B.SCENARIOS.filter((x) => x.group === gname).map((x) => html`<button key=${x.id} type="button" class="scn" onClick=${x.run}>
          <span class=${`dot app-dot k-${x.kind}`}></span>
          <span class="grow">${x.title}<small>${x.sub}</small></span>
        </button>`)}
      </div>`)}
      <div class="group">
        <h2>Comparație</h2>
        <div class="seg3 seg2" role="group" aria-label="Comparație">
          ${[[false, 'Redesign'], [true, 'Design actual']].map(([v, l]) => html`<button key=${l} type="button" aria-pressed=${String(!!compare === v)} onClick=${() => B.setState({ compare: v })}>${l}</button>`)}
        </div>
        <p class="note" style="margin:2px 0 0">Aceeași seară simulată, capturată din aplicația Expo de acum, pe ecranul pe care ești.</p>
      </div>
      <div class="group">
        <h2>Aspect (ca în Profil)</h2>
        <div class="seg3" role="group" aria-label="Aspect">
          ${[['system', 'Sistem'], ['light', 'Luminos'], ['dark', 'Întunecat']].map(([v, l]) => html`<button key=${v} type="button" aria-pressed=${String(mode === v)} onClick=${() => A.setTheme(v)}>${l}</button>`)}
        </div>
      </div>
      <p class="note">Date simulate, capturate de la serverul Beacon rulat local. Nicio acțiune nu pleacă spre un server real.</p>
    </aside>`;
  }

  // ------------------------------------------------------------------ the dashboard (B.live): the four screens side by side
  function Wall({ scale }) {
    const scheme = B.useScheme();
    const s = B.useStore((x) => ({ pulse: x.pulse, online: x.online }));
    return html`<div class="wall">
      <header class="wall-bar">
        <h1>Beacon</h1>
        <p>${s.online === false ? 'Conexiune întreruptă. Încercăm să ne reconectăm.' : 'Date simulate · în timp real'}</p>
        <a class="wall-link" href="/operatiuni">Alerte, camere și semnale</a>
      </header>
      <div class="wall-phones" style=${{ gap: `${24 * scale}px` }}>
        ${TABS.map((t) => {
          const use = () => B.getState().tab !== t.key && B.setState({ tab: t.key });
          return html`<div key=${t.key} class="device-wrap" style=${{ width: 414 * scale, height: 868 * scale }} onPointerDownCapture=${use} onFocusCapture=${use}>
            <div class=${`device theme-${scheme}${s.pulse?.tab === t.key ? ' pulse' : ''}`} key=${t.key} style=${{ transform: `scale(${scale})` }}>
              <${App} framed=${true} only=${t.key} />
            </div>
          </div>`;
        })}
      </div>
    </div>`;
  }

  // ------------------------------------------------------------------ stage: frame + scale, or the bare page
  function Stage() {
    const measure = () => {
      const w = window.innerWidth;
      const h = window.innerHeight;
      const framed = w >= 560 && h >= 600;
      if (B.live && w >= 1000 && h >= 500) return { wall: true, scale: Math.min(1, (h - 84) / 868, (w - 48) / (4 * 414 + 3 * 24)) };
      const panel = framed && !B.live && w >= 980;
      const scale = framed ? Math.min(1, (h - 40) / 868, (w - 48 - (panel ? 356 : 0)) / 414) : 1;
      return { framed, panel, scale };
    };
    const [m, setM] = useState(measure);
    useEffect(() => {
      const on = () => setM(measure());
      window.addEventListener('resize', on);
      return () => window.removeEventListener('resize', on);
    }, []);
    const scheme = B.useScheme();
    const compare = B.useStore((x) => !!x.compare);
    if (m.wall) return html`<${Wall} scale=${m.scale} />`;
    if (!m.framed) return html`<div class="stage bare"><${App} framed=${false} /></div>`;
    return html`<div class="stage">
      ${m.panel ? html`<${Panel} />` : null}
      <div class="device-wrap" style=${{ width: 414 * m.scale, height: 868 * m.scale }}>
        <div class=${`device theme-${scheme}${compare ? ' comparing' : ''}`} style=${{ transform: `scale(${m.scale})` }}>
          <${App} framed=${true} />
        </div>
      </div>
    </div>`;
  }

  // Start on the tab in the hash (#harta …).
  const fromHash = () => TABS.find((t) => `#${t.hash}` === location.hash);
  if (fromHash()) B.setState({ tab: fromHash().key });
  window.addEventListener('hashchange', () => { const t = fromHash(); if (t && t.key !== B.getState().tab) B.setState({ tab: t.key, openChannel: null }); });

  const start = () => {
    const root = document.getElementById('root');
    root.textContent = ''; // the loading line
    render(html`<${Stage} />`, root);
  };
  if (B.ready) B.ready.then(start);
  else start();
})();

// Profil: who this phone belongs to, the shift and the state the dispatcher sees, the app's look, and the demo
// tools (another test account, a task on demand, start over). Port of crowd-ops-mobile/src/components/ProfileSheet.js,
// opened from the avatar on Sarcină: B.actions.openSheet('profile').
(function () {
  const B = window.B;
  const html = B.html;
  const { useState, useEffect, useRef, useMemo } = window.preactHooks;
  const { Icon, Button, Chip, KindBadge, Avatar, Segmented, List, Row, Notice, Sheet } = B;
  const A = B.actions;

  B.Sheets = B.Sheets || {};

  // The identities the demo script uses (README): a medic, a guard, a zone coordinator, the head coordinator.
  const DEMO_IDS = ['stf-021', 'stf-008', 'stf-003', 'stf-001'];

  const HINT = {
    liber: 'Primești sarcini noi de la dispecer.',
    ocupat: 'Ai atins numărul maxim de sarcini. Redevii liber când închizi sarcina.',
    pauza: 'În pauză nu primești sarcini noi. Colegii din zonă le preiau.',
  };

  // The web version (web.html sets BEACON_WEB) is not on a phone: it names the system and leaves the vibration out.
  const WEB = !!window.BEACON_WEB;
  const themeHint = (mode, scheme) =>
    mode === 'light' ? `Mereu luminos, indiferent de ${WEB ? 'sistem' : 'telefon'}.` : mode === 'dark' ? `Mereu întunecat, indiferent de ${WEB ? 'sistem' : 'telefon'}.` : `Urmează setarea ${WEB ? 'sistemului' : 'telefonului'} (acum ${scheme === 'dark' ? 'întunecat' : 'luminos'}).`;

  // On the web "Sistem" is a computer's setting: it shows a screen, not a phone (same parts format as js/icons.js).
  if (WEB && !window.BEACON_ICONS.monitor) Object.assign(window.BEACON_ICONS, { monitor: [{ d: 'M5 4.8h14c.8 0 1.4.6 1.4 1.4v8.4c0 .8-.6 1.4-1.4 1.4H5c-.8 0-1.4-.6-1.4-1.4V6.2c0-.8.6-1.4 1.4-1.4Z' }, { d: 'M12 16v3.6M8.6 19.6h6.8' }] });
  const THEMES = [
    { value: 'system', label: 'Sistem', icon: WEB ? 'monitor' : 'phone' },
    { value: 'light', label: 'Luminos', icon: 'sun' },
    { value: 'dark', label: 'Întunecat', icon: 'moon' },
  ];

  // A short tap on Android; the browser refuses it before the first touch, so ask only after one.
  const buzz = (ms = 10) => {
    try {
      if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms);
    } catch (e) {
      /* not allowed in this frame */
    }
  };

  // "Medic · Medical · Central Stage": the role, the department when the role does not already say it, the zone.
  function roleParts(p, withZone = true) {
    if (!p) return [];
    const parts = [];
    if (p.role === 'coordinator') parts.push(p.coordinator_level === 'head' ? 'Coordonator șef' : 'Coordonator de zonă');
    else if (!p.department) parts.push('Angajat');
    else {
      const dept = B.deptMeta(p.department).name;
      const word = B.ROLE_WORD[p.department];
      if (word) parts.push(word);
      if (!word || !word.toLowerCase().includes(dept.toLowerCase())) parts.push(dept);
    }
    if (withZone && p.zone_name) parts.push(p.zone_name);
    return parts;
  }

  // A "a · b · c" line that only breaks between its parts ("Coordonator șef ·" / "Piațeta NIBIRU & Space Theatre"),
  // never inside a zone name; a part longer than the line still wraps on its own.
  const Parts = ({ parts, class: cls }) =>
    html`<span class=${B.cx('sh-parts', cls)}>${parts.map((t, i) => html`<span key=${i}>${t}${i < parts.length - 1 ? ' ·' : ''}</span>${i < parts.length - 1 ? ' ' : null}`)}</span>`;

  const isOff = (p) => p.on_shift === false || p.status === 'offline';

  // Zone ids -> names, from the ops snapshot or the map's zone list.
  function zoneNames(zones) {
    const m = new Map();
    for (const z of window.BEACON_DATA?.zones ?? []) if (z?.id) m.set(z.id, z.name);
    for (const z of zones ?? []) if (z?.id) m.set(z.id, z.name);
    return m;
  }

  // Shift progress on the demo clock.
  function shiftOf(p, now) {
    const start = Date.parse(p?.shift?.start ?? '');
    const end = Date.parse(p?.shift?.end ?? '');
    if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
    return {
      start: p.shift.start,
      end: p.shift.end,
      progress: Math.min(1, Math.max(0, (now - start) / (end - start))),
      before: now < start,
      after: now >= end,
      left: Math.max(0, Math.round((end - now) / 60000)),
      until: Math.max(0, Math.round((start - now) / 60000)),
    };
  }

  // 320 -> "5h 20min" with the units set small, like the shift ring on Sarcină.
  function Dur({ min }) {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return html`<span class="tnum">${h ? html`${h}<span class="unit">h</span> ` : null}${m}<span class="unit">min</span></span>`;
  }
  const spoken = (min) => {
    const h = Math.floor(min / 60);
    const m = min % 60;
    return [h ? B.deN(h, 'oră', 'ore') : null, m || !h ? B.deN(m, 'minut', 'minute') : null].filter(Boolean).join(' și ');
  };

  // B.Sheet takes the focus when it opens. Keep Tab inside the sheet (the screen behind is under the scrim) and
  // give the focus back to whatever opened it when it closes.

  // Whether the sheet's body is scrolled away from its top (content slides under the title: fade it there).
  function useScrolled(node) {
    const [scrolled, setScrolled] = useState(false);
    useEffect(() => {
      const body = node?.closest('.sheet-body');
      if (!body) return undefined;
      const check = () => setScrolled(body.scrollTop > 2);
      check();
      body.addEventListener('scroll', check, { passive: true });
      return () => body.removeEventListener('scroll', check);
    }, [node]);
    return scrolled;
  }

  // ------------------------------------------------------------------ who
  function Who({ me, meId }) {
    const st = me ? (isOff(me) ? 'offline' : me.status ?? 'offline') : null;
    return html`<div class="sh-who">
      <${Avatar} name=${me?.name ?? '?'} dept=${me?.department} size=${76} status=${st} ring />
      <h3 class="t-title2 sh-name">${me?.name ?? 'Cont necunoscut'}</h3>
      ${me
        ? html`<${Parts} parts=${roleParts(me)} class="t-callout c-2 sh-role" />`
        : html`<p class="t-callout c-2 sh-role">${meId} nu mai există pe server. Alege un cont de test mai jos.</p>`}
      ${st ? html`<span class="sh-sr">Stare: ${B.STATUS[st]?.label ?? st}</span>` : null}
    </div>`;
  }

  // ------------------------------------------------------------------ today: shift left, figures
  function Today({ me, active }) {
    B.useTick(30000);
    const sh = shiftOf(me, B.now());
    const k = isOff(me) || me.status === 'pauza' ? 'neutral' : me.status === 'ocupat' ? 'warn' : 'ok';
    const target = sh && !sh.before ? sh.progress : 0;
    const [w, setW] = useState(0);
    useEffect(() => {
      const id = requestAnimationFrame(() => requestAnimationFrame(() => setW(target)));
      return () => cancelAnimationFrame(id);
    }, [Math.round(target * 1000)]); // eslint-disable-line react-hooks/exhaustive-deps

    const done = me.stats?.tasks_done ?? 0;
    // The prototype store does not count tasks it hands out, so "primite" never reads below done + open.
    const received = Math.max(me.stats?.tasks_received ?? 0, done + active);

    let figure;
    let valueText;
    if (!sh) {
      figure = html`<span class="sh-today-none">Fără tură în program</span>`;
      valueText = 'Fără tură';
    } else if (sh.before) {
      figure = html`<${Dur} min=${sh.until} /><span class="sh-today-l">până începe</span>`;
      valueText = `Tura începe peste ${spoken(sh.until)}`;
    } else if (sh.after) {
      figure = html`<span class="sh-today-none">Tura s-a încheiat</span>`;
      valueText = 'Tura s-a încheiat';
    } else {
      figure = html`<${Dur} min=${sh.left} /><span class="sh-today-l">rămase</span>`;
      valueText = `${spoken(sh.left)} rămase din tură`;
    }

    return html`<section class="card sh-today" aria-label="Tura ta">
      <div class="sh-today-h">
        <${Icon} name="clock" size=${16} stroke=${2} />
        <span>${sh ? `Tura · ${B.clockTime(sh.start)}–${B.clockTime(sh.end)}` : 'Tura'}</span>
      </div>
      <div class="t-metric sh-today-v">${figure}</div>
      ${sh
        ? html`<div class=${B.cx('sh-bar', `k-${k}`)} role="progressbar" aria-label="Cât a trecut din tură" aria-valuemin="0" aria-valuemax="100" aria-valuenow=${Math.round(target * 100)} aria-valuetext=${valueText}>
            <span style=${{ width: `${(w * 100).toFixed(1)}%` }}></span>
          </div>`
        : null}
      <div class="stats sh-stats">
        <div><div class="stat-v">${done}</div><div class="stat-l">rezolvate</div></div>
        <div><div class="stat-v">${received}</div><div class="stat-l">primite</div></div>
        <div><div class="stat-v">${active}</div><div class="stat-l">active acum</div></div>
      </div>
    </section>`;
  }

  // ------------------------------------------------------------------ state: Liber / Pauză, end of shift, coordinators
  function OffShift({ me, saving, pick }) {
    const sh = shiftOf(me, B.now());
    const before = sh?.before;
    return html`<div class="card flush">
      <div class="sh-off">
        <span class="row-ic neutral"><${Icon} name="moon" size=${20} /></span>
        <div class="grow">
          <div class="row-t">În afara turei</div>
          <div class="row-s">${before ? `Tura începe la ${B.clockTime(sh.start)}` : 'Nu primești sarcini'}</div>
        </div>
        <${Button} title=${before ? 'Încep tura' : 'Reiau tura'} size="sm" loading=${saving === 'liber'} onClick=${() => pick('liber')} />
      </div>
    </div>`;
  }

  const EndShift = ({ saving, pick }) =>
    html`<${Row} icon="logout" neutral title="Închei tura" sub="Nu mai primești sarcini noi" chevron=${false} busy=${saving === 'offline'} onClick=${() => pick('offline')} />`;

  function Availability({ me, saving, pick }) {
    const value = me.status === 'pauza' ? 'pauza' : 'liber';
    const options = [
      { value: 'liber', label: me.status === 'ocupat' ? 'Ocupat' : 'Liber' },
      { value: 'pauza', label: 'Pauză' },
    ];
    return html`<div class="card flush">
      <div class="sh-split">
        <${Segmented} label="Stare" value=${value} options=${options} onChange=${pick} />
        <p class="sh-hint" aria-live="polite">${HINT[me.status] ?? HINT.liber}</p>
      </div>
      <${EndShift} saving=${saving} pick=${pick} />
    </div>`;
  }

  // Coordinators: the level is under the name already, so the card says what they watch over. They can take a
  // break like anyone (the original offers Pauză to everyone), with the Sarcină screen's words for it. On a break
  // the dispatcher stops routing "altele" tasks to them, but still adds them to urgent incidents and escalations
  // (apps/server/src/staff/dispatch.ts: zoneCoordinator / headCoordinator ignore the status), so the row says so.
  function Coordinator({ me, zones, saving, pick }) {
    const names = useMemo(() => zoneNames(zones), [zones]);
    const mine = (me.coordinator_zone_ids ?? []).map((id) => names.get(id) ?? id);
    const head = me.coordinator_level === 'head';
    const paused = me.status === 'pauza';
    const title = head ? 'Supervizezi tot festivalul' : mine.length ? `Supervizezi ${mine.length === 1 ? 'o zonă' : B.deN(mine.length, 'zonă', 'zone')}` : 'Nicio zonă alocată';
    const sub = head && mine.length > 1 ? `Toate cele ${B.deN(mine.length, 'zonă', 'zone')}` : null;
    return html`<div class="card flush">
      <div class="sh-split">
        <div class="sh-coord">
          <${KindBadge} kind="coordonare" icon="eye" size=${40} />
          <div class=${B.cx('grow', !sub && 'sh-coord-solo')}>
            <div class="row-t">${title}</div>
            ${sub ? html`<div class="row-s">${sub}</div>` : null}
            ${!head && mine.length ? html`<div class="sh-zones" role="list" aria-label="Zonele tale">${mine.map((z) => html`<span key=${z} role="listitem"><${Chip} label=${z} tone="plain" /></span>`)}</div>` : null}
            <p class="sh-hint sh-coord-hint">Ești adăugat automat pe incidentele urgente și pe escaladări${head || !mine.length ? '' : ' din zonele tale'}.</p>
          </div>
        </div>
      </div>
      ${paused
        ? html`<${Row} icon="check" neutral title="Revin la lucru" sub="Ești în pauză. Primești doar urgențe și escaladări." chevron=${false} busy=${saving === 'liber'} onClick=${() => pick('liber')} />`
        : html`<${Row} icon="coffee" neutral title="Iau o pauză" sub="Primești doar urgențe și escaladări" chevron=${false} busy=${saving === 'pauza'} onClick=${() => pick('pauza')} />`}
      <${EndShift} saving=${saving} pick=${pick} />
    </div>`;
  }

  // ------------------------------------------------------------------ test accounts
  // In the department groups the heading already names the team, so the line keeps only what differs.
  function Person({ p, current, onPick, grouped }) {
    const parts = [...(grouped ? [...(p.role === 'coordinator' ? roleParts(p, false) : []), p.zone_name] : roleParts(p)), p.on_shift === false ? 'în afara turei' : null].filter(Boolean);
    return html`<button type="button" class="row sh-person" aria-current=${current ? 'true' : undefined} aria-label=${`${p.name}, ${parts.join(', ')}${current ? ', contul curent' : ''}`} onClick=${() => onPick(p)}>
      <${Avatar} name=${p.name} dept=${p.department} size=${40} />
      <span class="grow">
        <span class="row-t sh-block">${p.name}</span>
        <${Parts} parts=${parts} class="row-s sh-block" />
      </span>
      ${current ? html`<span class="row-end"><${Icon} name="check" size=${20} stroke=${2.4} class="sh-check" /></span>` : null}
    </button>`;
  }

  function Accounts({ people, meId, onClose }) {
    const [all, setAll] = useState(false);
    const ids = window.BEACON_DATA?.demoIdentities?.length ? window.BEACON_DATA.demoIdentities : DEMO_IDS;
    const demo = ids.map((id) => people.find((p) => p.id === id)).filter(Boolean);
    const meP = people.find((p) => p.id === meId);
    const short = meP && !demo.includes(meP) ? [meP, ...demo] : demo;
    const groups = useMemo(() => {
      const order = Object.keys(B.DEPT);
      const m = new Map();
      for (const p of people) {
        if (!m.has(p.department)) m.set(p.department, []);
        m.get(p.department).push(p);
      }
      const at = (d) => (order.includes(d) ? order.indexOf(d) : order.length);
      return [...m.entries()].sort(([a], [b]) => at(a) - at(b));
    }, [people]);
    // Switching identity also closes the sheet (store.js switchMe); picking yourself only closes it.
    const pick = (p) => {
      buzz();
      if (p.id === meId) onClose?.();
      else A.switchMe(p.id);
    };
    return html`<${List} class="sh-accounts">
      ${all
        ? groups.map(([d, list]) => html`<div key=${d} class="sh-group" role="group" aria-label=${B.deptMeta(d).name}>
            <div class="sh-group-h" aria-hidden="true">${B.deptMeta(d).name}</div>
            ${list.map((p) => html`<${Person} key=${p.id} p=${p} current=${p.id === meId} onPick=${pick} grouped />`)}
          </div>`)
        : short.map((p) => html`<${Person} key=${p.id} p=${p} current=${p.id === meId} onPick=${pick} />`)}
      <button type="button" class="row sh-more" aria-expanded=${String(all)} onClick=${() => setAll((v) => !v)}>
        <span class="row-ic neutral"><${Icon} name="users" size=${20} /></span>
        <span class="grow row-t">${all ? 'Doar conturile demo' : 'Toată echipa'}</span>
        <span class="row-end">${all ? null : html`<span class="tnum">${people.length}</span>`}<${Icon} name="down" size=${18} stroke=${2} class="sh-chev" /></span>
      </button>
    </${List}>`;
  }

  // ------------------------------------------------------------------ the sheet
  B.Sheets.profile = function ProfileSheet({ open, onClose }) {
    const s = B.useStore((x) => ({ meId: x.meId, people: x.ops?.people, tasks: x.ops?.tasks, zones: x.ops?.zones, themeMode: x.themeMode, systemScheme: x.systemScheme }));
    const people = s.people ?? [];
    const me = people.find((p) => p.id === s.meId) ?? null;
    const active = useMemo(() => (me ? B.sel.myTasks({ meId: s.meId, ops: { tasks: s.tasks ?? [] } }).length : 0), [me, s.meId, s.tasks]);
    const [saving, setSaving] = useState(null);
    const [error, setError] = useState(null);
    const root = useRef(null);
    const [node, setNode] = useState(null);
    const setRoot = useMemo(() => (el) => { root.current = el; setNode(el); }, []);
    const scrolled = useScrolled(node);

    useEffect(() => {
      if (open) setError(null);
    }, [open]);

    const pick = async (status) => {
      if (!me || saving) return;
      // The server answers "liber" with "ocupat" while you hold as many tasks as you can (dispatch.ts setStatus).
      const full = (me.active_task_ids?.length ?? 0) >= (me.capacity ?? 1);
      const next = status === 'liber' && full ? 'ocupat' : status;
      if (next === me.status && me.on_shift !== false) return;
      setSaving(status);
      setError(null);
      try {
        await A.setStatus(next);
        buzz();
      } catch (e) {
        setError('Starea nu s-a salvat. Încearcă din nou.');
      } finally {
        setSaving(null);
      }
    };

    const sendMeTask = () => {
      onClose?.();
      // after the sheet has left, so the new-task banner drops on a clear screen
      setTimeout(() => A.simulateTask(), 320);
    };
    const reset = () => {
      B.resetDemo();
      B.notify({ kind: 'neutral', icon: 'refresh', text: 'Demo resetat. Totul e ca la început.' }, 4000);
    };

    const coordinator = me?.role === 'coordinator';
    return html`<${Sheet} open=${open} onClose=${onClose} title="Profil">
      <div class=${B.cx('sh-profile', scrolled && 'scrolled')} ref=${setRoot}>
        <div class="sh-topfade" aria-hidden="true"></div>
        <${Who} me=${me} meId=${s.meId} />
        ${me
          ? html`<${Today} me=${me} active=${active} />
              <h3 class="sh-sec">${coordinator ? 'Coordonare' : 'Stare'}</h3>
              ${isOff(me)
                ? html`<${OffShift} me=${me} saving=${saving} pick=${pick} />`
                : coordinator
                  ? html`<${Coordinator} me=${me} zones=${s.zones} saving=${saving} pick=${pick} />`
                  : html`<${Availability} me=${me} saving=${saving} pick=${pick} />`}
              ${error ? html`<${Notice} kind="crit" icon="alert" text=${error} style="margin-top:10px" />` : null}`
          : null}

        <h3 class="sh-sec">Aspect</h3>
        <div class="card sh-pad">
          <${Segmented} label="Aspect" value=${s.themeMode ?? 'system'} options=${THEMES} onChange=${(v) => A.setTheme(v)} />
          <p class="sh-hint">${themeHint(s.themeMode, s.systemScheme)}</p>
        </div>

        <h3 class="sh-sec">Cont de test</h3>
        <${Accounts} people=${people} meId=${s.meId} onClose=${onClose} />

        <h3 class="sh-sec">Demo</h3>
        <${List}>
          <${Row} icon="bell" neutral title="Trimite-mi o sarcină nouă" sub=${WEB ? 'Banner și pagina Sarcină' : 'Banner, vibrație și tabul Sarcină'} chevron=${false} onClick=${sendMeTask} />
          <${Row} icon="refresh" neutral title="Resetează demo" sub="Totul revine la începutul scenariului" chevron=${false} onClick=${reset} />
        </${List}>

        <h3 class="sh-sec">Server</h3>
        <${List}>
          <div class="row static sh-server">
            <span class="row-ic neutral"><${Icon} name="server" size=${20} /></span>
            <span class="grow t-callout">Date simulate · capturate local</span>
            <span class="sh-dot" aria-hidden="true"></span>
          </div>
        </${List}>
      </div>
    </${Sheet}>`;
  };
})();

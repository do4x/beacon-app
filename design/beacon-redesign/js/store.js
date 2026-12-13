// App state for the prototype: the same shape and actions as crowd-ops-mobile/src/session.js, but local.
// Data starts from window.BEACON_DATA (a real snapshot of the staff server, js/data.js) and every action
// changes it the way the server would, so the prototype can be clicked through end to end.
(function () {
  const B = window.B;
  const { useState, useEffect, useRef } = window.preactHooks;
  const D = window.BEACON_DATA || {};

  // ------------------------------------------------------------------ demo clock
  // The server runs on a demo clock (Sat 22:30, 18 Jul 2026 festival time). Keep its "now" ticking from load.
  const serverNow = new Date(D.meta?.serverNow || D.ops?.now || '2026-07-18T22:41:00+03:00').getTime();
  const loadedAt = Date.now();
  B.now = () => serverNow + (Date.now() - loadedAt);
  B.nowIso = () => new Date(B.now()).toISOString();

  const clone = (x) => JSON.parse(JSON.stringify(x ?? null));
  let seq = 1;
  const uid = (p) => `${p}-${Date.now().toString(36)}${(seq++).toString(36)}`;

  // ------------------------------------------------------------------ initial state from the snapshot
  function fromSnapshot() {
    const ops = clone(D.ops) || { people: [], tasks: [], queue: [], zones: [], departments: [] };
    const extraTasks = clone(D.resolvedTasks) || [];
    for (const t of extraTasks) if (!ops.tasks.some((x) => x.id === t.id)) ops.tasks.push(t);
    // Channels: the union of every captured identity's list, keyed by id; unread is derived from read_by.
    const channels = {};
    for (const list of Object.values(D.channels || {})) {
      for (const c of list || []) channels[c.id] = { ...(channels[c.id] || {}), ...clone(c) };
    }
    const messages = clone(D.messages) || {};
    const known = Object.fromEntries((D.ops?.channels || []).map((c) => [c.id, c]));
    for (const id of Object.keys(messages)) if (!channels[id]) channels[id] = known[id] ? clone(known[id]) : { id, kind: 'zone', name: id, member_ids: [], archived: false };
    return { ops, channels, messages, routes: clone(D.routes) || {} };
  }

  function initialState() {
    const snap = fromSnapshot();
    return {
      ...snap,
      meId: D.meta?.meId || 'stf-021',
      tab: 'task',
      openChannel: null,
      focusId: null,
      steps: {}, // task id -> local step (0 asignat, 1 pe drum, 2 am ajuns, 3 rezolvat)
      sheet: null, // { name, props }
      toast: null,
      notice: null, // { kind, icon, text }
      themeMode: 'system',
      map: { heat: true, team: true, frameKey: 0 },
      assistant: { turns: [], busy: false },
      pending: {}, // message id -> 'sending' | 'failed'
    };
  }

  let state = initialState();
  const subs = new Set();
  B.getState = () => state;
  B.setState = (patch) => {
    state = { ...state, ...(typeof patch === 'function' ? patch(state) : patch) };
    subs.forEach((f) => f());
  };

  // Subscribe a component to the store. The selector result is compared shallowly, so a component only
  // re-renders when what it reads changes.
  const shallowEq = (a, b) => {
    if (Object.is(a, b)) return true;
    if (!a || !b || typeof a !== 'object' || typeof b !== 'object') return false;
    const ka = Object.keys(a);
    if (ka.length !== Object.keys(b).length) return false;
    return ka.every((k) => Object.is(a[k], b[k]));
  };
  B.useStore = (sel = (s) => s) => {
    const [, force] = useState(0);
    const selRef = useRef(sel);
    selRef.current = sel;
    const last = useRef();
    last.current = sel(state);
    useEffect(() => {
      const f = () => {
        const next = selRef.current(state);
        if (!shallowEq(next, last.current)) force((n) => n + 1);
      };
      subs.add(f);
      return () => subs.delete(f);
    }, []);
    return last.current;
  };

  // ------------------------------------------------------------------ selectors (session.js)
  B.sel = {};
  B.sel.people = (s) => s.ops.people;
  B.sel.person = (s, id) => s.ops.people.find((p) => p.id === id) ?? null;
  B.sel.me = (s) => B.sel.person(s, s.meId);
  B.sel.roleOn = (t, id) => t.assignees?.find((a) => a.staff_id === id)?.role ?? null;

  // My open tasks: the ones I do (worker) before the ones I supervise (coordinator), urgent and oldest first.
  B.sel.myTasks = (s) => {
    const role = (t) => B.sel.roleOn(t, s.meId);
    return s.ops.tasks
      .filter((t) => t.status !== 'rezolvat' && role(t))
      .sort(
        (a, b) =>
          (role(a) === 'worker' ? 0 : 1) - (role(b) === 'worker' ? 0 : 1) ||
          (a.priority === 'urgent' ? 0 : 1) - (b.priority === 'urgent' ? 0 : 1) ||
          a.created_at.localeCompare(b.created_at),
      );
  };
  B.sel.task = (s) => {
    const mine = B.sel.myTasks(s);
    return mine.find((t) => t.id === s.focusId) ?? mine[0] ?? null;
  };
  B.sel.step = (s, t) => (t ? (s.steps[t.id] ?? 0) : 0);

  // Walking route from a person to a task: the captured A* route when there is one, else a straight estimate.
  B.sel.route = (s, t, staffId = s.meId) => {
    if (!t || t.x == null) return null;
    const r = s.routes?.[t.id]?.[staffId];
    if (r?.points?.length) return { points: r.points, m: Math.round(r.distance_m), min: B.walkMin(r.distance_m) };
    const p = B.sel.person(s, staffId)?.last_gps;
    const a = t.assignees?.find((x) => x.staff_id === staffId);
    const m = a?.distance_m ?? (p ? Math.round(Math.hypot(p.x - t.x, p.y - t.y) * 0.338 * 1.25) : null);
    return m == null ? null : { points: p ? [[p.x, p.y], [t.x, t.y]] : null, m, min: B.walkMin(m) };
  };

  B.sel.isMember = (c, id) => c.kind === 'broadcast' || !c.member_ids?.length || c.member_ids.includes(id);
  B.sel.unreadIn = (s, id, me = s.meId) =>
    (s.messages[id] || []).filter((m) => m.author_id !== me && m.kind !== 'system' && !m.read_by?.[me]).length;
  B.sel.lastMessage = (s, id) => {
    const list = s.messages[id] || [];
    return list[list.length - 1] ?? s.channels[id]?.last_message ?? null;
  };
  B.sel.myChannels = (s) =>
    Object.values(s.channels)
      .filter((c) => B.sel.isMember(c, s.meId))
      .map((c) => ({ ...c, unread: c.archived ? 0 : B.sel.unreadIn(s, c.id), last_message: B.sel.lastMessage(s, c.id) }))
      .sort((a, b) => (b.last_message?.created_at ?? b.created_at ?? '').localeCompare(a.last_message?.created_at ?? a.created_at ?? ''));
  B.sel.unread = (s) => B.sel.myChannels(s).reduce((n, c) => n + (c.unread || 0), 0);

  // ------------------------------------------------------------------ helpers that change state
  const now = () => B.nowIso();
  const meName = () => B.sel.me(state)?.name ?? state.meId;

  function putTask(t) {
    B.setState((s) => ({ ops: { ...s.ops, tasks: s.ops.tasks.some((x) => x.id === t.id) ? s.ops.tasks.map((x) => (x.id === t.id ? t : x)) : [...s.ops.tasks, t] } }));
  }
  function putPerson(id, patch) {
    B.setState((s) => ({ ops: { ...s.ops, people: s.ops.people.map((p) => (p.id === id ? { ...p, ...(typeof patch === 'function' ? patch(p) : patch) } : p)) } }));
  }
  function pushMessage(channelId, m) {
    B.setState((s) => ({ messages: { ...s.messages, [channelId]: [...(s.messages[channelId] || []), m] } }));
  }
  function updateMessage(channelId, id, patch) {
    B.setState((s) => ({ messages: { ...s.messages, [channelId]: (s.messages[channelId] || []).map((m) => (m.id === id ? { ...m, ...(typeof patch === 'function' ? patch(m) : patch) } : m)) } }));
  }
  const system = (channelId, text) => pushMessage(channelId, { id: uid('m'), channel_id: channelId, author_id: 'system', text, created_at: now(), kind: 'system', read_by: {} });
  const event = (t, text) => ({ ...t, events: [...(t.events || []), { at: now(), text }] });

  B.notify = (notice, ms = 6000) => {
    B.setState({ notice: { ...notice, id: uid('n') } });
    const id = state.notice.id;
    setTimeout(() => state.notice?.id === id && B.setState({ notice: null }), ms);
  };

  // ------------------------------------------------------------------ actions
  const A = (B.actions = {});

  A.setTab = (tab) => B.setState({ tab });
  A.openSheet = (name, props = {}) => B.setState({ sheet: { name, props } });
  A.closeSheet = () => B.setState({ sheet: null });
  A.focus = (id) => B.setState({ focusId: id, tab: 'task' });
  A.setTheme = (themeMode) => B.setState({ themeMode });
  A.setMap = (patch) => B.setState((s) => ({ map: { ...s.map, ...patch } }));
  A.goToChannel = (id) => {
    B.setState({ openChannel: id, tab: 'chat', sheet: null });
    A.markRead(id);
  };
  A.closeChannel = () => B.setState({ openChannel: null });

  A.switchMe = (id) => B.setState({ meId: id, focusId: null, openChannel: null, steps: {}, assistant: { turns: [], busy: false }, sheet: null });

  A.setStatus = async (status) => {
    // As the server's dispatch.ts: "liber" at full capacity stays "ocupat".
    putPerson(state.meId, (p) => {
      const full = (p.active_task_ids?.length ?? 0) >= (p.capacity ?? 1);
      const st = status === 'liber' && full && p.role !== 'coordinator' ? 'ocupat' : status;
      return { status: st, available: st === 'liber' && !full, on_shift: status === 'offline' ? p.on_shift : true };
    });
  };

  // Next local step; the coordinator reads it in the task's chat.
  A.advance = async (t, to) => {
    const next = to ?? Math.min(2, (state.steps[t.id] ?? 0) + 1);
    B.setState((s) => ({ steps: { ...s.steps, [t.id]: next } }));
    const step = B.STEPS[next];
    if (step?.post && t.channel_id) A.send(t.channel_id, step.post, { quiet: true });
    putTask(event(B.sel.task(state)?.id === t.id ? B.sel.task(state) : t, `${meName()}: ${step.label.toLowerCase()}`));
  };

  // Closing a task archives its incident chat and frees the people on it (server: dispatch.ts resolve()).
  A.resolve = async (t) => {
    await new Promise((r) => setTimeout(r, 650));
    const at = now();
    const done = event({ ...t, status: 'rezolvat', resolved_at: at, resolved_by: state.meId }, `Rezolvat de ${meName()}`);
    putTask(done);
    B.setState((s) => ({ steps: { ...s.steps, [t.id]: 3 } }));
    if (t.channel_id) {
      system(t.channel_id, `Incident închis de ${meName()}.`);
      B.setState((s) => ({ channels: { ...s.channels, [t.channel_id]: { ...s.channels[t.channel_id], archived: true } } }));
    }
    for (const a of t.assignees || []) {
      putPerson(a.staff_id, (p) => {
        const active = (p.active_task_ids || []).filter((x) => x !== t.id);
        const stats = { ...(p.stats || {}), tasks_done: (p.stats?.tasks_done ?? 0) + (a.role === 'worker' ? 1 : 0) };
        return { active_task_ids: active, status: p.status === 'ocupat' && active.length < (p.capacity ?? 1) ? 'liber' : p.status, available: p.status !== 'pauza', stats };
      });
    }
    B.setState({ focusId: null });
    B.notify({ kind: 'ok', icon: 'check', text: t.assignees?.find((a) => a.staff_id === state.meId)?.role === 'coordinator' ? 'Incident închis. Echipa e liberă din nou.' : 'Sarcină rezolvată. Coordonatorul a fost anunțat.' });
  };

  // The dispatcher's choice for a new task: the nearest available person, preferring the task's department.
  const DEPT_FOR = { medical: 'medical', securitate: 'securitate', copil_pierdut: 'securitate', aglomeratie: 'securitate', toaleta: 'curatenie', curatenie: 'curatenie', tehnic: 'tehnic', bar_logistica: 'bar_logistica' };
  function dispatch(t, { preferId } = {}) {
    const dept = DEPT_FOR[t.type];
    const dist = (p) => (p.last_gps && t.x != null ? Math.round(Math.hypot(p.last_gps.x - t.x, p.last_gps.y - t.y) * 0.338 * 1.3) : 9999);
    const pool = state.ops.people.filter((p) => p.role !== 'coordinator' && p.on_shift && p.status === 'liber');
    const pick =
      (preferId && state.ops.people.find((p) => p.id === preferId)) ||
      [...pool].sort((a, b) => (a.department === dept ? 0 : 1) - (b.department === dept ? 0 : 1) || dist(a) - dist(b))[0];
    const coord =
      state.ops.people.find((p) => p.role === 'coordinator' && p.coordinator_level === 'zone' && (p.coordinator_zone_ids || []).includes(t.zone_id)) ||
      state.ops.people.find((p) => p.role === 'coordinator' && p.coordinator_level === 'head');
    const assignees = [];
    if (pick) assignees.push({ staff_id: pick.id, name: pick.name, department: pick.department, role: 'worker', distance_m: dist(pick), reason: `${dist(pick)} m pe jos · cel mai apropiat ${pick.department === dept ? 'din departament' : 'coleg liber'}`, assigned_at: now() });
    if (coord && (t.priority === 'urgent' || !pick)) assignees.push({ staff_id: coord.id, name: coord.name, department: coord.department, role: 'coordinator', distance_m: dist(coord), reason: t.priority === 'urgent' ? 'sarcină urgentă în zona lui' : 'escaladare', assigned_at: now() });
    return assignees;
  }

  const inside = (poly, x, y) => {
    let hit = false;
    for (let i = 0, j = poly.length - 1; i < poly.length; j = i++) {
      const [xi, yi] = poly[i];
      const [xj, yj] = poly[j];
      if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) hit = !hit;
    }
    return hit;
  };
  function zoneAt(x, y) {
    const z = (D.zones || []).find((zz) => zz.polygon?.length > 2 && inside(zz.polygon, x, y));
    if (z) return z;
    let best = null;
    for (const z of D.zones || []) {
      const c = z.centroid;
      if (!c) continue;
      const d = Math.hypot(c.x - x, c.y - y);
      if (!best || d < best.d) best = { z, d };
    }
    return best?.z ?? null;
  }

  function createTask({ type, description, urgent, at, reporterId, preferId }) {
    const pos = at ?? B.sel.me(state)?.last_gps ?? { x: 2600, y: 1100 };
    const zone = zoneAt(pos.x, pos.y);
    const id = uid('task');
    const channelId = `ch-inc-${id}`;
    let t = {
      id,
      type,
      priority: urgent ? 'urgent' : 'normal',
      severity: urgent ? 3 : 2,
      description: description || B.kindMeta(type).label,
      x: Math.round(pos.x),
      y: Math.round(pos.y),
      zone_id: zone?.id ?? null,
      zone_name: zone?.name ?? 'Zona festivalului',
      status: 'asignat',
      assignees: [],
      required_count: 1,
      concurrency: { conflicted: false, moves: 0 },
      escalated: false,
      escalation_level: 0,
      channel_id: channelId,
      created_at: now(),
      simulated: true,
      events: [{ at: now(), text: `Raportat de ${B.sel.person(state, reporterId)?.name ?? 'staff'}` }],
    };
    t.assignees = dispatch(t, { preferId });
    if (!t.assignees.length) t = { ...t, status: 'in_coada' };
    t = event(t, t.assignees.length ? `Asignat lui ${t.assignees.filter((a) => a.role === 'worker').map((a) => a.name).join(', ') || t.assignees[0].name}` : 'În coadă: nimeni liber acum');
    const members = [...new Set([reporterId, ...t.assignees.map((a) => a.staff_id)].filter(Boolean))];
    B.setState((s) => ({
      channels: { ...s.channels, [channelId]: { id: channelId, kind: 'incident', name: `${B.kindMeta(type).label} · ${t.zone_name}`, task_id: id, zone_id: t.zone_id, member_ids: members, archived: false, created_at: now() } },
      messages: { ...s.messages, [channelId]: [] },
      ops: {
        ...s.ops,
        tasks: [...s.ops.tasks, t],
        queue: t.status === 'in_coada' ? [...s.ops.queue, id] : s.ops.queue,
        people: s.ops.people.map((p) => (t.assignees.some((a) => a.staff_id === p.id && a.role === 'worker') ? { ...p, active_task_ids: [...(p.active_task_ids || []), id], status: 'ocupat', available: false, stats: { ...(p.stats || {}), tasks_received: (p.stats?.tasks_received ?? 0) + 1 } } : p)),
      },
    }));
    system(channelId, `Incident nou: ${t.description} (${t.zone_name}).`);
    return t;
  }

  // A staff report becomes a task, auto-assigned by the dispatcher to the best free person (maybe me).
  // at: {x, y} of a named place ("la Food Corner"); otherwise where I am.
  A.report = async ({ type, description, urgent, at }) => {
    await new Promise((r) => setTimeout(r, 700));
    const t = createTask({ type, description, urgent, at, reporterId: state.meId });
    const w = t.assignees.find((a) => a.role === 'worker');
    B.notify({ kind: 'ok', icon: 'check', text: w ? (w.staff_id === state.meId ? 'Raport trimis. Ți-a fost asignat ție.' : `Raport trimis. ${w.name} vine, ${w.distance_m} m.`) : 'Raport trimis. E în coadă până se eliberează cineva.' });
    if (w?.staff_id === state.meId) announce(t);
    return t;
  };

  // A new task for me: the phone buzzes, the banner drops and the Task tab opens (session.js).
  function announce(t) {
    const meta = B.kindMeta(t.type);
    B.setState({ tab: 'task', focusId: t.id, openChannel: null, toast: { id: t.id, kind: B.kind(t.type), urgent: t.priority === 'urgent', title: `Sarcină nouă · ${meta.label}`, body: `${t.zone_name} · ${t.description}` } });
    try { navigator.vibrate?.([30, 60, 30]); } catch (e) { /* not allowed in the frame */ }
  }
  A.dismissToast = () => B.setState({ toast: null });

  const SAMPLE_TASKS = [
    { type: 'copil_pierdut', description: 'Copil de 7 ani, tricou galben, căutat lângă cortul de informații', urgent: true },
    { type: 'aglomeratie', description: 'Coadă mare la intrarea în zona de mâncare, împingeri', urgent: true },
    { type: 'tehnic', description: 'Stâlp de iluminat stins pe aleea spre plajă', urgent: false },
    { type: 'medical', description: 'Persoană cu tăietură la mână, conștientă', urgent: false },
  ];
  let sampleIx = 0;
  // Demo only: the dispatcher sends me a task (Profile → Demo, or the prototype panel).
  A.simulateTask = () => {
    const me = B.sel.me(state);
    if (me && me.role !== 'coordinator' && me.status !== 'liber') putPerson(me.id, { status: 'liber', available: true });
    const pick = SAMPLE_TASKS[sampleIx++ % SAMPLE_TASKS.length];
    const near = me?.last_gps ? { x: me.last_gps.x + 140 - Math.round(Math.random() * 280), y: me.last_gps.y + 120 - Math.round(Math.random() * 240) } : null;
    const reporter = state.ops.people.find((p) => p.id !== state.meId && p.role !== 'coordinator')?.id;
    const t = createTask({ ...pick, at: near, reporterId: reporter, preferId: state.meId });
    setTimeout(() => announce(t), 250);
  };

  // ------------------------------------------------------------------ chat
  A.markRead = (channelId) => {
    // Announcements are never read by opening them: each waits for its own "Am citit" (A.ack), as in the app.
    if (channelId === B.BROADCAST_ID) return;
    const me = state.meId;
    const at = now();
    B.setState((s) => ({ messages: { ...s.messages, [channelId]: (s.messages[channelId] || []).map((m) => (m.author_id === me || m.read_by?.[me] ? m : { ...m, read_by: { ...(m.read_by || {}), [me]: at } })) } }));
  };
  // Announcements are acknowledged one by one ("Am citit").
  A.ack = (channelId, messageId) => updateMessage(channelId, messageId, (m) => ({ read_by: { ...(m.read_by || {}), [state.meId]: now() } }));

  const REPLIES = ['Am înțeles.', 'Ok, mulțumesc!', 'Recepționat, ajung imediat.', 'Perfect, țin legătura.', 'Bine, anunță-mă dacă se schimbă ceva.'];
  A.send = (channelId, text, { quiet } = {}) => {
    const id = uid('m');
    const me = state.meId;
    pushMessage(channelId, { id, channel_id: channelId, author_id: me, text, created_at: now(), kind: 'text', read_by: { [me]: now() } });
    B.setState((s) => ({ pending: { ...s.pending, [id]: 'sending' } }));
    setTimeout(() => B.setState((s) => { const p = { ...s.pending }; delete p[id]; return { pending: p }; }), 450);
    // Someone on the channel reads it, and in incident chats and DMs often answers.
    const ch = state.channels[channelId];
    const others = (ch?.member_ids || []).filter((x) => x !== me);
    if (!others.length) return;
    const reader = others[Math.floor(Math.random() * others.length)];
    setTimeout(() => updateMessage(channelId, id, (m) => ({ read_by: { ...(m.read_by || {}), [reader]: now() } })), 1600);
    if (!quiet && (ch.kind === 'dm' || ch.kind === 'incident')) {
      setTimeout(() => {
        pushMessage(channelId, { id: uid('m'), channel_id: channelId, author_id: reader, text: REPLIES[Math.floor(Math.random() * REPLIES.length)], created_at: now(), kind: 'text', read_by: { [reader]: now(), ...(state.openChannel === channelId && state.tab === 'chat' ? { [me]: now() } : {}) } });
      }, 3200);
    }
  };
  A.retry = (channelId, id) => B.setState((s) => { const p = { ...s.pending }; delete p[id]; return { pending: p }; });

  // Open (or create) the direct conversation with someone.
  // Opens (or creates) the direct chat with someone; { open: false } only makes sure it exists. Returns its id.
  A.dm = (otherId, { open = true } = {}) => {
    const me = state.meId;
    const found = Object.values(state.channels).find((c) => c.kind === 'dm' && c.member_ids?.length === 2 && c.member_ids.includes(me) && c.member_ids.includes(otherId));
    if (found) {
      if (open) A.goToChannel(found.id);
      return found.id;
    }
    const id = `dm-${[me, otherId].sort().join('-')}`;
    B.setState((s) => ({ channels: { ...s.channels, [id]: { id, kind: 'dm', name: '', member_ids: [me, otherId], archived: false, created_at: now() } }, messages: { ...s.messages, [id]: s.messages[id] || [] } }));
    if (open) A.goToChannel(id);
    return id;
  };

  // ------------------------------------------------------------------ assistant (canned, from the snapshot)
  A.resetAssistant = () => B.setState({ assistant: { turns: [], busy: false } });
  A.ask = async (text) => {
    const q = text.trim();
    if (!q || state.assistant.busy) return;
    const qid = uid('u');
    const asker = state.meId;
    B.setState((s) => ({ assistant: { busy: true, turns: [...s.assistant.turns, { id: qid, role: 'user', text: q }] } }));
    await new Promise((r) => setTimeout(r, 1100 + Math.random() * 700));
    // Cleared while the answer was on its way (new conversation, another account): drop it.
    if (state.meId !== asker || !state.assistant.turns.some((t) => t.id === qid)) return;
    const answer = (B.assistantAnswer ? B.assistantAnswer(q, state) : null) ?? { text: 'În prototip, asistentul răspunde doar din exemple. În aplicație, răspunsul vine de la Claude, cu acces la sarcini, colegi și mesaje.', actions: [] };
    B.setState((s) => ({ assistant: { busy: false, turns: [...s.assistant.turns, { id: uid('a'), role: 'assistant', ...answer }] } }));
  };

  // ------------------------------------------------------------------ scenarios (prototype panel, Profile → Demo)
  B.resetDemo = () => {
    const keep = { themeMode: state.themeMode, systemScheme: state.systemScheme, compare: state.compare };
    state = { ...initialState(), ...keep };
    subs.forEach((f) => f());
  };
})();

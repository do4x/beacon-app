// Live data for the Beacon screens: replaces the prototype's recorded sample (js/data.js, js/store.js) with the
// staff server. Same endpoints and polling as crowd-ops-mobile/src/session.js + src/api/staff.js.
// Loaded after store.js and before the screens. Still static, as in the phone app: the crowd heat picture and its legend.
(function () {
  const B = window.B;
  const A = B.actions;
  const D = window.BEACON_DATA;
  const ME_KEY = 'nibiru.staff.me'; // shared with /operatiuni
  const THEME_KEY = 'nibiru.theme'; // shared too; missing = follow the system
  const DEFAULT_ME = 'stf-021'; // as the phone app: medic at the Central Stage (mock)
  const read = (k) => { try { return localStorage.getItem(k); } catch { return null; } };
  const save = (k, v) => { try { localStorage.setItem(k, v); } catch { /* private window */ } };

  B.live = true;
  delete D.broadcastReceipts; // read receipts come from the messages' read_by
  for (const k of ['channels', 'messages', 'routes', 'otherChannelMessages', 'resolvedTasks']) D[k] = {};
  B.setState({
    ops: { people: [], tasks: [], queue: [], zones: [], departments: [] },
    channels: {}, messages: {}, routes: {}, steps: {}, online: null,
    meId: read(ME_KEY) || DEFAULT_ME, themeMode: read(THEME_KEY) || 'system',
  });

  // ------------------------------------------------------------------ server
  async function api(path, { method, json, timeoutMs = 8000 } = {}) {
    const ctrl = new AbortController();
    const timer = setTimeout(() => ctrl.abort(), timeoutMs);
    try {
      const res = await fetch(path, { method: method || (json ? 'POST' : 'GET'), headers: json ? { 'Content-Type': 'application/json' } : undefined, body: json ? JSON.stringify(json) : undefined, signal: ctrl.signal });
      const body = await res.json().catch(() => null);
      if (!res.ok) throw Object.assign(new Error(body?.error || `Eroare server (HTTP ${res.status})`), { status: res.status });
      return body;
    } catch (e) {
      if (e.status) throw e;
      throw Object.assign(new Error('Serverul nu răspunde.'), { status: 0, uncertain: ctrl.signal.aborted });
    } finally { clearTimeout(timer); }
  }
  const enc = encodeURIComponent;
  const me = () => B.getState().meId;
  const fail = (e) => B.notify({ kind: 'crit', icon: 'alert', text: e.message });

  // The server runs on the demo clock.
  let offset = 0;
  B.now = () => Date.now() + offset;

  /** Runs fn now and every `ms`; a run never overlaps the previous one. The returned function asks for a fresh run. */
  function poll(fn, ms) {
    let running = null;
    const run = () => (running ??= fn().catch(() => {}).finally(() => { running = null; }));
    run();
    setInterval(() => { if (!document.hidden) run(); }, ms);
    document.addEventListener('visibilitychange', () => { if (!document.hidden) run(); });
    return async () => { await running; await run(); };
  }

  // ------------------------------------------------------------------ people + tasks
  let gotPeople;
  B.ready = new Promise((resolve) => { gotPeople = resolve; }); // the screens need to know who I am
  let opsText = '';
  let seen = { me: null, ids: null };
  const reloadOps = poll(async () => {
    let ops;
    try { ops = await api('/api/staff/ops'); } catch (e) {
      if (B.getState().online !== false) B.setState({ online: false });
      const boot = document.querySelector('.boot');
      if (boot) boot.textContent = 'Serverul nu răspunde. Încercăm din nou…';
      throw e;
    }
    offset = Date.parse(ops.now) - Date.now();
    if (ops.people.length && !ops.people.some((p) => p.id === me())) B.setState({ meId: (ops.people.find((p) => p.id === DEFAULT_ME) ?? ops.people[0]).id });
    const text = JSON.stringify({ ...ops, now: '' });
    if (text !== opsText || B.getState().online !== true) { opsText = text; B.setState({ ops, online: true }); }
    newTask();
    loadRoutes();
    if (ops.people.length) gotPeople();
  }, 4000);

  // A task that is new to me drops the banner. The first snapshot and a change of identity are not news.
  function newTask() {
    const s = B.getState();
    const mine = B.sel.myTasks(s);
    const fresh = seen.me === s.meId && seen.ids ? mine.find((t) => !seen.ids.has(t.id)) : null;
    seen = { me: s.meId, ids: new Set(mine.map((t) => t.id)) };
    if (!fresh) return;
    B.setState({ focusId: fresh.id, toast: { id: fresh.id, kind: B.kind(fresh.type), urgent: fresh.priority === 'urgent', title: `Sarcină nouă · ${B.kindMeta(fresh.type).label}`, body: `${fresh.zone_name} · ${fresh.description}` } });
    A.setTab('task');
  }

  // Walking routes (the server's A*) of everyone on the task I look at.
  const routeKeys = new Map();
  function loadRoutes() {
    const s = B.getState();
    const t = B.sel.task(s);
    if (!t || t.x == null) return;
    for (const { staff_id } of t.assignees) {
      const p = B.sel.person(s, staff_id)?.last_gps;
      if (!p) continue;
      const id = `${t.id}|${staff_id}`;
      const key = `${Math.round(p.x)},${Math.round(p.y)}`;
      if (routeKeys.get(id) === key) continue;
      routeKeys.set(id, key);
      api(`/api/route?from=${key}&to=${Math.round(t.x)},${Math.round(t.y)}`)
        .then((r) => r && B.setState((x) => ({ routes: { ...x.routes, [t.id]: { ...x.routes[t.id], [staff_id]: r } } })))
        .catch(() => routeKeys.delete(id));
    }
  }

  // ------------------------------------------------------------------ channels + messages
  // The server counts what I have not read; a conversation's messages are only loaded while it is open.
  B.sel.unreadIn = (s, id) => s.channels[id]?.unread ?? 0;
  const newer = (a, b) => (!a ? b : !b ? a : a.created_at > b.created_at ? a : b);
  B.sel.lastMessage = (s, id) => newer((s.messages[id] || []).at(-1), s.channels[id]?.last_message) ?? null;

  const setMessages = (id, f) => B.setState((s) => ({ messages: { ...s.messages, [id]: f(s.messages[id] || []) } }));
  async function loadMessages(id) {
    const who = me();
    const { messages } = await api(`/api/staff/channels/${enc(id)}/messages?limit=100`);
    if (me() !== who) return;
    const s = B.getState();
    const next = [...messages, ...(s.messages[id] || []).filter((m) => s.pending[m.id] && !messages.some((x) => x.id === m.id))]; // unsent ones stay at the end
    if (JSON.stringify(next) !== JSON.stringify(s.messages[id])) setMessages(id, () => next);
  }
  let channelsText = '';
  const reloadChannels = poll(async () => {
    const who = me();
    const list = await api(`/api/staff/channels?staff_id=${enc(who)}`);
    if (me() !== who) return;
    const text = JSON.stringify(list);
    if (text === channelsText) return;
    channelsText = text;
    B.setState({ channels: Object.fromEntries(list.map((c) => [c.id, c])) });
    await loadMessages(B.BROADCAST_ID); // announcements waiting for my "Am citit" show outside their channel too
  }, 3000);
  const reloadOpen = poll(async () => { const id = B.getState().openChannel; if (id) await loadMessages(id); }, 2000);

  A.markRead = (id) => {
    const s = B.getState();
    if (id === B.BROADCAST_ID) return; // each announcement waits for its own "Am citit"
    const who = s.meId;
    const at = B.nowIso();
    B.setState({ channels: s.channels[id] ? { ...s.channels, [id]: { ...s.channels[id], unread: 0 } } : s.channels });
    setMessages(id, (list) => list.map((m) => (m.author_id === who || m.read_by?.[who] ? m : { ...m, read_by: { ...m.read_by, [who]: at } })));
    api(`/api/staff/channels/${enc(id)}/read`, { json: { staff_id: who } }).then(() => { channelsText = ''; reloadChannels(); }, () => {});
  };
  const goToChannel = A.goToChannel;
  A.goToChannel = (id) => { goToChannel(id); reloadOpen(); };
  A.ack = async (channelId, messageId) => {
    try { await api(`/api/staff/messages/${enc(messageId)}/read`, { json: { staff_id: me() } }); } catch (e) { return fail(e); }
    await Promise.all([loadMessages(channelId).catch(() => {}), reloadChannels()]);
  };

  const setPending = (id, v) => B.setState((s) => { const pending = { ...s.pending }; if (v) pending[id] = v; else delete pending[id]; return { pending }; });
  async function post(channelId, m) {
    setPending(m.id, 'sending');
    try {
      const saved = await api(`/api/staff/channels/${enc(channelId)}/messages`, { json: { author_id: m.author_id, text: m.text } });
      setMessages(channelId, (list) => [...list.filter((x) => x.id !== m.id && x.id !== saved.id), saved]);
      setPending(m.id, null);
    } catch (e) { setPending(m.id, e.uncertain ? 'uncertain' : 'failed'); }
  }
  let seq = 0;
  A.send = (channelId, text) => {
    const m = { id: `local-${Date.now()}-${seq++}`, channel_id: channelId, author_id: me(), text, created_at: B.nowIso(), kind: 'text', read_by: { [me()]: B.nowIso() } };
    B.setState((s) => ({ pending: { ...s.pending, [m.id]: 'sending' } })); // before the message, so that a poll keeps it
    setMessages(channelId, (list) => [...list, m]);
    return post(channelId, m);
  };
  A.retry = (channelId, id) => { const m = B.getState().messages[channelId]?.find((x) => x.id === id); if (m) post(channelId, m); };
  A.dm = async (other, { open = true } = {}) => {
    try {
      const c = await api('/api/staff/dm', { json: { a: me(), b: other } });
      B.setState((s) => ({ channels: { ...s.channels, [c.id]: { unread: 0, last_message: null, ...s.channels[c.id], ...c } } }));
      if (open) A.goToChannel(c.id);
      return c.id;
    } catch (e) { fail(e); }
  };

  // ------------------------------------------------------------------ me + tasks
  const switchMe = A.switchMe;
  A.switchMe = (id) => {
    save(ME_KEY, id);
    channelsText = '';
    switchMe(id);
    B.setState({ channels: {}, messages: {}, pending: {}, toast: null });
    newTask(); // remembers this person's tasks
    loadRoutes();
    reloadChannels();
  };
  const setTheme = A.setTheme;
  A.setTheme = (mode) => { if (mode === 'system') try { localStorage.removeItem(THEME_KEY); } catch { /* private window */ } else save(THEME_KEY, mode); setTheme(mode); };

  A.setStatus = async (status) => {
    try { await api(`/api/staff/people/${enc(me())}/status`, { method: 'PATCH', json: { status } }); } catch (e) { fail(e); throw e; }
    await reloadOps();
  };
  // "Pe drum" / "Am ajuns" are steps on this device, as on the phone; the coordinator reads them in the task's chat.
  A.advance = async (t, to) => {
    const next = to ?? Math.min(2, (B.getState().steps[t.id] ?? 0) + 1);
    B.setState((s) => ({ steps: { ...s.steps, [t.id]: next } }));
    if (B.STEPS[next]?.post && t.channel_id) await A.send(t.channel_id, B.STEPS[next].post);
  };
  A.resolve = async (t) => {
    try { await api(`/api/staff/tasks/${enc(t.id)}`, { method: 'PATCH', json: { status: 'rezolvat', by: me() } }); } catch (e) { fail(e); throw e; }
    B.setState((s) => ({ steps: { ...s.steps, [t.id]: 3 }, focusId: null }));
    B.notify({ kind: 'ok', icon: 'check', text: B.sel.roleOn(t, me()) === 'coordinator' ? 'Incident închis. Echipa e liberă din nou.' : 'Sarcină rezolvată. Coordonatorul a fost anunțat.' });
    await Promise.all([reloadOps(), reloadChannels()]);
  };
  A.report = async ({ type, description, urgent, at }) => {
    const pos = at ?? B.sel.me(B.getState())?.last_gps;
    const t = await api('/api/staff/tasks', { json: { type, description, severity: urgent ? 3 : 2, source: 'staff', reporter_id: me(), x: pos?.x, y: pos?.y, simulated: true } });
    await Promise.all([reloadOps(), reloadChannels()]);
    const w = (B.getState().ops.tasks.find((x) => x.id === t.id) ?? t).assignees?.find((a) => a.role === 'worker');
    B.notify({ kind: 'ok', icon: 'check', text: !w ? 'Raport trimis. Căutăm cel mai apropiat coleg liber.' : w.staff_id === me() ? 'Raport trimis. Ți-a fost asignat ție.' : `Raport trimis. ${w.name} vine${w.distance_m == null ? '' : `, ${w.distance_m} m`}.` });
    return t;
  };
  // Profile → Demo: a real (simulated) task on the server, given to me.
  A.simulateTask = async () => {
    const s = B.getState();
    const gps = B.sel.me(s)?.last_gps;
    const reporter = s.ops.people.find((p) => p.id !== s.meId && p.role !== 'coordinator');
    try {
      const t = await api('/api/staff/tasks', { json: { type: 'tehnic', description: 'Stâlp de iluminat stins pe alee', severity: 2, source: 'staff', reporter_id: reporter?.id, x: gps && Math.min(3800, gps.x + 120), y: gps?.y, simulated: true } });
      if (!t.assignees?.some((a) => a.staff_id === s.meId)) await api(`/api/staff/tasks/${enc(t.id)}/assign`, { json: { staff_id: s.meId, by: s.meId } });
      await reloadOps();
    } catch (e) { fail(e); }
  };

  // ------------------------------------------------------------------ assistant (Claude, on the server)
  let session = `beacon-${Date.now().toString(36)}`;
  api('/api/health').then((h) => B.setState({ assistantOffline: !h.anthropic }), () => {});
  const addTurn = (turn, busy) => B.setState((s) => ({ assistant: { busy, turns: [...s.assistant.turns, { id: `t-${seq++}`, ...turn }] } }));
  A.ask = async (text) => {
    const q = text.trim();
    if (!q || B.getState().assistant.busy) return;
    const who = me();
    const mine = session;
    addTurn({ role: 'user', text: q }, true);
    let turn;
    try {
      const r = await api('/api/staff/assistant', { json: { staff_id: who, session_id: mine, message: q }, timeoutMs: 90_000 });
      turn = { role: 'assistant', text: r.reply, actions: r.actions ?? [] };
    } catch (e) { turn = { role: 'assistant', text: e.message, actions: [], error: true }; }
    if (me() !== who || session !== mine) return; // another account or a new conversation meanwhile
    addTurn(turn, false);
    reloadOps(); reloadChannels();
  };
  const resetAssistant = A.resetAssistant;
  A.resetAssistant = () => {
    api('/api/staff/assistant/reset', { json: { staff_id: me(), session_id: session } }).catch(() => {});
    session = `beacon-${Date.now().toString(36)}`;
    resetAssistant();
  };

  // ------------------------------------------------------------------ four phones, one app
  // The active tab is the phone last used; a link to another screen lights that phone up.
  const jump = (f) => (...args) => { const before = B.getState().tab; const r = f(...args); const { tab } = B.getState(); if (tab !== before) B.setState((s) => ({ pulse: { tab, n: (s.pulse?.n ?? 0) + 1 } })); return r; };
  for (const k of ['setTab', 'goToChannel', 'focus']) A[k] = jump(A[k]);
  const openSheet = A.openSheet;
  A.openSheet = (name, props) => { B.setState((s) => ({ sheetTab: s.tab })); openSheet(name, props); };
})();

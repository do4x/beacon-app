// State and actions of the phone screens, on live data from the staff server (/api/staff/*). Same endpoints, timing and
// behaviour as crowd-ops-mobile/src/session.js. Components read it with useStore(selector) and change it with `actions`.
import { useRef, useSyncExternalStore } from "react";
import { DEFAULT_PX_TO_M } from "../../../../packages/shared/geo.ts";
import type { Zone } from "../../../../packages/shared/types.ts";
import { API_URL } from "../lib/api.ts";
import { serverNowIso, syncClock } from "./clock.ts";
import { SAMPLE_HEAT, loadHeat } from "./heat.ts";
import { BROADCAST_ID, STEPS, kindMeta, kindOf, walkMin } from "./labels.ts";
import type { Channel, Message, NoticeInfo, Ops, Pending, Person, Role, Route, Scheme, ServerRoute, SheetName, State, TabKey, Task, ThemeMode, Turn } from "./types.ts";

const ME_KEY = "nibiru.staff.me"; // shared with /operatiuni
const THEME_KEY = "nibiru.theme"; // shared too; missing = follow the system
const DEFAULT_ME = "stf-021"; // as the phone app: medic at the Central Stage (mock)
const read = (k: string) => { try { return localStorage.getItem(k); } catch { return null; } };
const save = (k: string, v: string | null) => { try { if (v === null) localStorage.removeItem(k); else localStorage.setItem(k, v); } catch { /* private window */ } };
const uid = (() => { let n = 0; return (p: string) => `${p}-${Date.now().toString(36)}-${n++}`; })();

// ------------------------------------------------------------------ the store
const savedTheme = read(THEME_KEY);
let state: State = {
  ready: false,
  online: null,
  ops: { now: "", people: [], tasks: [], queue: [], zones: [] },
  zones: [],
  channels: {},
  messages: {},
  routes: {},
  meId: read(ME_KEY) || DEFAULT_ME,
  tab: "task",
  openChannel: null,
  focusId: null,
  steps: {},
  sheet: null,
  sheetTab: "task",
  toast: null,
  notice: null,
  themeMode: savedTheme === "light" || savedTheme === "dark" ? savedTheme : "system",
  systemScheme: "light",
  map: { heat: true, team: true, frameKey: 0, focus: "auto", mate: null },
  heat: SAMPLE_HEAT,
  assistant: { turns: [], busy: false },
  assistantOffline: false,
  pending: {},
  pulse: null,
};
const subs = new Set<() => void>();
const subscribe = (f: () => void) => { subs.add(f); return () => { subs.delete(f); }; };
export const getState = () => state;
export function setState(patch: Partial<State> | ((s: State) => Partial<State>)) {
  state = { ...state, ...(typeof patch === "function" ? patch(state) : patch) };
  subs.forEach((f) => f());
}

function shallowEq(a: unknown, b: unknown) {
  if (Object.is(a, b)) return true;
  if (!a || !b || typeof a !== "object" || typeof b !== "object") return false;
  const x = a as Record<string, unknown>, y = b as Record<string, unknown>;
  const keys = Object.keys(x);
  return keys.length === Object.keys(y).length && keys.every((k) => Object.is(x[k], y[k]));
}
/** The selected part of the state; the component renders again only when that part changes (compared shallowly). */
export function useStore<T>(select: (s: State) => T): T {
  const last = useRef<{ v: T } | null>(null);
  return useSyncExternalStore(subscribe, () => {
    const v = select(state);
    if (!last.current || !shallowEq(v, last.current.v)) last.current = { v };
    return last.current.v;
  });
}
export const useScheme = (): Scheme => useStore((s) => (s.themeMode === "system" ? s.systemScheme : s.themeMode));

// ------------------------------------------------------------------ selectors
const roleOn = (t: Task, id: string): Role | null => t.assignees.find((a) => a.staff_id === id)?.role ?? null;
const newer = (a: Message | null | undefined, b: Message | null | undefined) => (!a ? b : !b ? a : a.created_at > b.created_at ? a : b) ?? null;
export const sel = {
  roleOn,
  person: (s: State, id: string): Person | null => s.ops.people.find((p) => p.id === id) ?? null,
  me: (s: State) => sel.person(s, s.meId),
  /** My open tasks: the ones I do before the ones I supervise, urgent and oldest first. */
  myTasks: (s: Pick<State, "meId"> & { ops: Pick<Ops, "tasks"> }) => {
    const rank = (t: Task) => (roleOn(t, s.meId) === "worker" ? 0 : 2) + (t.priority === "urgent" ? 0 : 1);
    return s.ops.tasks.filter((t) => t.status !== "rezolvat" && roleOn(t, s.meId)).sort((a, b) => rank(a) - rank(b) || a.created_at.localeCompare(b.created_at));
  },
  task: (s: State): Task | null => {
    const mine = sel.myTasks(s);
    return mine.find((t) => t.id === s.focusId) ?? mine[0] ?? null;
  },
  step: (s: State, t: Task | null) => (t ? s.steps[t.id] ?? 0 : 0),
  /** From a person to a task: the server's walking route, else a straight estimate. */
  route: (s: State, t: Task | null, staffId = s.meId): Route | null => {
    if (!t || t.x == null || t.y == null) return null;
    const r = s.routes[t.id]?.[staffId];
    if (r?.points.length) return { points: r.points, m: Math.round(r.distance_m), min: walkMin(r.distance_m) };
    const p = sel.person(s, staffId)?.last_gps;
    const m = t.assignees.find((a) => a.staff_id === staffId)?.distance_m ?? (p ? Math.round(Math.hypot(p.x - t.x, p.y - t.y) * DEFAULT_PX_TO_M * 1.25) : null);
    return m == null ? null : { points: p ? [[p.x, p.y], [t.x, t.y]] : null, m, min: walkMin(m) };
  },
  lastMessage: (s: State, id: string) => newer(s.messages[id]?.at(-1), s.channels[id]?.last_message),
  /** The server counts what I have not read: a conversation's messages are only loaded while it is open. */
  unreadIn: (s: State, id: string) => s.channels[id]?.unread ?? 0,
  myChannels: (s: State): Channel[] =>
    Object.values(s.channels)
      .filter((c) => c.kind === "broadcast" || !c.member_ids.length || c.member_ids.includes(s.meId))
      .map((c) => ({ ...c, unread: c.archived ? 0 : c.unread ?? 0, last_message: sel.lastMessage(s, c.id) }))
      .sort((a, b) => (b.last_message?.created_at ?? b.created_at).localeCompare(a.last_message?.created_at ?? a.created_at)),
  unread: (s: State) => sel.myChannels(s).reduce((n, c) => n + (c.unread ?? 0), 0),
};

// ------------------------------------------------------------------ server
class ApiError extends Error {
  /** The request may have reached the server before the time ran out. */
  uncertain: boolean;
  constructor(message: string, uncertain = false) { super(message); this.uncertain = uncertain; }
}
async function api<T>(path: string, { method, json, timeoutMs = 8000 }: { method?: string; json?: unknown; timeoutMs?: number } = {}): Promise<T> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch(API_URL + path, { method: method ?? (json ? "POST" : "GET"), headers: json ? { "Content-Type": "application/json" } : undefined, body: json ? JSON.stringify(json) : undefined, signal: ctrl.signal });
    const body = await res.json().catch(() => null);
    if (!res.ok) throw new ApiError(body?.error || `Eroare server (HTTP ${res.status})`);
    return body as T;
  } catch (e) {
    throw e instanceof ApiError ? e : new ApiError("Serverul nu răspunde.", ctrl.signal.aborted);
  } finally { clearTimeout(timer); }
}
const enc = encodeURIComponent;
const errText = (e: unknown) => (e instanceof Error ? e.message : String(e));
const fail = (e: unknown) => notify({ kind: "crit", icon: "alert", text: errText(e) });

export function notify(notice: Omit<NoticeInfo, "id">, ms = 6000) {
  const id = uid("n");
  setState({ notice: { ...notice, id } });
  setTimeout(() => { if (state.notice?.id === id) setState({ notice: null }); }, ms);
}

/** One job that never overlaps itself; `fresh` waits for the run in progress, then runs again. */
function job(fn: () => Promise<void>) {
  let running: Promise<void> | null = null;
  const run = () => (running ??= fn().catch(() => {}).finally(() => { running = null; }));
  return { run, fresh: async () => { await running; await run(); } };
}

// People and tasks
let opsText = "";
let seen: { me: string; ids: Set<string> } | null = null;
const ops = job(async () => {
  let next: Ops;
  try { next = await api<Ops>("/api/staff/ops"); } catch (e) {
    if (state.online !== false) setState({ online: false });
    throw e;
  }
  if (!next.people.length) return;
  syncClock(next.now);
  if (!next.people.some((p) => p.id === state.meId)) setState({ meId: (next.people.find((p) => p.id === DEFAULT_ME) ?? next.people[0]).id });
  const text = JSON.stringify({ ...next, now: "" });
  if (text !== opsText || !state.online || !state.ready) { opsText = text; setState({ ops: next, online: true, ready: true }); }
  noticeNewTask();
  loadRoutes();
});

/** A task that is new to me drops the banner. The first snapshot and a change of identity are not news. */
function noticeNewTask() {
  const mine = sel.myTasks(state);
  const before = seen?.me === state.meId ? seen.ids : null;
  const fresh = before && mine.find((t) => !before.has(t.id));
  seen = { me: state.meId, ids: new Set(mine.map((t) => t.id)) };
  if (!fresh) return;
  setState({ focusId: fresh.id, toast: { id: fresh.id, kind: kindOf(fresh.type), urgent: fresh.priority === "urgent", title: `Sarcină nouă · ${kindMeta(fresh.type).label}`, body: `${fresh.zone_name} · ${fresh.description}` } });
  actions.setTab("task");
}

/** Walking routes of everyone on the task I look at. */
const routeFrom = new Map<string, string>();
function loadRoutes() {
  const t = sel.task(state);
  if (!t || t.x == null || t.y == null) return;
  for (const { staff_id } of t.assignees) {
    const p = sel.person(state, staff_id)?.last_gps;
    if (!p) continue;
    const id = `${t.id}|${staff_id}`, from = `${Math.round(p.x)},${Math.round(p.y)}`;
    if (routeFrom.get(id) === from) continue;
    routeFrom.set(id, from);
    api<ServerRoute | null>(`/api/route?from=${from}&to=${Math.round(t.x)},${Math.round(t.y)}`).then(
      (r) => { if (r) setState((s) => ({ routes: { ...s.routes, [t.id]: { ...s.routes[t.id], [staff_id]: r } } })); },
      () => { routeFrom.delete(id); },
    );
  }
}

// Channels and messages
const setMessages = (id: string, f: (list: Message[]) => Message[]) => setState((s) => ({ messages: { ...s.messages, [id]: f(s.messages[id] ?? []) } }));
async function loadMessages(id: string) {
  const who = state.meId;
  const { messages } = await api<{ messages: Message[] }>(`/api/staff/channels/${enc(id)}/messages?limit=100`);
  if (state.meId !== who) return;
  const now = state.messages[id] ?? [];
  const next = [...messages, ...now.filter((m) => state.pending[m.id] && !messages.some((x) => x.id === m.id))]; // unsent ones stay at the end
  if (!state.messages[id] || JSON.stringify(next) !== JSON.stringify(now)) setMessages(id, () => next);
}
let channelsText = "";
/** A conversation I look into without being its member (operations: the chat of any incident). */
let guest: Channel | null = null;
const channels = job(async () => {
  const who = state.meId;
  const list = await api<Channel[]>(`/api/staff/channels?staff_id=${enc(who)}`);
  if (state.meId !== who) return;
  const text = JSON.stringify(list);
  if (text === channelsText) return;
  channelsText = text;
  setState({ channels: Object.fromEntries([...(guest ? [guest] : []), ...list].map((c) => [c.id, c])) });
  await loadMessages(BROADCAST_ID); // announcements waiting for my "Am citit" show outside their channel too
});
const openMessages = job(async () => { if (state.openChannel) await loadMessages(state.openChannel); });

const setPending = (id: string, v: Pending | null) => setState((s) => { const pending = { ...s.pending }; if (v) pending[id] = v; else delete pending[id]; return { pending }; });
async function post(channelId: string, m: Message) {
  setPending(m.id, "sending");
  try {
    const saved = await api<Message>(`/api/staff/channels/${enc(channelId)}/messages`, { json: { author_id: m.author_id, text: m.text } });
    setMessages(channelId, (list) => [...list.filter((x) => x.id !== m.id && x.id !== saved.id), saved]);
    setPending(m.id, null);
  } catch (e) { setPending(m.id, e instanceof ApiError && e.uncertain ? "uncertain" : "failed"); }
}

// ------------------------------------------------------------------ actions
let session = uid("beacon");
const addTurn = (turn: Omit<Turn, "id">, busy: boolean) => setState((s) => ({ assistant: { busy, turns: [...s.assistant.turns, { id: uid("t"), ...turn }] } }));

/** Moves to a screen. Four phones: the phone a link jumps to lights up. */
function go(tab: TabKey, patch: Partial<State> = {}) {
  setState((s) => ({ ...patch, tab, pulse: s.tab === tab ? s.pulse : { tab, n: (s.pulse?.n ?? 0) + 1 } }));
}

const DEMO_TASK: Record<string, { type: string; description: string }> = {
  medical: { type: "medical", description: "Gleznă luxată, persoana stă jos" },
  securitate: { type: "securitate", description: "Ceartă între doi vizitatori" },
  curatenie: { type: "curatenie", description: "Pahare sparte pe alee" },
  bar_logistica: { type: "bar_logistica", description: "Barul rămâne fără gheață" },
  tehnic: { type: "tehnic", description: "Stâlp de iluminat stins pe alee" },
};

export const actions = {
  setTab: (tab: TabKey) => go(tab),
  openSheet: (name: SheetName, props: { type?: string } = {}) => setState((s) => ({ sheet: { name, props }, sheetTab: s.tab })),
  closeSheet: () => setState({ sheet: null }),
  dismissToast: () => setState({ toast: null }),
  setTheme: (themeMode: ThemeMode) => { save(THEME_KEY, themeMode === "system" ? null : themeMode); setState({ themeMode }); },
  setMap: (patch: Partial<State["map"]>) => setState((s) => ({ map: { ...s.map, ...patch } })),
  /** Opens a task in Sarcină. */
  focus: (id: string) => {
    if (location.pathname !== "/") return location.assign("/#sarcina"); // from the operations page
    go("task", { focusId: id });
    loadRoutes();
  },
  /** Shows another of my tasks on the map without leaving it. */
  focusOnMap: (id: string) => { setState((s) => ({ focusId: id, map: { ...s.map, focus: "auto", mate: null, frameKey: s.map.frameKey + 1 } })); loadRoutes(); },

  switchMe: (id: string) => {
    save(ME_KEY, id);
    channelsText = "";
    setState({ meId: id, focusId: null, openChannel: null, steps: {}, assistant: { turns: [], busy: false }, sheet: null, channels: {}, messages: {}, pending: {}, toast: null });
    noticeNewTask(); // remembers this person's tasks
    loadRoutes();
    void channels.fresh();
  },
  setStatus: async (status: string) => {
    try { await api(`/api/staff/people/${enc(state.meId)}/status`, { method: "PATCH", json: { status } }); } catch (e) { fail(e); throw e; }
    await ops.fresh();
  },
  /** "Pe drum" / "Am ajuns" are steps on this device, as on the phone; the coordinator reads them in the task's chat. */
  advance: async (t: Task) => {
    const next = Math.min(2, (state.steps[t.id] ?? 0) + 1);
    setState((s) => ({ steps: { ...s.steps, [t.id]: next } }));
    const text = STEPS[next].post;
    if (text && t.channel_id) await actions.send(t.channel_id, text);
  },
  resolve: async (t: Task) => {
    try { await api(`/api/staff/tasks/${enc(t.id)}`, { method: "PATCH", json: { status: "rezolvat", by: state.meId } }); } catch (e) { fail(e); throw e; }
    setState((s) => ({ steps: { ...s.steps, [t.id]: 3 }, focusId: null }));
    notify({ kind: "ok", icon: "check", text: roleOn(t, state.meId) === "coordinator" ? "Incident închis. Echipa e liberă din nou." : "Sarcină rezolvată. Coordonatorul a fost anunțat." });
    await Promise.all([ops.fresh(), channels.fresh()]);
  },
  report: async ({ type, description, urgent }: { type: string; description: string; urgent: boolean }) => {
    const me = state.meId, at = sel.me(state)?.last_gps;
    const t = await api<Task>("/api/staff/tasks", { json: { type, description, severity: urgent ? 3 : 2, source: "staff", reporter_id: me, x: at?.x, y: at?.y, simulated: true } });
    await Promise.all([ops.fresh(), channels.fresh()]);
    const w = (state.ops.tasks.find((x) => x.id === t.id) ?? t).assignees.find((a) => a.role === "worker");
    notify({ kind: "ok", icon: "check", text: !w ? "Raport trimis. Căutăm cel mai apropiat coleg liber." : w.staff_id === me ? "Raport trimis. Ți-a fost asignat ție." : `Raport trimis. ${w.name} vine${w.distance_m == null ? "" : `, ${w.distance_m} m`}.` });
  },
  /** Profil → Demo: a real (simulated) task on the server, given to me. */
  simulateTask: async () => {
    const { meId, ops: { people } } = state;
    const me = sel.me(state), at = me?.last_gps;
    // In my own line of work and where I stand, so the dispatcher picks me like any other task.
    const demo = DEMO_TASK[me?.department ?? ""] ?? DEMO_TASK.tehnic;
    const reporter = people.find((p) => p.id !== meId && p.role !== "coordinator");
    try {
      const t = await api<Task>("/api/staff/tasks", { json: { ...demo, severity: 2, source: "staff", reporter_id: reporter?.id, x: at?.x, y: at?.y, simulated: true } });
      if (!t.assignees.some((a) => a.staff_id === meId)) await api(`/api/staff/tasks/${enc(t.id)}/assign`, { json: { staff_id: meId, by: meId } });
      await ops.fresh();
    } catch (e) { fail(e); }
  },

  goToChannel: (id: string) => { go("chat", { openChannel: id, sheet: null }); actions.markRead(id); void openMessages.fresh(); },
  /** Any conversation, also one I am not in (then read only). */
  lookInto: async (id: string) => {
    if (!state.channels[id]) {
      try { guest = (await api<{ channel: Channel }>(`/api/staff/channels/${enc(id)}/messages?limit=1`)).channel; } catch (e) { return fail(e); }
      const c = guest;
      setState((s) => ({ channels: { ...s.channels, [id]: c } }));
    }
    actions.goToChannel(id);
  },
  /** A conversation's messages without opening it (a plain read, nothing marked as read): the web Sarcină page's chat card. */
  peekMessages: (id: string) => loadMessages(id).catch(() => {}),
  /** After a change made outside this store (operations). */
  refresh: () => Promise.all([ops.fresh(), channels.fresh()]),
  closeChannel: () => setState({ openChannel: null }),
  markRead: (id: string) => {
    if (id === BROADCAST_ID) return; // each announcement waits for its own "Am citit"
    const who = state.meId, at = serverNowIso(), c = state.channels[id];
    if (c?.member_ids.length && !c.member_ids.includes(who)) return; // only looking
    if (c) setState((s) => ({ channels: { ...s.channels, [id]: { ...c, unread: 0 } } }));
    if (state.messages[id]) setMessages(id, (list) => list.map((m) => (m.author_id === who || m.read_by[who] ? m : { ...m, read_by: { ...m.read_by, [who]: at } })));
    api(`/api/staff/channels/${enc(id)}/read`, { json: { staff_id: who } }).then(() => { channelsText = ""; void channels.fresh(); }, () => {});
  },
  /** "Am citit" on one announcement. */
  ack: async (channelId: string, messageId: string) => {
    try { await api(`/api/staff/messages/${enc(messageId)}/read`, { json: { staff_id: state.meId } }); } catch (e) { fail(e); throw e; }
    await Promise.all([loadMessages(channelId).catch(() => {}), channels.fresh()]);
  },
  send: (channelId: string, text: string) => {
    const m: Message = { id: uid("local"), channel_id: channelId, author_id: state.meId, text, created_at: serverNowIso(), kind: "text", read_by: { [state.meId]: serverNowIso() } };
    setPending(m.id, "sending"); // before the message, so that a poll keeps it
    setMessages(channelId, (list) => [...list, m]);
    return post(channelId, m);
  },
  retry: (channelId: string, id: string) => { const m = state.messages[channelId]?.find((x) => x.id === id); if (m) void post(channelId, m); },
  discardMessage: (channelId: string, id: string) => { setPending(id, null); setMessages(channelId, (list) => list.filter((m) => m.id !== id)); },
  /** Opens the direct conversation with someone. */
  dm: async (other: string) => {
    try {
      const c = await api<Channel>("/api/staff/dm", { json: { a: state.meId, b: other } });
      setState((s) => ({ channels: { ...s.channels, [c.id]: { unread: 0, last_message: null, ...s.channels[c.id], ...c } } }));
      actions.goToChannel(c.id);
    } catch (e) { fail(e); }
  },

  /** A question for Claude, on the server. */
  ask: async (text: string) => {
    const message = text.trim();
    if (!message || state.assistant.busy) return;
    const who = state.meId, mine = session;
    addTurn({ role: "user", text: message }, true);
    let turn: Omit<Turn, "id">;
    try {
      const r = await api<{ reply: string; actions?: Turn["actions"] }>("/api/staff/assistant", { json: { staff_id: who, session_id: mine, message }, timeoutMs: 90_000 });
      turn = { role: "assistant", text: r.reply, actions: r.actions ?? [] };
    } catch (e) { turn = { role: "assistant", text: errText(e), error: true }; }
    if (state.meId !== who || session !== mine) return; // another account or a new conversation meanwhile
    addTurn(turn, false);
    void ops.fresh();
    void channels.fresh();
  },
  resetAssistant: () => {
    api("/api/staff/assistant/reset", { json: { staff_id: state.meId, session_id: session } }).catch(() => {});
    session = uid("beacon");
    setState({ assistant: { turns: [], busy: false } });
  },
};

/** Starts the live data; returns what stops it. */
export function startLive() {
  const jobs: [() => unknown, number][] = [[ops.run, 4000], [channels.run, 3000], [openMessages.run, 2000]];
  const all = () => { if (!document.hidden) jobs.forEach(([run]) => run()); };
  all();
  const timers = jobs.map(([run, ms]) => setInterval(() => { if (!document.hidden) run(); }, ms));
  document.addEventListener("visibilitychange", all);
  api<Zone[]>("/api/zones").then((zones) => setState({ zones }), () => {});
  api<{ anthropic: boolean }>("/api/health").then((h) => setState({ assistantOffline: !h.anthropic }), () => {});
  const stopHeat = loadHeat((heat) => setState({ heat }));

  const dark = window.matchMedia("(prefers-color-scheme: dark)");
  const scheme = () => setState({ systemScheme: dark.matches ? "dark" : "light" });
  scheme();
  dark.addEventListener("change", scheme);
  return () => {
    timers.forEach(clearInterval);
    document.removeEventListener("visibilitychange", all);
    dark.removeEventListener("change", scheme);
    stopHeat();
  };
}

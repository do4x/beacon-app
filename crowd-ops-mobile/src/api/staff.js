// Staff data layer: JS port of main's apps/mobile/src/lib/staff.ts (same endpoints, same polling), minus the
// incidents/alerts part. Polling only, no React context: every hook owns its own poller.
//
//   const { ops, online, reload } = useStaffOps();            // everything about people + tasks, every 4 s
//   const { channels } = useMyChannels(me);                     // channel list with unread counts, every 3 s
//   const { messages, channel } = useChannelMessages(id, me, true); // one channel, every 2 s
//   await staffApi.post(channelId, me, 'text');                 // writes; call reload() afterwards for instant feedback
//
// `online` is true / false / null (null = no answer yet). false only means "could not reach the server"
// (network error or timeout); an HTTP error such as a 404 leaves it true and shows up in `error`.
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { api } from './client';

// ---------------------------------------------------------------- types (mirror apps/server/src/staff/types.ts views)
/**
 * @typedef {'securitate'|'medical'|'curatenie'|'bar_logistica'|'tehnic'|'coordonare'} DeptId
 * @typedef {'liber'|'ocupat'|'pauza'|'offline'} StaffStatus
 * @typedef {{
 *   id: string, name: string, role: 'coordinator'|'employee', coordinator_level?: 'head'|'zone',
 *   coordinator_zone_ids?: string[], department: DeptId, skills: string[], status: StaffStatus, capacity: number,
 *   active_task_ids: string[], last_gps: {x: number, y: number, at: string}, zone_name: string,
 *   zone_assignment: {mode: string, manual_zone_id: string|null, current_zone_id: string|null},
 *   shift: {start: string, end: string}, on_shift: boolean, available: boolean
 * }} StaffPerson
 * @typedef {{
 *   staff_id: string, name: string, department: DeptId|null, role: 'worker'|'coordinator',
 *   distance_m: number|null, reason: string, assigned_at: string
 * }} TaskAssignee
 * @typedef {{
 *   id: string, incident_id?: string, type: string, priority: 'urgent'|'normal', severity: 1|2|3, description: string,
 *   x: number|null, y: number|null, zone_id: string|null, zone_name: string, status: 'in_coada'|'asignat'|'rezolvat',
 *   assignees: TaskAssignee[], required_count: number,
 *   concurrency: {conflicted: boolean, moves: number}, escalated: boolean, escalation_level: 0|1|2,
 *   from_queue?: boolean, channel_id?: string, created_at: string, resolved_at?: string, resolved_by?: string,
 *   events: {at: string, text: string}[]
 * }} StaffTask
 * @typedef {{
 *   id: string, channel_id: string, author_id: string, text: string, created_at: string,
 *   kind: 'text'|'system', read_by: Record<string, string>
 * }} StaffMessage
 * @typedef {{
 *   id: string, kind: 'broadcast'|'zone'|'department'|'incident'|'dm', name: string, task_id?: string,
 *   zone_id?: string, member_ids: string[], archived: boolean, created_at: string,
 *   unread?: number, last_message?: StaffMessage|null
 * }} StaffChannel
 * @typedef {{
 *   now: string, departments: {id: DeptId, name: string, icon: string}[], zones: {id: string, name: string, neighbours: string[]}[],
 *   people: StaffPerson[], tasks: StaffTask[], queue: string[]
 * }} StaffOps
 * @typedef {{tool: string, ok: boolean, summary: string, task_id?: string, channel_id?: string}} AssistantAction
 */

export const BROADCAST_ID = 'ch-broadcast'; // announcements: only coordinators post, everyone acknowledges "Am citit"
export const COORD_GROUP_ID = 'dm-coordonatori';
export const STATUS_LABEL = { liber: 'liber', ocupat: 'ocupat', pauza: 'pauză', offline: 'offline' };
export const TASK_META = {
  medical: { icon: '🚑', label: 'Medical' }, securitate: { icon: '🛡️', label: 'Securitate' }, copil_pierdut: { icon: '🧒', label: 'Copil pierdut' },
  toaleta: { icon: '🚻', label: 'Toaletă' }, curatenie: { icon: '🧹', label: 'Curățenie' }, tehnic: { icon: '🔧', label: 'Tehnic' },
  bar_logistica: { icon: '🍺', label: 'Bar / logistică' }, aglomeratie: { icon: '👥', label: 'Aglomerație' }, altele: { icon: '❗', label: 'Altele' },
};

const MESSAGE_LIMIT = 100; // messages fetched per poll of one channel (the server default is 200)

// ---------------------------------------------------------------- time helpers
// The server runs on a demo clock (it starts at Sat 22:30 festival time, 2026-07-18), so its timestamps are NOT
// close to the phone's Date.now(). Every ops snapshot carries `now`; we remember the difference and use it in ago().
let serverOffsetMs = 0;
/** Remember how far the server's clock is from this phone's clock. Called by useStaffOps on every snapshot. */
export const syncServerClock = (serverNowIso) => {
  const t = Date.parse(serverNowIso);
  if (!Number.isNaN(t)) serverOffsetMs = t - Date.now();
};

/** "12s", "5 min", "3 h", "2 z": how long ago an ISO timestamp from the server was (server clock). */
export const ago = (iso) => {
  const s = Math.max(0, Math.round((Date.now() + serverOffsetMs - Date.parse(iso)) / 1000));
  if (s < 60) return `${s}s`;
  if (s < 3600) return `${Math.round(s / 60)} min`;
  if (s < 86400) return `${Math.round(s / 3600)} h`;
  return `${Math.round(s / 86400)} z`;
};

let clockFormat; // Intl.DateTimeFormat for Europe/Bucharest, or null when this engine cannot do time zones
/** "HH:mm" in Europe/Bucharest. */
export const clockTime = (iso) => {
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  if (clockFormat === undefined) {
    try {
      clockFormat = new Intl.DateTimeFormat('ro-RO', { timeZone: 'Europe/Bucharest', hour: '2-digit', minute: '2-digit', hour12: false });
    } catch {
      clockFormat = null;
    }
  }
  if (clockFormat) return clockFormat.format(d);
  // Fallback without Intl time zones: festival time is summer time, UTC+3.
  const local = new Date(d.getTime() + 3 * 3600_000);
  return `${String(local.getUTCHours()).padStart(2, '0')}:${String(local.getUTCMinutes()).padStart(2, '0')}`;
};

// ---------------------------------------------------------------- polling
// createPoller is plain JS (no React) so it can be tested on its own; usePoll below wraps it in an effect.
//  - runs fn right away, then every `ms`
//  - never overlaps: a tick is skipped while a request is still in flight
//  - paused while the app is in the background (AppState != 'active'), resumes with an immediate run
//  - reports { online, error } through onStatus; stop() aborts the in-flight request
// fn(signal) must pass `signal` to api() so a stopped poller never applies a stale answer.
const appIsActive = () => {
  const s = AppState.currentState;
  return s === 'active' || s == null || s === 'unknown'; // some platforms report nothing at startup
};

export function createPoller(fn, ms, onStatus) {
  let stopped = false;
  let inFlight = null; // promise of the running request
  let queued = false; // reload() asked for a fresh run while one was in flight
  let controller = null;
  let timer = null;

  const report = (error) => {
    if (stopped) return;
    // status 0 = no HTTP answer at all (offline / timeout); anything else means the server is reachable
    onStatus({ online: !(error && error.status === 0), error: error || null });
  };

  function execute() {
    controller = new AbortController();
    const mine = controller;
    inFlight = Promise.resolve()
      .then(() => fn(mine.signal))
      .then(() => report(null), (e) => { if (!mine.signal.aborted) report(e); })
      .finally(() => {
        inFlight = null;
        if (queued && !stopped) { queued = false; execute(); }
      });
    return inFlight;
  }

  const tick = () => { if (!stopped && !inFlight && appIsActive()) execute(); };
  const startTimer = () => { if (!timer) timer = setInterval(tick, ms); };
  const stopTimer = () => { if (timer) { clearInterval(timer); timer = null; } };

  const subscription = AppState.addEventListener('change', (state) => {
    if (state === 'active') { tick(); startTimer(); } else stopTimer();
  });

  if (appIsActive()) { execute(); startTimer(); }

  return {
    /** Fetch now (also while a request is in flight: a fresh run follows it). Never rejects. */
    reload() {
      if (stopped) return Promise.resolve();
      if (!inFlight) return execute();
      queued = true;
      return inFlight.then(() => inFlight || undefined);
    },
    stop() {
      stopped = true;
      stopTimer();
      subscription?.remove?.();
      controller?.abort();
    },
  };
}

/**
 * Poll `fn(signal)` every `ms` while mounted. `deps` restart the poller (like useEffect deps);
 * `fn` itself is read from a ref, so it may close over fresh props and state.
 * @returns {{ online: boolean|null, error: Error|null, reload: () => Promise<void> }}
 */
export function usePoll(fn, ms, deps) {
  const fnRef = useRef(fn);
  fnRef.current = fn;
  const pollerRef = useRef(null);
  const [status, setStatus] = useState({ online: null, error: null });
  useEffect(() => {
    const poller = createPoller(
      (signal) => fnRef.current(signal),
      ms,
      (next) => setStatus((prev) => (prev.online === next.online && prev.error?.message === next.error?.message ? prev : next)),
    );
    pollerRef.current = poller;
    return () => { poller.stop(); if (pollerRef.current === poller) pollerRef.current = null; };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
  const reload = useCallback(() => pollerRef.current?.reload() ?? Promise.resolve(), []);
  return { online: status.online, error: status.error, reload };
}

// ---------------------------------------------------------------- hooks
/** People, tasks, queue, departments, zones (GET /api/staff/ops) every 4 s. @returns {{ops: StaffOps|null, online, error, reload}} */
export function useStaffOps() {
  const [ops, setOps] = useState(null);
  const poll = usePoll(async (signal) => {
    const next = await api('/api/staff/ops', { signal });
    syncServerClock(next.now);
    setOps(next);
  }, 4000, []);
  return { ops, ...poll };
}

/** The channels `me` belongs to, with unread counts and last message (GET /api/staff/channels?staff_id=) every 3 s. */
export function useMyChannels(me) {
  const [state, setState] = useState({ me: null, channels: [] });
  const poll = usePoll(async (signal) => {
    if (!me) return;
    const channels = await api(`/api/staff/channels?staff_id=${encodeURIComponent(me)}`, { signal });
    setState({ me, channels });
  }, 3000, [me]);
  /** @type {StaffChannel[]} */
  const channels = state.me === me ? state.channels : []; // never show the previous person's channels
  return { channels, ...poll };
}

/**
 * Messages of one channel every 2 s. With autoRead it marks the channel read when `me` is a member, like the
 * reference app, but never for the broadcast channel: there "Am citit" is an explicit staffApi.ack().
 */
export function useChannelMessages(channelId, me, autoRead) {
  const key = `${channelId}|${me}`;
  const [state, setState] = useState({ key: null, messages: [], channel: null });
  const poll = usePoll(async (signal) => {
    if (!channelId) return;
    const r = await api(`/api/staff/channels/${encodeURIComponent(channelId)}/messages?limit=${MESSAGE_LIMIT}`, { signal });
    setState({ key, messages: r.messages, channel: r.channel });
    const isBroadcast = r.channel.kind === 'broadcast' || channelId === BROADCAST_ID;
    const hasUnread = r.messages.some((m) => m.author_id !== me && !m.read_by[me]);
    if (autoRead && !isBroadcast && hasUnread && r.channel.member_ids.includes(me)) {
      await api(`/api/staff/channels/${encodeURIComponent(channelId)}/read`, { method: 'POST', json: { staff_id: me }, signal }).catch(() => {});
    }
  }, 2000, [channelId, me, autoRead]);
  const fresh = state.key === key; // drop the previous channel's messages while the new one loads
  /** @type {StaffMessage[]} */
  const messages = fresh ? state.messages : [];
  /** @type {StaffChannel|null} */
  const channel = fresh ? state.channel : null;
  return { messages, channel, ...poll };
}

// ---------------------------------------------------------------- writes
const enc = encodeURIComponent;
const pt = (p) => (Array.isArray(p) ? `${p[0]},${p[1]}` : `${Math.round(p.x)},${Math.round(p.y)}`);

export const staffApi = {
  /** Post a text message. 403 when `author_id` is not a member (or not a coordinator, on the broadcast). */
  post: (channelId, author_id, text) => api(`/api/staff/channels/${enc(channelId)}/messages`, { method: 'POST', json: { author_id, text } }),
  /** "Am citit" on one (broadcast) message. */
  ack: (messageId, staff_id) => api(`/api/staff/messages/${enc(messageId)}/read`, { method: 'POST', json: { staff_id } }),
  /** Get or create the 1:1 channel between two people. @returns {Promise<StaffChannel>} */
  dm: (a, b) => api('/api/staff/dm', { method: 'POST', json: { a, b } }),
  /** Mark a task as solved. @returns {Promise<StaffTask>} */
  resolve: (taskId, by) => api(`/api/staff/tasks/${enc(taskId)}`, { method: 'PATCH', json: { status: 'rezolvat', by } }),
  /** liber | ocupat | pauza | offline */
  setStatus: (staffId, status) => api(`/api/staff/people/${enc(staffId)}/status`, { method: 'PATCH', json: { status } }),
  /** Ask the staff chatbot. Slow (model + tools), so a longer timeout. session_id must be at least 4 characters. */
  assistant: (staff_id, session_id, message) =>
    api('/api/staff/assistant', { method: 'POST', json: { staff_id, session_id, message }, timeoutMs: 45000 }),
  assistantReset: (staff_id, session_id) => api('/api/staff/assistant/reset', { method: 'POST', json: { staff_id, session_id } }),
  /** Walking route between two map points ({x, y} or [x, y], image pixels). @returns {Promise<{points: number[][], distance_m: number}>} */
  route: (from, to, signal) => api(`/api/route?from=${pt(from)}&to=${pt(to)}`, { signal }),
};

// ---------------------------------------------------------------- small selectors
/** Tasks `me` is on (worker or coordinator), open ones first. Coordinators are not in person.active_task_ids, so read assignees. */
export const tasksOf = (ops, me) =>
  (ops?.tasks || [])
    .filter((t) => t.assignees.some((a) => a.staff_id === me))
    .sort((a, b) => (a.status === 'rezolvat') - (b.status === 'rezolvat'));

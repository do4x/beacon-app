import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { api } from './api/client';
import { BROADCAST_ID, staffApi, useMyChannels, useStaffOps } from './api/staff';
import { STEPS, taskMeta } from './labels';
import { buzz } from './ui';

// Everything the screens share: who I am, the live ops snapshot, my current task, my channels, and the
// actions that change them. Data comes from the staff backend (apps/server), polled by api/staff.js.

const SessionContext = createContext(null);
export const useSession = () => useContext(SessionContext);

const DEFAULT_ME = process.env.EXPO_PUBLIC_STAFF_ID || 'stf-021'; // Lucian Popa, medic at the Central Stage (mock)
const WALK_M_PER_MIN = 75; // ~1.25 m/s through a crowd

export function SessionProvider({ children }) {
  const [meId, setMeId] = useState(DEFAULT_ME);
  const [tab, setTab] = useState('task');
  const [openChannel, setOpenChannel] = useState(null); // channel id shown in the Chat tab
  const [toast, setToast] = useState(null);
  const { ops, online, reload: reloadOps } = useStaffOps();
  const { channels, reload: reloadChannels } = useMyChannels(meId);

  const people = useMemo(() => new Map((ops?.people ?? []).map((p) => [p.id, p])), [ops]);
  const me = people.get(meId) ?? null;

  // My open tasks: the ones I do (worker) before the ones I supervise (coordinator), urgent and oldest first.
  const myTasks = useMemo(() => {
    const role = (t) => t.assignees.find((a) => a.staff_id === meId)?.role;
    return (ops?.tasks ?? [])
      .filter((t) => t.status !== 'rezolvat' && role(t))
      .sort((a, b) => (role(a) === 'worker' ? 0 : 1) - (role(b) === 'worker' ? 0 : 1) || (a.priority === 'urgent' ? 0 : 1) - (b.priority === 'urgent' ? 0 : 1) || a.created_at.localeCompare(b.created_at));
  }, [ops, meId]);
  const [focusId, setFocusId] = useState(null); // coordinators can hold several tasks
  const task = myTasks.find((t) => t.id === focusId) ?? myTasks[0] ?? null;
  const myRole = task?.assignees.find((a) => a.staff_id === meId)?.role ?? null;

  // Pe drum / Am ajuns are steps on this phone between the server's "asignat" and "rezolvat".
  const [steps, setSteps] = useState({});
  const step = task ? (steps[task.id] ?? 0) : 0;

  // Walking route from my position to the task (server A* over the walk grid).
  const [route, setRoute] = useState(null);
  const from = me?.last_gps;
  useEffect(() => {
    setRoute(null);
    if (!task || !from || task.x == null) return;
    const ctrl = new AbortController();
    staffApi
      .route(from, { x: task.x, y: task.y }, ctrl.signal)
      .then((r) => setRoute({ taskId: task.id, points: r.points.map(([x, y]) => ({ x, y })), m: r.distance_m, min: Math.max(1, Math.ceil(r.distance_m / WALK_M_PER_MIN)) }))
      .catch(() => {});
    return () => ctrl.abort();
  }, [task?.id, from?.x, from?.y]); // eslint-disable-line react-hooks/exhaustive-deps

  // A task that is new to me pulls the phone to the Task tab, buzzes and drops a banner. Switching identity
  // or the first snapshot after launch is not news, so it stays quiet.
  const seen = useRef({ me: null, ids: null });
  useEffect(() => {
    if (!ops) return;
    const ids = new Set(myTasks.map((t) => t.id));
    const prev = seen.current;
    if (prev.me === meId && prev.ids) {
      const fresh = myTasks.find((t) => !prev.ids.has(t.id));
      if (fresh) {
        buzz('alert');
        setTab('task');
        setFocusId(fresh.id);
        const meta = taskMeta(fresh.type);
        setToast({ id: fresh.id, urgent: fresh.priority === 'urgent', title: `Sarcină nouă · ${meta.label}`, body: `${fresh.zone_name} · ${fresh.description}` });
      }
    }
    seen.current = { me: meId, ids };
  }, [ops, meId]); // eslint-disable-line react-hooks/exhaustive-deps

  const unread = useMemo(() => channels.filter((c) => !c.archived).reduce((n, c) => n + (c.unread || 0), 0), [channels]);
  const pendingBroadcast = useMemo(() => channels.find((c) => c.id === BROADCAST_ID)?.unread ?? 0, [channels]);

  const switchMe = useCallback((id) => {
    setMeId(id);
    setFocusId(null);
    setOpenChannel(null);
    setSteps({});
  }, []);

  const setStatus = useCallback(
    async (status) => {
      await staffApi.setStatus(meId, status);
      await reloadOps();
    },
    [meId, reloadOps],
  );

  // Next local step; the coordinator reads it in the task's chat.
  const advance = useCallback(
    async (t, to) => {
      const next = to ?? Math.min(2, (steps[t.id] ?? 0) + 1);
      setSteps((s) => ({ ...s, [t.id]: next }));
      const text = STEPS[next]?.post;
      if (text && t.channel_id) {
        await staffApi.post(t.channel_id, meId, text).catch(() => {});
        reloadChannels();
      }
    },
    [steps, meId, reloadChannels],
  );

  const resolve = useCallback(
    async (t) => {
      await staffApi.resolve(t.id, meId);
      setSteps((s) => ({ ...s, [t.id]: 3 }));
      await Promise.all([reloadOps(), reloadChannels()]);
    },
    [meId, reloadOps, reloadChannels],
  );

  // A staff report becomes a task, auto-assigned by the dispatcher to the best free person (maybe me).
  const report = useCallback(
    async ({ type, description, urgent, at }) => {
      const pos = at ?? me?.last_gps;
      const t = await api('/api/staff/tasks', {
        json: { type, description, severity: urgent ? 3 : 2, source: 'staff', reporter_id: meId, x: pos?.x, y: pos?.y, simulated: true },
      });
      await Promise.all([reloadOps(), reloadChannels()]);
      return t;
    },
    [me, meId, reloadOps, reloadChannels],
  );

  const goToChannel = useCallback((id) => {
    setOpenChannel(id);
    setTab('chat');
  }, []);

  const value = {
    meId,
    me,
    switchMe,
    ops,
    online,
    people,
    task,
    myTasks,
    setFocusId,
    myRole,
    step,
    route: route && task && route.taskId === task.id ? route : null,
    channels,
    unread,
    pendingBroadcast,
    tab,
    setTab,
    openChannel,
    setOpenChannel,
    goToChannel,
    toast,
    setToast,
    setStatus,
    advance,
    resolve,
    report,
    reloadOps,
    reloadChannels,
  };
  return <SessionContext.Provider value={value}>{children}</SessionContext.Provider>;
}

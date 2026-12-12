// Client for the staff chat + task dispatch API (/api/staff/*, apps/server/src/routes/staffchat.ts). Polling only:
// the staff state lives in the API server's memory (MOCK people, no Supabase tables), so there is no Realtime feed.
import { useCallback, useEffect, useRef, useState } from "react";
import type { IconName } from "../components/Icon.tsx";
import type { Kind } from "../components/ui.tsx";
import { api } from "./api.ts";

export type DeptId = "securitate" | "medical" | "curatenie" | "bar_logistica" | "tehnic" | "coordonare";
export type StaffStatus = "liber" | "ocupat" | "pauza" | "offline";

export interface StaffPerson {
  id: string;
  name: string;
  role: "coordinator" | "employee";
  coordinator_level?: "head" | "zone";
  department: DeptId;
  skills: string[];
  status: StaffStatus;
  capacity: number;
  active_task_ids: string[];
  last_gps: { x: number; y: number; at: string };
  zone_name: string;
  on_shift: boolean;
  available: boolean;
}

export interface StaffTask {
  id: string;
  incident_id?: string;
  source: "fan_report" | "staff" | "ai_alert";
  type: string;
  priority: "urgent" | "normal";
  severity: 1 | 2 | 3;
  description: string;
  x: number | null;
  y: number | null;
  zone_name: string;
  status: "in_coada" | "asignat" | "rezolvat";
  assignees: { staff_id: string; name: string; department: DeptId | null; role: "worker" | "coordinator"; distance_m: number | null; reason: string; assigned_at: string }[];
  concurrency: { conflicted: boolean; moves: number };
  staff_still_needed: number;
  escalated: boolean;
  escalation_level: 0 | 1 | 2;
  from_queue?: boolean;
  /** Set once the dispatcher has looked for people and found too few. */
  queued_at?: string;
  required_departments: string[];
  required_skills: string[];
  reporter_name: string;
  resolved_by_name: string | null;
  channel_id?: string;
  created_at: string;
  resolved_at?: string;
  events: { at: string; text: string }[];
  simulated: boolean;
}

export interface StaffChannel {
  id: string;
  kind: "broadcast" | "zone" | "department" | "incident" | "dm";
  name: string;
  task_id?: string;
  member_ids: string[];
  archived: boolean;
  created_at: string;
  unread?: number;
  last_message?: StaffMessage | null;
}

export interface StaffMessage {
  id: string;
  channel_id: string;
  author_id: string;
  text: string;
  created_at: string;
  kind: "text" | "system";
  read_by: Record<string, string>;
}

export interface StaffOps {
  now: string;
  departments: { id: DeptId; name: string; icon: string }[];
  people: StaffPerson[];
  tasks: StaffTask[];
  queue: string[];
}

/** Staff dots on the map (Leaflet's SVG): the departments' signal colours from globals.css. */
export const DEPT_COLOR: Record<DeptId, string> = {
  securitate: "#2e7cf6",
  medical: "#f0453a",
  curatenie: "#12b5a0",
  bar_logistica: "#e0a800",
  tehnic: "#8b5cf6",
  coordonare: "#e0338e",
};

/** Server texts carry emoji markers ("✅ … asignat automat"); the dashboard has its own icons. */
export const noEmoji = (t: string) => t.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu, "").replace(/\s{2,}/g, " ").trim();

export const TASK_META: Record<string, { kind: Kind; icon: IconName; label: string }> = {
  medical: { kind: "medical", icon: "cross", label: "Medical" },
  securitate: { kind: "securitate", icon: "shield", label: "Securitate" },
  copil_pierdut: { kind: "copil_pierdut", icon: "child", label: "Copil pierdut" },
  toaleta: { kind: "toaleta", icon: "broom", label: "Toaletă" },
  curatenie: { kind: "curatenie", icon: "broom", label: "Curățenie" },
  tehnic: { kind: "tehnic", icon: "wrench", label: "Tehnic" },
  bar_logistica: { kind: "bar_logistica", icon: "cup", label: "Bar / logistică" },
  aglomeratie: { kind: "aglomeratie", icon: "users", label: "Aglomerație" },
  altele: { kind: "altele", icon: "alert", label: "Altele" },
};

/** Dispatcher lines as the phone shows them: no emoji, no raw ids ("(curatenie)", "prim_ajutor", "tsk-006"). */
export const cleanSystem = (t: string) => noEmoji(t)
  .replace(/^Sarcină creată\s*\([^,()]+,\s*(urgent|normal)(?:,\s*sev\.\s*\d+)?\)\s*în\s+/u, (_, p) => `Sarcină ${p === "urgent" ? "urgentă " : ""}creată în `)
  .replace(/\(([a-z_]+)\)(?=\s+asignat)/g, (all, d) => (TASK_META[d] ? `(${TASK_META[d].label.toLowerCase()})` : all))
  .replace(/\s*\(tsk-\d+\)/g, "")
  .replace(/\b0 sarcini active\b/g, "liber")
  .replace(/\bskill (?=\w+_)/g, "")
  .replace(/_/g, " ")
  .replace(/^ESCALADAT\b/, "Escaladat");

function usePoll(fn: () => Promise<void>, ms: number, deps: unknown[]) {
  const ref = useRef(fn);
  ref.current = fn;
  useEffect(() => {
    let alive = true;
    const run = () => { if (alive) ref.current().catch(() => {}); };
    run();
    const id = setInterval(run, ms);
    return () => { alive = false; clearInterval(id); };
  }, deps); // eslint-disable-line react-hooks/exhaustive-deps
}

/** People, tasks and queue (one snapshot, ~45 KB), every 4 s. */
export function useStaffOps() {
  const [ops, setOps] = useState<StaffOps | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setOps(await api<StaffOps>("/api/staff/ops"));
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  usePoll(load, 4000, []);
  return { ops, error, reload: load };
}

/** The channels "me" belongs to, with unread counts, every 3 s. */
export function useMyChannels(me: string) {
  const [channels, setChannels] = useState<StaffChannel[]>([]);
  const load = useCallback(async () => setChannels(await api<StaffChannel[]>(`/api/staff/channels?staff_id=${encodeURIComponent(me)}`)), [me]);
  usePoll(load, 3000, [me]);
  return { channels, reload: load };
}

/** Messages of one channel, every 2 s. Opening a channel marks it read, except the broadcast (explicit "Am citit"). */
export function useChannelMessages(channelId: string | null, me: string, autoRead: boolean) {
  const [messages, setMessages] = useState<StaffMessage[]>([]);
  const [channel, setChannel] = useState<StaffChannel | null>(null);
  const load = useCallback(async () => {
    if (!channelId) { setMessages([]); return; }
    const r = await api<{ channel: StaffChannel; messages: StaffMessage[] }>(`/api/staff/channels/${encodeURIComponent(channelId)}/messages?limit=300`);
    setMessages(r.messages);
    setChannel(r.channel);
    if (autoRead && r.channel.member_ids.includes(me) && r.messages.some((m) => m.author_id !== me && !m.read_by[me])) {
      await api(`/api/staff/channels/${encodeURIComponent(channelId)}/read`, { method: "POST", json: { staff_id: me } }).catch(() => {});
    }
  }, [channelId, me, autoRead]);
  useEffect(() => { setMessages([]); setChannel(null); }, [channelId]);
  usePoll(load, 2000, [channelId, me, autoRead]);
  return { messages, channel, reload: load };
}

export const staffApi = {
  post: (channelId: string, author_id: string, text: string) =>
    api<StaffMessage>(`/api/staff/channels/${encodeURIComponent(channelId)}/messages`, { method: "POST", json: { author_id, text } }),
  ack: (messageId: string, staff_id: string) => api(`/api/staff/messages/${encodeURIComponent(messageId)}/read`, { method: "POST", json: { staff_id } }),
  dm: (a: string, b: string) => api<StaffChannel>("/api/staff/dm", { method: "POST", json: { a, b } }),
  resolve: (taskId: string, by: string) => api<StaffTask>(`/api/staff/tasks/${encodeURIComponent(taskId)}`, { method: "PATCH", json: { status: "rezolvat", by } }),
  /** "Preia cazul" (staffId = by) or "Deleagă cazul". */
  assign: (taskId: string, staff_id: string, by: string) => api<StaffTask>(`/api/staff/tasks/${encodeURIComponent(taskId)}/assign`, { method: "POST", json: { staff_id, by } }),
  assignIncident: (incidentId: string, staff_id: string, by: string) => api<StaffTask>(`/api/incidents/${encodeURIComponent(incidentId)}/assign`, { method: "POST", json: { staff_id, by } }),
  setStatus: (staffId: string, status: StaffStatus) => api(`/api/staff/people/${encodeURIComponent(staffId)}/status`, { method: "PATCH", json: { status } }),
};

// ---------------------------------------------------------------- staff chatbot (AI)
export interface AssistantAction { tool: string; ok: boolean; summary: string; task_id?: string; channel_id?: string }
export interface AssistantEntry { role: "user" | "assistant"; text: string; actions?: AssistantAction[]; error?: boolean }

const convKey = (me: string) => `nibiru.staff.assistant.${me}`;
function loadConv(me: string): { sessionId: string; entries: AssistantEntry[] } {
  try {
    const raw = sessionStorage.getItem(convKey(me));
    if (raw) return JSON.parse(raw);
  } catch { /* ignore */ }
  return { sessionId: `web-${Math.random().toString(36).slice(2, 10)}`, entries: [] };
}

/** Conversation with the staff assistant, per identity, kept for the browser tab (sessionStorage). */
export function useStaffAssistant(me: string) {
  const [conv, setConv] = useState(() => loadConv(me));
  const [busy, setBusy] = useState(false);
  useEffect(() => { setConv(loadConv(me)); }, [me]);
  useEffect(() => { sessionStorage.setItem(convKey(me), JSON.stringify(conv)); }, [conv, me]);

  const send = useCallback(async (text: string) => {
    const t = text.trim();
    if (!t || busy) return;
    setBusy(true);
    setConv((c) => ({ ...c, entries: [...c.entries, { role: "user", text: t }] }));
    try {
      const r = await api<{ reply: string; actions: AssistantAction[] }>("/api/staff/assistant", {
        method: "POST", json: { staff_id: me, session_id: conv.sessionId, message: t },
      });
      setConv((c) => ({ ...c, entries: [...c.entries, { role: "assistant", text: r.reply, actions: r.actions }] }));
    } catch (e) {
      setConv((c) => ({ ...c, entries: [...c.entries, { role: "assistant", text: (e as Error).message, error: true }] }));
    }
    setBusy(false);
  }, [busy, me, conv.sessionId]);

  const reset = useCallback(() => {
    api("/api/staff/assistant/reset", { method: "POST", json: { staff_id: me, session_id: conv.sessionId } }).catch(() => {});
    setConv({ sessionId: `web-${Math.random().toString(36).slice(2, 10)}`, entries: [] });
  }, [me, conv.sessionId]);

  return { entries: conv.entries, busy, send, reset };
}

const ME_KEY = "nibiru.staff.me";
export function useStaffIdentity() {
  const [me, setMeState] = useState<string>(() => (typeof window !== "undefined" && localStorage.getItem(ME_KEY)) || "stf-001");
  const setMe = useCallback((id: string) => {
    localStorage.setItem(ME_KEY, id);
    setMeState(id);
  }, []);
  return [me, setMe] as const;
}

export const clockTime = (iso: string) =>
  new Date(iso).toLocaleTimeString("ro-RO", { timeZone: "Europe/Bucharest", hour: "2-digit", minute: "2-digit" });

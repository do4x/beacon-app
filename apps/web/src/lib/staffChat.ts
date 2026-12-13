// The team (people, tasks) and its task dispatch, from the API (/api/staff/*, apps/server/src/routes/staffchat.ts). Polling only:
// the staff state lives in the API server's memory (MOCK people, no Supabase tables), so there is no Realtime feed.
import { useCallback, useEffect, useRef, useState } from "react";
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

export const staffApi = {
  resolve: (taskId: string, by: string) => api<StaffTask>(`/api/staff/tasks/${encodeURIComponent(taskId)}`, { method: "PATCH", json: { status: "rezolvat", by } }),
  /** "Preia cazul" (staffId = by) or "Deleagă cazul". */
  assign: (taskId: string, staff_id: string, by: string) => api<StaffTask>(`/api/staff/tasks/${encodeURIComponent(taskId)}/assign`, { method: "POST", json: { staff_id, by } }),
  assignIncident: (incidentId: string, staff_id: string, by: string) => api<StaffTask>(`/api/incidents/${encodeURIComponent(incidentId)}/assign`, { method: "POST", json: { staff_id, by } }),
};

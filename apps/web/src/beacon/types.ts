// What the staff server sends (/api/staff/*), and the state of the phone screens.
import type { Zone } from "../../../../packages/shared/types.ts";

export type TabKey = "task" | "map" | "chat" | "assistant";
/** The operations page (/operatiuni). */
export type OpsTab = "alerts" | "incidents" | "cameras" | "signals";
export type SheetName = "profile" | "report" | "newdm";
export type ThemeMode = "system" | "light" | "dark";
export type Scheme = "light" | "dark";
export type StaffStatus = "liber" | "ocupat" | "pauza" | "offline";
export type Role = "worker" | "coordinator";
export interface Point { x: number; y: number }

export interface Person {
  id: string;
  name: string;
  role: "coordinator" | "employee";
  coordinator_level?: "head" | "zone";
  coordinator_zone_ids?: string[];
  department: string;
  skills: string[];
  status: StaffStatus;
  shift: { start: string; end: string };
  zone_assignment?: { current_zone_id: string | null };
  zone_name: string;
  capacity: number;
  active_task_ids: string[];
  last_gps: (Point & { at: string }) | null;
  stats?: { tasks_done: number; tasks_received: number };
  on_shift: boolean;
  available: boolean;
}

export interface Assignee { staff_id: string; name: string; department: string | null; role: Role; distance_m: number | null; reason: string; assigned_at: string }

export interface Task {
  id: string;
  incident_id?: string;
  type: string;
  priority: "urgent" | "normal";
  severity: 1 | 2 | 3;
  description: string;
  x: number | null;
  y: number | null;
  zone_name: string;
  status: "in_coada" | "asignat" | "rezolvat";
  assignees: Assignee[];
  concurrency?: { conflicted: boolean; moves: number };
  escalated: boolean;
  escalation_level: number;
  from_queue?: boolean;
  staff_still_needed: number;
  /** Set once the dispatcher has looked for people and found too few. */
  queued_at?: string;
  required_departments: string[];
  required_skills: string[];
  reporter_name: string;
  resolved_by_name: string | null;
  channel_id?: string;
  created_at: string;
  events: { at: string; text: string }[];
}

export interface Message { id: string; channel_id: string; author_id: string; text: string; created_at: string; kind: "text" | "system"; read_by: Record<string, string> }

export interface Channel {
  id: string;
  kind: "broadcast" | "zone" | "department" | "incident" | "dm";
  name: string;
  department?: string;
  task_id?: string;
  member_ids: string[];
  archived: boolean;
  created_at: string;
  unread?: number;
  last_message?: Message | null;
}

export interface Ops { now: string; people: Person[]; tasks: Task[]; queue: string[]; zones: { id: string; name: string }[] }

/** A walking route on the server's grid. */
export interface ServerRoute { points: [number, number][]; distance_m: number }
/** What the screens show: the walked route, or a straight estimate while there is none (`points` is then one line). */
export interface Route { points: [number, number][] | null; m: number; min: number }

export interface Hotspot extends Point { max: number }
/** How crowded it is. `image`: the density picture, placed in map pixels. */
export interface Heat {
  scale: { label: string; upTo: number | null }[];
  watch: number;
  /** Hotspots are listed from this density up. */
  limit: number;
  people: number;
  hotspots: Hotspot[];
  /** A still picture, only for the recorded sample; the live crowd is drawn by lib/heatMotion.ts. */
  image: { url: string; x: number; y: number; w: number; h: number } | null;
}

export interface Receipt { tool: string; ok: boolean; summary: string; task_id?: string; channel_id?: string }
export interface Turn { id: string; role: "user" | "assistant"; text: string; actions?: Receipt[]; error?: boolean }
export interface NoticeInfo { id: string; kind: string; icon: string; text: string }
export interface ToastInfo { id: string; kind: string; urgent: boolean; title: string; body: string }
export type Pending = "sending" | "failed" | "uncertain";
export type MapFocus = "auto" | "me" | "all" | "spot";

export interface State {
  /** False until the server's first answer: the screens need to know who I am. */
  ready: boolean;
  online: boolean | null;
  ops: Ops;
  zones: Zone[];
  channels: Record<string, Channel>;
  messages: Record<string, Message[]>;
  /** By task id, then staff id. */
  routes: Record<string, Record<string, ServerRoute>>;
  meId: string;
  tab: TabKey;
  openChannel: string | null;
  focusId: string | null;
  /** Task id -> local step: 0 asignat, 1 pe drum, 2 am ajuns, 3 rezolvat. */
  steps: Record<string, number>;
  sheet: { name: SheetName; props: { type?: string } } | null;
  /** Four phones: the one the sheet was opened from. */
  sheetTab: TabKey;
  toast: ToastInfo | null;
  notice: NoticeInfo | null;
  themeMode: ThemeMode;
  systemScheme: Scheme;
  map: { heat: boolean; team: boolean; frameKey: number; focus: MapFocus; mate: string | null };
  heat: Heat;
  assistant: { turns: Turn[]; busy: boolean };
  assistantOffline: boolean;
  /** My messages the server has not confirmed. */
  pending: Record<string, Pending>;
  /** Four phones: the one a link has just jumped to. */
  pulse: { tab: TabKey; n: number } | null;
}

// CSS variables in `style`.
declare module "react" { interface CSSProperties { [v: `--${string}`]: string | number | undefined } }

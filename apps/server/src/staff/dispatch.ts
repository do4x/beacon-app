// Task dispatch: AUTO-ASSIGNMENT (no accept step). Routing rules -> eligible pool -> score -> assign.
// Every decision runs inside ONE serialized critical section (withDispatchLock). Reports arriving within
// BATCH_WINDOW_MS are resolved together (urgent first, then severity, then age), with an optimistic version
// check per staff record; losers move to the next candidate and get the concurrency tag. No one left -> queue.
// See docs/ARCHITECTURE.md "Staff chat & dispatch".
import { fitWarning, unavailableReason } from "../../../../packages/shared/assign.ts";
import { centroid, distancePx, zoneForPoint } from "../../../../packages/shared/geo.ts";
import type { Incident, IncidentType } from "../../../../packages/shared/types.ts";
import { now } from "../clock.ts";
import { walkingMeters } from "../route.ts";
import { getIncident, updateIncident } from "../store.ts";
import {
  archiveChannel, deptChannelId, ensureIncidentChannel, initChannels, syncZoneMembership, system, zoneChannelId, COORD_GROUP_ID,
} from "./channels.ts";
import {
  activeCount, available, displayName, headCoordinator, loadSeeds, onShift, people, person, scheduleSnapshot, state, zoneCoordinator, zoneName,
} from "./state.ts";
import { computeAdjacency, neighbourZones } from "./zones.ts";
import { HttpError, type Assignee, type DepartmentId, type Priority, type RoutingRule, type StaffProfile, type Task, type TaskType } from "./types.ts";

const num = (v: string | undefined, d: number) => (v && !Number.isNaN(Number(v)) ? Number(v) : d);

// ---------- tunables (documented in docs/ARCHITECTURE.md) ----------
/** Score = lower is better. */
export const SCORE = {
  PER_WALKING_M: 1.0,
  PER_ACTIVE_TASK: 80,
  SAME_ZONE_BONUS: 60,
  SKILL_BONUS: 50,
} as const;
export const SHORTLIST = 10; // nearest by straight line, then real walking distance
export const URGENT_TEAM = 3; // urgent tasks: top 3 candidates at once (+ the zone coordinator)
export const BATCH_WINDOW_MS = num(process.env.STAFF_BATCH_MS, 300);
export const ESCALATE_MIN = num(process.env.STAFF_ESCALATE_MIN, 10); // urgent uses half
export const QUEUE_MAX_M = num(process.env.STAFF_QUEUE_MAX_M, 600); // queue drain radius (ignored for urgent) + reporter self-assignment
export const TICK_MS = 15_000;

// ---------- the critical section ----------
let lockChain: Promise<unknown> = Promise.resolve();
/** Promise-chain mutex: every read+write of staff/task state goes through here, one at a time. */
export function withDispatchLock<T>(fn: () => T | Promise<T>): Promise<T> {
  const run = lockChain.then(fn);
  lockChain = run.then(() => undefined, () => undefined);
  return run;
}

// ---------- init / reset ----------
let initialized = false;
export function initStaff(force = false) {
  if (initialized && !force) return;
  loadSeeds();
  initChannels();
  computeAdjacency();
  pending.splice(0).forEach((p) => p.reject(new Error("staff state reset")));
  lastOnShift = new Set(people().filter((p) => onShift(p)).map((p) => p.id));
  initialized = true;
}
export const resetStaff = () => withDispatchLock(() => initStaff(true));

// ---------- tasks ----------
export interface TaskInput {
  type: TaskType;
  description: string;
  x?: number | null;
  y?: number | null;
  zone_id?: string | null;
  severity?: 1 | 2 | 3;
  source?: Task["source"];
  reporter_id?: string;
  incident_id?: string;
  simulated?: boolean;
  /** How many people to send. Default: 3 for urgent, 1 for normal. */
  staff_required?: number;
  /** These replace the routing rule (an empty department list = any department). */
  required_skills?: string[];
  required_departments?: DepartmentId[];
  /** The reporter already knows it competes with other reports: served first among equal priority. */
  has_concurrency?: boolean;
}

const iso = () => now().toISOString();
const ruleOf = (t: TaskType): RoutingRule => state.rules[t] ?? state.rules.altele;
const workers = (t: Task) => t.assignees.filter((a) => a.role === "worker");
const onTask = (t: Task, id: string) => t.assignees.some((a) => a.staff_id === id);

function logEvent(t: Task, text: string) {
  const at = iso();
  t.events.push({ at, text });
  if (t.channel_id) system(t.channel_id, text);
}

/** Lowercase and without diacritics, so "Sângerează" matches the keyword "sange". */
const words = (s: string) =>
  " " + s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase().split(/[^\p{L}\p{N}]+/u).filter(Boolean).join(" ");
export const mentions = (text: string, keyword: string) => words(text).includes(words(keyword));

function departmentsFor(input: TaskInput, rule: RoutingRule, severity: number): DepartmentId[] {
  if (input.required_departments) return input.required_departments;
  const serious = severity === 3 || !!rule.escalation_keywords?.some((k) => mentions(input.description, k));
  return rule.any_department && !serious ? [] : [rule.department];
}

function buildTask(input: TaskInput): Task {
  initStaff();
  const rule = ruleOf(input.type);
  let { x = null, y = null } = input;
  let zone_id = input.zone_id ?? null;
  if (x != null && y != null && !zone_id) zone_id = zoneForPoint(x, y, state.zones)?.id ?? null;
  if ((x == null || y == null) && zone_id) {
    const z = state.zones.find((q) => q.id === zone_id);
    if (z) ({ x, y } = centroid(z.polygon));
  }
  const severity = input.severity ?? 2;
  const priority: Priority = severity === 3 || rule.urgent ? "urgent" : "normal";
  const custom = !!(input.required_skills || input.required_departments);
  const required_count = input.staff_required ?? (rule.zone_coordinator && !custom ? 1 : priority === "urgent" ? URGENT_TEAM : 1);
  const t: Task = {
    id: `tsk-${String(++state.seq.task).padStart(3, "0")}`,
    source: input.source ?? "staff",
    incident_id: input.incident_id,
    reporter_id: input.reporter_id ?? "dispecerat",
    type: input.type,
    priority,
    severity,
    description: input.description,
    x: x == null ? null : Math.round(x),
    y: y == null ? null : Math.round(y),
    zone_id,
    status: "in_coada",
    assignees: [],
    required_count,
    required_skills: input.required_skills ?? rule.required_skills ?? [],
    required_departments: departmentsFor(input, rule, severity),
    staff_still_needed: required_count,
    concurrency: { conflicted: !!input.has_concurrency, moves: 0, lost_to: [] },
    escalated: false,
    escalation_level: 0,
    created_at: iso(),
    events: [],
    simulated: input.simulated ?? true,
  };
  t.events.push({ at: t.created_at, text: `Sarcină creată (${t.type}, ${t.priority}, sev. ${t.severity}) în ${zoneName(zone_id)}: ${t.description}` });
  state.tasks.set(t.id, t);
  return t;
}

// ---------- candidates + score ----------
interface Pool { departments: DepartmentId[]; required: string[]; bonus: string[]; coordinatorRoute: boolean }
interface Cand { id: string; version: number; distance_m: number | null; score: number; reason: string }

const poolOf = (t: Task): Pool => {
  const r = ruleOf(t.type);
  const coordinatorRoute = !!r.zone_coordinator && !t.required_skills.length && t.required_departments.length === 1 && t.required_departments[0] === r.department;
  return { departments: t.required_departments, required: t.required_skills, bonus: r.bonus_skills ?? [], coordinatorRoute };
};

function eligibleFor(p: StaffProfile, t: Task, pool: Pool = poolOf(t)): boolean {
  if (pool.coordinatorRoute) return p.role === "coordinator" && (p.id === zoneCoordinator(t.zone_id)?.id || p.id === headCoordinator()?.id);
  return p.role === "employee" && (!pool.departments.length || pool.departments.includes(p.department)) && pool.required.every((s) => p.skills.includes(s));
}

function scoreOne(p: StaffProfile, t: Task, pool: Pool, prelim: boolean): Cand {
  const here = t.x != null && t.y != null ? { x: t.x, y: t.y } : null;
  const distance_m = here ? (prelim ? null : walkingMeters(p.last_gps, here)) : null;
  const sameZone = !!t.zone_id && p.zone_assignment.current_zone_id === t.zone_id;
  const skill = [...pool.required, ...pool.bonus].find((s) => p.skills.includes(s));
  const score =
    (distance_m ?? 0) * SCORE.PER_WALKING_M +
    activeCount(p) * SCORE.PER_ACTIVE_TASK -
    (sameZone ? SCORE.SAME_ZONE_BONUS : 0) -
    (skill ? SCORE.SKILL_BONUS : 0);
  const reason = [
    distance_m != null ? `${distance_m} m pe jos` : "poziție necunoscută",
    `${activeCount(p)} sarcini active`,
    sameZone ? "aceeași zonă" : null,
    skill ? `skill ${skill}` : null,
  ].filter(Boolean).join(" · ");
  return { id: p.id, version: p.version, distance_m, score: Math.round(score), reason };
}

/** Free + eligible people for the task, best first. Straight-line shortlist, then walking distance. */
function candidates(t: Task, pool: Pool = poolOf(t)): Cand[] {
  const at = now();
  let list = people().filter((p) => !onTask(t, p.id) && available(p, at) && eligibleFor(p, t, pool));
  if (t.x != null && t.y != null) {
    const here = { x: t.x, y: t.y };
    list = list.sort((a, b) => distancePx(a.last_gps, here) - distancePx(b.last_gps, here)).slice(0, Math.max(SHORTLIST, t.required_count + 3));
  }
  return list.map((p) => scoreOne(p, t, pool, false)).sort((a, b) => a.score - b.score);
}

/**
 * Whoever reports a case takes it when they meet the criteria: free, eligible and at most QUEUE_MAX_M away.
 * They only move to the front of the list, so fill()'s concurrency check still applies to them.
 */
function reporterFirst(t: Task, cands: Cand[]): Cand[] {
  const p = person(t.reporter_id);
  if (!p || !available(p) || !eligibleFor(p, t)) return cands;
  const c = scoreOne(p, t, poolOf(t), false);
  if (c.distance_m == null || c.distance_m > QUEUE_MAX_M) return cands;
  return [{ ...c, reason: `a raportat cazul · ${c.reason}` }, ...cands.filter((x) => x.id !== p.id)];
}

// ---------- assignment ----------
function assign(t: Task, p: StaffProfile, role: Assignee["role"], cand: Cand | null, reason: string, event?: string) {
  const at = iso();
  t.assignees.push({ staff_id: p.id, assigned_at: at, distance_m: cand?.distance_m ?? null, score: cand?.score ?? null, reason, role });
  p.stats.tasks_received++;
  if (role === "worker") {
    p.active_task_ids.push(t.id);
    p.version++;
    p.last_task_id = t.id;
    if (activeCount(p) >= p.capacity) p.status = "ocupat";
  }
  const reporter = t.reporter_id.startsWith("fan:") || person(t.reporter_id) ? [t.reporter_id] : [];
  const zc = zoneCoordinator(t.zone_id);
  ensureIncidentChannel(t, [...reporter, ...t.assignees.map((a) => a.staff_id), ...(zc ? [zc.id] : [])]);
  if (workers(t).length) t.status = "asignat";
  logEvent(t, event ?? (role === "worker"
    ? `✅ ${p.name} (${p.department}) asignat automat: ${reason}`
    : `🎧 Coordonator ${p.name} adăugat și notificat: ${reason}`));
}

function recordMove(t: Task, staffId: string, winner: string | null) {
  t.concurrency.conflicted = true;
  t.concurrency.moves++;
  t.concurrency.lost_to.push({ staff_id: staffId, winning_task_id: winner, at: iso() });
  logEvent(t, `⚡ Concurență: ${displayName(staffId)} a fost luat între timp${winner ? ` de ${winner}` : ""}; trecem la următorul candidat.`);
}

/**
 * Take up to `need` people from `cands` (scored earlier, maybe before other tasks of the batch assigned).
 * Optimistic check: a candidate is taken only if their version is unchanged and they are still free;
 * otherwise it's a concurrency move and the list is recomputed from the current state.
 */
function fill(t: Task, need: number, pool: Pool, cands: Cand[], label: string): number {
  let got = 0;
  for (let guard = 0; got < need && cands.length && guard < 100; guard++) {
    const c = cands.shift()!;
    if (onTask(t, c.id)) continue;
    const p = person(c.id);
    if (!p || p.version !== c.version || !available(p)) {
      recordMove(t, c.id, p?.last_task_id ?? null);
      cands = candidates(t, pool);
      continue;
    }
    assign(t, p, "worker", c, `${label}${c.reason}`);
    got++;
  }
  return got;
}

function addCoordinator(t: Task, c: StaffProfile | undefined, reason: string) {
  if (!c || onTask(t, c.id)) return false;
  assign(t, c, "coordinator", null, reason);
  return true;
}

function notifyChannels(t: Task, rule: RoutingRule) {
  if (!rule.notify?.length || !t.zone_id) return;
  const ids = new Set<string>();
  for (const n of rule.notify) {
    if (n === "zone") ids.add(zoneChannelId(t.zone_id));
    else if (n === "neighbour_zones") neighbourZones(t.zone_id).forEach((z) => ids.add(zoneChannelId(z)));
    else if (n.startsWith("department:")) ids.add(deptChannelId(n.slice("department:".length)));
  }
  const label = t.type === "copil_pierdut" ? "🧒 COPIL PIERDUT" : `🚨 ${t.type}`;
  for (const id of ids) if (state.channels.has(id)) system(id, `${label} în ${zoneName(t.zone_id)} (${t.id}): ${t.description}. Toată lumea cu ochii în jur!`);
  t.notified_channel_ids = [...ids];
  logEvent(t, `📢 Notificate canalele: ${[...ids].join(", ")}`);
}

function enqueue(t: Task) {
  if (!workers(t).length) t.status = "in_coada";
  t.queued_at = iso();
  if (!state.queue.includes(t.id)) state.queue.push(t.id);
  const position = sortedQueue().findIndex((q) => q.id === t.id) + 1;
  logEvent(t, workers(t).length
    ? `⏳ Echipă incompletă: mai trebuie ${t.staff_still_needed} din ${t.required_count}. Rămâne în coadă (poziția ${position}).`
    : `⏳ Niciun om liber și eligibil: sarcina intră în coadă (poziția ${position}).`);
}

/** One task of a batch, with its candidate snapshot computed at the start of the batch. */
function dispatchOne(t: Task, snapshot: Cand[]) {
  const rule = ruleOf(t.type);
  const pool = poolOf(t);
  notifyChannels(t, rule);
  t.staff_still_needed -= fill(t, t.required_count, pool, snapshot, pool.coordinatorRoute ? "rută coordonator · " : "");
  for (const ex of rule.extra ?? []) {
    const exPool: Pool = { departments: [ex.department], required: [], bonus: [], coordinatorRoute: false };
    fill(t, ex.count, exPool, candidates(t, exPool), `extra ${ex.department} · `);
  }
  if (t.priority === "urgent" && !pool.coordinatorRoute) addCoordinator(t, zoneCoordinator(t.zone_id), "sarcină urgentă în zona lui");
  if (t.staff_still_needed > 0) enqueue(t);
}

const RANK = (a: Task, b: Task) =>
  (a.priority === b.priority ? 0 : a.priority === "urgent" ? -1 : 1) || b.severity - a.severity || a.created_at.localeCompare(b.created_at);

async function runBatch(tasks: Task[]) {
  tasks.sort(RANK);
  // Phase 1: every task scores its candidates against the SAME state (as if they arrived at the same time).
  const snapshots = new Map(tasks.map((t) => [t.id, reporterFirst(t, candidates(t))]));
  // Phase 2: in rank order each task takes its best candidate; losers move on (concurrency tag) or queue.
  for (const t of tasks) dispatchOne(t, snapshots.get(t.id)!);
  if (tasks.length > 1) console.log(`[staff] batch of ${tasks.length}: ${tasks.map((t) => `${t.id}=${t.status}${t.concurrency.moves ? `(moves ${t.concurrency.moves})` : ""}`).join(" ")}`);
  scheduleSnapshot();
  await Promise.all(tasks.map(syncIncident));
}

// ---------- batching ----------
const pending: { task: Task; resolve: (t: Task) => void; reject: (e: Error) => void }[] = [];
let batchTimer: NodeJS.Timeout | null = null;

function flush(): Promise<void> {
  if (batchTimer) { clearTimeout(batchTimer); batchTimer = null; }
  return withDispatchLock(async () => {
    const batch = pending.splice(0); // everything pending when we get the lock is one batch
    if (!batch.length) return;
    try {
      await runBatch(batch.map((b) => b.task));
      batch.forEach((b) => b.resolve(b.task));
    } catch (e) {
      batch.forEach((b) => b.reject(e as Error));
    }
  });
}

/** Create a task and dispatch it with whatever else arrives within BATCH_WINDOW_MS. Resolves after assignment. */
export function submitTask(input: TaskInput): Promise<Task> {
  const task = buildTask(input);
  const p = new Promise<Task>((resolve, reject) => pending.push({ task, resolve, reject }));
  if (!batchTimer) batchTimer = setTimeout(() => void flush(), BATCH_WINDOW_MS);
  return p;
}

/** Several reports dispatched as ONE batch right away (concurrency demo). */
export async function submitBatch(inputs: TaskInput[]): Promise<Task[]> {
  const ps = inputs.map((i) => {
    const task = buildTask(i);
    return new Promise<Task>((resolve, reject) => pending.push({ task, resolve, reject }));
  });
  await flush();
  return Promise.all(ps);
}

// ---------- queue ----------
/** Tasks short of staff: urgent first, then contested ones, then severity, then the oldest. */
export function sortedQueue(): Task[] {
  return state.queue
    .map((id) => state.tasks.get(id))
    .filter((t): t is Task => !!t && t.status !== "rezolvat")
    .sort((a, b) => (a.priority === b.priority ? 0 : a.priority === "urgent" ? -1 : 1) ||
      Number(b.concurrency.conflicted) - Number(a.concurrency.conflicted) || b.severity - a.severity || (a.queued_at ?? "").localeCompare(b.queued_at ?? ""));
}

/** A person just became free: give them the first queued task they can take (repeat while they have capacity). */
function drainFor(p: StaffProfile): Task[] {
  const taken: Task[] = [];
  while (available(p)) {
    let pick: { t: Task; c: Cand } | null = null;
    for (const t of sortedQueue()) {
      if (onTask(t, p.id) || !eligibleFor(p, t)) continue;
      const c = scoreOne(p, t, poolOf(t), false);
      if (t.priority === "urgent" || c.distance_m == null || c.distance_m <= QUEUE_MAX_M) { pick = { t, c }; break; }
    }
    if (!pick) break;
    const { t, c } = pick;
    if (--t.staff_still_needed === 0) state.queue = state.queue.filter((id) => id !== t.id);
    t.from_queue = true;
    assign(t, p, "worker", c, `preluat din coadă · ${c.reason}`);
    console.log(`[staff] queue: ${t.id} -> ${p.id} (${p.name})`);
    taken.push(t);
  }
  return taken;
}

async function drainPeople(ids: string[]) {
  const taken: Task[] = [];
  for (const id of ids) {
    const p = person(id);
    if (p) taken.push(...drainFor(p));
  }
  await Promise.all(taken.map(syncIncident));
  if (taken.length) scheduleSnapshot();
  return taken;
}

// ---------- manual assignment ----------
/** "Preia cazul" (by = staffId) or "Deleagă cazul": fills one open place. Department and skills are not enforced. */
export function assignManually(id: string, staffId: string, by: string | null) {
  return withDispatchLock(async () => {
    const t = state.tasks.get(id);
    if (!t) throw new HttpError(404, `sarcină inexistentă: ${id}`);
    const p = person(staffId);
    if (!p) throw new HttpError(404, `persoană inexistentă: ${staffId}`);
    if (t.status === "rezolvat") throw new HttpError(409, "Cazul e deja rezolvat.");
    if (pending.some((x) => x.task === t)) throw new HttpError(409, "Cazul se asignează automat chiar acum. Încearcă din nou imediat.");
    const current = t.assignees.find((a) => a.staff_id === staffId);
    if (current?.role === "worker") throw new HttpError(409, `${p.name} se ocupă deja de caz.`);
    if (t.staff_still_needed <= 0) throw new HttpError(409, `Cazul a fost deja preluat de ${workers(t).map((a) => displayName(a.staff_id)).join(", ")}.`);
    const busy = unavailableReason({ status: p.status, on_shift: onShift(p), available: available(p) });
    if (busy) throw new HttpError(409, `${p.name} nu poate prelua cazul: ${busy}.`);

    if (current) { // was only supervising as coordinator: now does the job
      t.assignees = t.assignees.filter((a) => a !== current);
      p.stats.tasks_received--;
    }
    if (--t.staff_still_needed === 0) state.queue = state.queue.filter((q) => q !== id);
    const cand = scoreOne(p, t, poolOf(t), false);
    const warning = fitWarning(p, t);
    const what = !by || by === staffId ? `✋ ${p.name} a preluat cazul` : `👉 ${displayName(by)} a delegat cazul către ${p.name}`;
    assign(t, p, "worker", cand, `${!by || by === staffId ? "preluat manual" : `delegat de ${displayName(by)}`} · ${cand.reason}`, `${what}${warning ? ` (atenție: ${warning})` : ""}`);
    await syncIncident(t);
    scheduleSnapshot();
    return t;
  });
}

/** Same, by incident. Tasks live in memory: after a server restart the open incident gets its task back first. */
export async function assignIncidentManually(incidentId: string, staffId: string, by: string | null) {
  initStaff();
  const t = await withDispatchLock(async () => {
    const existing = [...state.tasks.values()].reverse().find((x) => x.incident_id === incidentId);
    if (existing) return existing;
    const inc = await getIncident(incidentId);
    if (!inc) throw new HttpError(404, "Incident inexistent.");
    if (inc.status === "resolved") throw new HttpError(409, "Cazul e deja rezolvat.");
    const rebuilt = buildTask(incidentTask(inc));
    enqueue(rebuilt);
    return rebuilt;
  });
  return assignManually(t.id, staffId, by);
}

// ---------- resolve / status ----------
export function resolveTask(id: string, by: string | null) {
  return withDispatchLock(async () => {
    const t = state.tasks.get(id);
    if (!t) throw new HttpError(404, `sarcină inexistentă: ${id}`);
    if (t.status === "rezolvat") return t;
    t.status = "rezolvat";
    t.resolved_at = iso();
    t.resolved_by = by ?? undefined;
    state.queue = state.queue.filter((q) => q !== id);
    const freed: string[] = [];
    for (const a of workers(t)) {
      const p = person(a.staff_id);
      if (!p) continue;
      p.active_task_ids = p.active_task_ids.filter((x) => x !== id);
      p.version++;
      p.stats.tasks_done++;
      if (p.status === "ocupat" && activeCount(p) < p.capacity) p.status = "liber";
      freed.push(p.id);
    }
    logEvent(t, `🏁 Rezolvat${by ? ` de ${displayName(by)}` : ""}. Canal arhivat.`);
    if (t.channel_id) archiveChannel(t.channel_id);
    await syncIncident(t);
    await drainPeople(freed);
    scheduleSnapshot();
    return t;
  });
}

export async function resolveTaskByIncident(incidentId: string, by: string | null) {
  const t = [...state.tasks.values()].find((x) => x.incident_id === incidentId && x.status !== "rezolvat");
  return t ? resolveTask(t.id, by) : null;
}

export function setStatus(id: string, status: StaffProfile["status"]) {
  return withDispatchLock(async () => {
    const p = person(id);
    if (!p) throw new HttpError(404, `persoană inexistentă: ${id}`);
    p.status = status === "liber" && activeCount(p) >= p.capacity ? "ocupat" : status;
    syncZoneMembership();
    const taken = await drainPeople([p.id]); // a break ending frees capacity
    scheduleSnapshot();
    return { person: p, taken_from_queue: taken.map((t) => t.id) };
  });
}

// ---------- escalation + ticker ----------
export function runEscalation() {
  return withDispatchLock(async () => {
    const at = now().getTime();
    const changed: Task[] = [];
    for (const t of state.tasks.values()) {
      if (t.status === "rezolvat") continue;
      const limitMs = (t.priority === "urgent" ? ESCALATE_MIN / 2 : ESCALATE_MIN) * 60_000;
      if (t.escalation_level === 0 && at - Date.parse(t.created_at) >= limitMs) {
        const zc = zoneCoordinator(t.zone_id);
        const target = zc && !onTask(t, zc.id) ? zc : headCoordinator();
        t.escalated = true;
        t.escalation_level = 1;
        t.escalated_at = iso();
        addCoordinator(t, target, "escaladare");
        logEvent(t, `⚠️ ESCALADAT: nerezolvat după ${limitMs / 60_000} min. ${target?.name ?? "coordonator"} preia urmărirea.`);
        changed.push(t);
      } else if (t.escalation_level === 1 && t.escalated_at && at - Date.parse(t.escalated_at) >= limitMs) {
        t.escalation_level = 2;
        addCoordinator(t, headCoordinator(), "escaladare nivel 2");
        logEvent(t, `🚨 ESCALADAT la coordonatorul șef (${headCoordinator()?.name}).`);
        changed.push(t);
      }
    }
    if (changed.length) {
      system(COORD_GROUP_ID, `⚠️ Escaladări: ${changed.map((t) => `${t.id} (${t.type}, ${zoneName(t.zone_id)})`).join(", ")}`);
      scheduleSnapshot();
    }
    return changed;
  });
}

let lastOnShift = new Set<string>();
/** Shift starts/ends: refresh zone channels and let people who just started take queued tasks. */
export function runShiftCheck() {
  return withDispatchLock(async () => {
    const at = now();
    const current = people().filter((p) => onShift(p, at)).map((p) => p.id);
    const started = current.filter((id) => !lastOnShift.has(id));
    lastOnShift = new Set(current);
    syncZoneMembership();
    return drainPeople(started);
  });
}

export function startStaffTicker() {
  initStaff();
  const tick = async () => {
    try {
      await runShiftCheck();
      await runEscalation();
    } catch (e) {
      console.error("[staff] tick failed:", (e as Error).message ?? e);
    }
  };
  setInterval(tick, TICK_MS).unref();
  console.log(`[staff] ${state.people.size} staff (MOCK), dispatch ticker every ${TICK_MS / 1000}s, escalate after ${ESCALATE_MIN} min`);
}

// ---------- incidents integration ----------
const FROM_INCIDENT: Record<IncidentType, TaskType> = {
  medical: "medical",
  security: "securitate",
  crowd: "aglomeratie",
  lost_person: "copil_pierdut",
  technical: "tehnic",
  cleanliness: "curatenie",
  other: "altele",
};

export function taskTypeFor(inc: Pick<Incident, "type" | "description">): TaskType {
  const t = FROM_INCIDENT[inc.type] ?? "altele";
  return t === "curatenie" && /toalet|wc\b|baie|toilet/i.test(inc.description) ? "toaleta" : t;
}

/** Called (fire-and-forget) by store.insertIncident for every new incident: fan reports, staff reports, simulator. */
export async function dispatchFromIncident(inc: Incident & { simulated?: boolean }, reporterId?: string | null, staffRequired?: number): Promise<Task> {
  return submitTask(incidentTask(inc, reporterId, staffRequired));
}

function incidentTask(inc: Incident & { simulated?: boolean }, reporterId?: string | null, staffRequired?: number): TaskInput {
  return {
    type: taskTypeFor(inc),
    description: inc.description,
    x: inc.x,
    y: inc.y,
    zone_id: inc.zone_id,
    severity: inc.severity,
    source: inc.source,
    reporter_id: reporterId ?? (inc.source === "fan_report" ? "fan:anonim" : inc.source === "ai_alert" ? "ai" : "dispecerat"),
    incident_id: inc.id,
    staff_required: staffRequired,
    simulated: inc.simulated ?? false,
  };
}

/** Keep incidents.status / assigned_to in sync (assigned_to = comma-joined assignee names). */
async function syncIncident(t: Task) {
  if (!t.incident_id) return;
  const status = t.status === "rezolvat" ? "resolved" : t.status === "asignat" ? "assigned" : "open";
  const names = workers(t).map((a) => displayName(a.staff_id));
  try {
    await updateIncident(t.incident_id, { status, assigned_to: names.length ? names.join(", ").slice(0, 500) : null });
  } catch (e) {
    console.error(`[staff] incident sync failed for ${t.incident_id}:`, (e as Error).message ?? e);
  }
}

// ---------- read models ----------
export function taskView(t: Task) {
  return {
    ...t,
    zone_name: zoneName(t.zone_id),
    reporter_name: displayName(t.reporter_id),
    resolved_by_name: t.resolved_by ? displayName(t.resolved_by) : null,
    assignees: t.assignees.map((a) => ({ ...a, name: displayName(a.staff_id), department: person(a.staff_id)?.department ?? null })),
  };
}

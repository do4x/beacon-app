// Manual assignment ("Preia cazul" / "Deleagă cazul"): who can be picked and what to warn about.
// Used by the API server, the dashboard and apps/mobile. Being on shift, free and under capacity is mandatory;
// the department and the skills are only a warning, because a case waits exactly when nobody suitable is free.

export interface AssignPerson {
  id: string;
  name: string;
  department: string;
  skills: string[];
  last_gps: { x: number; y: number };
  available: boolean;
}
export interface AssignNeed {
  x: number | null;
  y: number | null;
  /** Missing on incidents without a task (the API server restarted): nothing to warn about. */
  required_departments?: string[];
  required_skills?: string[];
}

/** Why this person can't take a case now; null = they can. */
export function unavailableReason(p: { status: string; on_shift: boolean; available: boolean }): string | null {
  if (p.available) return null;
  if (!p.on_shift) return "în afara turei";
  return p.status === "pauza" ? "în pauză" : "ocupat cu alt caz";
}

/** What the person lacks for this case; null = suitable. */
export function fitWarning(p: Pick<AssignPerson, "department" | "skills">, need: AssignNeed, deptName: (id: string) => string = (id) => id): string | null {
  const depts = need.required_departments ?? [];
  const missing = (need.required_skills ?? []).filter((s) => !p.skills.includes(s));
  const parts = [
    depts.length && !depts.includes(p.department) ? `nu e din ${depts.map(deptName).join(" / ")}` : null,
    missing.length ? `fără ${missing.join(", ").replace(/_/g, " ")}` : null,
  ].filter(Boolean);
  return parts.length ? parts.join(", ") : null;
}

/** Free people, nearest first, split into suitable ones and the rest. */
export function delegateOptions<P extends AssignPerson>(people: P[], need: AssignNeed, exclude: string[]): { suitable: P[]; others: P[] } {
  const d = (p: P) => (need.x == null || need.y == null ? 0 : Math.hypot(p.last_gps.x - need.x, p.last_gps.y - need.y));
  const free = people.filter((p) => p.available && !exclude.includes(p.id)).sort((a, b) => d(a) - d(b));
  return { suitable: free.filter((p) => !fitWarning(p, need)), others: free.filter((p) => fitWarning(p, need)) };
}

export const reassignments = (n: number) => (n === 0 ? "fără realocări" : n === 1 ? "1 realocare" : `${n} realocări`);
export const missingPeople = (n: number) => (n === 1 ? "mai lipsește 1" : `mai lipsesc ${n}`);

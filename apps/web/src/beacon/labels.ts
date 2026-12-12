// Romanian labels for the server's ids (apps/server/src/staff/types.ts) and small formatters.
// Same labels as crowd-ops-mobile/src/labels.js, with the redesign's icon names and signal-colour kinds.
import { serverNow } from "./clock.ts";
import type { Channel, StaffStatus } from "./types.ts";
import type { Role } from "./types.ts";

export const KIND: Record<string, { label: string; icon: string }> = {
  medical: { label: 'Medical', icon: 'cross' },
  securitate: { label: 'Securitate', icon: 'shield' },
  copil_pierdut: { label: 'Copil pierdut', icon: 'child' },
  aglomeratie: { label: 'Aglomerație', icon: 'users' },
  toaleta: { label: 'Toaletă', icon: 'drop' },
  curatenie: { label: 'Curățenie', icon: 'broom' },
  tehnic: { label: 'Tehnic', icon: 'wrench' },
  bar_logistica: { label: 'Bar', icon: 'cup' },
  altele: { label: 'Altele', icon: 'alert' },
};
export const REPORT_KINDS = ['medical', 'securitate', 'copil_pierdut', 'aglomeratie', 'toaleta', 'curatenie', 'tehnic', 'bar_logistica', 'altele'];
export const kindOf = (type: string | null | undefined) => (type && KIND[type] ? type : 'altele');
export const kindMeta = (type: string | null | undefined) => KIND[type ?? ''] ?? KIND.altele;

// Departments share their kind's signal colour; coordinators get the NIBIRU magenta.
export const DEPT: Record<string, { name: string; kind: string; icon: string }> = {
  securitate: { name: 'Securitate', kind: 'securitate', icon: 'shield' },
  medical: { name: 'Medical', kind: 'medical', icon: 'cross' },
  curatenie: { name: 'Curățenie', kind: 'curatenie', icon: 'broom' },
  bar_logistica: { name: 'Bar și logistică', kind: 'bar_logistica', icon: 'cup' },
  tehnic: { name: 'Tehnic', kind: 'tehnic', icon: 'wrench' },
  coordonare: { name: 'Coordonare', kind: 'coordonare', icon: 'megaphone' },
};
export const deptMeta = (id: string | null | undefined) => DEPT[id ?? ''] ?? { name: id ?? '–', kind: 'altele', icon: 'person' };

// Role in one word, for "Medic · Scena Centrală".
export const ROLE_WORD: Record<string, string> = { medical: 'Medic', securitate: 'Agent de securitate', curatenie: 'Curățenie', bar_logistica: 'Bar și logistică', tehnic: 'Tehnician', coordonare: 'Coordonator' };

export const STATUS: Record<StaffStatus, { label: string; hint: string; kind: string }> = {
  liber: { label: 'Liber', hint: 'Primești sarcini noi', kind: 'ok' },
  ocupat: { label: 'Ocupat', hint: 'Ai atins numărul maxim de sarcini', kind: 'warn' },
  pauza: { label: 'Pauză', hint: 'Nu primești sarcini noi', kind: 'neutral' },
  offline: { label: 'Offline', hint: 'În afara turei', kind: 'neutral' },
};
export const STATUS_COLOR: Record<StaffStatus, string> = { liber: 'var(--st-ok)', ocupat: 'var(--st-warn)', pauza: 'var(--st-off)', offline: 'var(--st-off)' };

export const CHANNEL_KIND: Record<Channel["kind"], { label: string; short: string; icon: string }> = {
  broadcast: { label: 'Anunțuri', short: 'Anunțuri', icon: 'megaphone' },
  incident: { label: 'Incidente', short: 'Incidente', icon: 'alert' },
  zone: { label: 'Zone', short: 'Zone', icon: 'pin' },
  department: { label: 'Departamente', short: 'Echipe', icon: 'users' },
  dm: { label: 'Mesaje directe', short: 'Directe', icon: 'person' },
};
export const KIND_ORDER = ['broadcast', 'incident', 'zone', 'department', 'dm'];

// Local steps between the server's "asignat" and "rezolvat", posted in the task's chat for the coordinator.
export const STEPS: { key: string; label: string; post?: string }[] = [
  { key: 'asignat', label: 'Asignat' },
  { key: 'pe_drum', label: 'Pe drum', post: 'Pornesc spre locul incidentului.' },
  { key: 'la_fata_locului', label: 'Am ajuns', post: 'Am ajuns la fața locului.' },
  { key: 'rezolvat', label: 'Rezolvat' },
];

export const BROADCAST_ID = 'ch-broadcast';
export const COORD_GROUP_ID = 'dm-coordonatori';
export const WALK_M_PER_MIN = 75; // ~1.25 m/s through a crowd

export const firstName = (name = '') => name.split(/\s+/)[0] || name;
export const initials = (name: string = '?') =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .slice(0, 2)
    .map((w) => w[0].toUpperCase())
    .join('');

// ------------------------------------------------------------------ time (Europe/Bucharest, demo clock)
const TZ = 'Europe/Bucharest';
const fmtTime = new Intl.DateTimeFormat('ro-RO', { hour: '2-digit', minute: '2-digit', timeZone: TZ });
const fmtDay = new Intl.DateTimeFormat('ro-RO', { weekday: 'short', day: 'numeric', month: 'short', timeZone: TZ });
const fmtDayLong = new Intl.DateTimeFormat('ro-RO', { weekday: 'long', day: 'numeric', month: 'long', timeZone: TZ });
const fmtYmd = new Intl.DateTimeFormat('en-CA', { year: 'numeric', month: '2-digit', day: '2-digit', timeZone: TZ });

export const clockTime = (iso: string | null | undefined) => (iso ? fmtTime.format(new Date(iso)) : '–');
export const dayShort = (iso: string) => { const t = fmtDay.format(new Date(iso)).replace(/\./g, ''); return t[0].toUpperCase() + t.slice(1); };
export const dayLong = (iso: string) => fmtDayLong.format(new Date(iso));
export const sameDay = (a: string, b: string) => fmtYmd.format(new Date(a)) === fmtYmd.format(new Date(b));

// "acum 3 min", relative to the server's demo clock (serverNow()).
export const ago = (iso: string) => {
  const s = Math.max(0, Math.round((serverNow() - new Date(iso).getTime()) / 1000));
  if (s < 45) return 'acum';
  const m = Math.round(s / 60);
  if (m < 60) return `acum ${m} min`;
  const h = Math.floor(m / 60);
  return `acum ${h} h${m % 60 ? ` ${m % 60} min` : ''}`;
};
export const minsBetween = (a: string, b: string) => Math.round((new Date(b).getTime() - new Date(a).getTime()) / 60000);
export const hhmm = (mins: number) => {
  const h = Math.floor(mins / 60);
  const m = Math.max(0, mins % 60);
  return h ? `${h} h ${m} min` : `${m} min`;
};

// ------------------------------------------------------------------ numbers (Romanian: decimal comma)
export const fmtNum = (v: number, d: number = 0) => Number(v).toLocaleString('ro-RO', { minimumFractionDigits: d, maximumFractionDigits: d });
// [value, unit] so figures can set the unit small.
export const fmtDist = (m: number | null | undefined) => (m == null ? ['–', ''] : m >= 1000 ? [fmtNum(m / 1000, 1), 'km'] : [String(Math.round(m)), 'm']);
export function walkMin(m: number): number;
export function walkMin(m: number | null | undefined): number | null;
export function walkMin(m: number | null | undefined) { return m == null ? null : Math.max(1, Math.ceil(m / WALK_M_PER_MIN)); }

// Server text carries emoji markers ("✅ … asignat automat", "🏁 Rezolvat de …"): drop them, the UI has its own icons.
export const noEmoji = (t: string = '') => String(t ?? '').replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu, '').replace(/\s{2,}/g, ' ').trim();

// Romanian plural with "de": 1-19 take none ("12 oameni"), the rest do ("51 de oameni").
// Romanian plural with "de" from 20 up (and for 100, 200…): 1 om, 5 oameni, 0 oameni, 51 de oameni.
export const deN = (n: number, one: string, many: string) => (n === 1 ? `1 ${one}` : n !== 0 && (n % 100 === 0 || n % 100 >= 20) ? `${n} de ${many}` : `${n} ${many}`);

// The dispatcher's reason, e.g. "152 m pe jos · 0 sarcini active · aceeași zonă · skill prim_ajutor".
const SKILL: Record<string, string> = { prim_ajutor: 'prim ajutor', comunicare_copii: 'comunicare cu copiii', electrician: 'electrician', defibrilator: 'defibrilator' };
const SKILL_SAY: Record<string, string> = { prim_ajutor: 'ai pregătire de prim ajutor', comunicare_copii: 'știi să vorbești cu copiii', electrician: 'ești electrician', defibrilator: 'știi să folosești defibrilatorul' };
const parseReason = (r: string = '') => {
  const out: { dist: number | null; active: number | null; same: boolean; skill: string | null; extra: boolean; urgentZone: boolean; escalated: boolean; rest: string[] } = { dist: null, active: null, same: false, skill: null, extra: false, urgentZone: false, escalated: false, rest: [] };
  for (const p of String(r).split(' · ').map((x) => x.trim()).filter(Boolean)) {
    let m;
    if ((m = p.match(/^(\d+) m pe jos$/))) out.dist = +m[1];
    else if ((m = p.match(/^(\d+) sarcini active$/))) out.active = +m[1];
    else if (p === 'aceeași zonă') out.same = true;
    else if ((m = p.match(/^skill (.+)$/))) out.skill = m[1];
    else if (p === 'extra securitate') out.extra = true;
    else if (/^sarcină urgentă în zona/.test(p)) out.urgentZone = true;
    else if (/^escalad/.test(p)) out.escalated = true;
    else out.rest.push(p.replace(/_/g, ' '));
  }
  return out;
};
const andRo = (xs: string[]) => (xs.length <= 1 ? xs[0] ?? '' : `${xs.slice(0, -1).join(', ')} și ${xs[xs.length - 1]}`);
const cap = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);
// Short form for list rows: "liber · aceeași zonă · prim ajutor".
export const reasonText = (r: string = '') => {
  const x = parseReason(r);
  return [
    x.extra && 'întărire securitate',
    x.active != null && (x.active === 0 ? 'liber' : x.active === 1 ? 'o sarcină activă' : `${x.active} sarcini active`),
    x.same && 'aceeași zonă',
    x.skill && (SKILL[x.skill] ?? x.skill.replace(/_/g, ' ')),
    x.urgentZone && 'urgență în zona lui',
    x.escalated && 'escaladat',
    ...x.rest,
  ].filter(Boolean).join(' · ');
};
// Full sentence for "De ce tu": "Ești la 152 m pe jos, erai liber și lucrezi în aceeași zonă. Ai pregătire de prim ajutor."
export const reasonSentence = (r: string = '', role: Role = 'worker') => {
  const x = parseReason(r);
  if (role === 'coordinator') {
    if (x.escalated) return 'Incidentul a fost escaladat la tine. Urmărești echipa și închizi incidentul când e gata.';
    if (x.urgentZone) return 'E o urgență în zona ta, așa că o supervizezi tu. Urmărești echipa și închizi incidentul când e gata.';
    return cap(reasonText(r)) || 'Urmărești echipa și închizi incidentul când e gata.';
  }
  const first = [x.dist != null && `ești la ${fmtDist(x.dist).join(' ')} pe jos`, x.active === 0 && 'erai liber', x.same && 'lucrezi în aceeași zonă'].filter((t): t is string => !!t);
  const parts = [];
  if (x.extra) parts.push('Ai fost adăugat ca întărire de la securitate.');
  if (first.length) parts.push(`${cap(andRo(first))}.`);
  if (x.skill) parts.push(`${cap(SKILL_SAY[x.skill] ?? `ai competența ${x.skill.replace(/_/g, ' ')}`)}.`);
  if (x.rest.length) parts.push(`${cap(x.rest.join(', '))}.`);
  return parts.join(' ') || cap(reasonText(r));
};

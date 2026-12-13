"use client";
// The Asistent page's "Context" rail (design/beacon-redesign/js/web/assistant.js): what the assistant knows about me
// right now, one row per fact, each row asks about itself. Everything is read from the live store; the crowd is the
// crowd now (state.heat, the same hotspots and zones the phone map uses), never a forecast.
import type { ReactNode } from "react";
import { STATUS, STEPS, deN, fmtDist, fmtNum, kindMeta, kindOf } from "../../labels.ts";
import { sel, useStore } from "../../store.ts";
import { List, Row, cx, useTick } from "../../ui.tsx";
import { heatClass, type CrowdClass } from "../../MapView.tsx";
import { zoneAt } from "../../places.ts";
import { DEFAULT_PX_TO_M } from "../../../../../../packages/shared/geo.ts";
import type { Person, Point, State } from "../../types.ts";
import type { Zone } from "../../../../../../packages/shared/types.ts";

// ------------------------------------------------------------------ helpers (the prototype's AssistantParts)
/** Free to take a task: on shift, free, available and below capacity. */
export const isFree = (p: Person) => p.on_shift !== false && p.status === 'liber' && p.available !== false && (p.active_task_ids?.length ?? 0) < (p.capacity ?? 1);
/** Walking metres between two points (straight line, plus a quarter for the paths), as the store's routes estimate. */
export const walkM = (a: Point | null | undefined, b: Point | null | undefined) => (a && b ? Math.round(Math.hypot(a.x - b.x, a.y - b.y) * DEFAULT_PX_TO_M * 1.25) : null);
export const fmtM = (m: number | null) => fmtDist(m).join(' ');

// The scale's five steps, in order (MapView's heatClass); their words come from the live scale.
const CLASSES: CrowdClass[] = ['liber', 'aerisit', 'plin', 'monitor', 'risc'];
const HEAT_KIND: Record<CrowdClass, string> = { risc: 'crit', monitor: 'aglomeratie', plin: 'warn', aerisit: 'ok', liber: 'ok' };

/** The crowd now, per zone: each zone's worst hotspot, the most crowded first. */
export function hotZones(s: Pick<State, 'heat'>) {
  const by = new Map<string, { x: number; y: number; max: number; zone: Zone | null }>();
  for (const h of s.heat.hotspots) {
    if (h?.x == null || h.max == null) continue;
    const z = zoneAt(h);
    const key = z?.id ?? `${h.x},${h.y}`;
    const had = by.get(key);
    if (!had || had.max < h.max) by.set(key, { ...h, zone: z });
  }
  return [...by.values()].sort((a, b) => b.max - a.max);
}

const shortZone = (name = '') => String(name).replace(/\s*\([^)]*\)\s*$/, '') || name;
const cap = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);

interface Fact { key: string; icon: string; kind?: string; title: ReactNode; say?: string; sub: string; q: string }

// Each fact: what it shows and the question it sends.
function facts(s: State): Fact[] {
  const me = sel.me(s);
  if (!me) return [];
  const out: Fact[] = [];
  const coord = me.role === 'coordinator';
  const mine = sel.myTasks(s);

  // My task: kind, zone, step.
  const t = sel.task(s);
  if (t) {
    const role = sel.roleOn(t, s.meId);
    const step = Math.min(STEPS.length - 1, sel.step(s, t));
    const where = role === 'coordinator' ? 'supervizezi' : `pasul ${step + 1} din ${STEPS.length}, ${STEPS[step].label.toLowerCase()}`;
    const rest = mine.length - 1;
    const line = [t.priority === 'urgent' ? 'urgentă' : null, where, rest > 0 ? (rest === 1 ? 'încă una' : `încă ${rest}`) : null].filter(Boolean).join(' · ');
    out.push({ key: 'task', icon: kindMeta(t.type).icon, kind: kindOf(t.type), title: `${kindMeta(t.type).label} · ${shortZone(t.zone_name)}`, sub: cap(line), q: 'Ce sarcini am?' });
  } else {
    const off = me.on_shift === false || me.status === 'offline';
    out.push({
      key: 'task', icon: 'task', title: 'Nicio sarcină acum',
      sub: off ? 'Ești în afara turei' : me.status === 'pauza' ? 'Ești în pauză' : [STATUS[me.status]?.label, shortZone(me.zone_name)].filter(Boolean).join(' · '),
      q: 'Ce sarcini am?',
    });
  }

  // Coordinators: the whole night.
  if (coord) {
    const open = s.ops.tasks.filter((x) => x.status !== 'rezolvat');
    const urgent = open.filter((x) => x.priority === 'urgent').length;
    const queued = s.ops.queue?.length ?? 0;
    out.push({
      key: 'active', icon: 'queue',
      title: open.length ? deN(open.length, 'sarcină activă', 'sarcini active') : 'Nicio sarcină activă',
      sub: `${urgent} ${urgent === 1 ? 'urgentă' : 'urgente'} · ${queued ? `${queued} în coadă` : 'coada e goală'}`,
      q: 'Ce sarcini active avem?',
    });
  }

  // Unread messages.
  const unread = sel.myChannels(s).filter((x) => (x.unread ?? 0) > 0 && !x.archived);
  const n = unread.reduce((a, x) => a + (x.unread ?? 0), 0);
  const news = unread.some((x) => x.kind === 'broadcast');
  out.push({
    key: 'unread', icon: 'chat',
    title: n ? deN(n, 'mesaj necitit', 'mesaje necitite') : 'Niciun mesaj necitit',
    sub: n ? `În ${unread.length === 1 ? 'o conversație' : `${unread.length} conversații`}${news ? ', cu un anunț nou' : ''}` : 'Ești la zi',
    q: 'Am mesaje necitite?',
  });

  // The nearest free colleagues.
  const near = s.ops.people
    .filter((p) => p.id !== me.id && p.role !== 'coordinator' && isFree(p))
    .map((p) => ({ p, m: walkM(p.last_gps, me.last_gps) }))
    .sort((a, b) => (a.m ?? 1e9) - (b.m ?? 1e9));
  out.push({
    key: 'free', icon: 'users',
    title: near.length ? `${near.length} ${near.length === 1 ? 'coleg liber' : 'colegi liberi'}` : 'Niciun coleg liber',
    sub: !near.length ? 'Ce raportezi intră în coadă' : near[0].m == null ? near[0].p.name : `${near[0].p.name} e la ${fmtM(near[0].m)}`,
    q: 'Cine e liber lângă mine?',
  });

  // The crowd peak, now. Hotspots are only listed from heat.limit up: without one, the crowd stays under it.
  const top = hotZones(s)[0];
  if (top) {
    const cls = heatClass(top.max);
    out.push({
      key: 'crowd', icon: 'flame', kind: HEAT_KIND[cls],
      title: <>Vârf de <span className="tnum">{fmtNum(top.max, 1)}</span><span className="wa-unit">pers/m²</span></>,
      say: `Vârf de ${fmtNum(top.max, 1)} persoane pe metru pătrat`,
      sub: [shortZone(top.zone?.name ?? 'Centrul festivalului'), s.heat.scale[CLASSES.indexOf(cls)]?.label].filter(Boolean).join(' · '),
      q: 'Unde e cel mai aglomerat?',
    });
  } else {
    out.push({ key: 'crowd', icon: 'flame', title: 'Fără vârfuri de aglomerație', sub: `Sub ${fmtNum(s.heat.limit, 1)} pers/m² peste tot`, q: 'Unde e cel mai aglomerat?' });
  }
  return out;
}

export function Context({ busy, onAsk }: { busy: boolean; onAsk: (q: string) => void }) {
  const s = useStore((x) => x);
  useTick(30000);
  const rows = facts(s);
  if (!rows.length) return null;
  return <aside className="wa-rail" aria-label="Context">
    <div className="wa-rail-h">
      <h2 className="t-title3">Context</h2>
      <p className="wa-rail-s">Ce știe asistentul despre tine acum. Apasă un rând ca să întrebi.</p>
    </div>
    <List className={cx('wa-ctx', busy && 'is-busy')}>
      {rows.map((r) => <Row key={r.key} icon={r.icon} kind={r.kind} neutral={!r.kind} title={r.title} sub={r.sub} chevron={false}
        label={`${r.say ?? (typeof r.title === 'string' ? r.title : '')}. ${r.sub}. Întreabă: ${r.q}`}
        onClick={() => onAsk(r.q)} />)}
    </List>
  </aside>;
}

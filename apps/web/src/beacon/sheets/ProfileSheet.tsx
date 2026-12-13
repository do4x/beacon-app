"use client";
// Profil: who this phone belongs to, the shift and the state the dispatcher sees, the app's look, and the demo
// tools (another test account, a task on demand, start over).
// Opened from the avatar on Sarcină: actions.openSheet('profile').
import { Fragment, useState, useEffect, useRef, useMemo } from "react";
import { DEPT, deptMeta, ROLE_WORD, STATUS, clockTime, deN } from "../labels.ts";
import { serverNow } from "../clock.ts";
import { useStore, sel, actions } from "../store.ts";
import { cx, Icon, Button, Chip, KindBadge, Avatar, List, Row, Segmented, Notice, Sheet, useTick } from "../ui.tsx";
import { buzz } from "../buzz.ts";
import type { Person, State, ThemeMode, Scheme } from "../types.ts";
import { useWeb } from "../web/kit.tsx";

// The identities the demo script uses (README): a medic, a guard, a zone coordinator, the head coordinator.
const DEMO_IDS = ['stf-021', 'stf-008', 'stf-003', 'stf-001'];

const HINT: Record<string, string> = {
  liber: 'Primești sarcini noi de la dispecer.',
  ocupat: 'Ai atins numărul maxim de sarcini. Redevii liber când închizi sarcina.',
  pauza: 'În pauză nu primești sarcini noi. Colegii din zonă le preiau.',
};

// On the web the system is a computer's, not a phone's.
const themeHint = (mode: ThemeMode, scheme: Scheme, web = false) =>
  mode === 'light' ? `Mereu luminos, indiferent de ${web ? 'sistem' : 'telefon'}.` : mode === 'dark' ? `Mereu întunecat, indiferent de ${web ? 'sistem' : 'telefon'}.` : `Urmează setarea ${web ? 'sistemului' : 'telefonului'} (acum ${scheme === 'dark' ? 'întunecat' : 'luminos'}).`;

const THEMES: { value: ThemeMode; label: string; icon: string }[] = [
  { value: 'system', label: 'Sistem', icon: 'phone' },
  { value: 'light', label: 'Luminos', icon: 'sun' },
  { value: 'dark', label: 'Întunecat', icon: 'moon' },
];

// "Medic · Medical · Central Stage": the role, the department when the role does not already say it, the zone.
function roleParts(p: Person | null, withZone = true) {
  if (!p) return [];
  const parts = [];
  if (p.role === 'coordinator') parts.push(p.coordinator_level === 'head' ? 'Coordonator șef' : 'Coordonator de zonă');
  else if (!p.department) parts.push('Angajat');
  else {
    const dept = deptMeta(p.department).name;
    const word = ROLE_WORD[p.department];
    if (word) parts.push(word);
    if (!word || !word.toLowerCase().includes(dept.toLowerCase())) parts.push(dept);
  }
  if (withZone && p.zone_name) parts.push(p.zone_name);
  return parts;
}

// A "a · b · c" line that only breaks between its parts ("Coordonator șef ·" / "Piațeta NIBIRU & Space Theatre"),
// never inside a zone name; a part longer than the line still wraps on its own.
const Parts = ({ parts, className: cls }: { parts: string[]; className?: string }) =>
  <span className={cx('sh-parts', cls)}>
    {parts.map((t, i) => <Fragment key={i}><span>{t}{i < parts.length - 1 ? ' ·' : ''}</span>{i < parts.length - 1 ? ' ' : null}</Fragment>)}
  </span>;

const isOff = (p: Person) => p.on_shift === false || p.status === 'offline';

// Zone ids -> names, from the ops snapshot or the map's zone list.
function zoneNames(zones: State['ops']['zones'] | undefined) {
  const m = new Map<string, string>();
  for (const z of zones ?? []) if (z?.id) m.set(z.id, z.name);
  return m;
}

// Shift progress on the demo clock.
function shiftOf(p: Person | null, now: number) {
  if (!p) return null;
  const start = Date.parse(p.shift.start);
  const end = Date.parse(p.shift.end);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return null;
  return {
    start: p.shift.start,
    end: p.shift.end,
    progress: Math.min(1, Math.max(0, (now - start) / (end - start))),
    before: now < start,
    after: now >= end,
    left: Math.max(0, Math.round((end - now) / 60000)),
    until: Math.max(0, Math.round((start - now) / 60000)),
  };
}

// 320 -> "5h 20min" with the units set small, like the shift ring on Sarcină.
function Dur({ min }: { min: number }) {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return <span className="tnum">{h ? <>{h}<span className="unit">h</span>{' '}</> : null}{m}<span className="unit">min</span></span>;
}
const spoken = (min: number) => {
  const h = Math.floor(min / 60);
  const m = min % 60;
  return [h ? deN(h, 'oră', 'ore') : null, m || !h ? deN(m, 'minut', 'minute') : null].filter(Boolean).join(' și ');
};

// Whether the sheet's body is scrolled away from its top (content slides under the title: fade it there).
function useScrolled(node: HTMLElement | null) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const body = node?.closest('.sheet-body');
    if (!body) return undefined;
    const check = () => setScrolled(body.scrollTop > 2);
    check();
    body.addEventListener('scroll', check, { passive: true });
    return () => body.removeEventListener('scroll', check);
  }, [node]);
  return scrolled;
}

// ------------------------------------------------------------------ who
function Who({ me, meId }: { me: Person | null; meId: string }) {
  const st = me ? (isOff(me) ? 'offline' : me.status ?? 'offline') : null;
  return <div className="sh-who">
    <Avatar name={me?.name ?? '?'} dept={me?.department} size={76} status={st} ring />
    <h3 className="t-title2 sh-name">{me?.name ?? 'Cont necunoscut'}</h3>
    {me
      ? <Parts parts={roleParts(me)} className="t-callout c-2 sh-role" />
      : <p className="t-callout c-2 sh-role">{meId}{' nu mai există pe server. Alege un cont de test mai jos.'}</p>}
    {st ? <span className="sh-sr">{'Stare: '}{STATUS[st]?.label ?? st}</span> : null}
  </div>;
}

// ------------------------------------------------------------------ today: shift left, figures
function Today({ me, active }: { me: Person; active: number }) {
  useTick(30000);
  const sh = shiftOf(me, serverNow());
  const k = isOff(me) || me.status === 'pauza' ? 'neutral' : me.status === 'ocupat' ? 'warn' : 'ok';
  const target = sh && !sh.before ? sh.progress : 0;
  const [w, setW] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setW(target)));
    return () => cancelAnimationFrame(id);
  }, [Math.round(target * 1000)]); // eslint-disable-line react-hooks/exhaustive-deps

  const done = me.stats?.tasks_done ?? 0;
  const received = Math.max(me.stats?.tasks_received ?? 0, done + active);

  let figure;
  let valueText;
  if (!sh) {
    figure = <span className="sh-today-none">Fără tură în program</span>;
    valueText = 'Fără tură';
  } else if (sh.before) {
    figure = <><Dur min={sh.until} /><span className="sh-today-l">până începe</span></>;
    valueText = `Tura începe peste ${spoken(sh.until)}`;
  } else if (sh.after) {
    figure = <span className="sh-today-none">Tura s-a încheiat</span>;
    valueText = 'Tura s-a încheiat';
  } else {
    figure = <><Dur min={sh.left} /><span className="sh-today-l">rămase</span></>;
    valueText = `${spoken(sh.left)} rămase din tură`;
  }

  return <section className="card sh-today" aria-label="Tura ta">
    <div className="sh-today-h">
      <Icon name="clock" size={16} stroke={2} />
      <span>{sh ? `Tura · ${clockTime(sh.start)}–${clockTime(sh.end)}` : 'Tura'}</span>
    </div>
    <div className="t-metric sh-today-v">{figure}</div>
    {sh
      ? <div
        className={cx('sh-bar', `k-${k}`)}
        role="progressbar"
        aria-label="Cât a trecut din tură"
        aria-valuemin={0}
        aria-valuemax={100}
        aria-valuenow={Math.round(target * 100)}
        aria-valuetext={valueText}
      ><span style={{ width: `${(w * 100).toFixed(1)}%` }} /></div>
      : null}
    <div className="stats sh-stats">
      <div><div className="stat-v">{done}</div><div className="stat-l">rezolvate</div></div>
      <div><div className="stat-v">{received}</div><div className="stat-l">primite</div></div>
      <div><div className="stat-v">{active}</div><div className="stat-l">active acum</div></div>
    </div>
  </section>;
}

// ------------------------------------------------------------------ state: Liber / Pauză, end of shift, coordinators
function OffShift({ me, saving, pick }: { me: Person; saving: string | null; pick: (status: string) => void }) {
  const sh = shiftOf(me, serverNow());
  const before = sh?.before;
  return <div className="card flush">
    <div className="sh-off">
      <span className="row-ic neutral"><Icon name="moon" size={20} /></span>
      <div className="grow">
        <div className="row-t">În afara turei</div>
        <div className="row-s">{before ? `Tura începe la ${clockTime(sh.start)}` : 'Nu primești sarcini'}</div>
      </div>
      <Button title={before ? 'Încep tura' : 'Reiau tura'} size="sm" loading={saving === 'liber'} onClick={() => pick('liber')} />
    </div>
  </div>;
}

const EndShift = ({ saving, pick }: { saving: string | null; pick: (status: string) => void }) =>
  <Row
    icon="logout"
    neutral
    title="Închei tura"
    sub="Nu mai primești sarcini noi"
    chevron={false}
    busy={saving === 'offline'}
    onClick={() => pick('offline')}
  />;

function Availability({ me, saving, pick }: { me: Person; saving: string | null; pick: (status: string) => void }) {
  const value = me.status === 'pauza' ? 'pauza' : 'liber';
  const options = [
    { value: 'liber', label: me.status === 'ocupat' ? 'Ocupat' : 'Liber' },
    { value: 'pauza', label: 'Pauză' },
  ];
  return <div className="card flush">
    <div className="sh-split">
      <Segmented label="Stare" value={value} options={options} onChange={pick} />
      <p className="sh-hint" aria-live="polite">{HINT[me.status] ?? HINT.liber}</p>
    </div>
    <EndShift saving={saving} pick={pick} />
  </div>;
}

// Coordinators: the level is under the name already, so the card says what they watch over. They can take a
// break like anyone (the original offers Pauză to everyone), with the Sarcină screen's words for it. On a break
// the dispatcher stops routing "altele" tasks to them, but still adds them to urgent incidents and escalations
// (apps/server/src/staff/dispatch.ts: zoneCoordinator / headCoordinator ignore the status), so the row says so.
function Coordinator({ me, zones, saving, pick }: { me: Person; zones: State['ops']['zones']; saving: string | null; pick: (status: string) => void }) {
  const names = useMemo(() => zoneNames(zones), [zones]);
  const mine = (me.coordinator_zone_ids ?? []).map((id) => names.get(id) ?? id);
  const head = me.coordinator_level === 'head';
  const paused = me.status === 'pauza';
  const title = head ? 'Supervizezi tot festivalul' : mine.length ? `Supervizezi ${mine.length === 1 ? 'o zonă' : deN(mine.length, 'zonă', 'zone')}` : 'Nicio zonă alocată';
  const sub = head && mine.length > 1 ? `Toate cele ${deN(mine.length, 'zonă', 'zone')}` : null;
  return <div className="card flush">
    <div className="sh-split">
      <div className="sh-coord">
        <KindBadge kind="coordonare" icon="eye" size={40} />
        <div className={cx('grow', !sub && 'sh-coord-solo')}>
          <div className="row-t">{title}</div>
          {sub ? <div className="row-s">{sub}</div> : null}
          {!head && mine.length ? <div className="sh-zones" role="list" aria-label="Zonele tale">{mine.map((z) => <span key={z} role="listitem"><Chip label={z} tone="plain" /></span>)}</div> : null}
          <p className="sh-hint sh-coord-hint">Ești adăugat automat pe incidentele urgente și pe escaladări{head || !mine.length ? '' : ' din zonele tale'}.</p>
        </div>
      </div>
    </div>
    {paused
      ? <Row
        icon="check"
        neutral
        title="Revin la lucru"
        sub="Ești în pauză. Primești doar urgențe și escaladări."
        chevron={false}
        busy={saving === 'liber'}
        onClick={() => pick('liber')}
      />
      : <Row
        icon="coffee"
        neutral
        title="Iau o pauză"
        sub="Primești doar urgențe și escaladări"
        chevron={false}
        busy={saving === 'pauza'}
        onClick={() => pick('pauza')}
      />}
    <EndShift saving={saving} pick={pick} />
  </div>;
}

// ------------------------------------------------------------------ test accounts
// In the department groups the heading already names the team, so the line keeps only what differs.
function PersonRow({ p, current, onPick, grouped }: { p: Person; current: boolean; onPick: (p: Person) => void; grouped?: boolean }) {
  const parts = [...(grouped ? [...(p.role === 'coordinator' ? roleParts(p, false) : []), p.zone_name] : roleParts(p)), p.on_shift === false ? 'în afara turei' : null].filter((t): t is string => !!t);
  return <button
    type="button"
    className="row sh-person"
    aria-current={current ? 'true' : undefined}
    aria-label={`${p.name}, ${parts.join(', ')}${current ? ', contul curent' : ''}`}
    onClick={() => onPick(p)}
  >
    <Avatar name={p.name} dept={p.department} size={40} />
    <span className="grow"><span className="row-t sh-block">{p.name}</span><Parts parts={parts} className="row-s sh-block" /></span>
    {current ? <span className="row-end"><Icon name="check" size={20} stroke={2.4} className="sh-check" /></span> : null}
  </button>;
}

function Accounts({ people, meId, onClose }: { people: Person[]; meId: string; onClose: () => void }) {
  const [all, setAll] = useState(false);
  const demo = DEMO_IDS.flatMap((id) => people.find((p) => p.id === id) ?? []);
  const meP = people.find((p) => p.id === meId);
  const short = meP && !demo.includes(meP) ? [meP, ...demo] : demo;
  const groups = useMemo(() => {
    const order = Object.keys(DEPT);
    const m = new Map<string, Person[]>();
    for (const p of people) m.set(p.department, [...(m.get(p.department) ?? []), p]);
    const at = (d: string) => (order.includes(d) ? order.indexOf(d) : order.length);
    return [...m.entries()].sort(([a], [b]) => at(a) - at(b));
  }, [people]);
  // Switching identity also closes the sheet (actions.switchMe); picking yourself only closes it.
  const pick = (p: Person) => {
    buzz();
    if (p.id === meId) onClose();
    else actions.switchMe(p.id);
  };
  return <List className="sh-accounts">
    {all
      ? groups.map(([d, list]) => <div key={d} className="sh-group" role="group" aria-label={deptMeta(d).name}>
        <div className="sh-group-h" aria-hidden="true">{deptMeta(d).name}</div>
        {list.map((p) => <PersonRow key={p.id} p={p} current={p.id === meId} onPick={pick} grouped />)}
      </div>)
      : short.map((p) => <PersonRow key={p.id} p={p} current={p.id === meId} onPick={pick} />)}
    <button type="button" className="row sh-more" aria-expanded={all} onClick={() => setAll((v) => !v)}>
      <span className="row-ic neutral"><Icon name="users" size={20} /></span>
      <span className="grow row-t">{all ? 'Doar conturile demo' : 'Toată echipa'}</span>
      <span className="row-end">
        {all ? null : <span className="tnum">{people.length}</span>}
        <Icon name="down" size={18} stroke={2} className="sh-chev" />
      </span>
    </button>
  </List>;
}

// ------------------------------------------------------------------ the sheet
export function ProfileSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const web = useWeb();
  const s = useStore((x) => ({ meId: x.meId, people: x.ops.people, tasks: x.ops.tasks, zones: x.ops.zones, themeMode: x.themeMode, systemScheme: x.systemScheme, online: x.online }));
  const people = s.people;
  const me = people.find((p) => p.id === s.meId) ?? null;
  const active = useMemo(() => (me ? sel.myTasks({ meId: s.meId, ops: { tasks: s.tasks } }).length : 0), [me, s.meId, s.tasks]);
  const [saving, setSaving] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const root = useRef<HTMLDivElement | null>(null);
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const setRoot = useMemo(() => (el: HTMLDivElement | null) => { root.current = el; setNode(el); }, []);
  const scrolled = useScrolled(node);

  useEffect(() => {
    if (open) setError(null);
  }, [open]);

  const pick = async (status: string) => {
    if (!me || saving) return;
    // The server answers "liber" with "ocupat" while you hold as many tasks as you can (dispatch.ts setStatus).
    const full = (me.active_task_ids?.length ?? 0) >= (me.capacity ?? 1);
    const next = status === 'liber' && full ? 'ocupat' : status;
    if (next === me.status && me.on_shift !== false) return;
    setSaving(status);
    setError(null);
    try {
      await actions.setStatus(next);
      buzz();
    } catch (e) {
      setError('Starea nu s-a salvat. Încearcă din nou.');
    } finally {
      setSaving(null);
    }
  };

  const sendMeTask = () => {
    onClose();
    // after the sheet has left, so the new-task banner drops on a clear screen
    setTimeout(() => actions.simulateTask(), 320);
  };

  const coordinator = me?.role === 'coordinator';
  return <Sheet open={open} onClose={onClose} title="Profil">
    <div className={cx('sh-profile', scrolled && 'scrolled')} ref={setRoot}>
      <div className="sh-topfade" aria-hidden="true" />
      <Who me={me} meId={s.meId} />
      {me
        ? <>
          <Today me={me} active={active} />
          <h3 className="sh-sec">{coordinator ? 'Coordonare' : 'Stare'}</h3>
          {isOff(me)
              ? <OffShift me={me} saving={saving} pick={pick} />
              : coordinator
                ? <Coordinator me={me} zones={s.zones} saving={saving} pick={pick} />
                : <Availability me={me} saving={saving} pick={pick} />}
          {error ? <Notice kind="crit" icon="alert" text={error} style={{ marginTop: 10 }} /> : null}
        </>
        : null}
      <h3 className="sh-sec">Aspect</h3>
      <div className="card sh-pad">
        <Segmented label="Aspect" value={s.themeMode ?? 'system'} options={web ? THEMES.map((t) => (t.value === 'system' ? { ...t, icon: 'monitor' } : t)) : THEMES} onChange={(v) => actions.setTheme(v)} />
        <p className="sh-hint">{themeHint(s.themeMode, s.systemScheme, web)}</p>
      </div>
      <h3 className="sh-sec">Cont de test</h3>
      <Accounts people={people} meId={s.meId} onClose={onClose} />
      <h3 className="sh-sec">Demo</h3>
      <List>
        <Row icon="bell" neutral title="Trimite-mi o sarcină nouă" sub={web ? 'Banner și pagina Sarcină' : 'Banner, vibrație și tabul Sarcină'} chevron={false} onClick={sendMeTask} />
      </List>
      <h3 className="sh-sec">Ecrane</h3>
      <List>
        {location.pathname === '/'
          ? <Row icon="signal" neutral title="Operațiuni" sub="Alerte, incidente, camere și semnale" onClick={() => location.assign('/operatiuni')} />
          : <Row icon="task" neutral title="Ecranele echipei" sub="Sarcină, hartă, chat și asistent" onClick={() => location.assign('/')} />}
      </List>
      <h3 className="sh-sec">Server</h3>
      <List>
        <div className="row static sh-server">
          <span className="row-ic neutral"><Icon name="server" size={20} /></span>
          <span className="grow t-callout">{s.online === false ? 'Serverul nu răspunde' : 'Date simulate · în timp real'}</span>
          <span className="sh-dot" aria-hidden="true" />
        </div>
      </List>
    </div>
  </Sheet>;
}

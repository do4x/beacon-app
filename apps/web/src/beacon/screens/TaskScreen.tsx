"use client";
// Tab 1, Sarcină: what I should be doing right now. One task, one next step, one action; around it the route,
// why I was picked, the team and the history. Without a task: my shift, my state and the shortcuts.
import { useState, useMemo } from "react";
import { kindOf, kindMeta, deptMeta, STATUS, BROADCAST_ID, firstName, clockTime, ago, fmtDist, walkMin, noEmoji, deN, reasonText, reasonSentence } from "../labels.ts";
import { serverNow } from "../clock.ts";
import { useStore, sel, actions, useScheme } from "../store.ts";
import { cx, Icon, Button, Chip, KindBadge, Avatar, Ring, Steps, Fig, Tile, Section, List, Row, Insight, Notice, Slide, Screen, Kicker, useTick } from "../ui.tsx";
import { MapView } from "../MapView.tsx";
import type { Person, Assignee, Task, Route, State } from "../types.ts";

function ProfileButton({ me }: { me: Person | null }) {
  const st = me?.on_shift === false ? 'offline' : me?.status ?? 'offline';
  return <button type="button" className="me-btn" aria-label={me ? `Profil: ${me.name}, ${STATUS[st]?.label}` : 'Profil'} onClick={() => actions.openSheet('profile')}><Avatar name={me?.name ?? '?'} dept={me?.department} size={40} status={st} ring /></button>;
}

export function TaskScreen() {
  const s = useStore((x) => x);
  useTick(20000);
  const me = sel.me(s);
  const task = sel.task(s);
  const urgent = task?.priority === 'urgent';
  const glow = !me ? 'neutral' : task ? kindOf(task.type) : me.status === 'liber' && me.on_shift ? 'ok' : me.status === 'ocupat' ? 'warn' : 'neutral';

  return <Screen title="Sarcină" kicker={<Kicker />} actions={<ProfileButton me={me} />} glow={glow} barTrailing={<ProfileButton me={me} />}>
    {s.notice ? <Notice kind={s.notice.kind} icon={s.notice.icon} text={s.notice.text} style={{ marginBottom: 12 }} /> : null}
    {!me
      ? <Notice
        text="Contul ales nu mai există pe server. Alege altul din profil."
        action={<Button title="Profil" variant="secondary" size="xs" onClick={() => actions.openSheet('profile')} />}
      />
      : task
        ? <TaskView key={task.id} s={s} me={me} task={task}/>
        : <IdleView s={s} me={me} />}
  </Screen>;
}

// ------------------------------------------------------------------ active task
function TaskView({ s, me, task }: { s: State; me: Person; task: Task }) {
  const role = sel.roleOn(task, s.meId);
  const coordinator = role === 'coordinator';
  const step = sel.step(s, task);
  const route = sel.route(s, task);
  const mine = task.assignees.find((a) => a.staff_id === s.meId);
  const myTasks = sel.myTasks(s);
  const why = mine?.reason ? reasonSentence(mine.reason, mine.role) : null;
  return <div className="task-view">
    <Hero s={s} task={task} step={step} route={route} coordinator={coordinator} mine={mine} />
    <RouteCard s={s} me={me} task={task} />
    {why ? <div className="mt12"><Insight title={coordinator ? 'Supervizezi acest incident' : 'De ce tu'} body={why} /></div> : null}
    <Links s={s} task={task} coordinator={coordinator} />
    {myTasks.length > 1 ? <OtherTasks s={s} task={task} myTasks={myTasks} /> : null}
    <Team s={s} task={task} />
    <History task={task} />
  </div>;
}

const capital = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);

export function Hero({ s, task, step, route, coordinator, mine }: { s: State; task: Task; step: number; route: Route | null; coordinator: boolean; mine: Assignee | undefined }) {
  const k = kindOf(task.type);
  const meta = kindMeta(task.type);
  const urgent = task.priority === 'urgent';
  const workers = task.assignees.filter((a) => a.role === 'worker');
  const [dv, du] = fmtDist(route?.m ?? mine?.distance_m);
  const walk = route?.min ?? walkMin(mine?.distance_m);

  let action;
  if (coordinator)
    action = <div className="stack">
      <Button title="Chatul incidentului" icon="chat" variant="secondary" onClick={() => task.channel_id && actions.goToChannel(task.channel_id)} />
      <Slide label="Glisează ca să închizi" busyLabel="Se închide…" kind={k} onConfirm={() => actions.resolve(task)} />
    </div>;
  else if (step === 0) action = <Button title="Pornesc spre loc" icon="walk" onClick={() => actions.advance(task)} />;
  else if (step === 1) action = <Button title="Am ajuns" icon="pin" onClick={() => actions.advance(task)} />;
  else action = <Slide label="Glisează când e rezolvat" busyLabel="Se trimite…" kind={k} onConfirm={() => actions.resolve(task)} />;

  return <section className={cx('card hero task-hero', `k-${k}`, urgent && 'urgent')} aria-label="Sarcina curentă">
    <div className="hero-top">
      <KindBadge type={task.type} size={46} solid />
      <div className="grow">
        <div className="t-headline">{meta.label}</div>
        <div className="t-foot c-2 tnum">{clockTime(task.created_at)}{' · '}{ago(task.created_at)}</div>
      </div>
      {urgent ? <Chip label="Urgent" kind="crit" dot live /> : null}
    </div>
    <h2 className="t-title1 mt20">{task.zone_name}</h2>
    <p className="t-body c-2" style={{ marginTop: 4 }}>{task.description}</p>
    <div className="stats mt20">
      <div><div className="stat-v"><Fig v={dv} u={du} /></div><div className="stat-l">distanță</div></div>
      <div>
        <div className="stat-v"><Fig v={walk ?? '–'} u={walk ? 'min' : ''} /></div>
        <div className="stat-l">pe jos</div>
      </div>
      <div><div className="stat-v"><Fig v={workers.length} /></div><div className="stat-l">în echipă</div></div>
    </div>
    {coordinator ? null : <div className="mt24"><Steps step={step} kind={k} /></div>}
    {coordinator || task.escalated || task.from_queue || task.concurrency?.conflicted
      ? <div className="row-flex mt16" style={{ flexWrap: 'wrap', gap: 6 }}>
        {coordinator ? <Chip label="Supervizezi incidentul" icon="eye" kind="brand" /> : null}
        {task.escalated ? <Chip label={`Escaladat · nivel ${task.escalation_level}`} icon="up" kind="warn" /> : null}
        {task.from_queue ? <Chip label="Preluat din coadă" icon="clock" tone="plain" /> : null}
        {task.concurrency?.conflicted ? <Chip label={`Reasignat de ${task.concurrency.moves} ori`} icon="refresh" tone="plain" /> : null}
      </div>
      : null}
    <div className="mt24">{action}</div>
  </section>;
}

// The walking route on the real map: the "picture" of the task. Opens the Hartă tab.
export function RouteCard({ s, me, task }: { s: State; me: Person; task: Task }) {
  const scheme = useScheme();
  const route = sel.route(s, task);
  if (task.x == null || task.y == null)
    return <div className="mt12">
      <List>
        <Row icon="pin" neutral title="Fără locație exactă" sub="Întreabă coordonatorul în chatul incidentului" chevron={false} static />
      </List>
    </div>;
  const k = kindOf(task.type);
  return <button
    type="button"
    className="card flush tap route-card mt12"
    onClick={() => actions.setTab('map')}
    aria-label={`Traseul pe hartă până la ${task.zone_name}`}
  >
    <div className="route-map">
      <MapView
        interactive={false}
        night={scheme === 'dark'}
        me={me?.last_gps}
        target={{ x: task.x, y: task.y, kind: k, urgent: task.priority === 'urgent' }}
        route={route?.points}
        routeDashed={!!route?.points && !s.routes?.[task.id]?.[s.meId]?.points?.length}
        untitled
        pad={{ top: 30, bottom: 30, side: 34 }}
        maxFit={0.95}
        minBox={[520, 300]}
        label={`Traseul spre ${task.zone_name}`}
      />
    </div>
    <div className="route-foot">
      <span className="row-ic k-me"><Icon name="navigate" size={19} stroke={2} /></span>
      <div className="grow">
        <div className="t-headline">Traseul pe jos</div>
        <div className="t-foot c-2 ellipsis">Pe alei, ocolind zonele aglomerate</div>
      </div>
      <span className="route-open">Hartă<Icon name="openout" size={16} stroke={2.1} /></span>
    </div>
  </button>;
}

/** `chat={false}` leaves the incident chat row out (the web page shows the conversation in its own card). */
export function Links({ s, task, coordinator, chat: withChat = true }: { s: State; task: Task; coordinator: boolean; chat?: boolean }) {
  const [opening, setOpening] = useState(false);
  const chat = task.channel_id ? s.channels[task.channel_id] : null;
  const last = task.channel_id ? sel.lastMessage(s, task.channel_id) : null;
  const unread = task.channel_id ? sel.unreadIn(s, task.channel_id) : 0;
  const coord = task.assignees.find((a) => a.role === 'coordinator' && a.staff_id !== s.meId);
  const preview = last ? (last.kind === 'system' ? last.text : `${firstName(sel.person(s, last.author_id)?.name ?? last.author_id)}: ${last.text}`) : 'Echipa și coordonatorul';
  return <div className="mt12">
    <List>
      {chat && !coordinator && withChat ? <Row icon="chat" kind={kindOf(task.type)} title="Chatul incidentului" sub={preview} badge={unread} onClick={() => actions.goToChannel(chat.id)} /> : null}
      {coord ? <Row
      icon="person"
      kind="brand"
      title={`Scrie-i lui ${firstName(coord.name)}`}
      sub={coordinator ? 'Coordonator pe același incident' : 'Coordonatorul tău pe acest incident'}
      busy={opening}
      onClick={() => { setOpening(true); setTimeout(() => { setOpening(false); actions.dm(coord.staff_id); }, 250); }}
    /> : null}
      <Row icon="megaphone" neutral title="Raportează altceva" sub="Devine sarcină pentru cel mai apropiat coleg" onClick={() => actions.openSheet('report')} />
    </List>
  </div>;
}

export function OtherTasks({ s, task, myTasks }: { s: State; task: Task; myTasks: Task[] }) {
  const rest = myTasks.filter((t) => t.id !== task.id);
  return <Section title={`Alte sarcini · ${rest.length}`}>
    <List>
      {rest.map((t) => {
        const meta = kindMeta(t.type);
        const role = sel.roleOn(t, s.meId);
        return <Row
          key={t.id}
          lead={<KindBadge type={t.type} size={40} />}
          title={`${meta.label} · ${t.zone_name}`}
          sub={t.description}
          end={t.priority === 'urgent' ? <Chip label="Urgent" kind="crit" dot /> : role === 'coordinator' ? <span className="t-foot c-2">Supervizezi</span> : null}
          onClick={() => actions.focus(t.id)}
        />;
      })}
    </List>
  </Section>;
}

export function Team({ s, task }: { s: State; task: Task }) {
  return <Section title="Echipa pe incident">
    <List>
      {task.assignees.map((a) => {
        const p = sel.person(s, a.staff_id);
        const me = a.staff_id === s.meId;
        const reason = reasonText(a.reason);
        return <Row
          key={a.staff_id}
          static
          lead={<Avatar name={a.name} dept={a.department} size={42} status={p?.status} />}
          title={<span className="row-flex" style={{ gap: 6 }}>
            <span className="ellipsis">{a.name}</span>
            {me ? <Chip label="Tu" kind="brand" style={{ height: 22, padding: '0 8px', fontSize: 12 }} /> : null}
          </span>}
          sub={a.role === 'coordinator' ? `Coordonator${reason ? ` · ${reason}` : ` · ${deptMeta(a.department).name}`}` : capital(reason) || deptMeta(a.department).name}
          end={a.distance_m != null ? <span className="tnum t-callout c-2">{fmtDist(a.distance_m).join(' ')}</span> : null}
        />;
      })}
    </List>
  </Section>;
}

/** `fmt`: how an event's text is shown (the web page shortens the server's wording); `limit`: events before "Tot". */
export function History({ task, fmt = noEmoji, limit = 4 }: { task: Task; fmt?: (text: string) => string; limit?: number }) {
  const [all, setAll] = useState(false);
  const events = useMemo(() => [...(task.events ?? [])].reverse(), [task.events]);
  if (!events.length) return null;
  const shown = all ? events : events.slice(0, limit);
  return <Section title="Istoric" action={events.length > limit ? (all ? 'Mai puțin' : `Tot (${events.length})`) : null} onAction={() => setAll((v) => !v)}>
    <div className={cx('card timeline', `k-${kindOf(task.type)}`)}>
      {shown.map((e, i) => <div key={`${e.at}${i}`} className={cx('tl', i === 0 && 'first')}>
        <span className="tl-time tnum">{clockTime(e.at)}</span>
        <span className="tl-rail"><span className="tl-dot" /></span>
        <span className="tl-text">{fmt(e.text)}</span>
      </div>)}
    </div>
  </Section>;
}

// ------------------------------------------------------------------ idle
export type IdleInfo = ReturnType<typeof idleInfo>;

/** Everything the idle view says, worked out once: the phone's IdleView and the web page both read it. `web`: the
 *  page is on a computer, so the sentence does not promise a vibrating phone. */
export function idleInfo(s: State, me: Person, web = false) {
  const paused = me.status === 'pauza';
  const off = !me.on_shift || me.status === 'offline';
  const coordinator = me.role === 'coordinator';
  const zones = me.coordinator_zone_ids?.length ?? 0;
  const zoneFree = s.ops.people.filter((p) => p.id !== me.id && p.zone_name === me.zone_name && p.available).length;
  const queue = s.ops.queue?.length ?? 0;
  const onShift = s.ops.people.filter((p) => p.on_shift).length;
  const k = off || paused ? 'neutral' : 'ok';

  const start = new Date(me.shift?.start).getTime();
  const end = new Date(me.shift?.end).getTime();
  const now = serverNow();
  const total = Math.max(1, end - start);
  const progress = off ? 0 : Math.min(1, Math.max(0, (now - start) / total));
  const leftMin = Math.max(0, Math.round((end - now) / 60000));
  const lh = Math.floor(leftMin / 60);
  const lm = leftMin % 60;

  const [title, body] = off
    ? ['În afara turei', 'Revii în tură din profil, când începi.']
    : paused
      ? coordinator
        ? ['Ești în pauză', 'Primești doar urgențele și escaladările din zonele tale. Restul le preiau colegii.']
        : ['Ești în pauză', 'Dispecerul te sare până revii. Colegii din zonă preiau sarcinile.']
      : coordinator
        ? ['Niciun incident activ', `${me.coordinator_level === 'head' ? 'Supervizezi tot festivalul' : `Supervizezi ${zones === 1 ? 'o zonă' : `${zones} zone`}`}. Ești adăugat automat pe incidentele urgente și pe escaladări.`]
        : ['Aștepți o sarcină', web ? 'Dispecerul îți trimite automat cea mai apropiată sarcină. O vezi aici când apare.' : 'Dispecerul îți trimite automat cea mai apropiată sarcină. Telefonul vibrează când apare.'];

  const pending = (s.messages[BROADCAST_ID] || []).filter((m) => m.author_id !== s.meId && m.kind !== 'system' && !m.read_by?.[s.meId]);
  const latest = pending[pending.length - 1];
  return { paused, off, coordinator, zoneFree, queue, onShift, k, progress, lh, lm, title, body, pending, latest };
}

/** The shift ring, my state in a word and a sentence, and the pause / resume button. */
export function IdleHero({ me, info, ring = 196 }: { me: Person; info: IdleInfo; ring?: number }) {
  const { paused, off, k, progress, lh, lm, title, body } = info;
  return <section className={cx('card hero idle', `k-${k}`)} aria-label="Starea ta">
    <div className="t-foot c-2 center">{me.zone_name}{' · tura '}{clockTime(me.shift?.start)}–{clockTime(me.shift?.end)}</div>
    <div className="idle-ring">
      <Ring value={progress} size={ring} stroke={15} kind={k} label={off ? 'În afara turei' : `${lh} ore și ${lm} minute rămase din tură`}>
        {off
          ? <Icon name="moon" size={34} stroke={1.8} className="c-2" />
          : <>
            <div className="ring-fig tnum">{lh ? <>{lh}<span className="unit">h</span>{' '}</> : null}{lm}<span className="unit">min</span></div>
            <div className="t-foot c-2">rămase din tură</div>
          </>}
      </Ring>
    </div>
    <div className="center"><Chip label={off ? 'Offline' : STATUS[me.status]?.label} kind={k} dot live={k === 'ok'} /></div>
    <h2 className="t-title2 center mt12">{title}</h2>
    <p className="t-callout c-2 center idle-body">{body}</p>
    {me.on_shift && me.status !== 'ocupat'
      ? <div className="mt20">
        {paused || me.status === 'offline'
          ? <Button title="Revin la lucru" icon="check" onClick={() => actions.setStatus('liber')} />
          : <Button title="Iau o pauză" icon="coffee" variant="secondary" onClick={() => actions.setStatus('pauza')} />}
      </div>
      : null}
  </section>;
}

export function IdleTiles({ me, info }: { me: Person; info: IdleInfo }) {
  return <div className="tiles mt12">
    <Tile icon="check" kind="ok" label="Rezolvate" value={me.stats?.tasks_done ?? 0} />
    <Tile icon="users" kind="me" label="Liberi aici" value={info.zoneFree} />
    <Tile icon="queue" kind={info.queue ? 'warn' : 'neutral'} label="În coadă" value={info.queue} />
  </div>;
}

/** The newest announcement I have not confirmed, with its "Am citit". */
export function Announce({ s, info }: { s: State; info: IdleInfo }) {
  const { latest, pending } = info;
  if (!latest) return null;
  return <div className="card announce k-brand mt12">
    <button type="button" className="announce-main" onClick={() => actions.goToChannel(BROADCAST_ID)} aria-label="Deschide anunțurile">
      <KindBadge kind="brand" icon="megaphone" size={40} />
      <span className="grow">
        <span className="t-foot c-kink" style={{ display: 'block' }}>
          {'Anunț nou · '}
          {firstName(sel.person(s, latest.author_id)?.name ?? 'Coordonare')}
          {', '}
          {clockTime(latest.created_at)}
        </span>
        <span className="t-headline clamp2" style={{ display: 'block', marginTop: 2 }}>{latest.text}</span>
      </span>
    </button>
    <div className="announce-foot">
      <span className="t-foot c-2">{pending.length > 1 ? `Încă ${pending.length - 1} necitite` : 'Confirmă că l-ai citit'}</span>
      <Button title="Am citit" icon="check" variant="tinted" size="xs" kind="brand" onClick={() => actions.ack(BROADCAST_ID, latest.id)} />
    </div>
  </div>;
}

export function Shortcuts() {
  return <Section title="Scurtături">
    <List>
      <Row
        icon="megaphone"
        kind="crit"
        title="Raportează un incident"
        sub="Devine sarcină pentru cel mai apropiat coleg"
        onClick={() => actions.openSheet('report')}
      />
      <Row icon="map" kind="me" title="Harta festivalului" sub="Aglomerație și echipa în timp real" onClick={() => actions.setTab('map')} />
      <Row icon="spark" kind="brand" title="Întreabă asistentul" sub="Sarcini, colegi, mesaje necitite" onClick={() => actions.setTab('assistant')} />
    </List>
  </Section>;
}

function IdleView({ s, me }: { s: State; me: Person }) {
  const info = idleInfo(s, me);
  return <div className="idle-view">
    <IdleHero me={me} info={info} />
    <IdleTiles me={me} info={info} />
    <Announce s={s} info={info} />
    <Shortcuts />
    <p className="t-foot c-2 center mt16">{deN(info.onShift, 'om', 'oameni')}{' în tură'}</p>
  </div>;
}

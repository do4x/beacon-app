"use client";
// Chat page, far right (wide windows): what the open conversation is about. The incident's task and crew, the
// colleague of a direct conversation, a group's members, the announcements' receipts (js/web/chat.js, Info).
import type { ReactNode } from "react";
import { STATUS, ago, clockTime, deptMeta, fmtDist, kindMeta, kindOf, noEmoji } from "../../labels.ts";
import { actions, sel, useStore } from "../../store.ts";
import { Avatar, Button, Chip, Fig, Icon, KindBadge, List, Ring, Row, Section, Steps } from "../../ui.tsx";
import { ChannelAvatar, authorName, distanceTo, headInfo, incidentInfo, isBroadcast, partnerId, receiptOf, roleLong, roleShort, statusOf, titleOf, waitingAcks } from "../../screens/ChatScreen.tsx";
import type { Channel, Person, State, Task } from "../../types.ts";

const cap = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);
export const crewOf = (t: Task | null | undefined) => t?.assignees ?? [];
export const crewLabel = (n: number) => (n === 1 ? "1 om pe caz" : `${n} pe caz`);
export const isDone = (c: Channel | null, t: Task | null | undefined) => !!c?.archived || t?.status === "rezolvat";

const statusChip = (st: keyof typeof STATUS | null) => <Chip label={st ? STATUS[st]?.label ?? "Offline" : "Offline"} kind={st ? STATUS[st]?.kind ?? "neutral" : "neutral"} dot />;

type Who = Pick<Person, "id" | "name" | "department"> & Partial<Person>;
const personRow = (p: Who, sub: string) => (
  <Row key={p.id} static inset={68} lead={<Avatar name={p.name} dept={p.department} size={38} status={statusOf(p as Person)} />} title={p.name} sub={sub} />
);

export function Info({ id }: { id: string }) {
  const s = useStore((x) => x);
  const c = s.channels[id] ?? null;
  if (!c) return null;
  const pid = partnerId(c, s.meId);
  let body: ReactNode;
  if (c.kind === "incident") body = <IncidentInfo s={s} c={c} />;
  else if (pid) body = <PersonInfo s={s} id={pid} />;
  else if (isBroadcast(c)) body = <BroadcastInfo s={s} c={c} />;
  else body = <GroupInfo s={s} c={c} />;
  return <aside className="wc-info" aria-label="Detalii">{body}</aside>;
}

function IncidentInfo({ s, c }: { s: State; c: Channel }) {
  const i = incidentInfo(s, c);
  const t = i.task;
  const { task: mine } = headInfo(s, c);
  const done = isDone(c, t);
  const role = t ? sel.roleOn(t, s.meId) : null;
  const route = t && role === "worker" && !done ? sel.route(s, t) : null;
  const crew = crewOf(t);
  return (
    <>
      <div className={`card wc-info-card k-${kindOf(i.type)}`}>
        <div className="wc-info-top">
          {done ? <KindBadge type={i.type} kind="neutral" size={46} /> : <KindBadge type={i.type} size={46} solid />}
          <div className="grow">
            <div className="t-headline">{kindMeta(i.type).label}</div>
            {i.zone ? <div className="t-foot c-2">{i.zone}</div> : null}
          </div>
        </div>
        <div className="wc-info-chips">
          {done ? <Chip label="Rezolvat" kind="ok" icon="check" /> : t?.priority === "urgent" ? <Chip label="Urgent" kind="crit" dot live /> : null}
          {!done && t?.status === "in_coada" ? <Chip label="În coadă" tone="plain" /> : null}
          {!done && t ? <Chip label={cap(ago(t.created_at))} tone="plain" icon="clock" /> : null}
        </div>
        {t?.description ? <p className="wc-info-d selectable">{noEmoji(t.description)}</p> : null}
        {route
          ? <div className="stats wc-info-figs">
              <div><div className="stat-v"><Fig v={fmtDist(route.m)[0]} u={fmtDist(route.m)[1]} /></div><div className="stat-l">până acolo</div></div>
              <div><div className="stat-v"><Fig v={route.min} u="min" /></div><div className="stat-l">pe jos</div></div>
            </div>
          : null}
        {t && role === "worker" && !done ? <div className="wc-info-steps"><Steps step={sel.step(s, t)} kind={kindOf(t.type)} /></div> : null}
        {mine ? <Button title="Deschide sarcina" icon="task" className="wc-info-btn" onClick={() => actions.focus(mine.id)} /> : null}
      </div>
      {crew.length
        ? <Section title="Echipa">
            <List>
              {crew.map((a) => {
                const p: Who = sel.person(s, a.staff_id) ?? { id: a.staff_id, name: a.name, department: a.department ?? "" };
                const what = a.role === "coordinator" ? "Coordonator" : deptMeta(a.department).name;
                return personRow(p, [a.staff_id === s.meId ? "Tu" : null, what, a.role === "worker" && a.distance_m != null && !done ? fmtDist(a.distance_m).join(" ") : null].filter(Boolean).join(" · "));
              })}
            </List>
          </Section>
        : null}
    </>
  );
}

function PersonInfo({ s, id }: { s: State; id: string }) {
  const p = sel.person(s, id);
  if (!p) return null;
  const st = statusOf(p);
  const d = distanceTo(sel.me(s), p);
  return (
    <div className="card wc-info-card wc-info-person">
      <Avatar name={p.name} dept={p.department} size={76} status={st} ring />
      <div className="t-title3">{p.name}</div>
      <div className="t-callout c-2">{roleLong(p)}</div>
      <div className="wc-info-chips center">{statusChip(st)}</div>
      <dl className="wc-info-facts">
        {p.zone_name ? <div><dt><Icon name="pin" size={18} />Zonă</dt><dd>{p.zone_name}</dd></div> : null}
        {d != null ? <div><dt><Icon name="walk" size={18} />De la tine</dt><dd className="tnum">{fmtDist(d).join(" ")}</dd></div> : null}
        <div><dt><Icon name="clock" size={18} />Tură</dt><dd>{p.on_shift === false ? "În afara turei" : "În tură"}</dd></div>
      </dl>
    </div>
  );
}

function GroupInfo({ s, c }: { s: State; c: Channel }) {
  const people = (c.member_ids || []).map((x) => sel.person(s, x)).filter((p): p is Person => !!p);
  const rank = (p: Person) => (p.id === s.meId ? 0 : p.role === "coordinator" ? 1 : p.on_shift === false ? 3 : 2);
  people.sort((a, b) => rank(a) - rank(b) || String(a.name).localeCompare(String(b.name), "ro"));
  const onShift = people.filter((p) => p.on_shift !== false).length;
  return (
    <>
      <div className="card wc-info-card">
        <div className="wc-info-top">
          <ChannelAvatar s={s} c={c} size={46} />
          <div className="grow">
            <div className="t-headline">{titleOf(s, c)}</div>
            <div className="t-foot c-2">{c.kind === "zone" ? "Canalul zonei" : c.kind === "department" ? "Canalul departamentului" : "Conversație de grup"}</div>
          </div>
        </div>
        <div className="stats wc-info-figs">
          <div><div className="stat-v tnum">{people.length}</div><div className="stat-l">{people.length === 1 ? "membru" : "membri"}</div></div>
          <div><div className="stat-v tnum">{onShift}</div><div className="stat-l">în tură acum</div></div>
        </div>
      </div>
      {people.length
        ? <Section title="Membri">
            <List>{people.map((p) => personRow(p, [p.id === s.meId ? "Tu" : null, roleShort(p), p.on_shift === false ? "În afara turei" : null].filter(Boolean).join(" · ")))}</List>
          </Section>
        : null}
    </>
  );
}

function BroadcastInfo({ s, c }: { s: State; c: Channel }) {
  const list = (s.messages[c.id] || []).filter((m) => m.kind !== "system");
  const last = list[list.length - 1] ?? null;
  const waiting = waitingAcks(s, c.id).length;
  const r = last ? receiptOf(s, c, last) : null;
  return (
    <div className="card wc-info-card wc-info-person k-brand">
      {r
        ? <Ring value={r.total ? r.read / r.total : 0} size={132} stroke={12} kind="brand" label={`Ultimul anunț: citit de ${r.read} din ${r.total}`}>
            <div className="t-title1 tnum">{r.read}</div>
            <div className="t-foot c-2 tnum">din {r.total}</div>
          </Ring>
        : <KindBadge kind="brand" icon="megaphone" size={64} />}
      <div className="t-title3">{r ? "Au confirmat ultimul anunț" : "Anunțuri"}</div>
      <div className="t-callout c-2">{last ? `${authorName(s, last.author_id)}, ${clockTime(last.created_at)}` : "Încă nu s-a trimis niciun anunț."}</div>
      <dl className="wc-info-facts">
        <div><dt><Icon name="megaphone" size={18} />Anunțuri</dt><dd className="tnum">{list.length}</dd></div>
        <div><dt><Icon name="check" size={18} />De confirmat de tine</dt><dd className="tnum">{waiting}</dd></div>
      </dl>
    </div>
  );
}

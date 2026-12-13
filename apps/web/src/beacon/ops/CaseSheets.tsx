// Alerts and cases in full: what happened, who is on it, what can be done next. And their lists, and a new incident.
import { useEffect, useState } from "react";
import { delegateOptions, fitWarning, missingPeople, reassignments, unavailableReason } from "../../../../../packages/shared/assign.ts";
import type { Alert, IncidentType } from "../../../../../packages/shared/types.ts";
import { TEAMS, TYPE_META, alertMeta } from "../../lib/opsLabels.ts";
import { staffApi } from "../../lib/staffChat.ts";
import { DEPT, clockTime, deN, deptMeta, fmtDist, noEmoji, walkMin } from "../labels.ts";
import { metres, zoneAt } from "../places.ts";
import { notify, sel, useStore } from "../store.ts";
import type { Person } from "../types.ts";
import { Avatar, Button, Empty, Icon, Insight, KindBadge, List, Pills, Ring, Row, Section, Segmented, Sheet, Slide, Steps, cx } from "../ui.tsx";
import { Figures, dispatchAlert, takeCase } from "./cards.tsx";
import { CaseChips, Trouble, caseSince, since, teamLine, useAction } from "./parts.tsx";
import { INCIDENT_KINDS, useOps, type Case } from "./state.tsx";

const SOURCE = { fan_report: "un fan, din aplicație", ai_alert: "AI, automat", staff: "echipă" };
const STAGES = [{ key: "raportat", label: "Raportat" }, { key: "asignat", label: "Asignat" }, { key: "rezolvat", label: "Rezolvat" }];
const deptName = (id: string) => deptMeta(id).name;

// ------------------------------------------------------------------ one alert
const suggestedTeam = (a: Alert) =>
  a.assigned_to ?? (a.kind.includes("medical") ? "Echipa Medicală" : a.kind.includes("safety") ? "Securitate A" : a.kind.includes("transport") ? "Staff Transport" : a.zone_id === "arena" ? "Staff Arena" : "Staff Food Corner");

export function AlertSheet({ id, open, onClose }: { id?: string; open: boolean; onClose: () => void }) {
  const { data } = useOps();
  const a = data.alerts.find((x) => x.id === id);
  return <Sheet open={open} onClose={onClose} title="Alertă">{a ? <AlertBody key={a.id} a={a} onClose={onClose} /> : <Empty icon="alert" title="Alerta nu mai există" />}</Sheet>;
}

function AlertBody({ a, onClose }: { a: Alert; onClose: () => void }) {
  const { data, zoneName, reload, look } = useOps();
  const { busy, err, run } = useAction();
  const [team, setTeam] = useState(() => suggestedTeam(a));
  const meta = alertMeta(a.kind);
  const forecast = a.kind === "crowd_forecast", taken = a.status === "assigned", done = a.status === "resolved";
  const resolve = async () => { if (await run(() => data.patchAlert(a.id, { status: "resolved" }))) onClose(); };
  const assign = async () => { if (await run(() => data.patchAlert(a.id, { status: "assigned", assigned_to: team }))) onClose(); };
  const send = async () => { if (await run(() => dispatchAlert(a.id, reload))) onClose(); };
  return (
    <div className={cx("op-sheet", `k-${meta.kind}`)}>
      <div className="op-hero">
        <KindBadge kind={meta.kind} icon={meta.icon} size={56} solid />
        <div className="grow"><div className="mp-kind">{meta.label}</div><h3 className="t-title3">{zoneName(a.zone_id)}</h3><p className="t-foot c-2">{since(a)}{a.assigned_to ? ` · ${a.assigned_to}` : ""}{done ? " · rezolvată" : ""}</p></div>
      </div>
      <p className="op-body">{a.message}</p>
      {a.evidence?.summary ? <p className="t-foot c-2 op-why">{a.evidence.summary}</p> : null}
      <div style={{ marginTop: 16 }}><Insight title="Propunere" body={a.suggested_action} /></div>
      {!forecast && !done ? <Section title="Cine merge">
        <div className="op-choices" role="radiogroup" aria-label="Echipa">
          {TEAMS.map((t) => <button key={t} type="button" role="radio" aria-checked={team === t} onClick={() => setTeam(t)}>{t}</button>)}
        </div>
      </Section> : null}
      <Trouble text={err} />
      {done ? null : <div className="op-foot">
        {forecast
          ? <><Button title="Trimite echipa" icon="walk" loading={busy} onClick={send} /><Button title="Ignoră" variant="secondary" disabled={busy} onClick={resolve} /></>
          : taken
            ? <><Button title="Rezolvă" icon="check" loading={busy} onClick={resolve} /><Button title={team === a.assigned_to ? "Asignată" : "Reasignează"} variant="secondary" disabled={busy || team === a.assigned_to} onClick={assign} /></>
            : <><Button title="Asignează" icon="users" loading={busy} onClick={assign} /><Button title="Rezolvă" variant="secondary" disabled={busy} onClick={resolve} /></>}
      </div>}
      <Button title="Arată pe hartă" icon="pin" variant="ghost" onClick={() => { if (done) look("alerts", { zone: a.zone_id }); else look("alerts", { item: a.id }); onClose(); }} />
    </div>
  );
}

export function AlertsSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, alerts, zoneName, open: go } = useOps();
  const done = data.alerts.filter((a) => a.status === "resolved");
  const row = (a: Alert) => {
    const meta = alertMeta(a.kind);
    return <Row key={a.id} kind={meta.kind} icon={a.status === "resolved" ? "check" : meta.icon} title={`${meta.label} · ${zoneName(a.zone_id)}`} sub={a.message} end={<span className="t-foot c-2 tnum">{since(a).replace("acum ", "")}</span>} onClick={() => go("alert", "alerts", a.id)} />;
  };
  return (
    <Sheet open={open} onClose={onClose} title="Alerte" tall>
      {alerts.length ? <Section title="Active" style={{ marginTop: -22 }}><List>{alerts.map(row)}</List></Section> : <Empty icon="check" kind="ok" title="Nicio alertă activă" detail="Verificăm zonele la fiecare 30 de secunde." />}
      {done.length ? <Section title="Rezolvate"><List>{done.map(row)}</List></Section> : null}
    </Sheet>
  );
}

// ------------------------------------------------------------------ one case
export function CaseSheet({ id, open, onClose }: { id?: string; open: boolean; onClose: () => void }) {
  const { cases } = useOps();
  // A task reported a moment ago can turn into an incident here: same case, other id.
  const c = cases.find((x) => x.id === id || x.task?.id === id);
  return <Sheet open={open} onClose={onClose} title="Incident" tall>{c ? <CaseBody key={c.id} c={c} onClose={onClose} /> : <Empty icon="alert" title="Cazul nu mai există" />}</Sheet>;
}

function CaseBody({ c, onClose }: { c: Case; onClose: () => void }) {
  const { data, meId, reload, look, chat } = useOps();
  const s = useStore((x) => x);
  const me = sel.me(s);
  const { busy, err, run } = useAction();
  const [picking, setPicking] = useState(false);
  const t = c.task;
  const need = t ?? { x: c.x, y: c.y };
  const taken = c.workers.length > 0;
  const near = t?.assignees.reduce<number | null>((m, a) => (a.role !== "worker" || a.distance_m == null ? m : Math.min(m ?? Infinity, a.distance_m)), null) ?? null;
  const [dv, du] = fmtDist(near);
  const meBusy = me ? unavailableReason(me) : "contul nu mai există";
  const meWarning = me && !meBusy ? fitWarning(me, need, deptName) : null;
  const give = async (who: string) => { if (await run(async () => { await takeCase(c, who, meId); await reload(); })) setPicking(false); };
  const resolve = async () => {
    const ok = await run(async () => { await (c.incident ? data.patchIncident(c.incident.id, { status: "resolved", by: meId }) : staffApi.resolve(t!.id, meId)); await reload(); });
    if (!ok) throw new Error("nu s-a rezolvat"); // the slide springs back
    notify({ kind: "ok", icon: "check", text: "Caz rezolvat. Echipa e liberă din nou." });
    onClose();
  };

  if (picking) return <Delegate c={c} busy={busy} err={err} onGive={give} onBack={() => setPicking(false)} />;
  return (
    <div className={cx("op-sheet", `k-${c.kind}`)}>
      <div className="op-hero">
        <KindBadge kind={c.kind} icon={c.icon} size={56} solid />
        <div className="grow"><div className="mp-kind">{c.label}</div><h3 className="t-title3">{c.zone}</h3><p className="t-foot c-2">{t ? `${clockTime(t.created_at)} · ` : ""}{caseSince(c)}</p></div>
      </div>
      <div className="op-chips"><CaseChips c={c} all /></div>
      <p className="op-body">{c.description}</p>
      <div className="op-steps"><Steps steps={STAGES} step={c.resolved ? 3 : taken ? 1 : 0} kind={c.kind} /></div>
      {t && taken && !c.resolved ? <div className="card op-pad" style={{ marginTop: 16 }}><Figures items={[
        { v: dv, u: du, l: "cel mai aproape" },
        { v: near == null ? "–" : String(walkMin(near)), u: near == null ? undefined : "min", l: "pe jos" },
        { v: String(c.workers.length), u: c.missing ? `din ${c.workers.length + c.missing}` : undefined, l: "în echipă", bad: c.missing > 0 },
      ]} /></div> : null}

      {c.resolved ? null : <div className="op-foot">
        {c.assigning && !taken ? <p role="status" className="t-callout c-2">Se asignează automat…</p> : <>
          {!taken ? <Button title="Preia cazul" loading={busy} disabled={!!meBusy} onClick={() => give(meId)} /> : null}
          {!taken || c.missing ? <Button title="Deleagă" icon="users" variant={taken ? "primary" : "secondary"} disabled={busy} onClick={() => setPicking(true)} /> : null}
        </>}
        {t?.channel_id ? <Button title="Chat" icon="chat" variant="secondary" onClick={() => chat(t.channel_id!)} /> : null}
      </div>}
      {!c.resolved && !taken && !c.assigning && meBusy ? <p className="t-foot c-2 op-why">{me ? `${me.name} nu poate prelua: ${meBusy}.` : "Alege un cont din profil ca să preiei cazul."}</p> : null}
      {!c.resolved && !taken && !c.assigning && me && meWarning ? <p className="op-warn flat">Atenție, {me.name}: {meWarning}.</p> : null}
      {c.missing ? <p className="op-warn flat">Echipă incompletă: {missingPeople(c.missing)}.</p> : null}
      <Trouble text={err} />

      {t?.assignees.length ? <Section title="Echipa"><List>{t.assignees.map((a) => {
        const [v, u] = fmtDist(a.distance_m);
        return <Row key={a.staff_id} static lead={<Avatar name={a.name} dept={a.department} size={40} status={sel.person(s, a.staff_id)?.status} />} title={a.name} sub={a.role === "coordinator" ? "Coordonator" : noEmoji(a.reason).replace(/_/g, " ")} end={a.role === "coordinator" || a.distance_m == null ? null : <span className="tnum t-callout">{v} {u}</span>} />;
      })}</List></Section> : taken ? <Section title="Echipa"><List>{c.workers.map((w) => <Row key={w.name} static icon="person" neutral title={w.name} />)}</List></Section> : null}

      {t?.events.length ? <Section title="Ce s-a întâmplat"><ol className="card op-log">{t.events.map((e, i) => <li key={i}><span className="tnum c-2">{clockTime(e.at)}</span><span>{noEmoji(e.text)}</span></li>)}</ol></Section> : null}
      <p className="t-foot c-2 op-why">Raportat de {t ? t.reporter_name : c.incident ? SOURCE[c.incident.source] : "echipă"}{t?.concurrency ? ` · ${reassignments(t.concurrency.moves)}` : ""}</p>

      {c.x != null ? <Button title="Arată pe hartă" icon="pin" variant="ghost" onClick={() => { look("incidents", c.resolved ? { point: { x: c.x!, y: c.y! } } : { item: c.id }); onClose(); }} /> : null}
      {c.resolved || !taken ? null : <div style={{ marginTop: 12 }}><Slide label="Glisează ca să rezolvi" onConfirm={resolve} kind={c.kind} /></div>}
    </div>
  );
}

/** "Deleagă cazul": free colleagues, the suitable and nearest ones first. */
function Delegate({ c, busy, err, onGive, onBack }: { c: Case; busy: boolean; err: string | null; onGive: (id: string) => void; onBack: () => void }) {
  const { staff, meId } = useOps();
  const [to, setTo] = useState<string | null>(null);
  const need = c.task ?? { x: c.x, y: c.y };
  const located = staff.people.filter((p): p is Person & { last_gps: NonNullable<Person["last_gps"]> } => !!p.last_gps);
  const { suitable, others } = delegateOptions(located, need, [...c.workers.flatMap((w) => w.id ?? []), meId]);
  const row = (p: (typeof located)[number], warn: string | null) => {
    const m = c.x == null || c.y == null ? null : metres(p.last_gps, { x: c.x, y: c.y });
    const [v, u] = fmtDist(m);
    return <button key={p.id} type="button" role="radio" aria-checked={to === p.id} className="row op-pick" onClick={() => setTo(p.id)}>
      <Avatar name={p.name} dept={p.department} size={40} status={p.status} />
      <span className="grow"><span className="row-t" style={{ display: "block" }}>{p.name}</span><span className="row-s" style={{ display: "block" }}>{warn ? `Atenție: ${warn}` : deptName(p.department)}</span></span>
      {m == null ? null : <span className="tnum t-foot c-2">{v} {u}</span>}
      <span className="op-tick">{to === p.id ? <Icon name="check" size={16} stroke={2.6} /> : null}</span>
    </button>;
  };
  return (
    <div className="op-sheet">
      <button type="button" className="link op-back" onClick={onBack}><Icon name="left" size={18} stroke={2.2} />Înapoi la caz</button>
      <h3 className="t-title3">Cui delegi cazul?</h3>
      <p className="t-callout c-2">{c.label} · {c.zone}</p>
      {suitable.length + others.length === 0 ? <Empty icon="users" title="Niciun coleg liber acum" detail="Cazul rămâne în coadă și pleacă singur la primul om liber." /> : null}
      <div role="radiogroup" aria-label="Cui delegi cazul">
        {suitable.length ? <Section title="Potriviți, cei mai apropiați primii"><List>{suitable.slice(0, 12).map((p) => row(p, null))}</List></Section> : null}
        {others.length ? <Section title="Alți colegi liberi"><List>{others.slice(0, 12).map((p) => row(p, fitWarning(p, need, deptName)))}</List></Section> : null}
      </div>
      <Trouble text={err} />
      <div className="op-stick"><Button title="Deleagă" icon="send" disabled={!to} loading={busy} onClick={() => onGive(to!)} /></div>
    </div>
  );
}

/** All cases, with the filters, and how many people are free to take one. */
export function CasesSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { cases, staff, open: go } = useOps();
  const [show, setShow] = useState<"active" | "all">("active");
  const [type, setType] = useState("all");
  const active = cases.filter((c) => !c.resolved);
  const pool = show === "active" ? active : cases;
  const types = [...new Map(pool.map((c) => [c.label, c.icon])).entries()].map(([label, icon]) => ({ value: label, label, icon, n: pool.filter((c) => c.label === label).length }));
  const picked = types.some((x) => x.value === type) ? type : "all";
  const list = pool.filter((c) => picked === "all" || c.label === picked);
  return (
    <Sheet open={open} onClose={onClose} title="Incidente" tall>
      <div className="op-sheet">
        <Segmented label="Stare" value={show} onChange={setShow} options={[{ value: "active", label: "Active" }, { value: "all", label: "Toate" }]} />
        {types.length > 1 ? <div style={{ marginTop: 12 }}><Pills label="Tip" value={picked} onChange={setType} options={[{ value: "all", label: "Toate tipurile" }, ...types]} /></div> : null}
        {list.length ? <List style={{ marginTop: 12 }}>{list.map((c) => <Row key={c.id} kind={c.kind} icon={c.resolved ? "check" : c.icon} title={<>{c.label} · {c.zone}</>} sub={`${teamLine(c)} · ${c.description}`} end={c.severity === 3 && !c.resolved ? <span className="op-urgent">Urgent</span> : <span className="t-foot c-2 tnum">{caseSince(c).replace("acum ", "")}</span>} onClick={() => go("case", "incidents", c.id)} />)}</List>
          : <Empty icon="check" kind="ok" title="Niciun incident aici" detail="Atinge harta ca să raportezi unul." />}
        <Section title="Oameni liberi">
          <div className="card op-pad">
            <div className="op-free">{Object.entries(DEPT).filter(([id]) => id !== "coordonare").map(([id, d]) => {
              const team = staff.people.filter((p) => p.department === id && p.on_shift), free = team.filter((p) => p.available).length;
              return <div key={id}><Ring value={team.length ? free / team.length : 0} size={52} stroke={5} kind={d.kind} label={`${d.name}: ${free} liberi din ${team.length} în tură`}><span className="tnum op-freen">{free}</span></Ring><span>{d.name.split(" ")[0]}</span></div>;
            })}</div>
            <p className="t-foot c-2 op-why">{staff.queue.length ? `${deN(staff.queue.length, "sarcină", "sarcini")} în coadă` : "Nicio sarcină în coadă"} · asignare automată</p>
          </div>
        </Section>
      </div>
    </Sheet>
  );
}

// ------------------------------------------------------------------ a new incident
export function NewSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { data, ui, setUi, reload, look, meId } = useOps();
  const { busy, err, run } = useAction();
  const [type, setType] = useState<IncidentType | null>(null);
  const [level, setLevel] = useState<"1" | "2" | "3">("2");
  const [text, setText] = useState("");
  useEffect(() => { if (open) { setType(null); setLevel("2"); setText(""); } }, [open]);
  const at = ui.draft;
  const send = async () => {
    if (!type || !at) return;
    let id: string | null = null;
    const ok = await run(async () => {
      const row = await data.createIncident({ type, severity: Number(level), description: text.trim() || TYPE_META[type].label, x: at.x, y: at.y, reporter_id: meId });
      id = row.id;
      await reload();
    });
    if (!ok) return;
    setUi({ draft: null });
    look("incidents", { item: id });
    notify({ kind: "ok", icon: "check", text: "Incident raportat. Căutăm cel mai apropiat coleg potrivit." });
    onClose();
  };
  return (
    <Sheet open={open} onClose={onClose} title="Incident nou" tall footer={<Button title="Raportează" icon="megaphone" disabled={!type || !at} loading={busy} onClick={send} />}>
      <div className="sh-report">
        <h3 className="t-title3 sh-q">Ce s-a întâmplat?</h3>
        <p className="t-callout c-2 sh-q-sub">Devine sarcină pentru cel mai apropiat coleg potrivit.</p>
        <div className="sh-kinds" role="radiogroup" aria-label="Tip">
          {INCIDENT_KINDS.map((k) => {
            const meta = TYPE_META[k], on = type === k, dim = !!type && !on;
            return <button key={k} type="button" role="radio" aria-checked={on} className={cx("sh-kind", `k-${meta.kind}`, dim && "dim")} onClick={() => { setType(k); if (k === "medical" || k === "lost_person") setLevel("3"); }}>
              <KindBadge kind={dim ? "neutral" : meta.kind} icon={meta.icon} size={36} solid={on} /><span className="sh-kind-l">{meta.label}</span>
            </button>;
          })}
        </div>
        <h3 className="sh-sec">Cât de grav</h3>
        <Segmented label="Cât de grav" value={level} onChange={setLevel} options={[{ value: "1", label: "Minor" }, { value: "2", label: "Mediu" }, { value: "3", label: "Urgent" }]} />
        <label className="sh-sec" htmlFor="op-desc">Detalii<span className="sh-opt">opțional</span></label>
        <textarea id="op-desc" className="field sh-desc" rows={2} maxLength={300} value={text} placeholder="Descrie pe scurt ce se vede" onChange={(e) => setText(e.currentTarget.value)} />
        <List className="sh-list"><Row static icon="pin" neutral title={at ? zoneAt(at)?.name ?? "Locul ales pe hartă" : "Niciun loc ales"} sub={at ? "Locul marcat pe hartă" : "Închide și atinge harta unde s-a întâmplat"} /></List>
        <Trouble text={err} />
      </div>
    </Sheet>
  );
}

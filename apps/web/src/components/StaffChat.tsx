// Staff chat + task dispatch UI of the dashboard ("Chat" and "Sarcini" tabs) and the staff layer on the ops map.
// Look and wording follow Beacon, the phone app (crowd-ops-mobile: ChatScreen, TaskScreen, AssistantScreen).
import { Fragment, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import L from "leaflet";
import { CircleMarker, Polyline, Tooltip } from "react-leaflet";
import { reassignments } from "../../../../packages/shared/assign.ts";
import { toLatLng } from "../lib/map.ts";
import { CaseActions } from "./CaseActions.tsx";
import { RichText } from "./RichText.tsx";
import { Icon, type IconName } from "./Icon.tsx";
import { CaseCard, CaseProgress, DoneList } from "./CaseCard.tsx";
import { Avatar, Badge, Button, Empty, IconButton, KindBadge, Notice, Ring, Segmented, SendButton, Tag } from "./ui.tsx";
import {
  DEPT_COLOR, TASK_META, clockTime, noEmoji, staffApi, useChannelMessages, useStaffAssistant,
  type StaffChannel, type StaffOps, type StaffPerson, type StaffTask,
} from "../lib/staffChat.ts";

const KIND_ORDER: StaffChannel["kind"][] = ["broadcast", "incident", "zone", "department", "dm"];
const KIND: Record<StaffChannel["kind"], { label: string; icon: IconName }> = {
  broadcast: { label: "Anunțuri", icon: "megaphone" },
  incident: { label: "Incidente", icon: "alert" },
  zone: { label: "Zone", icon: "pin" },
  department: { label: "Departamente", icon: "users" },
  dm: { label: "Mesaje directe", icon: "person" },
};
const STATUS: Record<StaffPerson["status"], { label: string; dot: string }> = {
  liber: { label: "Liber", dot: "var(--c-ok)" },
  ocupat: { label: "Ocupat", dot: "var(--c-warn)" },
  pauza: { label: "Pauză", dot: "var(--c-fg3)" },
  offline: { label: "Offline", dot: "var(--c-fg3)" },
};
const deptName = (ops: StaffOps | null, p?: StaffPerson) => ops?.departments.find((d) => d.id === p?.department)?.name ?? p?.department ?? "";
const firstName = (n: string) => n.split(/\s+/)[0] || n;
const fold = (s: string) => s.normalize("NFD").replace(/\p{M}/gu, "").toLowerCase();

export function authorName(id: string, byId: Map<string, StaffPerson>) {
  if (id === "system") return "Sistem";
  if (id.startsWith("fan:")) return "Fan (raport)";
  return byId.get(id)?.name ?? id;
}

/** Server names start with an emoji. Incident channels read "Medical · Food Corner", two-person DMs show the other person. */
function channelTitle(c: StaffChannel, ops: StaffOps | null, byId: Map<string, StaffPerson>, me: string) {
  if (c.kind === "dm" && c.member_ids.length === 2) {
    const other = c.member_ids.find((id) => id !== me) ?? me;
    return byId.get(other)?.name ?? other;
  }
  const t = c.kind === "incident" ? ops?.tasks.find((x) => x.id === c.task_id) : undefined;
  if (t) return `${(TASK_META[t.type] ?? TASK_META.altele).label} · ${t.zone_name}`;
  return /^[\p{L}\p{N}]/u.test(c.name) ? c.name : c.name.replace(/^\S+\s+/, "");
}

// ---------------------------------------------------------------- identity
/** "Scrii ca": who the dashboard acts as, with their status (Beacon's profile pill). */
export function IdentityPicker({ ops, me, setMe }: { ops: StaffOps | null; me: string; setMe: (id: string) => void }) {
  const people = ops?.people ?? [];
  const p = people.find((x) => x.id === me);
  return (
    <div className="flex min-w-0 items-center gap-2">
      <label className="flex h-10 min-w-0 items-center gap-2 rounded-full bg-surface shadow-(--shadow-card) pl-1 pr-3" title="Scrii ca această persoană">
        <Avatar name={p?.name ?? "?"} dept={p?.department} size={32} />
        <select value={me} onChange={(e) => setMe(e.target.value)} aria-label="Scrii ca" className="w-32 min-w-0 truncate bg-transparent text-[13px] font-semibold">
          {ops?.departments.map((d) => (
            <optgroup key={d.id} label={d.name}>
              {people.filter((x) => x.department === d.id).map((x) => (
                <option key={x.id} value={x.id}>
                  {x.name}{x.role === "coordinator" ? (x.coordinator_level === "head" ? " · coordonator șef" : " · coordonator zonă") : ""}{x.on_shift ? "" : " (în afara turei)"}
                </option>
              ))}
            </optgroup>
          ))}
          {!ops && <option value={me}>{me}</option>}
        </select>
      </label>
      {p && (
        <label className="flex h-10 items-center gap-2 rounded-full bg-surface shadow-(--shadow-card) px-3" title="Statusul tău">
          <span className="h-2 w-2 rounded-full" style={{ background: STATUS[p.status].dot }} />
          <select value={p.status} aria-label="Statusul tău" onChange={(e) => staffApi.setStatus(p.id, e.target.value as StaffPerson["status"]).catch(() => {})}
            className="bg-transparent text-[13px] font-semibold">
            {(Object.keys(STATUS) as StaffPerson["status"][]).map((s) => <option key={s} value={s}>{STATUS[s].label}</option>)}
          </select>
        </label>
      )}
    </div>
  );
}

// ---------------------------------------------------------------- tasks
export function TasksPanel({ ops, me, onOpenChannel, onFocus, onChanged }: {
  ops: StaffOps | null;
  me: string;
  onOpenChannel: (id: string) => void;
  onFocus: (p: { x: number; y: number }) => void;
  onChanged: () => Promise<void>;
}) {
  const [show, setShow] = useState<"active" | "all">("active");
  if (!ops) return <Empty icon="users">Se încarcă echipa…</Empty>;
  const tasks = ops.tasks.filter((t) => t.status !== "rezolvat");
  const closed = show === "all" ? ops.tasks.filter((t) => t.status === "rezolvat") : [];
  return (
    <div className="flex-1 space-y-3 overflow-y-auto px-4 pb-4">
      <div className="card p-4">
        <p className="mb-3 flex items-baseline justify-between">
          <span className="t-heading">Oameni liberi</span>
          <span className={`t-foot ${ops.queue.length ? "text-warn-text" : "text-fg3"}`}>{ops.queue.length ? `${ops.queue.length} în coadă` : "Nicio sarcină în coadă"}</span>
        </p>
        <div className="grid grid-cols-5 gap-2">
          {ops.departments.filter((d) => d.id !== "coordonare").map((d) => {
            const m = ops.people.filter((p) => p.department === d.id && p.on_shift);
            const free = m.filter((p) => p.available).length;
            return (
              <div key={d.id} className="flex min-w-0 flex-col items-center gap-1.5" title={`${d.name}: ${free} liberi din ${m.length} în tură`}>
                <Ring value={m.length ? free / m.length : 0} kind={d.id}><span className={`text-[17px] font-semibold tabular-nums tracking-tight ${free === 0 ? "text-critical-text" : ""}`}>{free}</span></Ring>
                <span className="t-foot max-w-full truncate text-fg3">{d.name.split(/\s*\/\s*/)[0]}</span>
              </div>
            );
          })}
        </div>
      </div>
      <div className="flex items-center justify-between gap-2 px-1">
        <span className="t-foot text-fg3">Asignare automată · personal simulat</span>
        <Segmented label="Ce sarcini arăt" value={show} onChange={setShow} options={[{ value: "active", label: "Active" }, { value: "all", label: "Toate" }]} />
      </div>
      {tasks.length === 0 && closed.length === 0 && <Empty>Nicio sarcină. Fiecare incident nou devine o sarcină asignată automat celui mai apropiat om potrivit.</Empty>}
      {tasks.map((t) => <TaskCard key={t.id} t={t} ops={ops} me={me} onOpenChannel={onOpenChannel} onFocus={onFocus} onChanged={onChanged} />)}
      <DoneList items={closed.map(doneTask)} />
    </div>
  );
}

const doneTask = (t: StaffTask) => {
  const meta = TASK_META[t.type] ?? TASK_META.altele;
  return { id: t.id, kind: meta.kind, icon: meta.icon, title: `${meta.label} · ${t.zone_name}`, sub: `Rezolvat${t.resolved_by_name ? ` de ${t.resolved_by_name}` : ""}`, time: clockTime(t.resolved_at ?? t.created_at), text: t.description, events: t.events };
};

/** The chips that say something unusual happened during dispatch. */
export function TaskChips({ t }: { t: StaffTask }) {
  return (
    <>
      {t.queued_at && t.status === "in_coada" && <Tag tone="warn" icon="clock">În coadă</Tag>}
      {t.escalated && <Tag tone="warn" icon="alert">Escaladat · nivel {t.escalation_level}</Tag>}
      {t.from_queue && <Tag icon="clock">Preluat din coadă</Tag>}
    </>
  );
}

/** Who reported it, and how often a suitable person was taken by another case while this one was being assigned. */
export function CaseNote({ t }: { t: StaffTask }) {
  return <>Raportat de {t.reporter_name} · <span title="De câte ori un om potrivit a fost luat de alt caz în timpul asignării">concurență: {reassignments(t.concurrency.moves)}</span></>;
}

function TaskCard({ t, ops, me, onOpenChannel, onFocus, onChanged }: {
  t: StaffTask; ops: StaffOps; me: string; onOpenChannel: (id: string) => void; onFocus: (p: { x: number; y: number }) => void; onChanged: () => Promise<void>;
}) {
  const meta = TASK_META[t.type] ?? TASK_META.altele;
  const workers = t.assignees.filter((a) => a.role === "worker");
  return (
    <CaseCard kind={meta.kind} icon={meta.icon} label={meta.label} meta={`${clockTime(t.created_at)} · ${t.id}`} urgent={t.priority === "urgent"}
      title={t.zone_name} onTitle={t.x != null && t.y != null ? () => onFocus({ x: t.x!, y: t.y! }) : undefined}
      description={t.description} note={<CaseNote t={t} />} chips={<TaskChips t={t} />}>
      <CaseProgress task={t} kind={meta.kind} />
      <div className="mt-4">
        <CaseActions ops={ops} me={me} need={t} workerIds={workers.map((a) => a.staff_id)} assigned={workers.length > 0} missing={t.staff_still_needed}
          assigning={t.status === "in_coada" && !t.queued_at} onChat={t.channel_id ? () => onOpenChannel(t.channel_id!) : undefined}
          onAssign={async (id) => { await staffApi.assign(t.id, id, me); await onChanged(); }}
          onResolve={async () => { await staffApi.resolve(t.id, me); await onChanged(); }} />
      </div>
    </CaseCard>
  );
}

// ---------------------------------------------------------------- chat
const NEW_DM = "__new_dm__";

export function ChatPanel({ ops, me, channels, open, setOpen, reloadChannels }: {
  ops: StaffOps | null;
  me: string;
  channels: StaffChannel[];
  open: string | null;
  setOpen: (id: string | null) => void;
  reloadChannels: () => void;
}) {
  const byId = useMemo(() => new Map((ops?.people ?? []).map((p) => [p.id, p])), [ops]);
  if (open === NEW_DM) return <NewDm ops={ops} me={me} onBack={() => setOpen(null)} onOpen={setOpen} />;
  if (open === ASSISTANT_ID) return <AssistantView me={me} meP={byId.get(me)} onBack={() => setOpen(null)} onOpenChannel={setOpen} />;
  if (open) return <ChannelView key={open} id={open} known={channels.find((c) => c.id === open) ?? null} me={me} ops={ops} byId={byId} onBack={() => { setOpen(null); reloadChannels(); }} />;
  return <ChannelList channels={channels} me={me} ops={ops} byId={byId} onOpen={setOpen} />;
}

function Row({ icon, title, sub, time, badge, dim, tint, onClick }: { icon: ReactNode; title: string; sub: string; time?: string; badge?: number; dim?: boolean; tint?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className={`flex w-full items-center gap-3 border-t border-line px-3.5 py-3 text-left first:border-t-0 active:!transform-none ${tint ? "k-brand bg-k-tint" : "hover:bg-soft"}`}>
      {icon}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className={`min-w-0 flex-1 truncate text-[15px] font-semibold ${dim ? "text-fg3" : ""}`}>{title}</span>
          {time && <span className={`text-xs tabular-nums ${badge ? "text-fg" : "text-fg3"}`}>{time}</span>}
        </span>
        <span className="flex items-center gap-2">
          <span className={`min-w-0 flex-1 truncate text-[13px] ${badge ? "text-fg2" : "text-fg3"}`}>{sub}</span>
          <Badge n={badge} />
        </span>
      </span>
    </button>
  );
}

function ChannelList({ channels, me, ops, byId, onOpen }: { channels: StaffChannel[]; me: string; ops: StaffOps | null; byId: Map<string, StaffPerson>; onOpen: (id: string) => void }) {
  const [showArchived, setShowArchived] = useState(false);
  return (
    <div className="flex-1 space-y-4 overflow-y-auto px-4 pb-4">
      <div className="overflow-hidden card">
        <Row icon={<span className="grid h-10 w-10 shrink-0 place-items-center rounded-full orb"><Icon name="spark" /></span>}
          title="Asistent AI" sub="Sarcini, colegi liberi, mesaje, rapoarte" onClick={() => onOpen(ASSISTANT_ID)} />
        <Row icon={<KindBadge kind="neutral" icon="plus" />} title="Mesaj nou" sub="Scrie direct unui coleg" onClick={() => onOpen(NEW_DM)} />
      </div>
      {channels.length === 0 && <Empty icon="chat">Niciun canal pentru această persoană.</Empty>}
      {KIND_ORDER.map((kind) => {
        const list = channels.filter((c) => c.kind === kind && (showArchived || !c.archived));
        const archived = channels.filter((c) => c.kind === kind && c.archived).length;
        if (!list.length && !archived) return null;
        return (
          <section key={kind}>
            <div className="t-foot mb-2 flex items-center justify-between px-1 text-fg3">
              <h3>{KIND[kind].label}</h3>
              {kind === "incident" && archived > 0 && <button onClick={() => setShowArchived(!showArchived)} className="hover:text-fg">{showArchived ? "Ascunde închise" : `+${archived} închise`}</button>}
            </div>
            {list.length > 0 && (
              <div className="overflow-hidden card">
                {list.map((c) => {
                  const m = c.last_message;
                  const pending = c.kind === "broadcast" && !!c.unread;
                  const other = c.kind === "dm" && c.member_ids.length === 2 ? byId.get(c.member_ids.find((id) => id !== me) ?? "") : undefined;
                  return (
                    <Row key={c.id} onClick={() => onOpen(c.id)} title={channelTitle(c, ops, byId, me)} dim={c.archived} tint={pending} badge={c.archived ? 0 : c.unread}
                      icon={other ? <Avatar name={other.name} dept={other.department} size={40} />
                        : <KindBadge icon={KIND[c.kind].icon} kind={c.archived ? "neutral" : c.kind === "incident" ? "crit" : c.kind === "broadcast" ? "brand" : "neutral"} />}
                      time={m ? clockTime(m.created_at) : undefined}
                      sub={pending ? "Anunț nou: confirmă că l-ai citit" : !m ? "Niciun mesaj încă" : m.kind === "system" ? noEmoji(m.text)
                        : `${m.author_id === me ? "Tu" : firstName(authorName(m.author_id, byId))}: ${m.text}`} />
                  );
                })}
              </div>
            )}
          </section>
        );
      })}
    </div>
  );
}

function NewDm({ ops, me, onBack, onOpen }: { ops: StaffOps | null; me: string; onBack: () => void; onOpen: (id: string) => void }) {
  const [q, setQ] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const people = useMemo(() => (ops?.people ?? [])
    .filter((p) => p.id !== me && (!q.trim() || fold(`${p.name} ${deptName(ops, p)} ${p.zone_name}`).includes(fold(q.trim()))))
    .sort((a, b) => Number(b.on_shift) - Number(a.on_shift) || a.name.localeCompare(b.name)), [ops, q, me]);
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SubHeader title="Mesaj nou" sub="Alege un coleg" onBack={onBack} />
      <div className="p-4 pb-2">
        <input autoFocus value={q} onChange={(e) => setQ(e.target.value)} placeholder="Nume, departament sau zonă" aria-label="Caută un coleg"
          className="h-11 w-full rounded-full bg-sunk px-4 text-sm placeholder:text-fg3" />
      </div>
      {err && <p className="px-5 text-xs text-critical-text">{err}</p>}
      <div className="flex-1 overflow-y-auto px-3 pb-4">
        {people.map((p) => (
          <button key={p.id} onClick={() => staffApi.dm(me, p.id).then((c) => onOpen(c.id), (e: Error) => setErr(e.message))}
            className="flex w-full items-center gap-3 rounded-[14px] px-2 py-2 text-left hover:bg-sunk">
            <Avatar name={p.name} dept={p.department} />
            <span className="min-w-0 flex-1">
              <span className="block truncate text-sm font-semibold">{p.name}</span>
              <span className="block truncate text-xs text-fg3">{p.role === "coordinator" ? "Coordonator" : deptName(ops, p)} · {p.zone_name}{p.on_shift ? "" : " · în afara turei"}</span>
            </span>
          </button>
        ))}
        {people.length === 0 && <Empty icon="person">Nimeni nu se potrivește.</Empty>}
      </div>
    </div>
  );
}

function SubHeader({ title, sub, onBack, action }: { title: string; sub: string; onBack: () => void; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 border-b border-line px-3 pb-3">
      <IconButton name="left" label="Înapoi" onClick={onBack} className="!border-transparent !bg-transparent hover:!bg-sunk" />
      <div className="min-w-0 flex-1">
        <p className="t-heading truncate">{title}</p>
        <p className="truncate text-xs text-fg3" title={sub}>{sub}</p>
      </div>
      {action}
    </div>
  );
}

function ChannelView({ id, known, me, ops, byId, onBack }: { id: string; known: StaffChannel | null; me: string; ops: StaffOps | null; byId: Map<string, StaffPerson>; onBack: () => void }) {
  const isBroadcast = id === "ch-broadcast" || known?.kind === "broadcast";
  const { messages, channel, reload } = useChannelMessages(id, me, !isBroadcast);
  const ch: StaffChannel = channel ?? known ?? { id, kind: "dm", name: "…", member_ids: [], archived: false, created_at: "" };
  const [text, setText] = useState("");
  const [err, setErr] = useState<string | null>(null);
  const [sending, setSending] = useState(false);
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [messages.length, ch.id]);

  const canWrite = !ch.archived && ch.member_ids.includes(me) && (!isBroadcast || byId.get(me)?.role === "coordinator");
  const onShift = [...byId.values()].filter((p) => p.on_shift).length;
  const members = ch.member_ids.map((m) => byId.get(m)?.name).filter(Boolean);

  const send = async () => {
    const t = text.trim();
    if (!t) return;
    setSending(true);
    setErr(null);
    try {
      await staffApi.post(ch.id, me, t);
      setText("");
      await reload();
    } catch (e) {
      setErr((e as Error).message);
    }
    setSending(false);
  };

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SubHeader title={channelTitle(ch, ops, byId, me)} onBack={onBack}
        sub={ch.archived ? "Arhivat · incident închis" : isBroadcast ? "De la coordonatori, pentru toată echipa"
          : `${members.length} ${members.length === 1 ? "membru" : "membri"}${members.length ? `: ${members.join(", ")}` : ""}`} />
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {messages.length === 0 && <Empty icon="chat">{channel ? "Niciun mesaj încă. Scrie primul." : "Se încarcă…"}</Empty>}
        {messages.map((m, i) => {
          if (m.kind === "system") {
            return (
              <p key={m.id} className="mx-auto mt-2.5 w-fit max-w-[88%] rounded-[14px] bg-sunk px-3 py-1.5 text-center text-xs text-fg3">
                {noEmoji(m.text)} <span className="tabular-nums opacity-70">{clockTime(m.created_at)}</span>
              </p>
            );
          }
          const mine = m.author_id === me;
          const author = byId.get(m.author_id);
          const name = authorName(m.author_id, byId);
          if (isBroadcast) {
            const reads = Object.keys(m.read_by).filter((r) => r !== m.author_id).length;
            const acked = mine || !!m.read_by[me];
            return (
              <div key={m.id} className={`mt-3 space-y-2.5 card p-3.5 ${acked ? "" : "k-brand card-signal"}`}>
                <div className="flex items-center gap-2 text-[13px]">
                  <Avatar name={name} dept={author?.department} size={24} />
                  <b className="min-w-0 flex-1 truncate font-semibold">{name}</b>
                  <span className="text-xs tabular-nums text-fg3">{clockTime(m.created_at)}</span>
                </div>
                <p className="whitespace-pre-wrap break-words text-sm">{m.text}</p>
                <div className="flex items-center justify-between gap-2 text-xs text-fg3">
                  {!acked ? (
                    <Button icon="check" onClick={async () => { await staffApi.ack(m.id, me).catch((e: Error) => setErr(e.message)); void reload(); }}>Am citit</Button>
                  ) : mine ? <span>Trimis de tine</span> : <span className="flex items-center gap-1.5 text-ok-text"><Icon name="checks" size={16} />Ai confirmat</span>}
                  <span>Citit de {reads} din {Math.max(0, onShift - 1)}</span>
                </div>
              </div>
            );
          }
          const prev = messages[i - 1];
          const grouped = !!prev && prev.kind !== "system" && prev.author_id === m.author_id;
          return (
            <div key={m.id} className={`flex items-end gap-2 ${grouped ? "mt-1" : "mt-3"} ${mine ? "justify-end" : ""}`}>
              {!mine && <span className="w-7 shrink-0">{!grouped && <Avatar name={name} dept={author?.department} size={28} />}</span>}
              <div className={`max-w-[78%] rounded-[20px] px-3.5 pb-1.5 pt-2 ${mine ? "rounded-br-md bg-ink text-on-ink" : "rounded-bl-md bg-surface shadow-(--shadow-card)"}`}>
                {!mine && !grouped && <p className="mb-0.5 text-xs font-semibold text-fg2">{name}{author?.role === "coordinator" ? " · coord." : ""}</p>}
                <p className="whitespace-pre-wrap break-words text-sm leading-snug">{m.text}</p>
                <p className={`mt-0.5 text-right text-[11px] tabular-nums ${mine ? "text-on-ink/70" : "text-fg3"}`}>{clockTime(m.created_at)}</p>
              </div>
            </div>
          );
        })}
        <div ref={bottom} />
      </div>
      <div className="space-y-2 border-t border-line p-3">
        {err && <Notice tone="critical">{err}</Notice>}
        {canWrite ? (
          <form onSubmit={(e) => { e.preventDefault(); void send(); }} className="flex items-center gap-2 rounded-full bg-surface p-1 pl-4 shadow-(--shadow-card) focus-within:ring-2 focus-within:ring-me">
            <input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder={isBroadcast ? "Anunț pentru toată echipa…" : "Mesaj…"} aria-label="Mesaj"
              className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-fg3" />
            <SendButton disabled={sending || !text.trim()} />
          </form>
        ) : (
          <Notice icon={isBroadcast ? "megaphone" : "lock"}>
            {ch.archived ? "Incident închis. Canalul a fost arhivat." : isBroadcast ? "Doar coordonatorii scriu aici. Confirmă fiecare anunț cu „Am citit”."
              : channel ? "Nu ești membru al acestui canal. Poți doar citi." : "Se încarcă…"}
          </Notice>
        )}
      </div>
    </div>
  );
}

// ---------------------------------------------------------------- map layer
/** Staff dots (colour = department) and dashed lines from each worker to their active task. */
export function StaffLayer({ ops }: { ops: StaffOps }) {
  const pos = new Map(ops.people.map((p) => [p.id, p.last_gps]));
  return (
    <>
      {ops.tasks.filter((t) => t.status === "asignat" && t.x != null && t.y != null).map((t) => (
        <Fragment key={t.id}>
          {t.assignees.filter((a) => a.role === "worker").map((a) => {
            const g = pos.get(a.staff_id);
            return g ? <Polyline key={a.staff_id} positions={[toLatLng(g.x, g.y), toLatLng(t.x!, t.y!)]} interactive={false}
              pathOptions={{ color: a.department ? DEPT_COLOR[a.department] : "#fff", weight: 2.5, dashArray: "2 7", lineCap: "round", opacity: 0.95 }} /> : null;
          })}
        </Fragment>
      ))}
      {ops.people.filter((p) => p.on_shift).map((p) => (
        <CircleMarker key={p.id} center={toLatLng(p.last_gps.x, p.last_gps.y)} radius={p.role === "coordinator" ? 7 : 5}
          pathOptions={{
            color: p.status === "ocupat" ? "#0b0b12" : "#ffffff", weight: p.status === "ocupat" ? 3 : 2,
            fillColor: DEPT_COLOR[p.department], fillOpacity: p.status === "pauza" || p.status === "offline" ? 0.3 : 0.95,
          }}>
          <Tooltip direction="top" offset={L.point(0, -6)}>
            <b>{p.name}</b> · {deptName(ops, p)}{p.role === "coordinator" ? " (coordonator)" : ""}<br />
            {STATUS[p.status].label} · {p.zone_name}{p.active_task_ids.length ? ` · ${p.active_task_ids.join(", ")}` : ""}
          </Tooltip>
        </CircleMarker>
      ))}
    </>
  );
}

// ---------------------------------------------------------------- staff chatbot (AI)
export const ASSISTANT_ID = "__assistant__";

const SUGGEST_COORD = ["Ce sarcini active avem?", "Cine e liber la Medical lângă Arena?", "Raportează: toaletă înfundată la Food Corner", "Ce e în coadă?", "Raportul de noapte, pe scurt"];
const SUGGEST_EMP = ["Ce sarcini am?", "Am mesaje necitite?", "Am rezolvat sarcina", "Intru în pauză", "Raportează: cineva a leșinat lângă mine"];

function AssistantView({ me, meP, onBack, onOpenChannel }: { me: string; meP?: StaffPerson; onBack: () => void; onOpenChannel: (id: string) => void }) {
  const { entries, busy, send, reset } = useStaffAssistant(me);
  const [text, setText] = useState("");
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => { bottom.current?.scrollIntoView({ block: "end" }); }, [entries.length, busy]);
  const suggestions = meP?.role === "coordinator" ? SUGGEST_COORD : SUGGEST_EMP;
  const submit = (t: string) => { setText(""); void send(t); };
  const mark = <span className="mt-0.5 grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full orb"><Icon name="spark" size={14} /></span>;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SubHeader title="Asistent AI" sub={`Acționează în numele tău: ${meP?.name ?? me}`} onBack={onBack}
        action={entries.length > 0 && <IconButton name="refresh" label="Conversație nouă" onClick={reset} />} />
      <div className="flex flex-1 flex-col overflow-y-auto px-4 py-3">
        {entries.length === 0 && (
          <div className="mt-auto space-y-3.5">
            <div className="space-y-3 card p-4">
              <span className="grid h-10 w-10 place-items-center rounded-full orb"><Icon name="spark" size={22} /></span>
              <p className="text-sm leading-relaxed text-fg2">Întreabă de sarcini, colegi liberi sau mesaje. Spune-i „Am rezolvat” sau „Raportează: …” și o face pentru tine.</p>
            </div>
            <div className="flex flex-wrap gap-2">
              {suggestions.map((q) => <button key={q} onClick={() => submit(q)} className="rounded-full bg-surface shadow-(--shadow-card) px-3.5 py-2 text-left text-[13px] font-semibold hover:bg-sunk">{q}</button>)}
            </div>
          </div>
        )}
        {entries.map((e, i) => e.role === "user" ? (
          <p key={i} className="mt-3.5 max-w-[82%] self-end whitespace-pre-wrap break-words rounded-[20px] rounded-br-md bg-ink px-3.5 py-2.5 text-sm text-on-ink">{e.text}</p>
        ) : e.error ? <div key={i} className="mt-3.5"><Notice tone="critical">{e.text}</Notice></div> : (
          <div key={i} className="mt-4 flex gap-2.5">
            {mark}
            <div className="min-w-0 flex-1 space-y-2.5">
              <div className="text-sm leading-relaxed"><RichText text={e.text} /></div>
              {e.actions?.map((a, j) => (
                <div key={j} className={`flex items-center gap-2 rounded-[14px] px-3 py-2 text-xs ${a.ok ? "bg-ok-soft text-fg2" : "bg-critical-soft text-critical-text"}`}>
                  <Icon name={a.ok ? "check" : "close"} size={16} stroke={2.6} className={a.ok ? "text-ok-text" : ""} />
                  <span className="min-w-0 flex-1">{a.summary}</span>
                  {a.channel_id && <button onClick={() => onOpenChannel(a.channel_id!)} className="font-semibold text-fg underline">Deschide</button>}
                </div>
              ))}
            </div>
          </div>
        ))}
        {busy && (
          <div role="status" aria-label="Asistentul scrie" className="mt-4 flex items-center gap-2.5">
            {mark}<span className="typing flex gap-1.5">{[0, 1, 2].map((i) => <i key={i} className="h-[7px] w-[7px] rounded-full bg-fg3" />)}</span>
          </div>
        )}
        <div ref={bottom} />
      </div>
      <form onSubmit={(e) => { e.preventDefault(); submit(text); }} className="p-3">
        <div className="flex items-center gap-2 rounded-full bg-surface p-1 pl-4 shadow-(--shadow-card) focus-within:ring-2 focus-within:ring-me">
          <Icon name="spark" size={16} className="text-fg3" />
          <input value={text} onChange={(e) => setText(e.target.value)} maxLength={2000} placeholder="Întreabă sau cere ceva…" aria-label="Întreabă asistentul"
            className="h-10 min-w-0 flex-1 bg-transparent text-sm outline-none placeholder:text-fg3" />
          <SendButton disabled={busy || !text.trim()} />
        </div>
      </form>
    </div>
  );
}

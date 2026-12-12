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
import { Avatar, Button, Card, Empty, IconButton, KindBadge, Notice, Pills, Ring, Search, Section, Segmented, SendButton, Tag } from "./ui.tsx";
import {
  DEPT_COLOR, TASK_META, clockTime, cleanSystem, staffApi, useChannelMessages, useStaffAssistant,
  type StaffChannel, type StaffMessage, type StaffOps, type StaffPerson, type StaffTask,
} from "../lib/staffChat.ts";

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
  if (c.kind === "broadcast") return "Anunțuri";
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
type Filter = "all" | "unread" | "broadcast" | "incident" | "zone" | "team" | "direct";
const FILTERS: { value: Filter; label: string }[] = [
  { value: "all", label: "Toate" }, { value: "unread", label: "Necitite" }, { value: "broadcast", label: "Anunțuri" }, { value: "incident", label: "Incidente" },
  { value: "zone", label: "Zone" }, { value: "team", label: "Echipe" }, { value: "direct", label: "Directe" },
];
const partnerId = (c: StaffChannel, me: string) => (c.kind === "dm" && c.member_ids.length === 2 ? c.member_ids.find((id) => id !== me) : undefined);
const category = (c: StaffChannel, me: string): Filter => (c.kind === "broadcast" || c.kind === "incident" || c.kind === "zone" ? c.kind : partnerId(c, me) ? "direct" : "team");

export function ChatPanel({ ops, me, channels, open, setOpen, reloadChannels }: {
  ops: StaffOps | null;
  me: string;
  channels: StaffChannel[];
  open: string | null;
  setOpen: (id: string | null) => void;
  reloadChannels: () => void;
}) {
  const byId = useMemo(() => new Map((ops?.people ?? []).map((p) => [p.id, p])), [ops]);
  // Kept here so that the search and the filter survive a visit to a conversation.
  const [query, setQuery] = useState("");
  const [filter, setFilter] = useState<Filter>("all");
  if (open === NEW_DM) return <NewDm ops={ops} me={me} onBack={() => setOpen(null)} onOpen={setOpen} />;
  if (open === ASSISTANT_ID) return <AssistantView ops={ops} me={me} meP={byId.get(me)} unread={channels.reduce((n, c) => n + (c.archived ? 0 : c.unread ?? 0), 0)} onBack={() => setOpen(null)} onOpenChannel={setOpen} />;
  if (open) return <ChannelView key={open} id={open} known={channels.find((c) => c.id === open) ?? null} me={me} ops={ops} byId={byId} onBack={() => { setOpen(null); reloadChannels(); }} />;
  return <ChannelList channels={channels} me={me} ops={ops} byId={byId} onOpen={setOpen} reload={reloadChannels} query={query} setQuery={setQuery} filter={filter} setFilter={setFilter} />;
}

/** A live incident is the one solid glyph in the list; a closed one goes grey. */
function ChannelAvatar({ c, ops, me, byId, size = 42 }: { c: StaffChannel; ops: StaffOps | null; me: string; byId: Map<string, StaffPerson>; size?: number }) {
  const pid = partnerId(c, me);
  if (pid) return <Avatar name={byId.get(pid)?.name ?? pid} dept={byId.get(pid)?.department} size={size} />;
  if (c.kind === "broadcast") return <KindBadge kind="brand" icon="megaphone" size={size} />;
  if (c.kind === "zone") return <KindBadge kind="neutral" icon="pin" size={size} />;
  if (c.kind === "incident") {
    const meta = TASK_META[ops?.tasks.find((t) => t.id === c.task_id)?.type ?? "altele"] ?? TASK_META.altele;
    return <KindBadge kind={c.archived ? "neutral" : meta.kind} icon={meta.icon} size={size} solid={!c.archived} />;
  }
  const dept = TASK_META[c.id.replace(/^ch-dept-/, "")];
  return <KindBadge kind={dept?.kind ?? "coordonare"} icon={dept?.icon ?? "users"} size={size} />;
}

function Row({ icon, title, sub, time, unread = 0, dim, onClick }: { icon: ReactNode; title: string; sub: string; time?: string; unread?: number; dim?: boolean; onClick: () => void }) {
  return (
    <button onClick={onClick} className="flex w-full items-center gap-3 border-t border-line px-3.5 py-2.5 text-left first:border-t-0 hover:bg-soft active:!transform-none">
      {icon}
      <span className="min-w-0 flex-1">
        <span className="flex items-baseline gap-2">
          <span className={`t-heading min-w-0 flex-1 truncate ${dim ? "text-fg3" : ""}`}>{title}</span>
          {time && <span className={`t-foot tabular-nums ${unread ? "text-fg" : "text-fg3"}`}>{time}</span>}
        </span>
        <span className="flex items-center gap-2">
          <span className={`min-w-0 flex-1 truncate text-[13.5px] ${unread ? "font-medium text-fg" : "text-fg3"}`}>{sub}</span>
          {unread > 0 && <span aria-label={`${unread} necitite`} className="grid h-5 min-w-5 place-items-center rounded-full bg-ink px-1.5 text-[11.5px] font-semibold tabular-nums text-on-ink">{unread > 99 ? "99+" : unread}</span>}
        </span>
      </span>
    </button>
  );
}

function ChannelList({ channels, me, ops, byId, onOpen, reload, query, setQuery, filter: picked, setFilter }: {
  channels: StaffChannel[]; me: string; ops: StaffOps | null; byId: Map<string, StaffPerson>; onOpen: (id: string) => void; reload: () => void;
  query: string; setQuery: (q: string) => void; filter: Filter; setFilter: (f: Filter) => void;
}) {
  const [showClosed, setShowClosed] = useState(false);
  const all = channels.map((c) => ({ c, cat: category(c, me), title: channelTitle(c, ops, byId, me), unread: c.archived ? 0 : c.unread ?? 0 }));
  const unreadTotal = all.reduce((n, x) => n + x.unread, 0);
  const options = FILTERS.filter((f) => f.value === "all" || f.value === "unread" || all.some((x) => x.cat === f.value)).map((f) => (f.value === "unread" ? { ...f, n: unreadTotal } : f));
  const filter = options.some((o) => o.value === picked) ? picked : "all";
  const q = fold(query.trim());
  const shown = all.filter((x) => (filter === "all" || (filter === "unread" ? x.unread > 0 : x.cat === filter))
    && (!q || fold(`${x.title} ${x.c.task_id ? ops?.tasks.find((t) => t.id === x.c.task_id)?.description ?? "" : ""}`).includes(q)));
  const closed = shown.filter((x) => x.c.archived);
  const active = shown.filter((x) => !x.c.archived);
  const groups = [
    { title: "Anunțuri", items: active.filter((x) => x.cat === "broadcast") },
    { title: "Incidente", items: active.filter((x) => x.cat === "incident") },
    { title: "Echipe și zone", items: active.filter((x) => x.cat === "team" || x.cat === "zone") },
    { title: "Directe", items: active.filter((x) => x.cat === "direct") },
  ].filter((g) => g.items.length);
  const row = (x: (typeof all)[number]) => {
    const m = x.c.last_message;
    return (
      <Row key={x.c.id} onClick={() => onOpen(x.c.id)} title={x.title} dim={x.c.archived} unread={x.unread} icon={<ChannelAvatar c={x.c} ops={ops} me={me} byId={byId} />}
        time={m ? clockTime(m.created_at) : undefined}
        sub={x.cat === "broadcast" && x.unread ? `${x.unread} de confirmat` : !m ? "Niciun mesaj încă" : m.kind === "system" ? cleanSystem(m.text)
          : partnerId(x.c, me) === m.author_id ? m.text : `${m.author_id === me ? "Tu" : firstName(authorName(m.author_id, byId))}: ${m.text}`} />
    );
  };
  // The newest announcement, if it still waits for my "Am citit", gets its own card on top.
  const bc = all.find((x) => x.cat === "broadcast");
  const waiting = bc?.c.last_message && bc.unread > 0 && bc.c.last_message.author_id !== me && !bc.c.last_message.read_by[me] ? bc.c.last_message : null;
  const pinned = waiting && !q && (filter === "all" || filter === "unread" || filter === "broadcast");
  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <div className="shrink-0 space-y-2 px-4 pb-2">
        <div className="flex gap-2">
          <Search value={query} onChange={setQuery} placeholder="Caută în conversații" />
          <IconButton name="compose" label="Mesaj nou" onClick={() => onOpen(NEW_DM)} />
        </div>
        <Pills label="Filtrează conversațiile" options={options} value={filter} onChange={setFilter} />
      </div>
      <div className="min-h-0 flex-1 space-y-3 overflow-y-auto px-4 pb-4 pt-1">
        {pinned && <PinnedAnnouncement m={waiting} more={bc!.unread - 1} author={authorName(waiting.author_id, byId)} me={me} onOpen={() => onOpen(bc!.c.id)} onAcked={reload} />}
        {filter === "all" && !q && (
          <div className="card overflow-hidden">
            <Row icon={<span className="orb grid h-[42px] w-[42px] shrink-0 place-items-center rounded-full"><Icon name="spark" /></span>}
              title="Asistent" sub="Întreabă de sarcini, colegi sau mesaje" onClick={() => onOpen(ASSISTANT_ID)} />
          </div>
        )}
        {groups.filter((g) => !(pinned && g.title === "Anunțuri")).map((g) => (
          <section key={g.title} className="space-y-2"><Section title={g.title} /><div className="card overflow-hidden">{g.items.map(row)}</div></section>
        ))}
        {closed.length > 0 && (
          <section className="space-y-2">
            <button onClick={() => setShowClosed(!showClosed)} aria-expanded={showClosed || !!q} disabled={!!q} className="flex w-full items-center gap-2 px-1 pt-2 text-left active:!transform-none">
              <span className="t-section">Închise</span><span className="t-foot tabular-nums text-fg3">{closed.length}</span><Icon name="down" size={16} className={`ml-auto text-fg3 ${showClosed || q ? "rotate-180" : ""}`} />
            </button>
            {(showClosed || q) && <div className="card overflow-hidden">{closed.map(row)}</div>}
          </section>
        )}
        {shown.length === 0 && !pinned && (
          q ? <Empty icon="search">Niciun rezultat. Încearcă alt nume sau alt canal.</Empty>
            : filter === "unread" ? <Empty icon="checks">Niciun mesaj necitit. Ești la zi cu toate conversațiile.</Empty>
              : <Empty icon="chat">Niciun canal pentru această persoană.</Empty>
        )}
      </div>
    </div>
  );
}

function PinnedAnnouncement({ m, more, author, me, onOpen, onAcked }: { m: StaffMessage; more: number; author: string; me: string; onOpen: () => void; onAcked: () => void }) {
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState<string | null>(null);
  return (
    <Card signal="brand">
      <button onClick={onOpen} className="flex w-full gap-3 text-left active:!transform-none">
        <KindBadge kind="brand" icon="megaphone" />
        <span className="min-w-0 flex-1">
          <span className="t-foot block text-k-ink">Anunț nou · {firstName(author)}, {clockTime(m.created_at)}</span>
          <span className="t-heading mt-0.5 line-clamp-3">{m.text}</span>
        </span>
      </button>
      <div className="mt-3 flex items-center justify-between gap-3 pl-[52px]">
        <span className="t-foot text-fg3">{more > 0 ? `Încă ${more} de confirmat` : "Confirmă că l-ai citit"}</span>
        <Button icon="check" disabled={busy} onClick={async () => { setBusy(true); setErr(null); try { await staffApi.ack(m.id, me); onAcked(); } catch (e) { setErr((e as Error).message); } setBusy(false); }}>Am citit</Button>
      </div>
      {err && <p role="alert" className="mt-2 text-xs text-critical-text">{err}</p>}
    </Card>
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
        <Search autoFocus value={q} onChange={setQ} placeholder="Nume, departament sau zonă" label="Caută un coleg" />
      </div>
      {err && <p className="px-5 text-xs text-critical-text">{err}</p>}
      <div className="flex-1 overflow-y-auto px-3 pb-4">
        {people.map((p) => (
          <button key={p.id} onClick={() => staffApi.dm(me, p.id).then((c) => onOpen(c.id), (e: Error) => setErr(e.message))}
            className="flex w-full items-center gap-3 rounded-2xl px-2 py-2 text-left hover:bg-sunk">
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

function SubHeader({ title, sub, onBack, icon, action }: { title: string; sub: string; onBack: () => void; icon?: ReactNode; action?: ReactNode }) {
  return (
    <div className="flex items-center gap-2 border-b border-line px-3 pb-3">
      <IconButton name="left" label="Înapoi" onClick={onBack} className="!bg-transparent !shadow-none hover:!bg-sunk" />
      {icon}
      <div className="min-w-0 flex-1">
        <p className="t-heading truncate">{title}</p>
        <p className="truncate text-xs text-fg3" title={sub}>{sub}</p>
      </div>
      {action}
    </div>
  );
}

const GROUP_MS = 3 * 60_000; // bubbles from one author within 3 minutes read as one group
const RUN_SHOWN = 2;

function SystemRun({ run }: { run: StaffMessage[] }) {
  const [open, setOpen] = useState(false);
  const shown = open || run.length <= RUN_SHOWN + 1 ? run : run.slice(0, RUN_SHOWN);
  return (
    <div className="mt-3 space-y-1.5 rounded-2xl bg-sunk px-3.5 py-2.5 text-[12.5px] leading-snug text-fg3">
      {shown.map((m) => <p key={m.id} className="flex gap-3"><span className="tabular-nums">{clockTime(m.created_at)}</span><span className="min-w-0 flex-1 text-fg2">{cleanSystem(m.text)}</span></p>)}
      {shown.length < run.length && <button onClick={() => setOpen(true)} className="font-semibold text-fg">Încă {run.length - shown.length} {run.length - shown.length === 1 ? "eveniment" : "evenimente"}</button>}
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
      <SubHeader title={channelTitle(ch, ops, byId, me)} onBack={onBack} icon={(channel ?? known) && <ChannelAvatar c={ch} ops={ops} me={me} byId={byId} size={38} />}
        sub={ch.archived ? "Incident închis" : isBroadcast ? "De la coordonatori, pentru toată echipa"
          : `${members.length} ${members.length === 1 ? "membru" : "membri"}${members.length ? `: ${members.join(", ")}` : ""}`} />
      <div className="flex-1 overflow-y-auto px-4 py-3">
        {messages.length === 0 && <Empty icon="chat">{channel ? "Niciun mesaj încă. Scrie primul." : "Se încarcă…"}</Empty>}
        {messages.map((m, i) => {
          const prev = messages[i - 1];
          if (m.kind === "system") {
            // Consecutive dispatcher lines read as one run of events.
            if (prev?.kind === "system") return null;
            const end = messages.findIndex((x, j) => j > i && x.kind !== "system");
            return <SystemRun key={m.id} run={messages.slice(i, end < 0 ? undefined : end)} />;
          }
          const mine = m.author_id === me;
          const author = byId.get(m.author_id);
          const name = authorName(m.author_id, byId);
          if (isBroadcast) {
            const reads = Object.keys(m.read_by).filter((r) => r !== m.author_id).length;
            const acked = mine || !!m.read_by[me];
            const total = Math.max(0, onShift - 1);
            return (
              <Card key={m.id} signal={acked ? undefined : "brand"} className="mt-3">
                <div className="flex items-center gap-2.5">
                  <Avatar name={name} dept={author?.department} size={34} />
                  <div className="min-w-0 flex-1"><p className="t-heading truncate">{name}</p><p className="t-foot tabular-nums text-fg3">{clockTime(m.created_at)}</p></div>
                  <Ring kind={reads >= total ? "ok" : "brand"} size={38} stroke={4} value={total ? reads / total : 0}><span className="text-[11.5px] font-semibold tabular-nums">{reads}</span></Ring>
                </div>
                <p className="mt-2.5 whitespace-pre-wrap break-words text-[14.5px] leading-snug">{m.text}</p>
                <div className="mt-3 flex items-center justify-between gap-2">
                  <span className="t-foot text-fg3">Citit de {reads} din {total}</span>
                  {!acked ? (
                    <Button icon="check" onClick={async () => { await staffApi.ack(m.id, me).catch((e: Error) => setErr(e.message)); void reload(); }}>Am citit</Button>
                  ) : mine ? <span className="t-foot text-fg3">Trimis de tine</span> : <span className="t-foot flex items-center gap-1.5 text-ok-text"><Icon name="checks" size={16} />Ai confirmat</span>}
                </div>
              </Card>
            );
          }
          const grouped = !!prev && prev.kind !== "system" && prev.author_id === m.author_id && Date.parse(m.created_at) - Date.parse(prev.created_at) < GROUP_MS;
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

const SUGGEST_COORD: [IconName, string][] = [["task", "Ce sarcini active avem?"], ["users", "Cine e liber la Medical lângă Arena?"], ["megaphone", "Raportează: toaletă înfundată la Food Corner"], ["moon", "Raportul de noapte, pe scurt"], ["clock", "Ce e în coadă?"]];
const SUGGEST_EMP: [IconName, string][] = [["task", "Ce sarcini am?"], ["chat", "Am mesaje necitite?"], ["check", "Am rezolvat sarcina"], ["megaphone", "Raportează: cineva a leșinat lângă mine"], ["coffee", "Intru în pauză"]];
/** One grey line of live context under a suggestion, only where the dashboard knows the answer. */
function suggestionHint(q: string, ops: StaffOps | null, me: string, unread: number): string | null {
  if (!ops) return null;
  const active = ops.tasks.filter((t) => t.status !== "rezolvat");
  const n = (k: number, one: string, many: string) => `${k} ${k === 1 ? one : many}`;
  if (q.startsWith("Ce sarcini active")) return n(active.length, "activă acum", "active acum");
  if (q.startsWith("Ce sarcini am")) return n(active.filter((t) => t.assignees.some((a) => a.staff_id === me)).length, "sarcină", "sarcini");
  if (q.startsWith("Cine e liber")) return n(ops.people.filter((p) => p.department === "medical" && p.available).length, "liber la Medical", "liberi la Medical");
  if (q.startsWith("Ce e în coadă")) return n(ops.queue.length, "sarcină", "sarcini");
  if (q.startsWith("Am mesaje")) return n(unread, "necitit", "necitite");
  return null;
}

/** The AI assistant: acts in the name of the selected person (POST /api/staff/assistant). */
function AssistantView({ ops, me, meP, unread, onBack, onOpenChannel }: { ops: StaffOps | null; me: string; meP?: StaffPerson; unread: number; onBack: () => void; onOpenChannel: (id: string) => void }) {
  const { entries, busy, send, reset } = useStaffAssistant(me);
  const [text, setText] = useState("");
  const bottom = useRef<HTMLDivElement>(null);
  useEffect(() => { if (entries.length) bottom.current?.scrollIntoView({ block: "end" }); }, [entries.length, busy]);
  const suggestions = meP?.role === "coordinator" ? SUGGEST_COORD : SUGGEST_EMP;
  const submit = (t: string) => { setText(""); void send(t); };
  const mark = <span className="mt-0.5 grid h-[26px] w-[26px] shrink-0 place-items-center rounded-full orb"><Icon name="spark" size={14} /></span>;

  return (
    <div className="flex min-h-0 flex-1 flex-col">
      <SubHeader title="Asistent" sub={`Acționează în numele tău: ${meP?.name ?? me}`} onBack={onBack}
        action={entries.length > 0 && <IconButton name="refresh" label="Conversație nouă" onClick={reset} />} />
      <div className="flex flex-1 flex-col overflow-y-auto px-4 py-3">
        {entries.length === 0 && (
          <div className="my-auto flex flex-col items-center py-4 text-center">
            <span className="orb grid h-[68px] w-[68px] place-items-center rounded-full"><Icon name="spark" size={30} /></span>
            <h3 className="t-title mt-4">Cu ce te pot ajuta{meP ? `, ${firstName(meP.name)}` : ""}?</h3>
            <p className="mt-1 max-w-72 text-[14px] leading-snug text-fg3">Întreabă de sarcini, colegi sau mesaje. Raportez și scriu în locul tău.</p>
            <div className="mt-5 grid w-full grid-cols-2 gap-2.5">
              {suggestions.map(([icon, q]) => {
                const hint = suggestionHint(q, ops, me, unread);
                return (
                  <button key={q} onClick={() => submit(q)} className="card flex flex-col items-start gap-2.5 p-3.5 text-left last:odd:col-span-2 hover:bg-soft">
                    <KindBadge kind="neutral" icon={icon} size={32} />
                    <span><span className="block text-[14px] font-semibold leading-snug">{q}</span>{hint && <span className="t-foot text-fg3">{hint}</span>}</span>
                  </button>
                );
              })}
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

"use client";
// Tab 3, Chat: every conversation I am in. The announcement waiting for my "Am citit" is pinned on top, then the
// incidents, the teams and zones, the direct messages, and the closed incidents folded away at the bottom. A thread
// has grouped bubbles (mine in ink), day dividers, announcement cards with "Am citit" and read receipts, and the
// composer. Also the "Mesaj nou" sheet (NewDmSheet).
import type { ComponentType, ReactNode, RefObject, UIEvent } from "react";
import { useState, useEffect, useRef, useMemo, useLayoutEffect } from "react";
import { KIND, kindOf, kindMeta, DEPT, deptMeta, STATUS, STATUS_COLOR, CHANNEL_KIND, STEPS, BROADCAST_ID, COORD_GROUP_ID, firstName, clockTime, dayShort, dayLong, sameDay, fmtDist, deN, reasonText } from "../labels.ts";
import { serverNow, serverNowIso } from "../clock.ts";
import { getState, useStore, sel, actions } from "../store.ts";
import { cx, Icon, Button, IconButton, KindBadge, Avatar, Ring, Section, List, Row, Pills, Search, Notice, Empty, Sheet, Screen, Kicker } from "../ui.tsx";
import { DEFAULT_PX_TO_M } from "../../../../../packages/shared/geo.ts";
import type { Person, Message, Channel, State, Task } from "../types.ts";

export interface ListUi { query: string; filter: string; closed: boolean; closedAll: boolean }
type Category = 'broadcast' | 'incident' | 'zone' | 'team' | 'direct';
interface Entry { c: Channel; cat: Category; title: string }
interface Alert { kind: string; icon: string; title: string; detail: string }

const GROUP_MS = 3 * 60 * 1000; // bubbles from one author within 3 minutes read as one group
const CLOSED_MAX = 5; // closed incidents listed before "Arată toate" (as in the app)
const MAX_LEN = 2000;
const drafts = new Map(); // `${me}|${channel}` -> unsent text, kept while you look at another conversation

// ------------------------------------------------------------------ text helpers
// Server channel names start with an emoji or a symbol ("📍 NIBIRU Arena", "↔"); our icons replace it.
const stripEmoji = (t: string = '') => String(t ?? '').replace(/^[\p{Extended_Pictographic}\p{So}\p{Sk}‍︎️⃣\s]+/u, '').trim();
const searchKey = (t: string = '') => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
const cap = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);
const oneLine = (t: string = '') => String(t ?? '').replace(/\s+/g, ' ').trim();
const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
const findLast = (xs: Message[], f: (m: Message) => boolean) => { for (let i = xs.length - 1; i >= 0; i--) if (f(xs[i])) return xs[i]; return null; };
const ts = (iso: string) => Date.parse(iso) || 0;

const fmtWeekday = new Intl.DateTimeFormat('ro-RO', { weekday: 'short', timeZone: 'Europe/Bucharest' });
const dayBefore = () => new Date(serverNow() - 864e5).toISOString();
// Row time: the clock today, "Ieri", the weekday this week, else the date.
function rowTime(iso: string) {
  if (!iso) return '';
  if (sameDay(iso, serverNowIso())) return clockTime(iso);
  if (sameDay(iso, dayBefore())) return 'Ieri';
  if (serverNow() - ts(iso) < 6 * 864e5) return cap(fmtWeekday.format(new Date(iso)).replace(/\./g, ''));
  return dayShort(iso).replace(/^[^,]+,\s*/, '');
}
function dayLabel(iso: string) {
  if (sameDay(iso, serverNowIso())) return 'Azi';
  if (sameDay(iso, dayBefore())) return 'Ieri';
  return cap(dayLong(iso));
}

// System lines come with an emoji, raw ids and the odd capitals ("🧒 COPIL PIERDUT în Food Corner (copil_pierdut)").
const SYS_ICON: [RegExp, string][] = [[/^✅/u, 'check'], [/^🎧/u, 'headset'], [/^ℹ/u, 'info'], [/^⚠/u, 'alert'], [/^🚨/u, 'alert'], [/^🏁/u, 'flag'], [/^🧒/u, 'child'], [/^(📣|📢)/u, 'megaphone'], [/^📍/u, 'pin'], [/^(🔁|🔄)/u, 'refresh'], [/^(⏳|⏰|🕒)/u, 'clock']];
const RAW_KIND = /\b(copil_pierdut|bar_logistica|curatenie|toaleta|aglomeratie)\b/g;
const CAPS_RUN = /(?<!\p{L})\p{Lu}{2,}(?:\s+\p{Lu}{2,})+(?!\p{L})/gu; // "COPIL PIERDUT"; single acronyms (SMURD, KFC) stay
const CAPS_LEAD = /^\p{Lu}{4,}(?=:)/u; // "ESCALADAT: …"
// "ch-zone-food-corner" in a system line reads as the channel's name.
const channelName = (id: string) => {
  const c = getState().channels?.[id];
  return c ? stripEmoji(c.name) || null : null;
};
// "131 m pe jos · 0 sarcini active · skill prim_ajutor" reads as on the task screen: "131 m pe jos · liber · prim ajutor".
const reason = (r: string) => {
  const d = r.match(/(\d+) m pe jos/);
  return [d && `${d[1]} m pe jos`, reasonText(r)].filter(Boolean).join(' · ') || r;
};
function cleanSystem(text: string = '') {
  const raw = String(text ?? '');
  let t = stripEmoji(raw)
    // "Sarcină creată (medical, urgent, sev. 3) în Central Stage: …": the kind is the channel's title already.
    .replace(/^Sarcină creată\s*\([^,()]+,\s*(urgent|normal)(?:,\s*sev\.\s*\d+)?\)\s*în\s+([^:]+):\s*/u, (all, prio, zone) => `Sarcină ${prio === 'urgent' ? 'urgentă ' : ''}creată în ${zone.trim()}: `)
    .replace(/\(([a-z_]+)\)(?=\s+asignat)/g, (all, d) => (DEPT?.[d]?.name ? `(${DEPT[d].name.toLowerCase()})` : all))
    .replace(/(asignat automat:\s*)(.+)$/u, (all, head, r) => head + reason(r))
    .replace(/\s*\(tsk-\d+\)/g, '')
    .replace(/\btsk-\d+\s*\(([^,()]+),\s*([^()]+)\)/g, (all, k, z) => `${k} în ${z}`)
    .replace(/(?<!\.)\.\.(?!\.)/g, '.')
    .replace(/\bch-[a-z0-9_-]+/g, (id) => channelName(id) ?? id)
    .replace(RAW_KIND, (k) => kindMeta(k).label.toLowerCase())
    .replace(/_/g, ' ')
    .replace(CAPS_RUN, (run, at) => (at === 0 ? cap(run.toLowerCase()) : run.toLowerCase()))
    .replace(CAPS_LEAD, (w) => cap(w.toLowerCase()));
  const hit = SYS_ICON.find(([re]) => re.test(raw));
  const icon = hit ? hit[1] : /închis|arhivat|rezolvat/i.test(t) ? 'check' : /creat|nou/i.test(t) ? 'bell' : 'info';
  return { icon, text: t };
}

// An alert the dispatcher sends to every zone ("🧒 COPIL PIERDUT în Food Corner (tsk-006): …. Toată lumea cu ochii
// în jur!") is a call to act, not a log line: it reads as a card in its kind's colour.
function zoneAlert(m: Message | undefined) {
  if (m?.kind !== 'system') return null;
  const raw = String(m.text ?? '');
  if (!/^\s*(🧒|🚨)/u.test(raw) && !/^\P{L}*\p{Lu}{3,}(?:\s+\p{Lu}{3,})+\s+în\s/u.test(raw)) return null;
  const { icon, text } = cleanSystem(raw);
  const at = text.indexOf(': ');
  const title = at > 0 ? text.slice(0, at) : text;
  const detail = at > 0 ? text.slice(at + 2).trim() : '';
  const kind = Object.keys(KIND ?? {}).find((k) => searchKey(title).startsWith(searchKey(KIND[k].label)));
  return { kind: kindOf(kind ?? 'altele'), icon: kind ? kindMeta(kind).icon : icon === 'info' ? 'alert' : icon, title, detail };
}

// ------------------------------------------------------------------ channel helpers
export const isBroadcast = (c: Channel | null) => !!c && (c.id === BROADCAST_ID || c.kind === 'broadcast');
export const partnerId = (c: Channel | null, me: string) =>
  c?.kind === 'dm' && c.id !== COORD_GROUP_ID && c.member_ids?.length === 2 && c.member_ids.includes(me) ? c.member_ids.find((x) => x !== me) : null;
const memberOf = (c: Channel | null, me: string) => !!c && (!c.member_ids?.length || c.member_ids.includes(me));
// The coordinators' own group (or any channel of coordinators only).
const coordsOnly = (s: State, c: Channel | null) =>
  !!c && (c.id === COORD_GROUP_ID || ((c.member_ids?.length ?? 0) > 1 && c.member_ids.every((x) => sel.person(s, x)?.role === 'coordinator')));
// Filter pill a channel belongs to: broadcast | incident | zone | team | direct
function category(c: Channel, me: string): Category {
  if (isBroadcast(c)) return 'broadcast';
  if (c.kind === 'incident') return 'incident';
  if (c.kind === 'zone') return 'zone';
  if (c.kind === 'dm' && partnerId(c, me)) return 'direct';
  return 'team'; // departments and group conversations (Coordonatori)
}
const taskOf = (s: State, c: Channel | null) => (c?.task_id && s.ops.tasks.find((t) => t.id === c.task_id)) || (c && s.ops.tasks.find((t) => t.channel_id === c.id)) || null;
// Kind and zone of an incident channel: from its task, else from the name ("🚨 tsk-012 · medical · Central Stage").
export function incidentInfo(s: State, c: Channel) {
  const t = taskOf(s, c);
  if (t) return { type: t.type, zone: t.zone_name, task: t };
  const parts = stripEmoji(c?.name).split(' · ').map((x) => x.trim()).filter(Boolean);
  if (parts.length >= 3 && /^tsk-/i.test(parts[0])) return { type: parts[1], zone: parts.slice(2).join(' · '), task: null };
  const byLabel = Object.keys(KIND).find((k) => KIND[k].label === parts[0]);
  return { type: byLabel ?? 'altele', zone: parts.slice(byLabel ? 1 : 0).join(' · ') || null, task: null };
}
function deptOf(c: Channel) {
  const id = c?.department ?? String(c?.id ?? '').replace(/^ch-dept-/, '');
  if (DEPT[id]) return { id, ...DEPT[id] };
  const name = searchKey(stripEmoji(c?.name));
  const hit = Object.entries(DEPT).find(([, d]) => searchKey(d.name) === name);
  return hit ? { id: hit[0], ...hit[1] } : { id, ...deptMeta(id) };
}
export function authorName(s: State, id: string) {
  if (id === 'system') return 'Sistem';
  if (String(id).startsWith('fan:')) return 'Raport public';
  return sel.person(s, id)?.name ?? String(id);
}
export const statusOf = (p: Person | null) => (!p ? null : p.on_shift === false ? 'offline' : p.status ?? 'offline');
export const roleLong = (p: Person | null) => (!p ? '' : p.role === 'coordinator' ? (p.coordinator_level === 'head' ? 'Coordonator principal' : 'Coordonator de zonă') : deptMeta(p.department).name);
export const roleShort = (p: Person | null) => (!p ? '' : p.role === 'coordinator' ? 'Coordonator' : deptMeta(p.department).name);

export function titleOf(s: State, c: Channel | null) {
  if (!c) return 'Conversație';
  const pid = partnerId(c, s.meId);
  if (pid) return sel.person(s, pid)?.name ?? pid;
  if (isBroadcast(c)) return 'Anunțuri';
  if (c.kind === 'incident') {
    const i = incidentInfo(s, c);
    return i.zone ? `${kindMeta(i.type).label} · ${i.zone}` : kindMeta(i.type).label;
  }
  // Departments read as everywhere else in the app ("Bar și logistică", not the server's "Bar/Logistică").
  if (c.kind === 'department' && DEPT[deptOf(c).id]) return deptOf(c).name;
  const name = stripEmoji(c.name);
  if (name) return name;
  if (c.kind === 'department') return deptOf(c).name;
  const others = (c.member_ids || []).filter((x) => x !== s.meId).map((x) => firstName(authorName(s, x)));
  return others.length ? others.join(', ') : 'Conversație';
}

// "Marius: …", "Tu: …"; a DM partner's own words and system lines need no name.
function previewOf(s: State, c: Channel) {
  const m = c.last_message;
  if (!m) return 'Niciun mesaj încă';
  if (m.kind === 'system') return oneLine(cleanSystem(m.text).text);
  if (m.author_id === s.meId) return `Tu: ${oneLine(m.text)}`;
  if (partnerId(c, s.meId)) return oneLine(m.text);
  return `${firstName(authorName(s, m.author_id))}: ${oneLine(m.text)}`;
}

// Announcements that still wait for my "Am citit", oldest first.
export const waitingAcks = (s: State, id: string, me: string = s.meId) => (s.messages[id] || []).filter((m) => m.author_id !== me && m.kind !== 'system' && !m.read_by?.[me]);

// Read receipts for one announcement: who it was for (everyone on shift but the author) and how many of them confirmed.
export function receiptOf(s: State, c: Channel, m: Message) {
  const audience = new Set((s.ops.people.some((p) => p.on_shift) ? s.ops.people.filter((p) => p.on_shift).map((p) => p.id) : c.member_ids));
  audience.delete(m.author_id);
  const read = [...audience].filter((x) => m.read_by?.[x]).length;
  return { read, total: audience.size };
}

// Broadcast: "Am citit" stays explicit. Opening the announcements never marks them read (actions.markRead skips
// the broadcast channel, as the app's useChannelMessages does); each one waits for its own "Am citit".

// After a control disappears (an "Am citit" that is done), put the keyboard focus on the first of `selectors`
// found in `scope`, unless the person has already moved on.
const refocus = (scope: Element | null | undefined, selectors: (string | HTMLElement | null | undefined | ((scope: Element) => HTMLElement | undefined))[]) =>
  requestAnimationFrame(() => {
    const ae = document.activeElement as HTMLButtonElement | null;
    if (!scope?.isConnected || (ae && ae !== document.body && ae.isConnected && !ae.disabled)) return;
    for (const sel of selectors) {
      const el = typeof sel === 'string' ? scope.querySelector<HTMLElement>(sel) : typeof sel === 'function' ? sel(scope) : sel;
      if (el?.isConnected) return el.focus();
    }
  });

// Distance on foot from me, as the dispatcher estimates it when there is no route.
export function distanceTo(me: Person | null, p: Person) {
  if (!me?.last_gps || !p?.last_gps || p.on_shift === false) return null;
  return Math.round(Math.hypot(me.last_gps.x - p.last_gps.x, me.last_gps.y - p.last_gps.y) * DEFAULT_PX_TO_M * 1.25);
}

// ------------------------------------------------------------------ avatars
export function ChannelAvatar({ s, c, size = 48, dot = true }: { s: State; c: Channel; size?: number; dot?: boolean }) {
  const pid = partnerId(c, s.meId);
  if (pid) {
    const p = sel.person(s, pid);
    return <Avatar name={p?.name ?? pid} dept={p?.department} size={size} status={dot ? statusOf(p) : null} />;
  }
  if (isBroadcast(c)) return <KindBadge kind="brand" icon="megaphone" size={size} />;
  if (c.kind === 'incident') {
    // A live incident is the one solid glyph in the list; a closed one goes grey.
    const i = incidentInfo(s, c);
    return c.archived
      ? <KindBadge type={i.type} kind="neutral" size={size} />
      : <KindBadge type={i.type} size={size} solid />;
  }
  if (c.kind === 'zone') return <KindBadge kind="neutral" icon="pin" size={size} />;
  if (c.kind === 'department') {
    const d = deptOf(c);
    return <KindBadge kind={d.kind} icon={d.icon} size={size} />;
  }
  return <KindBadge kind="coordonare" icon={c.id === COORD_GROUP_ID ? 'headset' : 'users'} size={size} />;
}

// ------------------------------------------------------------------ the screen
export function ChatScreen() {
  const { meId, open } = useStore((x) => ({ meId: x.meId, open: x.openChannel }));
  // Search, filter and scroll survive a visit to a thread; switching identity starts clean (as in the app).
  return <div className="scr-chat"><Chat key={meId} open={open} /></div>;
}

function Chat({ open }: { open: string | null }) {
  const [ui, setUi] = useState<ListUi>({ query: '', filter: 'all', closed: false, closedAll: false });
  const scrollMemo = useRef(0);
  const returnTo = useRef<string | null>(null); // the thread just closed: its row takes the focus back
  if (open) returnTo.current = open;
  const set = (patch: Partial<ListUi>) => setUi((u) => ({ ...u, ...patch }));
  return open ? <Thread key={open} id={open} /> : <ChannelList ui={ui} set={set} scrollMemo={scrollMemo} returnTo={returnTo} />;
}

// ------------------------------------------------------------------ channel list
const FILTERS = [
  { value: 'all', label: 'Toate' },
  { value: 'unread', label: 'Necitite' },
  { value: 'broadcast', label: 'Anunțuri' },
  { value: 'incident', label: 'Incidente' },
  { value: 'zone', label: 'Zone' },
  { value: 'team', label: 'Echipe' },
  { value: 'direct', label: 'Directe' },
];

// What the list shows for the current search and filter. `selected` (web: the conversation open beside the list)
// stays in the "Necitite" filter after opening it has marked it read.
export function useListModel(s: State, ui: ListUi, selected?: string | null) {
  const me = s.meId;
  const all = useMemo(() => sel.myChannels(s).map((c): Entry => ({ c, cat: category(c, me), title: titleOf(s, c) })), [s.channels, s.messages, s.ops, me]);
  const kinds = new Set<string>(all.map((x) => x.cat));
  const unreadTotal = all.reduce((n, x) => n + (x.c.archived ? 0 : x.c.unread || 0), 0);
  const options = FILTERS.filter((f) => f.value === 'all' || f.value === 'unread' || kinds.has(f.value)).map((f) => (f.value === 'unread' && unreadTotal ? { ...f, n: unreadTotal } : f));
  const filter = options.some((o) => o.value === ui.filter) ? ui.filter : 'all';
  const needle = searchKey(ui.query);
  const single = !['all', 'unread'].includes(filter);

  const searchText = (x: Entry) => {
    const i = x.cat === 'incident' ? incidentInfo(s, x.c) : null;
    return `${x.title} ${CHANNEL_KIND[x.c.kind]?.label ?? ''} ${x.c.archived ? 'Incidente închise' : ''} ${i?.task?.description ?? ''}`;
  };
  const shown = all.filter((x) => {
    if (filter === 'unread' && (x.c.archived || !x.c.unread) && (!selected || x.c.id !== selected)) return false;
    if (single && x.cat !== filter) return false;
    return !needle || searchKey(searchText(x)).includes(needle);
  });

  const bc = shown.find((x) => x.cat === 'broadcast');
  const waiting = bc ? waitingAcks(s, bc.c.id) : [];
  const pin = bc && waiting.length && !needle ? bc : null;
  const bcRow = bc && !pin ? bc : null;
  const active = shown.filter((x) => x.cat !== 'broadcast' && !x.c.archived);
  const closed = shown.filter((x) => x.c.archived);
  const groups = single
    ? [{ title: null, items: active }]
    : [
        { title: 'Incidente', items: active.filter((x) => x.cat === 'incident') },
        { title: 'Echipe și zone', items: active.filter((x) => x.cat === 'team' || x.cat === 'zone') },
        { title: 'Directe', items: active.filter((x) => x.cat === 'direct') },
      ];
  const nothing = !pin && !bcRow && !active.length && !closed.length;

  // The ambient glow follows what waits for me: an announcement to confirm, else an unread incident.
  const hotIncident = all.find((x) => x.cat === 'incident' && !x.c.archived && x.c.unread);
  const glow = waiting.length ? 'brand' : hotIncident ? kindOf(incidentInfo(s, hotIncident.c).type) : 'neutral';
  // Tapping the active filter again goes back to "Toate".
  const pickFilter = (v: string) => (v === filter && v !== 'all' ? 'all' : v);
  return { all, options, filter, needle, waiting, pin, bcRow, groups, closed, nothing, glow, pickFilter };
}
export type ListModel = ReturnType<typeof useListModel>;

function ChannelList({ ui, set, scrollMemo, returnTo }: { ui: ListUi; set: (patch: Partial<ListUi>) => void; scrollMemo: RefObject<number>; returnTo: RefObject<string | null> }) {
  const s = useStore((x) => x);
  const scRef = useRef<HTMLDivElement | null>(null);
  useLayoutEffect(() => {
    const sc = scRef.current;
    if (sc && scrollMemo.current) sc.scrollTop = scrollMemo.current;
    // Back from a thread: focus returns to its row instead of falling to the page.
    const id = returnTo?.current;
    if (!sc || !id) return;
    returnTo.current = null;
    const row = [...sc.querySelectorAll<HTMLElement>('[data-ch]')].find((el) => el.dataset.ch === id);
    const lost = !document.activeElement || document.activeElement === document.body; // focus went down with the thread
    if (row && lost && !sc.closest('[hidden]')) row.focus({ preventScroll: true });
  }, []);

  const m = useListModel(s, ui);
  const compose = (size: number) => <IconButton icon="compose" label="Mesaj nou" variant="card" size={size} iconSize={size > 36 ? 20 : 18} onClick={() => actions.openSheet('newdm')} />;
  return <Screen
    title="Chat"
    kicker={<Kicker />}
    actions={compose(42)}
    barTrailing={compose(34)}
    glow={m.glow}
    scrollRef={scRef}
    onScroll={(e) => { scrollMemo.current = e.currentTarget.scrollTop; }}
  >
    <div className="ch-tools">
      <Search value={ui.query} onInput={(v) => set({ query: v })} placeholder="Caută în conversații" label="Caută conversații" />
      <Pills options={m.options} value={m.filter} label="Filtrează conversațiile" onChange={(v) => set({ filter: m.pickFilter(v) })} />
    </div>
    <ListItems s={s} m={m} ui={ui} set={set} />
  </Screen>;
}

// Everything under the search and the filters: the announcement to confirm, the sections, the closed fold.
// `selected`: the conversation open beside the list (web), marked in it.
export function ListItems({ s, m, ui, set, selected = null }: { s: State; m: ListModel; ui: ListUi; set: (patch: Partial<ListUi>) => void; selected?: string | null }) {
  const { needle, filter, waiting, pin, bcRow, groups, closed, nothing } = m;
  const showClosed = ui.closed || !!needle;
  const closedShown = needle || ui.closedAll ? closed : closed.slice(0, CLOSED_MAX);
  const row = (x: Entry) => <ChannelRow key={x.c.id} s={s} x={x} selected={!!selected && x.c.id === selected} />;
  return <>
    {s.online === false ? <Notice kind="warn" icon="server" text="Conexiune întreruptă. Încercăm să ne reconectăm." style={{ marginTop: 12 }} /> : null}
    {pin ? <PinnedAnnouncement s={s} c={pin.c} waiting={waiting} selected={!!selected && pin.c.id === selected} /> : null}
    {bcRow ? <List className="ch-list ch-pinned">{row(bcRow)}</List> : null}
    {groups.filter((g) => g.items.length).map((g, i) =>
      g.title
        ? <Section key={g.title} title={g.title}><List className="ch-list">{g.items.map(row)}</List></Section>
        : <List key={`g${i}`} className="ch-list ch-solo">{g.items.map(row)}</List>,
    )}
    {closed.length
      ? <div className="ch-closed">
        <button
          type="button"
          className="ch-fold"
          aria-expanded={showClosed}
          
          onClick={() => set({ closed: !ui.closed })}
          disabled={!!needle}
        >
          <span className="ch-fold-t">Închise</span>
          <span className="ch-fold-n tnum">{closed.length}</span>
          <Icon name="down" size={20} stroke={2.2} />
        </button>
        {showClosed ? <List className="ch-list">{closedShown.map(row)}</List> : null}
        {showClosed && closedShown.length < closed.length
            ? <button
              type="button"
              className="link ch-more"
              onClick={(e) => {
                // The button goes away with the click; the first row it revealed takes the focus.
                const box = e.currentTarget.closest('.ch-closed');
                set({ closedAll: true });
                refocus(box, [(b) => b.querySelectorAll<HTMLElement>('.ch-row')[CLOSED_MAX], '.ch-fold']);
              }}
            >Arată toate ({closed.length})</button>
            : null}
      </div>
      : null}
    {nothing ? <ListEmpty needle={needle} filter={filter} /> : null}
  </>;
}

function ListEmpty({ needle, filter }: { needle: string; filter: string }) {
  if (needle) return <Empty icon="search" title="Niciun rezultat" detail="Încearcă alt nume sau alt canal." />;
  if (filter === 'unread') return <Empty icon="checks" kind="ok" title="Niciun mesaj necitit" detail="Ești la zi cu toate conversațiile." />;
  if (filter === 'direct')
    return <Empty icon="person" title="Niciun mesaj direct" detail="Scrie-i unui coleg sau unui coordonator.">
      <div className="mt12"><Button title="Mesaj nou" icon="compose" size="sm" onClick={() => actions.openSheet('newdm')} /></div>
    </Empty>;
  return <Empty icon="chat" title="Nicio conversație" detail="Canalele echipei tale apar aici." />;
}

function ChannelRow({ s, x, selected = false }: { s: State; x: Entry; selected?: boolean }) {
  const { c, title } = x;
  const last = c.last_message;
  const unread = c.archived ? 0 : c.unread || 0;
  const bc = isBroadcast(c);
  const preview = bc && unread ? `${deN(unread, 'anunț', 'anunțuri')} de confirmat` : previewOf(s, c);
  const label = `${title}, ${preview}${c.archived ? ', închis' : unread && !bc ? `, ${deN(unread, 'mesaj necitit', 'mesaje necitite')}` : ''}`;
  return <button
    type="button"
    className={cx('row ch-row', unread && 'unread', c.archived && 'closed', selected && 'sel')}
    data-ch={c.id}
    aria-current={selected ? 'true' : undefined}
    aria-label={label}
    onClick={() => actions.goToChannel(c.id)}
  >
    <ChannelAvatar s={s} c={c} size={48} />
    <span className="ch-main">
      <span className="ch-line">
        <span className="ch-title ellipsis">{title}</span>
        {last ? <span className="ch-time tnum">{rowTime(last.created_at)}</span> : null}
      </span>
      <span className="ch-line">
        <span className="ch-prev ellipsis">{preview}</span>
        {unread ? <span className="ch-count" aria-hidden="true">{unread > 99 ? '99+' : unread}</span> : null}
      </span>
    </span>
  </button>;
}

// The newest announcement I have not confirmed, with "Am citit" right there.
function PinnedAnnouncement({ s, c, waiting, selected = false }: { s: State; c: Channel; waiting: Message[]; selected?: boolean }) {
  const root = useRef<HTMLDivElement | null>(null);
  const latest = waiting[waiting.length - 1];
  const author = authorName(s, latest.author_id);
  const more = waiting.length - 1;
  // Keyboard users keep their place: the next "Am citit", else the announcements row that replaces the card.
  const ack = () => {
    const list = root.current?.closest('.scroll, [data-ch-list]');
    const had = !!root.current?.contains(document.activeElement);
    return actions.ack(c.id, latest.id).then(() => had && refocus(list, ['.ch-pin .ch-ack:not([disabled])', `[data-ch="${c.id}"]`]));
  };
  return <section ref={root} className={cx('card ch-pin k-brand', selected && 'sel')} aria-label="Anunț de confirmat">
    <button
      type="button"
      className="ch-pin-main"
      data-ch={c.id}
      aria-current={selected ? 'true' : undefined}
      onClick={() => actions.goToChannel(c.id)}
      aria-label={`Deschide anunțurile. ${author}, ${clockTime(latest.created_at)}: ${latest.text}`}
    >
      <KindBadge kind="brand" icon="megaphone" size={40} />
      <span className="grow">
        <span className="ch-pin-k">{'Anunț nou · '}{firstName(author)}{', '}{clockTime(latest.created_at)}</span>
        <span className="ch-pin-t">{latest.text}</span>
      </span>
    </button>
    <div className="ch-pin-foot">
      <span className="ch-pin-more">{more > 0 ? (more === 1 ? 'Încă unul de confirmat' : `Încă ${more} de confirmat`) : 'Confirmă că l-ai citit'}</span>
      <Button
        title="Am citit"
        icon="check"
        variant="tinted"
        kind="brand"
        size="sm"
        className="ch-ack"
        label={`Am citit anunțul de la ${firstName(author)}`}
        onClick={ack}
      />
    </div>
  </section>;
}

// ------------------------------------------------------------------ thread
function sameGroup(a: Message | undefined, b: Message | undefined, pending: State['pending']) {
  if (!a || !b || a.kind === 'system' || b.kind === 'system' || a.author_id !== b.author_id) return false;
  const trouble = (m: Message) => pending[m.id] === 'failed' || pending[m.id] === 'uncertain';
  if (trouble(a) || trouble(b)) return false;
  return Math.abs(ts(a.created_at) - ts(b.created_at)) < GROUP_MS && sameDay(a.created_at, b.created_at);
}

export interface HeadProps { s: State; c: Channel | null; onBack: () => void; headRef: RefObject<HTMLElement | null> }

// `head`: the header component (the web layout draws its own: no back button, the incident's context).
export function Thread({ id, head: Head = ThreadHead }: { id: string; head?: ComponentType<HeadProps> }) {
  const s = useStore((x) => x);
  const me = s.meId;
  const c = s.channels[id] ?? null;
  const list = s.messages[id] || [];
  const visible = s.tab === 'chat';
  const bc = isBroadcast(c);
  const dm = !!partnerId(c, me);
  const meP = sel.me(s);
  const member = memberOf(c, me);
  const canWrite = !!c && member && !c.archived && (!bc || meP?.role === 'coordinator');
  const lastMine = findLast(list, (m) => m.author_id === me && m.kind !== 'system');
  const busy = lastMine ? s.pending[lastMine.id] === 'sending' : false;

  const root = useRef<HTMLDivElement | null>(null);
  const head = useRef<HTMLElement | null>(null);
  const sc = useRef<HTMLDivElement | null>(null);
  const inner = useRef<HTMLDivElement | null>(null);
  const stick = useRef(true);
  const prevLast = useRef<string | null | undefined>(undefined);
  const mountedAt = useRef(serverNow()).current;
  const [away, setAway] = useState(false);
  const [unseen, setUnseen] = useState(0);
  const lastId = list[list.length - 1]?.id ?? null;

  const toBottom = (smooth: boolean) => {
    const el = sc.current;
    if (!el) return;
    if (smooth && !reduced() && el.scrollTo) el.scrollTo({ top: el.scrollHeight, behavior: 'smooth' });
    else el.scrollTop = el.scrollHeight;
  };

  // The header grows to two lines for a long name ("Promenada Est (Str. Emil Costinescu)"); the messages start
  // below whatever height it has. Runs before the scroll to the bottom below.
  useLayoutEffect(() => {
    const el = head.current;
    const r = root.current;
    if (!el || !r) return undefined;
    const set = () => r.style.setProperty('--th-head', `${el.offsetHeight}px`);
    set();
    if (typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(set);
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // Open at the newest message; follow new ones when I am at the bottom (or sent them myself).
  useLayoutEffect(() => {
    const el = sc.current;
    if (!el) return;
    if (prevLast.current === undefined) el.scrollTop = el.scrollHeight;
    else if (lastId !== prevLast.current) {
      const last = list[list.length - 1];
      if (stick.current || last?.author_id === me) {
        stick.current = true;
        toBottom(true);
      } else setUnseen((n) => n + 1);
    }
    prevLast.current = lastId;
  }, [lastId]);

  // Stay pinned to the bottom while fonts load, the composer grows or the thread comes back from another tab.
  useEffect(() => {
    const el = sc.current;
    if (!el || typeof ResizeObserver === 'undefined') return undefined;
    const ro = new ResizeObserver(() => { if (stick.current) el.scrollTop = el.scrollHeight; });
    ro.observe(el);
    if (inner.current) ro.observe(inner.current);
    return () => ro.disconnect();
  }, []);

  // Reading the thread marks it read; announcements wait for their own "Am citit".
  useEffect(() => {
    if (!visible || !c || bc || !member) return;
    if (list.some((m) => m.author_id !== me && !m.read_by?.[me])) actions.markRead(id);
  }, [visible, lastId, id]);

  useEffect(() => { root.current?.focus({ preventScroll: true }); }, []);

  const onScroll = (e: UIEvent<HTMLElement>) => {
    const el = e.currentTarget;
    const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
    stick.current = gap < 56;
    const a = gap > 260;
    if (a !== away) setAway(a);
    if (stick.current && unseen) setUnseen(0);
  };

  const names = useMemo(() => {
    const ids = [...new Set(list.filter((m) => m.kind !== 'system').map((m) => m.author_id))];
    const byFirst: Record<string, string[]> = {};
    for (const a of ids) (byFirst[firstName(authorName(s, a))] ||= []).push(a);
    const out: Record<string, string> = {};
    for (const a of ids) {
      const full = authorName(s, a);
      const first = firstName(full);
      const initial = full.split(/\s+/)[1]?.[0];
      out[a] = byFirst[first].length > 1 && initial ? `${first} ${initial}.` : first;
    }
    return out;
  }, [list.length, s.ops.people]);

  const items = [];
  for (let i = 0; i < list.length; i++) {
    const m = list[i];
    const prev = list[i - 1];
    const next = list[i + 1];
    if (!prev || !sameDay(prev.created_at, m.created_at)) items.push(<DayDivider key={`d-${m.id}`} iso={m.created_at} />);
    const fresh = ts(m.created_at) > mountedAt;
    const alert = zoneAlert(m);
    if (alert) {
      items.push(<ZoneAlert key={m.id} a={alert} m={m} fresh={fresh} />);
    } else if (m.kind === 'system') {
      // Consecutive system lines of one day read as one run of events.
      const run = [m];
      while (list[i + 1]?.kind === 'system' && !zoneAlert(list[i + 1]) && sameDay(list[i + 1].created_at, m.created_at)) run.push(list[++i]);
      items.push(<SystemRun key={m.id} run={run} fresh={fresh} />);
    } else if (bc) {
      items.push(<Announcement key={m.id} s={s} c={c} m={m} fresh={fresh} canRetry={canWrite && !busy} />);
    } else {
      items.push(<MessageView
        key={m.id}
        s={s}
        c={c}
        m={m}
        start={!sameGroup(m, prev, s.pending)}
        end={!sameGroup(m, next, s.pending)}
        dm={dm}
        last={m === lastMine}
        name={names[m.author_id]}
        fresh={fresh}
        canRetry={canWrite && !busy}
      />);
    }
  }

  const back = () => actions.closeChannel();
  return <div
    className={cx('th', bc && 'th-bc')}
    ref={root}
    tabIndex={-1}
    role="region"
    aria-label={`Conversație: ${titleOf(s, c)}`}
    onKeyDown={(e) => { if (e.key === 'Escape' && !e.defaultPrevented) back(); }}
  >
    <Head s={s} c={c} onBack={back} headRef={head} />
    <div className="th-body">
      <div className="th-scroll" ref={sc} onScroll={onScroll}>
        <div className="th-list" ref={inner} role="log" aria-live="polite" aria-relevant="additions" aria-label="Mesaje">
          {s.online === false ? <Notice kind="warn" icon="server" text="Mesajele nu se pot actualiza momentan." style={{ margin: '8px 0 4px' }} /> : null}
          {items.length
            ? items
            : <div className="th-empty">
              <Empty
                icon={!c ? 'info' : bc ? 'megaphone' : 'chat'}
                kind={bc ? 'brand' : 'neutral'}
                title={c ? 'Încă nu sunt mesaje' : 'Conversația nu mai e disponibilă'}
                detail={c && canWrite ? 'Scrie primul mesaj.' : null}
              />
            </div>}
        </div>
      </div>
      {away
        ? <button
          type="button"
          className="th-jump"
          aria-label={unseen ? `${unseen} ${unseen === 1 ? 'mesaj nou' : 'mesaje noi'}. Mergi la ultimul mesaj` : 'Mergi la ultimul mesaj'}
          onClick={() => { stick.current = true; setUnseen(0); toBottom(true); }}
        ><Icon name="down" size={22} stroke={2.2} />{unseen ? <span className="th-jump-n tnum">{unseen}</span> : null}</button>
        : null}
    </div>
    {c
      ? <div className="th-foot">
        {canWrite
            ? <Composer key={`${me}|${id}`} id={id} me={me} broadcast={bc} busy={busy} onSend={() => { stick.current = true; }} />
            : <ReadOnly c={c} bc={bc} member={member} />}
      </div>
      : null}
  </div>;
}

// What a thread's header says: the title, the line under it, and the task behind an incident I can open.
export function headInfo(s: State, c: Channel | null) {
  const me = s.meId;
  const partner = partnerId(c, me);
  let title = titleOf(s, c);
  let sub: ReactNode = null;
  let task: Task | null = null;
  if (c && c.kind === 'incident') {
    const i = incidentInfo(s, c);
    const t = i.task;
    title = kindMeta(i.type).label;
    const role = t ? sel.roleOn(t, me) : null;
    const status = c.archived || t?.status === 'rezolvat' ? 'Rezolvat' : t?.status === 'in_coada' ? 'În coadă' : role === 'worker' ? STEPS[sel.step(s, t)]?.label ?? 'Asignat' : 'Asignat';
    // A long zone name gives way; the status always shows.
    sub = i.zone
      ? <>
        <span className="ellipsis">{i.zone}</span>
        <span className="th-st" aria-hidden="true">·</span>
        <span className="th-st">{status}</span>
      </>
      : status;
    if (t && !c.archived && sel.myTasks(s).some((x) => x.id === t.id)) task = t;
  } else if (c && partner) {
    const p = sel.person(s, partner);
    const st = statusOf(p) ?? 'offline';
    sub = p
      ? <>
        <span className="th-dot" style={{ background: STATUS_COLOR[st] }} aria-hidden="true" />
        <span className="ellipsis">{STATUS[st].label}{' · '}{roleShort(p)}</span>
      </>
      : null;
  } else if (isBroadcast(c)) sub = 'Pentru tot staff-ul, de la coordonatori';
  else if (c) sub = deN(c.member_ids?.length ?? 0, 'membru', 'membri');
  return { title, sub, task };
}

function ThreadHead({ s, c, onBack, headRef }: HeadProps) {
  const { title, sub, task } = headInfo(s, c);
  return <header className="th-head" ref={headRef}>
    <IconButton icon="left" label="Înapoi la conversații" variant="plain" size={40} iconSize={24} onClick={onBack} />
    {c ? <ChannelAvatar s={s} c={c} size={38} dot={false} /> : null}
    <div className="th-id"><h1 className="th-title">{title}</h1>{sub ? <div className="th-sub">{sub}</div> : null}</div>
    {task ? <Button title="Sarcina" icon="task" variant="secondary" size="xs" className="th-act" label="Deschide sarcina" onClick={() => actions.focus(task.id)} /> : null}
  </header>;
}

const DayDivider = ({ iso }: { iso: string }) => <div className="day-div" role="separator" aria-label={dayLabel(iso)}><span>{dayLabel(iso)}</span></div>;

const ZoneAlert = ({ a, m, fresh }: { a: Alert; m: Message; fresh: boolean }) => <div className={cx('msg-alert', `k-${a.kind}`, fresh && 'msg-in')} role="note" aria-label={`Alertă: ${a.title}`}>
  <KindBadge kind={a.kind} icon={a.icon} size={34} solid />
  <div className="al-body">
    <p className="al-head"><span className="al-t">{a.title}</span><span className="al-time tnum">{clockTime(m.created_at)}</span></p>
    {a.detail ? <p className="al-d">{a.detail}</p> : null}
  </div>
</div>;

// A run of system events (the dispatcher's assignments, escalations, closing). Long runs fold to their first line;
// the time shows once per minute.
function SystemRun({ run, fresh }: { run: Message[]; fresh: boolean }) {
  const [open, setOpen] = useState(false);
  const folded = run.length > 2 && !open;
  const shown = folded ? run.slice(0, 1) : run;
  return <div className={cx('msg-sys', fresh && 'msg-in')}>
    {shown.map((m, i) => {
      const { icon, text } = cleanSystem(m.text);
      const time = clockTime(m.created_at);
      const showTime = i === 0 || time !== clockTime(shown[i - 1].created_at);
      return <p key={m.id} className="sys-t">
        <Icon name={icon} size={14} stroke={2} className="sys-ic" />
        {text}
        {showTime ? <span className="sys-time tnum">{' · '}{time}</span> : null}
      </p>;
    })}
    {run.length > 2
      ? <button type="button" className="sys-more" aria-expanded={open} onClick={() => setOpen((v) => !v)}>
        {open ? 'Mai puține evenimente' : `Încă ${deN(run.length - 1, 'eveniment', 'evenimente')}`}
        <Icon name="down" size={15} stroke={2.2} />
      </button>
      : null}
  </div>;
}

function MessageView({ s, c, m, start, end, dm, last, name, fresh, canRetry }: { s: State; c: Channel; m: Message; start: boolean; end: boolean; dm: boolean; last: boolean; name: string; fresh: boolean; canRetry: boolean }) {
  const me = s.meId;
  const st = s.pending[m.id];
  if (m.author_id === me) {
    return <div className={cx('msg mine', start && 'start', fresh && 'msg-in')}>
      <div className="msg-col">
        <div className={cx('bubble selectable', !start && 'join', (st === 'failed' || st === 'uncertain') && 'trouble')}>{m.text}</div>
        {end || st ? <Delivery s={s} c={c} m={m} last={last} dm={dm} canRetry={canRetry} /> : null}
      </div>
    </div>;
  }
  const p = sel.person(s, m.author_id);
  const full = authorName(s, m.author_id);
  // The role tells people apart; where everyone shares it (a department's channel, the coordinators' group) it
  // is left out.
  const deptChannel = c?.kind === 'department' ? deptOf(c).id : null;
  const sameDept = deptChannel && p?.role !== 'coordinator' && p?.department === deptChannel;
  const role = p && !sameDept && !(p.role === 'coordinator' && coordsOnly(s, c)) ? roleShort(p) : '';
  return <div className={cx('msg theirs', start && 'start', dm && 'dm', fresh && 'msg-in')}>
    {dm ? null : <span className="msg-av">{start ? <Avatar name={full} dept={p?.department} size={32} style={{ fontSize: 13 }} /> : null}</span>}
    <div className="msg-col">
      {start && !dm
        ? <div className="msg-who">
          <span className="who">{name ?? firstName(full)}</span>
          {role ? <span className="role">{role}</span> : null}
          <span className="when tnum">{clockTime(m.created_at)}</span>
        </div>
        : null}
      <div className={cx('bubble selectable', !start && 'join')}>{m.text}</div>
      {dm && end ? <div className="msg-meta tnum">{clockTime(m.created_at)}</div> : null}
    </div>
  </div>;
}

// Under my messages: the time, and under the last one how far it got (Se trimite… → Trimis → Citit).
function Delivery({ s, c, m, last, dm, canRetry = true }: { s: State; c: Channel; m: Message; last: boolean; dm: boolean; canRetry?: boolean }) {
  const st = s.pending[m.id];
  if (st === 'failed' || st === 'uncertain') {
    const uncertain = st === 'uncertain';
    // Retry only while the conversation still takes messages and nothing else is on its way (as in the app).
    const action = uncertain || canRetry;
    return <div className={cx('msg-meta', uncertain ? 'k-warn' : 'k-crit', 'trouble')} role="status">
      <Icon name="alert" size={15} stroke={2} />
      <span>{uncertain ? 'Trimitere neconfirmată' : 'Nu s-a trimis'}</span>
      {action
        ? <>
          <span aria-hidden="true">·</span>
          <button type="button" className="meta-btn" onClick={() => (uncertain ? actions.discardMessage(c.id, m.id) : actions.retry(c.id, m.id))}>{uncertain ? 'Ascunde' : 'Reîncearcă'}</button>
        </>
        : null}
    </div>;
  }
  const time = clockTime(m.created_at);
  if (!last) return <div className="msg-meta tnum">{time}</div>;
  if (st === 'sending') return <div className="msg-meta" aria-live="polite"><span className="mini-spin" aria-hidden="true" /><span>Se trimite…</span></div>;
  const readers = Object.keys(m.read_by || {}).filter((x) => x !== s.meId && x !== m.author_id).length;
  const label = !readers ? 'Trimis' : dm ? 'Citit' : `Citit de ${readers}`;
  return <div className="msg-meta tnum" aria-live="polite">
    <span>{time}</span>
    <span aria-hidden="true">·</span>
    <Icon name={readers ? 'checks' : 'check'} size={15} stroke={2} />
    <span>{label}</span>
  </div>;
}

// One announcement: who, when, the text, how many confirmed, and my "Am citit".
function Announcement({ s, c, m, fresh, canRetry }: { s: State; c: Channel; m: Message; fresh: boolean; canRetry: boolean }) {
  const me = s.meId;
  const mine = m.author_id === me;
  const p = sel.person(s, m.author_id);
  const name = authorName(s, m.author_id);
  const acked = mine || !!m.read_by?.[me];
  const st = s.pending[m.id];
  const [failed, setFailed] = useState(false);
  const card = useRef<HTMLElement | null>(null);
  const { read, total } = receiptOf(s, c, m);
  // The keyboard moves on to the next announcement waiting for "Am citit", else stays on this card.
  const ack = () => {
    const had = !!card.current?.contains(document.activeElement);
    return actions.ack(c.id, m.id).then(() => {
        setFailed(false);
        if (had) refocus(card.current?.closest('.th-list'), ['.ann.todo .ch-ack:not([disabled])', card.current]);
    }, () => setFailed(true));
  };
  let status;
  if (mine && (st === 'sending' || st === 'failed' || st === 'uncertain')) status = <Delivery s={s} c={c} m={m} last dm={false} canRetry={canRetry} />;
  else
    status = <span className="ann-rc">
      <span aria-hidden="true"><Ring value={total ? read / total : 0} size={22} stroke={3} kind="brand" /></span>
      <span className="tnum">{'Citit de '}{read}{' din '}{total}</span>
    </span>;
  return <article
    ref={card}
    tabIndex={-1}
    className={cx('ann k-brand', !acked && 'todo', fresh && 'msg-in')}
    aria-label={`Anunț de la ${name}, ${clockTime(m.created_at)}${acked ? '' : ', neconfirmat'}`}
  >
    <header className="ann-head">
      <Avatar name={name} dept={p?.department} size={38} />
      <div className="grow">
        <div className="ann-name ellipsis">{name}{mine ? <span className="ann-you">{' · tu'}</span> : null}</div>
        <div className="ann-role ellipsis">{roleLong(p)}</div>
      </div>
      <span className="ann-time tnum">{clockTime(m.created_at)}</span>
    </header>
    <p className="ann-text selectable">{m.text}</p>
    {failed ? <Notice kind="crit" icon="alert" text="Confirmarea nu s-a trimis. Încearcă din nou." style={{ marginTop: 12 }} /> : null}
    <footer className="ann-foot">
      {status}
      {mine
        ? null
        : acked
          ? <span className="ann-ok"><Icon name="checks" size={17} stroke={2} />Ai confirmat</span>
          : <Button
            title="Am citit"
            icon="check"
            variant="tinted"
            kind="brand"
            size="sm"
            className="ch-ack"
            label={`Am citit anunțul de la ${firstName(name)}`}
            onClick={ack}
          />}
    </footer>
  </article>;
}

// Rounded field that grows to four lines; Enter sends, Shift+Enter adds a line.
function Composer({ id, me, broadcast, busy, onSend }: { id: string; me: string; broadcast: boolean; busy: boolean; onSend: () => void }) {
  const key = `${me}|${id}`;
  const [text, setText] = useState(() => drafts.get(key) || '');
  const ta = useRef<HTMLTextAreaElement | null>(null);
  useEffect(() => { drafts.set(key, text); }, [text]);
  useLayoutEffect(() => {
    const el = ta.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 114)}px`;
  }, [text]);
  const can = !!text.trim() && !busy;
  const send = () => {
    if (!can) return;
    onSend();
    void actions.send(id, text.trim().slice(0, MAX_LEN));
    setText('');
    drafts.delete(key);
    ta.current?.focus();
  };
  return <div className="cmp">
    <div className="cmp-field">
      <textarea
        ref={ta}
        rows={1}
        className="cmp-input"
        value={text}
        maxLength={MAX_LEN}
        placeholder={broadcast ? 'Scrie un anunț…' : 'Scrie un mesaj…'}
        aria-label={broadcast ? 'Anunț' : 'Mesaj'}
        onChange={(e) => setText(e.currentTarget.value)}
        onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); send(); } }}
      />
      <button type="button" className="cmp-send" disabled={!can} aria-label={broadcast ? 'Trimite anunțul' : 'Trimite'} onClick={send}><Icon name="send" size={20} stroke={2.3} /></button>
    </div>
  </div>;
}

function ReadOnly({ c, bc, member }: { c: Channel; bc: boolean; member: boolean }) {
  const [icon, text] = c.archived
    ? ['lock', 'Incidentul e închis. Conversația rămâne doar pentru citit.']
    : bc
      ? ['megaphone', 'Doar coordonatorii scriu aici. Confirmă fiecare anunț cu „Am citit”.']
      : !member
        ? ['lock', 'Doar membrii canalului pot trimite mesaje.']
        : ['lock', 'Nu poți scrie în această conversație.'];
  return <div className="cmp-note" role="note"><Icon name={icon} size={18} stroke={1.9} /><span>{text}</span></div>;
}

// ------------------------------------------------------------------ sheet: Mesaj nou
export function NewDmSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { people, meId } = useStore((x) => ({ people: x.ops.people, meId: x.meId }));
  const [q, setQ] = useState('');
  const [busy, setBusy] = useState<string | null>(null);
  useEffect(() => {
    if (open) return;
    const t = setTimeout(() => { setQ(''); setBusy(null); }, 280);
    return () => clearTimeout(t);
  }, [open]);

  const me = people.find((p) => p.id === meId) ?? null;
  const others = people.filter((p) => p.id !== meId);
  const byShift = (a: Person, b: Person) => (b.on_shift ? 1 : 0) - (a.on_shift ? 1 : 0) || String(a.name ?? '').localeCompare(String(b.name ?? ''), 'ro');
  const needle = searchKey(q);
  const found = needle ? others.filter((p) => searchKey(`${p.name} ${roleLong(p)} ${deptMeta(p.department).name} ${p.zone_name ?? ''}`).includes(needle)).sort(byShift) : [];
  const sections = needle
    ? [{ title: found.length ? deN(found.length, 'coleg', 'colegi') : null, people: found }]
    : [
        { title: 'Coordonatori', people: others.filter((p) => p.role === 'coordinator').sort(byShift) },
        me && me.role !== 'coordinator' ? { title: 'Departamentul tău', people: others.filter((p) => p.role !== 'coordinator' && p.department === me.department).sort(byShift) } : null,
        { title: 'Toți', people: [...others].sort(byShift) },
      ].filter((x) => !!x && x.people.length > 0) as { title: string; people: Person[] }[];

  const pick = (p: Person) => {
    if (busy) return;
    setBusy(p.id);
    onClose();
    void actions.dm(p.id);
  };

  return <Sheet open={open} onClose={onClose} title="Mesaj nou" tall>
    <div className="sh-newdm">
      <div className="nd-search"><Search value={q} onInput={setQ} placeholder="Nume, departament sau zonă" label="Caută un coleg" /></div>
      {sections.map((sec, i) => <div key={sec.title ?? i}>
        {sec.title ? <div className="sec"><h2>{sec.title}</h2></div> : <div className="nd-gap" />}
        <List>
          {sec.people.map((p) => {
            const detail = [p.coordinator_level === 'head' ? roleLong(p) : roleShort(p), p.zone_name, p.on_shift === false && 'În afara turei'].filter(Boolean).join(' · ');
            const d = distanceTo(me, p);
            return <Row
              key={`${sec.title}-${p.id}`}
              lead={<Avatar name={p.name} dept={p.department} size={42} status={statusOf(p)} />}
              title={p.name}
              sub={detail}
              end={d != null ? <span className="nd-dist tnum">{fmtDist(d).join(' ')}</span> : null}
              busy={busy === p.id}
              chevron={false}
              label={`${p.name}, ${detail}${d != null ? `, la ${fmtDist(d).join(' ')}` : ''}, ${STATUS[statusOf(p) ?? 'offline'].label}`}
              onClick={() => pick(p)}
            />;
          })}
        </List>
      </div>)}
      {needle && !found.length ? <Empty icon="person" title="Niciun coleg găsit" detail="Încearcă alt nume, departament sau zonă." /> : null}
    </div>
  </Sheet>;
}

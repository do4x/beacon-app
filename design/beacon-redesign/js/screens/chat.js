// Tab 3, Chat: every conversation I am in. The announcement waiting for my "Am citit" is pinned on top, then the
// incidents, the teams and zones, the direct messages, and the closed incidents folded away at the bottom. A thread
// has grouped bubbles (mine in ink), day dividers, announcement cards with "Am citit" and read receipts, and the
// composer. Also the "Mesaj nou" sheet (B.Sheets.newdm).
// Port of crowd-ops-mobile/src/screens/ChatScreen.js: ChannelList, Filter, SearchField, ChannelAvatar, ChannelRow,
// ChatEmpty, NewDmSheet, Thread, DayDivider, SendButton, Delivery, Message, Announcement.
(function () {
  const B = window.B;
  const html = B.html;
  const { useState, useEffect, useRef, useMemo, useLayoutEffect } = window.preactHooks;
  const { Icon, Button, IconButton, KindBadge, Avatar, Ring, Section, List, Row, Pills, Search, Empty, Notice, Sheet, Screen, Kicker } = B;
  const A = B.actions;
  const cx = B.cx;

  B.Screens = B.Screens || {};
  B.Sheets = B.Sheets || {};

  // Icons this screen adds (same parts format as js/icons.js). An existing name is never redefined.
  const ICONS = {
    headset: [
      { d: 'M4.6 13.4v-1.6a7.4 7.4 0 0 1 14.8 0v1.6' },
      { d: 'M4.6 14c0-.9.7-1.6 1.6-1.6h.6c.6 0 1.1.5 1.1 1.1v4.2c0 .6-.5 1.1-1.1 1.1h-.6c-.9 0-1.6-.7-1.6-1.6V14ZM19.4 14c0-.9-.7-1.6-1.6-1.6h-.6c-.6 0-1.1.5-1.1 1.1v4.2c0 .6.5 1.1 1.1 1.1h.6c.9 0 1.6-.7 1.6-1.6V14Z' },
      { d: 'M18.2 18.8c-.5 1.2-1.7 1.8-3.4 1.8h-1.6' },
    ],
  };
  for (const [name, parts] of Object.entries(ICONS)) if (!window.BEACON_ICONS[name]) Object.assign(window.BEACON_ICONS, { [name]: parts });

  const GROUP_MS = 3 * 60 * 1000; // bubbles from one author within 3 minutes read as one group
  const CLOSED_MAX = 5; // closed incidents listed before "Arată toate" (as in the app)
  const MAX_LEN = 2000;
  const drafts = new Map(); // `${me}|${channel}` -> unsent text, kept while you look at another conversation

  // ------------------------------------------------------------------ text helpers
  // Server channel names start with an emoji or a symbol ("📍 NIBIRU Arena", "↔"); our icons replace it.
  const stripEmoji = (t = '') => String(t ?? '').replace(/^[\p{Extended_Pictographic}\p{So}\p{Sk}‍︎️⃣\s]+/u, '').trim();
  const searchKey = (t = '') => String(t ?? '').normalize('NFD').replace(/\p{M}/gu, '').trim().toLowerCase();
  const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
  const oneLine = (t = '') => String(t ?? '').replace(/\s+/g, ' ').trim();
  const reduced = () => window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
  const findLast = (xs, f) => { for (let i = xs.length - 1; i >= 0; i--) if (f(xs[i])) return xs[i]; return null; };
  const ts = (iso) => Date.parse(iso) || 0;
  const pxToM = () => window.BEACON_DATA?.meta?.pxToM ?? 0.338;

  const fmtWeekday = new Intl.DateTimeFormat('ro-RO', { weekday: 'short', timeZone: 'Europe/Bucharest' });
  const dayBefore = () => new Date(B.now() - 864e5).toISOString();
  // Row time: the clock today, "Ieri", the weekday this week, else the date.
  function rowTime(iso) {
    if (!iso) return '';
    if (B.sameDay(iso, B.nowIso())) return B.clockTime(iso);
    if (B.sameDay(iso, dayBefore())) return 'Ieri';
    if (B.now() - ts(iso) < 6 * 864e5) return cap(fmtWeekday.format(new Date(iso)).replace(/\./g, ''));
    return B.dayShort(iso).replace(/^[^,]+,\s*/, '');
  }
  function dayLabel(iso) {
    if (B.sameDay(iso, B.nowIso())) return 'Azi';
    if (B.sameDay(iso, dayBefore())) return 'Ieri';
    return cap(B.dayLong(iso));
  }

  // System lines come with an emoji, raw ids and the odd capitals ("🧒 COPIL PIERDUT în Food Corner (copil_pierdut)").
  const SYS_ICON = [[/^✅/u, 'check'], [/^🎧/u, 'headset'], [/^ℹ/u, 'info'], [/^⚠/u, 'alert'], [/^🚨/u, 'alert'], [/^🏁/u, 'flag'], [/^🧒/u, 'child'], [/^(📣|📢)/u, 'megaphone'], [/^📍/u, 'pin'], [/^(🔁|🔄)/u, 'refresh'], [/^(⏳|⏰|🕒)/u, 'clock']];
  const RAW_KIND = /\b(copil_pierdut|bar_logistica|curatenie|toaleta|aglomeratie)\b/g;
  const CAPS_RUN = /(?<!\p{L})\p{Lu}{2,}(?:\s+\p{Lu}{2,})+(?!\p{L})/gu; // "COPIL PIERDUT"; single acronyms (SMURD, KFC) stay
  const CAPS_LEAD = /^\p{Lu}{4,}(?=:)/u; // "ESCALADAT: …"
  // "ch-zone-food-corner" in a system line reads as the channel's name.
  const channelName = (id) => {
    const c = B.getState().channels?.[id] ?? window.BEACON_DATA?.ops?.channels?.find?.((x) => x.id === id);
    return c ? stripEmoji(c.name) || null : null;
  };
  // "131 m pe jos · 0 sarcini active · skill prim_ajutor" reads as on the task screen: "131 m pe jos · liber · prim ajutor".
  const reason = (r) => {
    if (typeof B.reasonText !== 'function') return r;
    const d = r.match(/(\d+) m pe jos/);
    return [d && `${d[1]} m pe jos`, B.reasonText(r)].filter(Boolean).join(' · ') || r;
  };
  function cleanSystem(text = '') {
    const raw = String(text ?? '');
    let t = stripEmoji(raw)
      // "Sarcină creată (medical, urgent, sev. 3) în Central Stage: …": the kind is the channel's title already.
      .replace(/^Sarcină creată\s*\([^,()]+,\s*(urgent|normal)(?:,\s*sev\.\s*\d+)?\)\s*în\s+([^:]+):\s*/u, (all, prio, zone) => `Sarcină ${prio === 'urgent' ? 'urgentă ' : ''}creată în ${zone.trim()}: `)
      .replace(/\(([a-z_]+)\)(?=\s+asignat)/g, (all, d) => (B.DEPT?.[d]?.name ? `(${B.DEPT[d].name.toLowerCase()})` : all))
      .replace(/(asignat automat:\s*)(.+)$/u, (all, head, r) => head + reason(r))
      .replace(/\s*\(tsk-\d+\)/g, '')
      .replace(/\btsk-\d+\s*\(([^,()]+),\s*([^()]+)\)/g, (all, k, z) => `${k} în ${z}`)
      .replace(/(?<!\.)\.\.(?!\.)/g, '.')
      .replace(/\bch-[a-z0-9_-]+/g, (id) => channelName(id) ?? id)
      .replace(RAW_KIND, (k) => B.kindMeta(k).label.toLowerCase())
      .replace(/_/g, ' ')
      .replace(CAPS_RUN, (run, at) => (at === 0 ? cap(run.toLowerCase()) : run.toLowerCase()))
      .replace(CAPS_LEAD, (w) => cap(w.toLowerCase()));
    const hit = SYS_ICON.find(([re]) => re.test(raw));
    const icon = hit ? hit[1] : /închis|arhivat|rezolvat/i.test(t) ? 'check' : /creat|nou/i.test(t) ? 'bell' : 'info';
    return { icon, text: t };
  }

  // An alert the dispatcher sends to every zone ("🧒 COPIL PIERDUT în Food Corner (tsk-006): …. Toată lumea cu ochii
  // în jur!") is a call to act, not a log line: it reads as a card in its kind's colour.
  function zoneAlert(m) {
    if (m?.kind !== 'system') return null;
    const raw = String(m.text ?? '');
    if (!/^\s*(🧒|🚨)/u.test(raw) && !/^\P{L}*\p{Lu}{3,}(?:\s+\p{Lu}{3,})+\s+în\s/u.test(raw)) return null;
    const { icon, text } = cleanSystem(raw);
    const at = text.indexOf(': ');
    const title = at > 0 ? text.slice(0, at) : text;
    const detail = at > 0 ? text.slice(at + 2).trim() : '';
    const kind = Object.keys(B.KIND ?? {}).find((k) => searchKey(title).startsWith(searchKey(B.KIND[k].label)));
    return { kind: B.kind(kind ?? 'altele'), icon: kind ? B.kindMeta(kind).icon : icon === 'info' ? 'alert' : icon, title, detail };
  }

  // ------------------------------------------------------------------ channel helpers
  const isBroadcast = (c) => !!c && (c.id === B.BROADCAST_ID || c.kind === 'broadcast');
  const partnerId = (c, me) =>
    c?.kind === 'dm' && c.id !== B.COORD_GROUP_ID && c.member_ids?.length === 2 && c.member_ids.includes(me) ? c.member_ids.find((x) => x !== me) : null;
  const memberOf = (c, me) => !!c && (!c.member_ids?.length || c.member_ids.includes(me));
  // The coordinators' own group (or any channel of coordinators only).
  const coordsOnly = (s, c) =>
    !!c && (c.id === B.COORD_GROUP_ID || ((c.member_ids?.length ?? 0) > 1 && c.member_ids.every((x) => B.sel.person(s, x)?.role === 'coordinator')));
  // Filter pill a channel belongs to: broadcast | incident | zone | team | direct
  function category(c, me) {
    if (isBroadcast(c)) return 'broadcast';
    if (c.kind === 'incident') return 'incident';
    if (c.kind === 'zone') return 'zone';
    if (c.kind === 'dm' && partnerId(c, me)) return 'direct';
    return 'team'; // departments and group conversations (Coordonatori)
  }
  const taskOf = (s, c) => (c?.task_id && s.ops.tasks.find((t) => t.id === c.task_id)) || (c && s.ops.tasks.find((t) => t.channel_id === c.id)) || null;
  // Kind and zone of an incident channel: from its task, else from the name ("🚨 tsk-012 · medical · Central Stage").
  function incidentInfo(s, c) {
    const t = taskOf(s, c);
    if (t) return { type: t.type, zone: t.zone_name, task: t };
    const parts = stripEmoji(c?.name).split(' · ').map((x) => x.trim()).filter(Boolean);
    if (parts.length >= 3 && /^tsk-/i.test(parts[0])) return { type: parts[1], zone: parts.slice(2).join(' · '), task: null };
    const byLabel = Object.keys(B.KIND).find((k) => B.KIND[k].label === parts[0]);
    return { type: byLabel ?? 'altele', zone: parts.slice(byLabel ? 1 : 0).join(' · ') || null, task: null };
  }
  function deptOf(c) {
    const id = c?.department ?? String(c?.id ?? '').replace(/^ch-dept-/, '');
    if (B.DEPT[id]) return { id, ...B.DEPT[id] };
    const name = searchKey(stripEmoji(c?.name));
    const hit = Object.entries(B.DEPT).find(([, d]) => searchKey(d.name) === name);
    return hit ? { id: hit[0], ...hit[1] } : { id, ...B.deptMeta(id) };
  }
  function authorName(s, id) {
    if (id === 'system') return 'Sistem';
    if (String(id).startsWith('fan:')) return 'Raport public';
    return B.sel.person(s, id)?.name ?? String(id);
  }
  const statusOf = (p) => (!p ? null : p.on_shift === false ? 'offline' : p.status ?? 'offline');
  const roleLong = (p) => (!p ? '' : p.role === 'coordinator' ? (p.coordinator_level === 'head' ? 'Coordonator principal' : 'Coordonator de zonă') : B.deptMeta(p.department).name);
  const roleShort = (p) => (!p ? '' : p.role === 'coordinator' ? 'Coordonator' : B.deptMeta(p.department).name);

  function titleOf(s, c) {
    if (!c) return 'Conversație';
    const pid = partnerId(c, s.meId);
    if (pid) return B.sel.person(s, pid)?.name ?? pid;
    if (isBroadcast(c)) return 'Anunțuri';
    if (c.kind === 'incident') {
      const i = incidentInfo(s, c);
      return i.zone ? `${B.kindMeta(i.type).label} · ${i.zone}` : B.kindMeta(i.type).label;
    }
    // Departments read as everywhere else in the app ("Bar și logistică", not the server's "Bar/Logistică").
    if (c.kind === 'department' && B.DEPT[deptOf(c).id]) return deptOf(c).name;
    const name = stripEmoji(c.name);
    if (name) return name;
    if (c.kind === 'department') return deptOf(c).name;
    const others = (c.member_ids || []).filter((x) => x !== s.meId).map((x) => B.firstName(authorName(s, x)));
    return others.length ? others.join(', ') : 'Conversație';
  }

  // "Marius: …", "Tu: …"; a DM partner's own words and system lines need no name.
  function previewOf(s, c) {
    const m = c.last_message;
    if (!m) return 'Niciun mesaj încă';
    if (m.kind === 'system') return oneLine(cleanSystem(m.text).text);
    if (m.author_id === s.meId) return `Tu: ${oneLine(m.text)}`;
    if (partnerId(c, s.meId)) return oneLine(m.text);
    return `${B.firstName(authorName(s, m.author_id))}: ${oneLine(m.text)}`;
  }

  // Announcements that still wait for my "Am citit", oldest first.
  const waitingAcks = (s, id, me = s.meId) => (s.messages[id] || []).filter((m) => m.author_id !== me && m.kind !== 'system' && !m.read_by?.[me]);

  // Read receipts for one announcement: who it was for (the captured receipt list, else everyone on shift but the
  // author) and how many of them confirmed.
  function receiptOf(s, c, m) {
    const R = window.BEACON_DATA?.broadcastReceipts ?? window.BEACON_DATA?.receipts;
    const list = Array.isArray(R) ? R : Array.isArray(R?.messages) ? R.messages : null;
    const r = list ? list.find((x) => (x.message_id ?? x.id) === m.id) : R?.[m.id] ?? null;
    const idOf = (x) => (typeof x === 'string' ? x : x?.staff_id ?? x?.id);
    let audience = null;
    if (r && (Array.isArray(r.read) || Array.isArray(r.not_read))) audience = new Set([...(r.read || []), ...(r.not_read || [])].map(idOf).filter(Boolean));
    if (!audience?.size) audience = new Set(s.ops.people.filter((p) => p.on_shift && p.id !== m.author_id).map((p) => p.id));
    if (!audience.size) audience = new Set((c?.member_ids || []).filter((x) => x !== m.author_id));
    audience.delete(m.author_id);
    const read = [...audience].filter((x) => m.read_by?.[x]).length;
    return { read, total: audience.size };
  }

  // Broadcast: "Am citit" stays explicit. Opening the announcements never marks them read (store.js markRead skips
  // the broadcast channel, as the app's useChannelMessages does); each one waits for its own "Am citit".

  // A short wait so "Am citit" shows its spinner the way it does against the server.
  const roundTrip = (fn) => new Promise((r) => setTimeout(r, 320)).then(fn);
  // After a control disappears (an "Am citit" that is done), put the keyboard focus on the first of `selectors`
  // found in `scope`, unless the person has already moved on.
  const refocus = (scope, selectors) =>
    requestAnimationFrame(() => {
      const ae = document.activeElement;
      if (!scope?.isConnected || (ae && ae !== document.body && ae.isConnected && !ae.disabled)) return;
      for (const sel of selectors) {
        const el = typeof sel === 'string' ? scope.querySelector(sel) : typeof sel === 'function' ? sel(scope) : sel;
        if (el?.isConnected) return el.focus();
      }
    });

  // Distance on foot from me, as the dispatcher estimates it when there is no route.
  function distanceTo(me, p) {
    if (!me?.last_gps || !p?.last_gps || p.on_shift === false) return null;
    return Math.round(Math.hypot(me.last_gps.x - p.last_gps.x, me.last_gps.y - p.last_gps.y) * pxToM() * 1.25);
  }

  // A possible extra outcome of sending (api: a timeout after the server may have saved it): hide the copy.
  if (!A.discardMessage)
    A.discardMessage = (channelId, id) =>
      B.setState((s) => {
        const p = { ...s.pending };
        delete p[id];
        return { pending: p, messages: { ...s.messages, [channelId]: (s.messages[channelId] || []).filter((m) => m.id !== id) } };
      });

  // ------------------------------------------------------------------ avatars
  function ChannelAvatar({ s, c, size = 48, dot = true }) {
    const pid = partnerId(c, s.meId);
    if (pid) {
      const p = B.sel.person(s, pid);
      return html`<${Avatar} name=${p?.name ?? pid} dept=${p?.department} size=${size} status=${dot ? statusOf(p) : null} />`;
    }
    if (isBroadcast(c)) return html`<${KindBadge} kind="brand" icon="megaphone" size=${size} />`;
    if (c.kind === 'incident') {
      // A live incident is the one solid glyph in the list; a closed one goes grey.
      const i = incidentInfo(s, c);
      return c.archived
        ? html`<${KindBadge} type=${i.type} kind="neutral" size=${size} />`
        : html`<${KindBadge} type=${i.type} size=${size} solid />`;
    }
    if (c.kind === 'zone') return html`<${KindBadge} kind="neutral" icon="pin" size=${size} />`;
    if (c.kind === 'department') {
      const d = deptOf(c);
      return html`<${KindBadge} kind=${d.kind} icon=${d.icon} size=${size} />`;
    }
    return html`<${KindBadge} kind="coordonare" icon=${c.id === B.COORD_GROUP_ID ? 'headset' : 'users'} size=${size} />`;
  }

  // ------------------------------------------------------------------ the screen
  B.Screens.chat = function ChatScreen() {
    const { meId, open } = B.useStore((x) => ({ meId: x.meId, open: x.openChannel }));
    // Search, filter and scroll survive a visit to a thread; switching identity starts clean (as in the app).
    return html`<div class="scr-chat"><${Chat} key=${meId} open=${open} /></div>`;
  };

  function Chat({ open }) {
    const [ui, setUi] = useState({ query: '', filter: 'all', closed: false, closedAll: false });
    const scrollMemo = useRef(0);
    const returnTo = useRef(null); // the thread just closed: its row takes the focus back
    if (open) returnTo.current = open;
    const set = (patch) => setUi((u) => ({ ...u, ...patch }));
    return open ? html`<${Thread} key=${open} id=${open} />` : html`<${ChannelList} ui=${ui} set=${set} scrollMemo=${scrollMemo} returnTo=${returnTo} />`;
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
  function useListModel(s, ui, selected) {
    const me = s.meId;
    const all = useMemo(() => B.sel.myChannels(s).map((c) => ({ c, cat: category(c, me), title: titleOf(s, c) })), [s.channels, s.messages, s.ops, me]);
    const kinds = new Set(all.map((x) => x.cat));
    const unreadTotal = all.reduce((n, x) => n + (x.c.archived ? 0 : x.c.unread || 0), 0);
    const options = FILTERS.filter((f) => f.value === 'all' || f.value === 'unread' || kinds.has(f.value)).map((f) => (f.value === 'unread' && unreadTotal ? { ...f, n: unreadTotal } : f));
    const filter = options.some((o) => o.value === ui.filter) ? ui.filter : 'all';
    const needle = searchKey(ui.query);
    const single = !['all', 'unread'].includes(filter);

    const searchText = (x) => {
      const i = x.cat === 'incident' ? incidentInfo(s, x.c) : null;
      return `${x.title} ${B.CHANNEL_KIND[x.c.kind]?.label ?? ''} ${x.c.archived ? 'Incidente închise' : ''} ${i?.task?.description ?? ''}`;
    };
    const shown = all.filter((x) => {
      if (filter === 'unread' && (x.c.archived || !x.c.unread) && x.c.id !== selected) return false;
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
    const glow = waiting.length ? 'brand' : hotIncident ? B.kind(incidentInfo(s, hotIncident.c).type) : 'neutral';
    // Tapping the active filter again goes back to "Toate".
    const pickFilter = (v) => (v === filter && v !== 'all' ? 'all' : v);
    return { all, options, filter, needle, waiting, pin, bcRow, groups, closed, nothing, glow, pickFilter };
  }

  function ChannelList({ ui, set, scrollMemo, returnTo }) {
    const s = B.useStore((x) => x);
    const scRef = useRef(null);
    useLayoutEffect(() => {
      const sc = scRef.current;
      if (sc && scrollMemo.current) sc.scrollTop = scrollMemo.current;
      // Back from a thread: focus returns to its row instead of falling to the page.
      const id = returnTo?.current;
      if (!sc || !id) return;
      returnTo.current = null;
      const row = [...sc.querySelectorAll('[data-ch]')].find((el) => el.dataset.ch === id);
      const lost = !document.activeElement || document.activeElement === document.body; // focus went down with the thread
      if (row && lost && !sc.closest('[hidden]')) row.focus({ preventScroll: true });
    }, []);

    const m = useListModel(s, ui);
    const compose = (size) => html`<${IconButton} icon="compose" label="Mesaj nou" variant="card" size=${size} iconSize=${size > 36 ? 20 : 18} onClick=${() => A.openSheet('newdm')} />`;
    return html`<${Screen} title="Chat" kicker=${html`<${Kicker} />`} actions=${compose(42)} barTrailing=${compose(34)} glow=${m.glow} scrollRef=${scRef} onScroll=${(e) => { scrollMemo.current = e.currentTarget.scrollTop; }}>
      <div class="ch-tools">
        <${Search} value=${ui.query} onInput=${(v) => set({ query: v })} placeholder="Caută în conversații" label="Caută conversații" />
        <${Pills} options=${m.options} value=${m.filter} label="Filtrează conversațiile" onChange=${(v) => set({ filter: m.pickFilter(v) })} />
      </div>
      <${ListItems} s=${s} m=${m} ui=${ui} set=${set} />
    </${Screen}>`;
  }

  // Everything under the search and the filters: the announcement to confirm, the sections, the closed fold.
  function ListItems({ s, m, ui, set, selected }) {
    const { needle, filter, waiting, pin, bcRow, groups, closed, nothing } = m;
    const showClosed = ui.closed || !!needle;
    const closedShown = needle || ui.closedAll ? closed : closed.slice(0, CLOSED_MAX);
    const row = (x) => html`<${ChannelRow} key=${x.c.id} s=${s} x=${x} selected=${x.c.id === selected} />`;
    return html`<${B.Fragment}>
      ${s.online === false ? html`<${Notice} kind="warn" icon="server" text="Conexiune întreruptă. Încercăm să ne reconectăm." style="margin-top:12px" />` : null}
      ${pin ? html`<${PinnedAnnouncement} s=${s} c=${pin.c} waiting=${waiting} selected=${pin.c.id === selected} />` : null}
      ${bcRow ? html`<${List} class="ch-list ch-pinned">${row(bcRow)}</${List}>` : null}
      ${groups.filter((g) => g.items.length).map((g, i) =>
        g.title
          ? html`<${Section} key=${g.title} title=${g.title}><${List} class="ch-list">${g.items.map(row)}</${List}></${Section}>`
          : html`<${List} key=${`g${i}`} class="ch-list ch-solo">${g.items.map(row)}</${List}>`,
      )}
      ${closed.length
        ? html`<div class="ch-closed">
            <button type="button" class="ch-fold" aria-expanded=${String(showClosed)} aria-controls="ch-closed-list" onClick=${() => set({ closed: !ui.closed })} disabled=${!!needle}>
              <span class="ch-fold-t">Închise</span><span class="ch-fold-n tnum">${closed.length}</span>
              <${Icon} name="down" size=${20} stroke=${2.2} />
            </button>
            ${showClosed ? html`<${List} class="ch-list" id="ch-closed-list">${closedShown.map(row)}</${List}>` : null}
            ${showClosed && closedShown.length < closed.length
              ? html`<button type="button" class="link ch-more" onClick=${(e) => {
                  // The button goes away with the click; the first row it revealed takes the focus.
                  const box = e.currentTarget.closest('.ch-closed');
                  set({ closedAll: true });
                  refocus(box, [(b) => b.querySelectorAll('.ch-row')[CLOSED_MAX], '.ch-fold']);
                }}>Arată toate (${closed.length})</button>`
              : null}
          </div>`
        : null}
      ${nothing ? html`<${ListEmpty} needle=${needle} filter=${filter} />` : null}
    </${B.Fragment}>`;
  }

  function ListEmpty({ needle, filter }) {
    if (needle) return html`<${Empty} icon="search" title="Niciun rezultat" detail="Încearcă alt nume sau alt canal." />`;
    if (filter === 'unread') return html`<${Empty} icon="checks" kind="ok" title="Niciun mesaj necitit" detail="Ești la zi cu toate conversațiile." />`;
    if (filter === 'direct')
      return html`<${Empty} icon="person" title="Niciun mesaj direct" detail="Scrie-i unui coleg sau unui coordonator.">
        <div class="mt12"><${Button} title="Mesaj nou" icon="compose" size="sm" onClick=${() => A.openSheet('newdm')} /></div>
      </${Empty}>`;
    return html`<${Empty} icon="chat" title="Nicio conversație" detail="Canalele echipei tale apar aici." />`;
  }

  function ChannelRow({ s, x, selected }) {
    const { c, title } = x;
    const last = c.last_message;
    const unread = c.archived ? 0 : c.unread || 0;
    const bc = isBroadcast(c);
    const preview = bc && unread ? `${B.deN(unread, 'anunț', 'anunțuri')} de confirmat` : previewOf(s, c);
    const label = `${title}, ${preview}${c.archived ? ', închis' : unread && !bc ? `, ${B.deN(unread, 'mesaj necitit', 'mesaje necitite')}` : ''}`;
    return html`<button type="button" class=${cx('row ch-row', unread && 'unread', c.archived && 'closed', selected && 'sel')} data-ch=${c.id} aria-label=${label} aria-current=${selected ? 'true' : undefined} onClick=${() => A.goToChannel(c.id)}>
      <${ChannelAvatar} s=${s} c=${c} size=${48} />
      <span class="ch-main">
        <span class="ch-line">
          <span class="ch-title ellipsis">${title}</span>
          ${last ? html`<span class="ch-time tnum">${rowTime(last.created_at)}</span>` : null}
        </span>
        <span class="ch-line">
          <span class="ch-prev ellipsis">${preview}</span>
          ${unread ? html`<span class="ch-count" aria-hidden="true">${unread > 99 ? '99+' : unread}</span>` : null}
        </span>
      </span>
    </button>`;
  }

  // The newest announcement I have not confirmed, with "Am citit" right there.
  function PinnedAnnouncement({ s, c, waiting, selected }) {
    const root = useRef(null);
    const latest = waiting[waiting.length - 1];
    const author = authorName(s, latest.author_id);
    const more = waiting.length - 1;
    // Keyboard users keep their place: the next "Am citit", else the announcements row that replaces the card.
    const ack = () => {
      const list = root.current?.closest('.scroll, [data-ch-list]');
      const had = !!root.current?.contains(document.activeElement);
      return roundTrip(() => A.ack(c.id, latest.id)).then(() => had && refocus(list, ['.ch-pin .ch-ack:not([disabled])', `[data-ch="${c.id}"]`]));
    };
    return html`<section ref=${root} class=${cx('card ch-pin k-brand', selected && 'sel')} aria-label="Anunț de confirmat">
      <button type="button" class="ch-pin-main" data-ch=${c.id} aria-current=${selected ? 'true' : undefined} onClick=${() => A.goToChannel(c.id)} aria-label=${`Deschide anunțurile. ${author}, ${B.clockTime(latest.created_at)}: ${latest.text}`}>
        <${KindBadge} kind="brand" icon="megaphone" size=${40} />
        <span class="grow">
          <span class="ch-pin-k">Anunț nou · ${B.firstName(author)}, ${B.clockTime(latest.created_at)}</span>
          <span class="ch-pin-t">${latest.text}</span>
        </span>
      </button>
      <div class="ch-pin-foot">
        <span class="ch-pin-more">${more > 0 ? (more === 1 ? 'Încă unul de confirmat' : `Încă ${more} de confirmat`) : 'Confirmă că l-ai citit'}</span>
        <${Button} title="Am citit" icon="check" variant="tinted" kind="brand" size="sm" class="ch-ack" label=${`Am citit anunțul de la ${B.firstName(author)}`} onClick=${ack} />
      </div>
    </section>`;
  }

  // ------------------------------------------------------------------ thread
  function sameGroup(a, b, pending) {
    if (!a || !b || a.kind === 'system' || b.kind === 'system' || a.author_id !== b.author_id) return false;
    const trouble = (m) => pending[m.id] === 'failed' || pending[m.id] === 'uncertain';
    if (trouble(a) || trouble(b)) return false;
    return Math.abs(ts(a.created_at) - ts(b.created_at)) < GROUP_MS && B.sameDay(a.created_at, b.created_at);
  }

  // `head`: the header component (the web layout draws its own: no back button, the incident's context).
  function Thread({ id, head: Head = ThreadHead }) {
    const s = B.useStore((x) => x);
    const me = s.meId;
    const c = s.channels[id] ?? null;
    const list = s.messages[id] || [];
    const visible = s.tab === 'chat';
    const bc = isBroadcast(c);
    const dm = !!partnerId(c, me);
    const meP = B.sel.me(s);
    const member = memberOf(c, me);
    const canWrite = !!c && member && !c.archived && (!bc || meP?.role === 'coordinator');
    const lastMine = findLast(list, (m) => m.author_id === me && m.kind !== 'system');
    const busy = lastMine ? s.pending[lastMine.id] === 'sending' : false;

    const root = useRef(null);
    const head = useRef(null);
    const sc = useRef(null);
    const inner = useRef(null);
    const stick = useRef(true);
    const prevLast = useRef(undefined);
    const mountedAt = useRef(B.now()).current;
    const [away, setAway] = useState(false);
    const [unseen, setUnseen] = useState(0);
    const lastId = list[list.length - 1]?.id ?? null;

    const toBottom = (smooth) => {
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
      if (list.some((m) => m.author_id !== me && !m.read_by?.[me])) A.markRead(id);
    }, [visible, lastId, id]);

    useEffect(() => { root.current?.focus({ preventScroll: true }); }, []);

    const onScroll = (e) => {
      const el = e.currentTarget;
      const gap = el.scrollHeight - el.scrollTop - el.clientHeight;
      stick.current = gap < 56;
      const a = gap > 260;
      if (a !== away) setAway(a);
      if (stick.current && unseen) setUnseen(0);
    };

    const names = useMemo(() => {
      const ids = [...new Set(list.filter((m) => m.kind !== 'system').map((m) => m.author_id))];
      const byFirst = {};
      for (const a of ids) (byFirst[B.firstName(authorName(s, a))] ||= []).push(a);
      const out = {};
      for (const a of ids) {
        const full = authorName(s, a);
        const first = B.firstName(full);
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
      if (!prev || !B.sameDay(prev.created_at, m.created_at)) items.push(html`<${DayDivider} key=${`d-${m.id}`} iso=${m.created_at} />`);
      const fresh = ts(m.created_at) > mountedAt;
      const alert = zoneAlert(m);
      if (alert) {
        items.push(html`<${ZoneAlert} key=${m.id} a=${alert} m=${m} fresh=${fresh} />`);
      } else if (m.kind === 'system') {
        // Consecutive system lines of one day read as one run of events.
        const run = [m];
        while (list[i + 1]?.kind === 'system' && !zoneAlert(list[i + 1]) && B.sameDay(list[i + 1].created_at, m.created_at)) run.push(list[++i]);
        items.push(html`<${SystemRun} key=${m.id} run=${run} fresh=${fresh} />`);
      } else if (bc) {
        items.push(html`<${Announcement} key=${m.id} s=${s} c=${c} m=${m} fresh=${fresh} canRetry=${canWrite && !busy} />`);
      } else {
        items.push(html`<${Message} key=${m.id} s=${s} c=${c} m=${m} start=${!sameGroup(m, prev, s.pending)} end=${!sameGroup(m, next, s.pending)} dm=${dm} last=${m === lastMine} name=${names[m.author_id]} fresh=${fresh} canRetry=${canWrite && !busy} />`);
      }
    }

    const back = () => A.closeChannel();
    return html`<div class=${cx('th', bc && 'th-bc')} ref=${root} tabindex="-1" role="region" aria-label=${`Conversație: ${titleOf(s, c)}`} onKeyDown=${(e) => { if (e.key === 'Escape' && !e.defaultPrevented) back(); }}>
      <${Head} s=${s} c=${c} onBack=${back} headRef=${head} />
      <div class="th-body">
        <div class="th-scroll" ref=${sc} onScroll=${onScroll}>
          <div class="th-list" ref=${inner} role="log" aria-live="polite" aria-relevant="additions" aria-label="Mesaje">
            ${s.online === false ? html`<${Notice} kind="warn" icon="server" text="Mesajele nu se pot actualiza momentan." style="margin:8px 0 4px" />` : null}
            ${items.length
              ? items
              : html`<div class="th-empty"><${Empty} icon=${!c ? 'info' : bc ? 'megaphone' : 'chat'} kind=${bc ? 'brand' : 'neutral'} title=${c ? 'Încă nu sunt mesaje' : 'Conversația nu mai e disponibilă'} detail=${c && canWrite ? 'Scrie primul mesaj.' : null} /></div>`}
          </div>
        </div>
        ${away
          ? html`<button type="button" class="th-jump" aria-label=${unseen ? `${unseen} ${unseen === 1 ? 'mesaj nou' : 'mesaje noi'}. Mergi la ultimul mesaj` : 'Mergi la ultimul mesaj'} onClick=${() => { stick.current = true; setUnseen(0); toBottom(true); }}>
              <${Icon} name="down" size=${22} stroke=${2.2} />
              ${unseen ? html`<span class="th-jump-n tnum">${unseen}</span>` : null}
            </button>`
          : null}
      </div>
      ${c
        ? html`<div class="th-foot">
            ${canWrite
              ? html`<${Composer} key=${`${me}|${id}`} id=${id} me=${me} broadcast=${bc} busy=${busy} onSend=${() => { stick.current = true; }} />`
              : html`<${ReadOnly} c=${c} bc=${bc} member=${member} />`}
          </div>`
        : null}
    </div>`;
  }

  // What a thread's header says: the title, the line under it, and the task behind an incident I can open.
  function headInfo(s, c) {
    const me = s.meId;
    let title = titleOf(s, c);
    let sub = null;
    let task = null;
    if (c && c.kind === 'incident') {
      const i = incidentInfo(s, c);
      const t = i.task;
      title = B.kindMeta(i.type).label;
      const role = t ? B.sel.roleOn(t, me) : null;
      const status = c.archived || t?.status === 'rezolvat' ? 'Rezolvat' : t?.status === 'in_coada' ? 'În coadă' : role === 'worker' ? B.STEPS[B.sel.step(s, t)]?.label ?? 'Asignat' : 'Asignat';
      // A long zone name gives way; the status always shows.
      sub = i.zone
        ? html`<span class="ellipsis">${i.zone}</span><span class="th-st" aria-hidden="true">·</span><span class="th-st">${status}</span>`
        : status;
      if (t && !c.archived && B.sel.myTasks(s).some((x) => x.id === t.id)) task = t;
    } else if (c && partnerId(c, me)) {
      const p = B.sel.person(s, partnerId(c, me));
      const st = statusOf(p);
      sub = p
        ? html`<span class="th-dot" style=${{ background: B.STATUS_COLOR[st] }} aria-hidden="true"></span><span class="ellipsis">${B.STATUS[st]?.label ?? ''} · ${roleShort(p)}</span>`
        : null;
    } else if (isBroadcast(c)) sub = 'Pentru tot staff-ul, de la coordonatori';
    else if (c) sub = B.deN(c.member_ids?.length ?? 0, 'membru', 'membri');
    return { title, sub, task };
  }

  function ThreadHead({ s, c, onBack, headRef }) {
    const { title, sub, task } = headInfo(s, c);
    return html`<header class="th-head" ref=${headRef}>
      <${IconButton} icon="left" label="Înapoi la conversații" variant="plain" size=${40} iconSize=${24} onClick=${onBack} />
      ${c ? html`<${ChannelAvatar} s=${s} c=${c} size=${38} dot=${false} />` : null}
      <div class="th-id">
        <h1 class="th-title">${title}</h1>
        ${sub ? html`<div class="th-sub">${sub}</div>` : null}
      </div>
      ${task ? html`<${Button} title="Sarcina" icon="task" variant="secondary" size="xs" class="th-act" label="Deschide sarcina" onClick=${() => A.focus(task.id)} />` : null}
    </header>`;
  }

  const DayDivider = ({ iso }) => html`<div class="day-div" role="separator" aria-label=${dayLabel(iso)}><span>${dayLabel(iso)}</span></div>`;

  const ZoneAlert = ({ a, m, fresh }) => html`<div class=${cx('msg-alert', `k-${a.kind}`, fresh && 'msg-in')} role="note" aria-label=${`Alertă: ${a.title}`}>
    <${KindBadge} kind=${a.kind} icon=${a.icon} size=${34} solid />
    <div class="al-body">
      <p class="al-head"><span class="al-t">${a.title}</span><span class="al-time tnum">${B.clockTime(m.created_at)}</span></p>
      ${a.detail ? html`<p class="al-d">${a.detail}</p>` : null}
    </div>
  </div>`;

  // A run of system events (the dispatcher's assignments, escalations, closing). Long runs fold to their first line;
  // the time shows once per minute.
  function SystemRun({ run, fresh }) {
    const [open, setOpen] = useState(false);
    const folded = run.length > 2 && !open;
    const shown = folded ? run.slice(0, 1) : run;
    return html`<div class=${cx('msg-sys', fresh && 'msg-in')}>
      ${shown.map((m, i) => {
        const { icon, text } = cleanSystem(m.text);
        const time = B.clockTime(m.created_at);
        const showTime = i === 0 || time !== B.clockTime(shown[i - 1].created_at);
        return html`<p key=${m.id} class="sys-t"><${Icon} name=${icon} size=${14} stroke=${2} class="sys-ic" />${text}${showTime ? html`<span class="sys-time tnum"> · ${time}</span>` : null}</p>`;
      })}
      ${run.length > 2
        ? html`<button type="button" class="sys-more" aria-expanded=${String(open)} onClick=${() => setOpen((v) => !v)}>
            ${open ? 'Mai puține evenimente' : `Încă ${B.deN(run.length - 1, 'eveniment', 'evenimente')}`}<${Icon} name="down" size=${15} stroke=${2.2} />
          </button>`
        : null}
    </div>`;
  }

  function Message({ s, c, m, start, end, dm, last, name, fresh, canRetry }) {
    const me = s.meId;
    const st = s.pending[m.id];
    if (m.author_id === me) {
      return html`<div class=${cx('msg mine', start && 'start', fresh && 'msg-in')}>
        <div class="msg-col">
          <div class=${cx('bubble selectable', !start && 'join', (st === 'failed' || st === 'uncertain') && 'trouble')}>${m.text}</div>
          ${end || st ? html`<${Delivery} s=${s} c=${c} m=${m} last=${last} dm=${dm} canRetry=${canRetry} />` : null}
        </div>
      </div>`;
    }
    const p = B.sel.person(s, m.author_id);
    const full = authorName(s, m.author_id);
    // The role tells people apart; where everyone shares it (a department's channel, the coordinators' group) it
    // is left out.
    const deptChannel = c?.kind === 'department' ? deptOf(c).id : null;
    const sameDept = deptChannel && p?.role !== 'coordinator' && p?.department === deptChannel;
    const role = p && !sameDept && !(p.role === 'coordinator' && coordsOnly(s, c)) ? roleShort(p) : '';
    return html`<div class=${cx('msg theirs', start && 'start', dm && 'dm', fresh && 'msg-in')}>
      ${dm ? null : html`<span class="msg-av">${start ? html`<${Avatar} name=${full} dept=${p?.department} size=${32} style=${{ fontSize: 13 }} />` : null}</span>`}
      <div class="msg-col">
        ${start && !dm
          ? html`<div class="msg-who"><span class="who">${name ?? B.firstName(full)}</span>${role ? html`<span class="role">${role}</span>` : null}<span class="when tnum">${B.clockTime(m.created_at)}</span></div>`
          : null}
        <div class=${cx('bubble selectable', !start && 'join')}>${m.text}</div>
        ${dm && end ? html`<div class="msg-meta tnum">${B.clockTime(m.created_at)}</div>` : null}
      </div>
    </div>`;
  }

  // Under my messages: the time, and under the last one how far it got (Se trimite… → Trimis → Citit).
  function Delivery({ s, c, m, last, dm, canRetry = true }) {
    const st = s.pending[m.id];
    if (st === 'failed' || st === 'uncertain') {
      const uncertain = st === 'uncertain';
      // Retry only while the conversation still takes messages and nothing else is on its way (as in the app).
      const action = uncertain || canRetry;
      return html`<div class=${cx('msg-meta', uncertain ? 'k-warn' : 'k-crit', 'trouble')} role="status">
        <${Icon} name="alert" size=${15} stroke=${2} />
        <span>${uncertain ? 'Trimitere neconfirmată' : 'Nu s-a trimis'}</span>
        ${action
          ? html`<span aria-hidden="true">·</span>
              <button type="button" class="meta-btn" onClick=${() => (uncertain ? A.discardMessage(c.id, m.id) : A.retry(c.id, m.id))}>${uncertain ? 'Ascunde' : 'Reîncearcă'}</button>`
          : null}
      </div>`;
    }
    const time = B.clockTime(m.created_at);
    if (!last) return html`<div class="msg-meta tnum">${time}</div>`;
    if (st === 'sending') return html`<div class="msg-meta" aria-live="polite"><span class="mini-spin" aria-hidden="true"></span><span>Se trimite…</span></div>`;
    const readers = Object.keys(m.read_by || {}).filter((x) => x !== s.meId && x !== m.author_id).length;
    const label = !readers ? 'Trimis' : dm ? 'Citit' : `Citit de ${readers}`;
    return html`<div class="msg-meta tnum" aria-live="polite">
      <span>${time}</span><span aria-hidden="true">·</span>
      <${Icon} name=${readers ? 'checks' : 'check'} size=${15} stroke=${2} />
      <span>${label}</span>
    </div>`;
  }

  // One announcement: who, when, the text, how many confirmed, and my "Am citit".
  function Announcement({ s, c, m, fresh, canRetry }) {
    const me = s.meId;
    const mine = m.author_id === me;
    const p = B.sel.person(s, m.author_id);
    const name = authorName(s, m.author_id);
    const acked = mine || !!m.read_by?.[me];
    const st = s.pending[m.id];
    const [failed, setFailed] = useState(false);
    const card = useRef(null);
    const { read, total } = receiptOf(s, c, m);
    // The keyboard moves on to the next announcement waiting for "Am citit", else stays on this card.
    const ack = () => {
      const had = !!card.current?.contains(document.activeElement);
      return roundTrip(() => {
        try {
          A.ack(c.id, m.id);
          setFailed(false);
          if (had) refocus(card.current?.closest('.th-list'), ['.ann.todo .ch-ack:not([disabled])', card.current]);
        } catch (e) {
          setFailed(true);
        }
      });
    };
    let status;
    if (mine && (st === 'sending' || st === 'failed' || st === 'uncertain')) status = html`<${Delivery} s=${s} c=${c} m=${m} last=${true} dm=${false} canRetry=${canRetry} />`;
    else
      status = html`<span class="ann-rc">
        <span aria-hidden="true"><${Ring} value=${total ? read / total : 0} size=${22} stroke=${3} kind="brand" /></span>
        <span class="tnum">Citit de ${read} din ${total}</span>
      </span>`;
    return html`<article ref=${card} tabindex="-1" class=${cx('ann k-brand', !acked && 'todo', fresh && 'msg-in')} aria-label=${`Anunț de la ${name}, ${B.clockTime(m.created_at)}${acked ? '' : ', neconfirmat'}`}>
      <header class="ann-head">
        <${Avatar} name=${name} dept=${p?.department} size=${38} />
        <div class="grow">
          <div class="ann-name ellipsis">${name}${mine ? html`<span class="ann-you"> · tu</span>` : null}</div>
          <div class="ann-role ellipsis">${roleLong(p)}</div>
        </div>
        <span class="ann-time tnum">${B.clockTime(m.created_at)}</span>
      </header>
      <p class="ann-text selectable">${m.text}</p>
      ${failed ? html`<${Notice} kind="crit" icon="alert" text="Confirmarea nu s-a trimis. Încearcă din nou." style="margin-top:12px" />` : null}
      <footer class="ann-foot">
        ${status}
        ${mine
          ? null
          : acked
            ? html`<span class="ann-ok"><${Icon} name="checks" size=${17} stroke=${2} />Ai confirmat</span>`
            : html`<${Button} title="Am citit" icon="check" variant="tinted" kind="brand" size="sm" class="ch-ack" label=${`Am citit anunțul de la ${B.firstName(name)}`} onClick=${ack} />`}
      </footer>
    </article>`;
  }

  // Rounded field that grows to four lines; Enter sends, Shift+Enter adds a line.
  function Composer({ id, me, broadcast, busy, onSend }) {
    const key = `${me}|${id}`;
    const [text, setText] = useState(() => drafts.get(key) || '');
    const ta = useRef(null);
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
      onSend?.();
      A.send(id, text.trim().slice(0, MAX_LEN));
      setText('');
      drafts.delete(key);
      ta.current?.focus();
    };
    return html`<div class="cmp">
      <div class="cmp-field">
        <textarea ref=${ta} rows="1" class="cmp-input" value=${text} maxlength=${MAX_LEN} placeholder=${broadcast ? 'Scrie un anunț…' : 'Scrie un mesaj…'} aria-label=${broadcast ? 'Anunț' : 'Mesaj'}
          onInput=${(e) => setText(e.currentTarget.value)}
          onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); send(); } }}></textarea>
        <button type="button" class="cmp-send" disabled=${!can} aria-label=${broadcast ? 'Trimite anunțul' : 'Trimite'} onClick=${send}>
          <${Icon} name="send" size=${20} stroke=${2.3} />
        </button>
      </div>
    </div>`;
  }

  function ReadOnly({ c, bc, member }) {
    const [icon, text] = c.archived
      ? ['lock', 'Incidentul e închis. Conversația rămâne doar pentru citit.']
      : bc
        ? ['megaphone', 'Doar coordonatorii scriu aici. Confirmă fiecare anunț cu „Am citit”.']
        : !member
          ? ['lock', 'Doar membrii canalului pot trimite mesaje.']
          : ['lock', 'Nu poți scrie în această conversație.'];
    return html`<div class="cmp-note" role="note"><${Icon} name=${icon} size=${18} stroke=${1.9} /><span>${text}</span></div>`;
  }

  // ------------------------------------------------------------------ parts the web layout composes (js/web/chat.js)
  B.ChatParts = {
    useListModel, ListItems, ChannelAvatar, Thread, headInfo,
    isBroadcast, partnerId, incidentInfo, titleOf, waitingAcks, receiptOf, statusOf, roleLong, roleShort, authorName, distanceTo,
  };

  // ------------------------------------------------------------------ sheet: Mesaj nou
  B.Sheets.newdm = function NewDmSheet({ open, onClose }) {
    const { people, meId } = B.useStore((x) => ({ people: x.ops.people, meId: x.meId }));
    const [q, setQ] = useState('');
    const [busy, setBusy] = useState(null);
    const [error, setError] = useState(false);
    useEffect(() => {
      if (open) return;
      const t = setTimeout(() => { setQ(''); setBusy(null); setError(false); }, 280);
      return () => clearTimeout(t);
    }, [open]);

    const me = people.find((p) => p.id === meId) ?? null;
    const others = people.filter((p) => p.id !== meId);
    const byShift = (a, b) => (b.on_shift ? 1 : 0) - (a.on_shift ? 1 : 0) || String(a.name ?? '').localeCompare(String(b.name ?? ''), 'ro');
    const needle = searchKey(q);
    const found = needle ? others.filter((p) => searchKey(`${p.name} ${roleLong(p)} ${B.deptMeta(p.department).name} ${p.zone_name ?? ''}`).includes(needle)).sort(byShift) : [];
    const sections = needle
      ? [{ title: found.length ? B.deN(found.length, 'coleg', 'colegi') : null, people: found }]
      : [
          { title: 'Coordonatori', people: others.filter((p) => p.role === 'coordinator').sort(byShift) },
          me && me.role !== 'coordinator' ? { title: 'Departamentul tău', people: others.filter((p) => p.role !== 'coordinator' && p.department === me.department).sort(byShift) } : null,
          { title: 'Toți', people: [...others].sort(byShift) },
        ].filter((x) => x && x.people.length);

    const pick = (p) => {
      if (busy) return;
      setBusy(p.id);
      setError(false);
      setTimeout(() => {
        try {
          onClose?.();
          A.dm(p.id);
        } catch (e) {
          setBusy(null);
          setError(true);
        }
      }, 240);
    };

    return html`<${Sheet} open=${open} onClose=${onClose} title="Mesaj nou" tall>
      <div class="sh-newdm">
        <div class="nd-search"><${Search} value=${q} onInput=${setQ} placeholder="Nume, departament sau zonă" label="Caută un coleg" /></div>
        ${error ? html`<${Notice} kind="crit" icon="alert" text="Conversația nu s-a putut deschide. Încearcă din nou." style="margin-top:12px" />` : null}
        ${sections.map((sec, i) => html`<div key=${sec.title ?? i}>
          ${sec.title ? html`<div class="sec"><h2>${sec.title}</h2></div>` : html`<div class="nd-gap"></div>`}
          <${List}>
            ${sec.people.map((p) => {
              const detail = [p.coordinator_level === 'head' ? roleLong(p) : roleShort(p), p.zone_name, p.on_shift === false && 'În afara turei'].filter(Boolean).join(' · ');
              const d = distanceTo(me, p);
              return html`<${Row} key=${`${sec.title}-${p.id}`} lead=${html`<${Avatar} name=${p.name} dept=${p.department} size=${42} status=${statusOf(p)} />`}
                title=${p.name} sub=${detail} end=${d != null ? html`<span class="nd-dist tnum">${B.dist(d).join(' ')}</span>` : null}
                busy=${busy === p.id} chevron=${false} label=${`${p.name}, ${detail}${d != null ? `, la ${B.dist(d).join(' ')}` : ''}, ${B.STATUS[statusOf(p)]?.label ?? ''}`} onClick=${() => pick(p)} />`;
            })}
          </${List}>
        </div>`)}
        ${needle && !found.length ? html`<${Empty} icon="person" title="Niciun coleg găsit" detail="Încearcă alt nume, departament sau zonă." />` : null}
      </div>
    </${Sheet}>`;
  };
})();

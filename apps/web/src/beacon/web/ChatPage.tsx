"use client";
// Web page: Chat (design/beacon-redesign/js/web/chat.js). Two panes side by side: the conversation list (title,
// search, filters, sections) and the open conversation (header, messages in a readable column, composer). On a very
// wide window a third column shows what the conversation is about (web/chat/Info.tsx). Everything is composed from
// the phone screen's parts (screens/ChatScreen.tsx); only the layout is new. Styles: css/web-chat.css.
import { useEffect, useLayoutEffect, useRef, useState, type ReactNode, type UIEvent } from "react";
import { deN, kindOf, noEmoji } from "../labels.ts";
import { actions, getState, sel, useStore } from "../store.ts";
import { Avatar, Button, Chip, Icon, IconButton, KindBadge, Kicker, List, Pills, Row, Search, cx } from "../ui.tsx";
import { ChannelAvatar, ListItems, Thread, headInfo, incidentInfo, isBroadcast, titleOf, useListModel, waitingAcks, type HeadProps, type ListUi } from "../screens/ChatScreen.tsx";
import { useViewport } from "./kit.tsx";
import { Info, crewLabel, crewOf, isDone } from "./chat/Info.tsx";

// From this window width up there is room for the details column next to a full-width thread.
const INFO_MIN = 1700;
const finePointer = () => !!window.matchMedia?.("(hover: hover) and (pointer: fine)").matches;

export function ChatPage({ active }: { active: boolean }) {
  const meId = useStore((x) => x.meId);
  // Search and filter start clean for another account, as on the phone.
  return <WebChat key={meId} active={active} />;
}

function WebChat({ active }: { active: boolean }) {
  const open = useStore((x) => x.openChannel);
  const { w } = useViewport();
  const root = useRef<HTMLDivElement | null>(null);
  const wide = w >= INFO_MIN;

  // Classic scrollbars take room, overlay ones do not: the panes pad for whichever this browser draws.
  useLayoutEffect(() => {
    const sc = root.current?.querySelector<HTMLElement>(".wc-list-scroll");
    if (sc && root.current) root.current.style.setProperty("--wc-sb", `${Math.max(0, sc.offsetWidth - sc.clientWidth)}px`);
  }, []);

  // Opening a conversation puts the cursor in the composer (pointer devices only: a touch keyboard would jump up);
  // closing it with Escape hands the focus back to its row.
  const prev = useRef<string | null>(null);
  useEffect(() => {
    const was = prev.current;
    prev.current = open;
    if (!active || was === open) return undefined;
    const id = requestAnimationFrame(() => {
      const el = root.current;
      if (!el || getState().sheet) return;
      if (open) {
        if (finePointer()) el.querySelector<HTMLElement>(".wc-thread .cmp-input")?.focus({ preventScroll: true });
      } else if (was) {
        const ae = document.activeElement;
        const row = [...el.querySelectorAll<HTMLElement>(".wc-list [data-ch]")].find((x) => x.dataset.ch === was);
        if (row && (!ae || ae === document.body || !ae.isConnected)) row.focus({ preventScroll: true });
      }
    });
    return () => cancelAnimationFrame(id);
  }, [open, active]);

  // "Mesaj nou" on a computer: the dialog opens with the cursor in its search field, ready for a name (the sheet
  // takes the focus first; a touch screen keeps it there so the keyboard does not jump up).
  const newDm = useStore((x) => x.sheet?.name === "newdm");
  useEffect(() => {
    if (!newDm || !finePointer()) return undefined;
    const t = setTimeout(() => {
      const field = document.querySelector<HTMLInputElement>(".app.web .sheet .sh-newdm .search input");
      const sheet = field?.closest(".sheet");
      const ae = document.activeElement;
      if (field && sheet && (!ae || ae === document.body || ae === sheet || !sheet.contains(ae))) field.focus({ preventScroll: true });
    }, 140);
    return () => clearTimeout(t);
  }, [newDm]);

  return (
    <div className="wc scr-chat" ref={root}>
      <ListPane open={open} />
      <section className="wc-main">
        {open
          ? <div className={cx("wc-conv", wide && "has-info")}>
              <div className="wc-thread"><Thread key={open} id={open} head={WebHead} /></div>
              {wide ? <Info key={open} id={open} /> : null}
            </div>
          : <EmptyPane />}
      </section>
    </div>
  );
}

// ------------------------------------------------------------------ left: the conversation list
function ListPane({ open }: { open: string | null }) {
  const s = useStore((x) => x);
  const [ui, setUi] = useState<ListUi>({ query: "", filter: "all", closed: false, closedAll: false });
  const set = (patch: Partial<ListUi>) => setUi((u) => ({ ...u, ...patch }));
  const m = useListModel(s, ui, open);
  const head = useRef<HTMLElement | null>(null);
  const [stuck, setStuck] = useState(false);
  const onScroll = (e: UIEvent<HTMLDivElement>) => {
    const el = e.currentTarget;
    // The list only ever scrolls up and down (a script or a focus jump could still nudge it sideways).
    if (el.scrollLeft) el.scrollLeft = 0;
    const on = el.scrollTop > (head.current?.offsetHeight ?? 80) - 2;
    if (on !== stuck) setStuck(on);
  };
  return (
    <aside className="wc-list" aria-label="Conversații">
      <div className="wc-list-scroll" data-ch-list="" onScroll={onScroll}>
        <div className={cx("glow wc-glow", `k-${m.glow}`)} aria-hidden="true" />
        <header className="wc-list-head" ref={head}>
          <div className="head-kicker"><Kicker /></div>
          <h1 className="t-large">Chat</h1>
        </header>
        <div className={cx("wc-tools", stuck && "stuck")}>
          <div className="grow"><Search value={ui.query} onInput={(v) => set({ query: v })} placeholder="Caută în conversații" label="Caută conversații" /></div>
          <span className="wc-compose-tip" title="Mesaj nou"><IconButton icon="compose" label="Mesaj nou" variant="card" size={44} iconSize={20} className="wc-compose" onClick={() => actions.openSheet("newdm")} /></span>
        </div>
        <PillRow>
          <Pills options={m.options} value={m.filter} label="Filtrează conversațiile" onChange={(v) => set({ filter: m.pickFilter(v) })} />
        </PillRow>
        <div className="wc-items"><ListItems s={s} m={m} ui={ui} set={set} selected={open} /></div>
      </div>
    </aside>
  );
}

// The filter pills stay on one line; the arrow at the edge (or a sideways swipe) reaches the rest. The wheel is left
// alone: over this row it scrolls the list like anywhere else in the pane.
function PillRow({ children }: { children: ReactNode }) {
  const box = useRef<HTMLDivElement | null>(null);
  const [edge, setEdge] = useState({ l: false, r: false });
  const row = () => box.current?.querySelector<HTMLElement>(".pills") ?? null;
  const measure = () => {
    const el = row();
    if (!el) return;
    const l = el.scrollLeft > 4;
    const r = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
    setEdge((e) => (e.l === l && e.r === r ? e : { l, r }));
  };
  useEffect(() => {
    const el = row();
    if (!el) return undefined;
    measure();
    // A pill reached with Tab comes fully into view, clear of the arrows. Keyboard focus only: moving the row under
    // a pointer between press and release would lose the click.
    const reveal = (e: FocusEvent) => {
      const pill = (e.target as HTMLElement | null)?.closest?.(".pill");
      if (!pill || !pill.matches(":focus-visible") || el.scrollWidth <= el.clientWidth) return;
      const r = pill.getBoundingClientRect();
      const b = el.getBoundingClientRect();
      const pad = 76;
      if (r.left < b.left + pad) el.scrollLeft -= b.left + pad - r.left;
      else if (r.right > b.right - pad) el.scrollLeft += r.right - (b.right - pad);
    };
    el.addEventListener("scroll", measure, { passive: true });
    el.addEventListener("focusin", reveal);
    const ro = typeof ResizeObserver === "undefined" ? null : new ResizeObserver(measure);
    ro?.observe(el);
    return () => { el.removeEventListener("scroll", measure); el.removeEventListener("focusin", reveal); ro?.disconnect(); };
  }, []);
  useEffect(measure);
  const go = (d: number) => row()?.scrollBy({ left: d * 180, behavior: "smooth" });
  // The arrows are a pointer shortcut; the keyboard reaches every pill with Tab, which scrolls it into view.
  const arrow = (side: string, d: number) => (
    <button type="button" className={`wc-pills-go ${side}`} tabIndex={-1} aria-hidden="true" onClick={() => go(d)}>
      <Icon name={d < 0 ? "left" : "right"} size={16} stroke={2.2} />
    </button>
  );
  return (
    <div className={cx("wc-pills", edge.l && "more-l", edge.r && "more-r")} ref={box}>
      {children}
      {edge.l ? arrow("l", -1) : null}
      {edge.r ? arrow("r", 1) : null}
    </div>
  );
}

// ------------------------------------------------------------------ right: thread header (no back button)
// One header for every width: where the details column shows (wide windows) it leaves the incident's context and
// the task shortcut to that column.
function WebHead({ s, c, headRef }: HeadProps) {
  const { w } = useViewport();
  const withContext = w < INFO_MIN;
  const { title, sub, task } = headInfo(s, c);
  const inc = c?.kind === "incident" ? incidentInfo(s, c) : null;
  const t = inc?.task ?? null;
  const crew = crewOf(t);
  return (
    <header className="th-head wc-head" ref={headRef}>
      <div className="wc-head-row">
        {c ? <ChannelAvatar s={s} c={c} size={42} dot={false} /> : null}
        <div className="th-id">
          <h1 className="th-title">{title}</h1>
          {sub ? <div className="th-sub">{sub}</div> : null}
        </div>
        {task && withContext ? <Button title="Deschide sarcina" icon="task" variant="secondary" size="sm" className="th-act" onClick={() => actions.focus(task.id)} /> : null}
      </div>
      {withContext && t
        ? <div className={`wc-ctx k-${kindOf(t.type)}`} role="note" aria-label="Despre incident">
            {isDone(c, t)
              ? <Chip label="Rezolvat" kind="ok" icon="check" />
              : t.priority === "urgent"
                ? <Chip label="Urgent" kind="crit" dot live />
                : <Chip label="Normal" tone="plain" />}
            <p className="wc-ctx-d ellipsis">{noEmoji(t.description)}</p>
            {crew.length
              ? <span className="wc-ctx-crew">
                  <span className="avs" aria-hidden="true">{crew.slice(0, 4).map((a) => <Avatar key={a.staff_id} name={a.name} dept={a.department} size={28} />)}</span>
                  <span>{crewLabel(crew.length)}</span>
                </span>
              : null}
          </div>
        : null}
    </header>
  );
}

// ------------------------------------------------------------------ right: nothing open
function EmptyPane() {
  const s = useStore((x) => x);
  const mine = sel.myChannels(s);
  const task = sel.task(s);
  const inc = mine.find((c) => c.id === task?.channel_id && !c.archived) ?? mine.find((c) => c.kind === "incident" && !c.archived) ?? null;
  const bc = mine.find((c) => isBroadcast(c)) ?? null;
  const waiting = bc ? waitingAcks(s, bc.id).length : 0;
  const coord = sel.me(s)?.role === "coordinator";
  return (
    <div className="wc-empty">
      <div className="wc-empty-in">
        <KindBadge kind="neutral" icon="chat" size={64} />
        <h2 className="t-title2">Alege o conversație</h2>
        <p className="t-callout c-2">Deschide una din listă sau pornește de aici.</p>
        <List className="wc-short">
          {inc
            ? <Row lead={<ChannelAvatar s={s} c={inc} size={40} />} title={titleOf(s, inc)}
                sub={inc.id === task?.channel_id ? "Conversația sarcinii tale" : "Incident în desfășurare"} badge={inc.unread} inset={70} onClick={() => actions.goToChannel(inc.id)} />
            : null}
          {bc
            ? <Row icon="megaphone" kind="brand" title="Anunțuri"
                sub={waiting ? `${deN(waiting, "anunț", "anunțuri")} de confirmat` : coord ? "Scrie un anunț pentru tot staff-ul" : "Toate anunțurile sunt confirmate"} badge={waiting} onClick={() => actions.goToChannel(bc.id)} />
            : null}
          <Row icon="compose" neutral title="Mesaj nou" sub="Scrie-i unui coleg sau unui coordonator" onClick={() => actions.openSheet("newdm")} />
        </List>
      </div>
    </div>
  );
}

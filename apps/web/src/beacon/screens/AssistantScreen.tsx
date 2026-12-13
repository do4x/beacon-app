"use client";

import type { MouseEvent, RefObject, UIEvent } from "react";
import { useState, useEffect, useRef } from "react";
import { kindOf, kindMeta, STATUS, firstName, fmtNum, deN } from "../labels.ts";
import { getState, useStore, sel, actions } from "../store.ts";
import { buzz } from "../buzz.ts";
import { cx, Icon, Notice, Screen, Kicker } from "../ui.tsx";
import type { Person, Turn, State, Receipt as ReceiptData } from "../types.ts";

const UNAVAILABLE = 'Asistentul AI nu e disponibil'; // how the server's answer starts without its API key
const UNAVAILABLE_NOTICE = 'Asistentul nu e pornit pe server: lipsește cheia ANTHROPIC_API_KEY. Restul aplicației merge normal.';
export const COPY = {
  introTitle: 'Cu ce te pot ajuta, {firstName}?',
  placeholder: 'Întreabă sau cere ceva…',
  newConversation: 'Conversație nouă',
  openAction: 'Deschide',
  timeout: 'Asistentul a răspuns prea greu. Încearcă din nou.',
};

// ------------------------------------------------------------------ text helpers
const norm = (t: string) => t.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
const cap = (t: string) => (t ? t[0].toUpperCase() + t.slice(1) : t);
// No emoji in the UI: the server's channel names and receipt summaries start with one (an alarm light, a pin).
const clean = (t: string) => t.replace(/[\p{Extended_Pictographic}\u{FE0F}\u{200D}\u{20E3}]/gu, '').replace(/[ \t]{2,}/g, ' ').replace(/^[ \t]+|[ \t]+$/gm, '');
// A short proper name stays on one line ("Central Stage"), so a narrow card breaks after the separator.
const keep = (t: string) => (t.length <= 22 ? t.replace(/ /g, '\u00a0') : t);

// ------------------------------------------------------------------ what to ask
// Up to four questions that make sense right now for my role, each with a grey line of live context.
function suggestions(s: State, me: Person | null) {
  const task = sel.task(s);
  const mine = sel.myTasks(s);
  const open = s.ops.tasks.filter((t) => t.status !== 'rezolvat');
  const urgent = open.filter((t) => t.priority === 'urgent').length;
  const free = (dept?: string) => {
    const n = s.ops.people.filter((p) => p.id !== s.meId && p.role !== 'coordinator' && (!dept || p.department === dept) && p.available && p.status === 'liber').length;
    return n ? `${n} ${n === 1 ? 'liber' : 'liberi'} acum` : 'Nimeni liber acum';
  };
  const unread = sel.myChannels(s).filter((c) => c.unread);
  const unreadN = unread.reduce((n, c) => n + (c.unread ?? 0), 0);
  const peak = Math.max(0, ...s.heat.hotspots.map((h) => h.max));
  const chatN = task?.channel_id ? sel.unreadIn(s, task.channel_id) : 0;
  const coordinator = me?.role === 'coordinator';
  const working = mine.some((t) => sel.roleOn(t, s.meId) === 'worker');
  const paused = me?.status === 'pauza';
  const all = [
    ...(coordinator
      ? [
          { q: 'Ce sarcini active avem?', icon: 'queue', hint: `${open.length} active · ${urgent} ${urgent === 1 ? 'urgentă' : 'urgente'}` },
          { q: 'Cine e liber la Medical lângă Arena?', icon: 'users', hint: free('medical') },
          { q: 'Raportează: toaletă înfundată la Food Corner', icon: 'megaphone', hint: `Toaletă · ${keep('Food Corner')}` },
          s.ops.queue.length > 0 && { q: 'Ce e în coadă?', icon: 'clock', hint: `${s.ops.queue.length} în așteptare` },
          { q: 'Raportul de noapte, pe scurt', icon: 'moon', hint: `${s.ops.tasks.length} sarcini, ${s.ops.tasks.length - open.length} rezolvate` },
        ]
      : [
          { q: 'Ce sarcini am?', icon: 'task', hint: task ? `${kindMeta(task.type).label} · ${keep(task.zone_name)}` : 'Nicio sarcină acum' },
          { q: 'Am mesaje necitite?', icon: 'chat', hint: unreadN ? `${unreadN} în ${unread.length === 1 ? 'o conversație' : `${unread.length} conversații`}` : 'Ești la zi' },
          task && { q: 'Am rezolvat sarcina', icon: 'check', hint: 'Anunță coordonatorul' },
          !working && !paused && { q: 'Intru în pauză', icon: 'coffee', hint: STATUS.pauza.hint },
          { q: 'Raportează: cineva a leșinat lângă mine', icon: 'megaphone', hint: 'Urgent · la tine' },
        ]),
    paused && { q: 'Revin la lucru', icon: 'walk', hint: STATUS.liber.hint },
    { q: 'Cine e liber lângă mine?', icon: 'users', hint: free() },
    { q: 'Unde e cel mai aglomerat?', icon: 'flame', hint: `Vârf de ${fmtNum(peak, 1)} pers/m²` },
    task?.channel_id && { q: 'Rezumă chatul incidentului', icon: 'chat', hint: chatN ? deN(chatN, 'mesaj necitit', 'mesaje necitite') : 'Echipa și coordonatorul' },
  ];
  return all.filter((x) => !!x).slice(0, 4);
}

// What the assistant is probably looking at, from the question's words.
const STATUS_LINES: [RegExp, string][] = [
  [/^(trimite|scrie|spune|transmite|anunta)/, 'Trimit mesajul…'],
  [/raportul de|bilant|statistic/, 'Adun cifrele nopții…'],
  [/^(raporteaza|raportez|semnaleaza|semnalez)\b/, 'Creez sarcina…'],
  [/\bpauz|\brevin\b|\bma intorc\b/, 'Îți schimb starea…'],
  [/\bam (rezolvat|terminat|inchis)\b/, 'Închid sarcina…'],
  [/necitit|mesaje/, 'Citesc mesajele…'],
  [/rezum|pe scurt/, 'Citesc chatul incidentului…'],
  [/\bliber|disponibil/, 'Caut colegi liberi…'],
  [/aglomer|densitat|inghesu/, 'Verific densitatea…'],
  [/\bcoada\b/, 'Verific coada…'],
  [/cum ajung|traseu|de mers/, 'Calculez traseul…'],
  [/sarcin|incident/, 'Mă uit în sarcini…'],
  [/cine canta|program|concert/, 'Verific programul…'],
  [/\bunde\b/, 'Caut pe hartă…'],
];
const statusFor = (q: string) => STATUS_LINES.find(([re]) => re.test(norm(q)))?.[1] ?? 'Mă gândesc…';

// **bold**, "- " bullets and line breaks, built as elements (never innerHTML).
function inline(text: string) {
  const out = [];
  const re = /\*\*(.+?)\*\*/g;
  let last = 0;
  let m;
  while ((m = re.exec(text))) {
    if (m.index > last) out.push(text.slice(last, m.index));
    out.push(<strong key={m.index}>{m[1]}</strong>);
    last = re.lastIndex;
  }
  if (last < text.length) out.push(text.slice(last));
  return out;
}
function Rich({ text }: { text: string }) {
  const blocks = [];
  let list = null;
  // Keep figures with their units on one line ("152 m", "6,2 pers/m²", "3 min").
  const glued = clean(text).replace(/(\d) (?=(?:m|km|min|h|pers\/m²)(?![\p{L}\d]))/gu, '$1\u00a0');
  for (const raw of glued.split('\n')) {
    const line = raw.trim();
    const li = line.match(/^[-•*]\s+(.*)$/);
    if (li) {
      (list ??= []).push(li[1]);
      continue;
    }
    if (list) blocks.push({ list }), (list = null);
    if (line) blocks.push({ p: line });
  }
  if (list) blocks.push({ list });
  return blocks.map((b, i) => (b.list
    ? <ul key={i}>{b.list.map((x, j) => <li key={j}>{inline(x)}</li>)}</ul>
    : <p key={i}>{inline(b.p)}</p>));
}

// A receipt opens what it is about: my task in Sarcină, anything else in its chat.
function follow(a: ReceiptData) {
  if (a.task_id && sel.myTasks(getState()).some((t) => t.id === a.task_id)) actions.focus(a.task_id);
  else if (a.channel_id) actions.goToChannel(a.channel_id);
}

function Receipt({ a }: { a: ReceiptData }) {
  const summary = clean(a.summary || '');
  const cut = summary.indexOf(': ');
  const title = cut > 0 ? summary.slice(0, cut) : summary;
  const sub = cut > 0 ? cap(summary.slice(cut + 2)).split(' · ').map(keep).join(' · ') : null; // "Promenada Est" on one line
  const k = a.ok ? 'ok' : 'crit';
  const open = a.task_id && getState().ops.tasks.some((t) => t.id === a.task_id && t.status !== 'rezolvat');
  const go = open || a.channel_id;
  const inner = <>
    <span className={`as-act-ic k-${k}`} aria-hidden="true"><Icon name={a.ok ? 'check' : 'alert'} size={17} stroke={2.4} /></span>
    <span className="grow"><span className="as-act-t">{title}</span>{sub ? <span className="as-act-s">{sub}</span> : null}</span>
    {go ? <span className="as-act-go">{COPY.openAction}<Icon name="right" size={16} stroke={2.2} /></span> : null}
  </>;
  return go
    ? <button type="button" className={cx('as-act', !a.ok && 'is-fail')} onClick={() => follow(a)} aria-label={`${summary}. ${COPY.openAction}`}>{inner}</button>
    : <div className={cx('as-act', !a.ok && 'is-fail')}>{inner}</div>;
}

export function Mark() {
  return <span className="orb as-mark" aria-hidden="true"><Icon name="spark" size={14} stroke={1.6} /></span>;
}

export function TurnView({ t }: { t: Turn }) {
  if (t.role === 'user') return <div className="as-turn as-me selectable"><span className="as-sr">{'Tu: '}</span>{t.text}</div>;
  if (t.error) return <div className="as-turn"><Notice kind="crit" icon="alert" text={t.text || COPY.timeout} /></div>;
  if (t.text?.startsWith(UNAVAILABLE)) return <div className="as-turn"><Notice kind="warn" icon="server" text={UNAVAILABLE_NOTICE} /></div>;
  return <div className="as-turn as-ai">
    <Mark />
    <div className="as-body">
      <div className="as-text selectable"><span className="as-sr">{'Asistentul: '}</span><Rich text={t.text || ''} /></div>
      {t.actions?.length ? <div className="as-acts">{t.actions.map((a, i) => <Receipt key={i} a={a} />)}</div> : null}
    </div>
  </div>;
}

// While it works: the orb breathes and a shimmering line says what it is looking at.
export function Typing({ q }: { q: string }) {
  const label = statusFor(q);
  // No live region of its own: the log around it announces it once.
  return <div className="as-turn as-ai as-typing">
    <Mark />
    <div className="as-body"><span className="as-sr">{'Asistentul scrie. '}</span><span className="as-shimmer">{label}</span></div>
  </div>;
}

export function Intro({ onPick, off }: { onPick: (q: string, e: MouseEvent) => void; off: boolean }) {
  const s = useStore((x) => x);
  const me = sel.me(s);
  const cards = suggestions(s, me);
  return <div className="as-empty">
    <span className="orb lg as-hero" aria-hidden="true"><Icon name="spark" size={30} stroke={1.5} /></span>
    <h2 className="t-title1 as-hello">{me ? COPY.introTitle.replace('{firstName}', firstName(me.name)) : 'Cu ce te pot ajuta?'}</h2>
    <p className="t-callout c-2 as-lead">Întreabă de sarcini, colegi sau mesaje. Raportez și scriu în locul tău.</p>
    {off ? <Notice kind="warn" icon="server" text={UNAVAILABLE_NOTICE} style={{ marginTop: 24, width: '100%', textAlign: 'left' }} /> : <div className="as-sugg">
      {cards.map((x) => {
        return <button key={x.q} type="button" className="as-card" onClick={(e) => onPick(x.q, e)}>
          <span className="as-card-ic"><Icon name={x.icon} size={18} stroke={2} /></span>
          <span className="as-card-txt"><span className="as-card-t">{x.q}</span><span className="as-card-s">{x.hint}</span></span>
        </button>;
      })}
    </div>}
  </div>;
}

// Glass pill above the tab bar: grows to five lines, Enter sends, Shift+Enter breaks the line.
// maxHeight: how tall the box may grow (the web page gives it more room than the phone).
export function Composer({ busy, onSend, boxRef, inputRef, maxHeight = 124 }: { busy: boolean; onSend: (q: string) => void; boxRef?: RefObject<HTMLFormElement | null>; inputRef: RefObject<HTMLTextAreaElement | null>; maxHeight?: number }) {
  const [text, setText] = useState('');
  const fit = () => {
    const el = inputRef.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(maxHeight, el.scrollHeight)}px`;
  };
  useEffect(fit, [text]);
  const disabled = !text.trim() || busy;
  const submit = () => {
    if (disabled) return;
    onSend(text);
    setText('');
  };
  return <form className="as-composer" ref={boxRef} onSubmit={(e) => { e.preventDefault(); submit(); }}>
    <textarea
      ref={inputRef}
      className="as-input"
      rows={1}
      maxLength={2000}
      value={text}
      placeholder={COPY.placeholder}
      aria-label="Mesaj pentru asistent"
      enterKeyHint="send"
      onChange={(e) => setText(e.currentTarget.value)}
      onKeyDown={(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.nativeEvent.isComposing) { e.preventDefault(); submit(); } }}
    />
    <button type="submit" className="as-send" disabled={disabled} aria-label="Trimite"><Icon name="send" size={20} stroke={2.3} /></button>
  </form>;
}

// The same state glow as the Sarcină tab.
export const glowOf = (x: State) => {
  const me = sel.me(x);
  const t = sel.task(x);
  return !me ? 'neutral' : t ? kindOf(t.type) : me.status === 'liber' && me.on_shift ? 'ok' : me.status === 'ocupat' ? 'warn' : 'neutral';
};

// The conversation's behaviour, shared by the phone screen and the web page (web/AssistantPage.tsx): what to show,
// following the newest turn, the buzz when an action went through, asking and starting over.
//   sc: the scrolling element, input: the composer's textarea, dep: re-run the follow when this changes (the
//   composer's height), focusOnAsk: put the caret back in the composer after every question (web).
export function useConversation({ sc, input, dep, focusOnAsk = false }: { sc: RefObject<HTMLElement | null>; input: RefObject<HTMLTextAreaElement | null>; dep?: unknown; focusOnAsk?: boolean }) {
  const s = useStore((x) => ({ turns: x.assistant.turns, busy: x.assistant.busy, visible: x.tab === 'assistant', off: x.assistantOffline, glow: glowOf(x) }));
  const stick = useRef(true);
  const shown = useRef('');
  const cheer = useRef(false); // I asked here: buzz once the action in the answer has gone through

  const { turns } = s;
  // Follow the conversation while the reader is at the bottom; a new question always scrolls.
  const last = turns[turns.length - 1];
  const sig = `${turns.length}|${s.busy}|${last?.text?.length ?? 0}|${last?.actions?.length ?? 0}`;
  useEffect(() => {
    const el = sc.current;
    if (!el || !s.visible || !el.clientHeight) return;
    if (!turns.length) {
      shown.current = '';
      return; // the greeting reads from the top
    }
    if (!stick.current && last?.role !== 'user') return;
    const first = !shown.current;
    shown.current = sig;
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    requestAnimationFrame(() => el.scrollTo({ top: el.scrollHeight, behavior: first || reduce ? 'auto' : 'smooth' }));
  }, [sig, s.visible, dep]);
  useEffect(() => {
    if (!turns.length) cheer.current = false;
    if (!cheer.current || s.busy || last?.role !== 'assistant') return;
    cheer.current = false;
    if (last.actions?.some((a) => a.ok)) buzz('success');
  }, [sig]);
  const onScroll = (e: UIEvent<HTMLElement>) => {
    const el = e.currentTarget;
    stick.current = el.scrollHeight - el.scrollTop - el.clientHeight < 140;
  };

  const ask = (q: string, e?: MouseEvent) => {
    if (getState().assistant.busy) return; // one question at a time, as in the app
    buzz('tap');
    cheer.current = true;
    stick.current = true;
    void actions.ask(q);
    if (focusOnAsk || (e && e.detail === 0)) input.current?.focus(); // keyboard users keep typing; a tap does not pop the keyboard
  };
  const reset = () => {
    buzz('select');
    cheer.current = false;
    shown.current = '';
    stick.current = true;
    actions.resetAssistant();
    if (sc.current) sc.current.scrollTop = 0;
  };
  const lastUser = [...turns].reverse().find((t) => t.role === 'user');
  return { s, turns, last, lastUser, has: turns.length > 0, ask, reset, onScroll };
}

export function AssistantScreen() {
  const sc = useRef<HTMLDivElement | null>(null);
  const box = useRef<HTMLFormElement | null>(null);
  const input = useRef<HTMLTextAreaElement | null>(null);
  const [boxH, setBoxH] = useState(56);

  // Room for the composer, whatever its height.
  useEffect(() => {
    const el = box.current;
    if (!el || !window.ResizeObserver) return undefined;
    const ro = new ResizeObserver(() => setBoxH(Math.round(el.offsetHeight) || 56));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  const { s, turns, lastUser, has, ask, reset, onScroll } = useConversation({ sc, input, dep: boxH });
  // IconButton's look, plus disabled: clearing the conversation while an answer is on its way would orphan it.
  const newChat = (bar: boolean) => <button
    type="button"
    className={cx('ibtn', !bar && 'ibtn-card', 'as-new')}
    style={{ width: bar ? 36 : 40, height: bar ? 36 : 40 }}
    aria-label={COPY.newConversation}
    disabled={s.busy}
    onClick={reset}
  ><Icon name="compose" size={bar ? 18 : 20} stroke={1.9} /></button>;

  return <div className="scr-assistant" style={{ '--as-h': `${boxH}px` }}>
    <Screen
      title="Asistent"
      kicker={<Kicker />}
      glow={s.glow}
      scrollRef={sc}
      onScroll={onScroll}
      actions={has ? newChat(false) : null}
      barTrailing={has ? newChat(true) : null}
      padBottom={`calc(var(--safe-bottom) + ${84 + boxH + 28}px)`}
    >
      {has
        ? <div className="as-log" role="log" aria-live="polite" aria-label="Conversația cu asistentul">{turns.map((t) => <TurnView key={t.id} t={t} />)}{s.busy ? <Typing q={lastUser?.text ?? ''} /> : null}</div>
        : <Intro onPick={ask} off={s.off} />}
    </Screen>
    <div className="as-fade" aria-hidden="true" />
    <Composer busy={s.busy} onSend={ask} boxRef={box} inputRef={input} />
  </div>;
}

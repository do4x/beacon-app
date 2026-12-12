"use client";
// Raportează: what I see becomes a task for the nearest free colleague (the dispatcher picks, maybe me).
// One required choice (what happened), then optional details, urgent, and my position, which goes along on its own.
// Open with actions.openSheet('report') or, with a kind
// already chosen, actions.openSheet('report', { type: 'medical' }).
import type { KeyboardEvent } from "react";
import { useState, useEffect, useRef, useMemo } from "react";
import { KIND, REPORT_KINDS, kindOf, kindMeta } from "../labels.ts";
import { getState, useStore, sel, actions } from "../store.ts";
import { cx, Icon, Button, KindBadge, List, Row, Switch, Notice, Sheet } from "../ui.tsx";
import { zoneAt } from "../places.ts";
import { buzz } from "../buzz.ts";
import type { Person } from "../types.ts";

const MAX = 300;
const GROW_MAX = 168;
const COLS = 3;
// Someone hurt or a lost child: urgent unless the reporter says otherwise.
const URGENT_BY_DEFAULT = new Set(['medical', 'copil_pierdut']);
const kinds = () => (REPORT_KINDS);

const PLACEHOLDER: Record<string, string> = {
  medical: 'Ce vezi? Ex.: persoană leșinată lângă bar',
  securitate: 'Ce se întâmplă? Ex.: ceartă la intrarea în Arena',
  copil_pierdut: 'Cum arată copilul? Ex.: fetiță de 6 ani, rochie roșie',
  aglomeratie: 'Unde e înghesuiala? Ex.: împingeri la bariera din față',
  toaleta: 'Ce nu merge? Ex.: toaletele de lângă scenă sunt înfundate',
  curatenie: 'Ce trebuie curățat? Ex.: pahare sparte pe alee',
  tehnic: 'Ce s-a defectat? Ex.: stâlp de iluminat stins pe alee',
  bar_logistica: 'Ce lipsește? Ex.: barul a rămas fără apă',
  altele: 'Descrie pe scurt ce ai observat',
};

// The zone the server will file the report in, from my last GPS fix; else the zone I am assigned to.
const placeOf = (me: Person | null) => zoneAt(me?.last_gps)?.name ?? me?.zone_name ?? null;

// Where the form sits in the sheet's scrolling body: scrolled away from the top (fade under the title) and
// with more below the fold (fade above the button). On most phones it all fits and neither shows.
function useEdges(node: HTMLElement | null) {
  const [edges, setEdges] = useState({ top: false, more: false });
  useEffect(() => {
    const body = node?.closest('.sheet-body');
    if (!body) return undefined;
    const check = () => {
      const top = body.scrollTop > 2;
      const more = body.scrollHeight - body.scrollTop - body.clientHeight > 2;
      setEdges((e) => (e.top === top && e.more === more ? e : { top, more }));
    };
    check();
    body.addEventListener('scroll', check, { passive: true });
    const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(check) : null;
    ro?.observe(body);
    if (node) ro?.observe(node);
    return () => {
      body.removeEventListener('scroll', check);
      ro?.disconnect();
    };
  }, [node]);
  return edges;
}

// ------------------------------------------------------------------ what happened: 3 x 3 kinds, one choice
// A radio group: one tab stop, arrows move the choice (up and down by a row), Home and End jump to the ends.
function KindGrid({ value, onChange }: { value: string | null; onChange: (kind: string) => void }) {
  const list = kinds();
  const refs = useRef<(HTMLButtonElement | null)[]>([]);
  const tabAt = Math.max(0, list.indexOf(value ?? ''));
  const key = (e: KeyboardEvent<HTMLElement>, i: number) => {
    const n = list.length;
    const j = {
      ArrowRight: (i + 1) % n,
      ArrowLeft: (i - 1 + n) % n,
      ArrowDown: i + COLS < n ? i + COLS : i,
      ArrowUp: i - COLS >= 0 ? i - COLS : i,
      Home: 0,
      End: n - 1,
    }[e.key];
    if (j == null) return;
    e.preventDefault();
    onChange(list[j]);
    refs.current[j]?.focus();
  };
  return <div className="sh-kinds" role="radiogroup" aria-labelledby="shr-q" aria-describedby="shr-q-sub">
    {list.map((k, i) => {
      const meta = kindMeta(k);
      const on = k === value;
      const dim = !!value && !on;
      return <button
        key={k}
        ref={(el) => { refs.current[i] = el; }}
        type="button"
        role="radio"
        aria-checked={on}
        tabIndex={i === tabAt ? 0 : -1}
        className={cx('sh-kind', `k-${kindOf(k)}`, dim && 'dim')}
        onClick={() => onChange(k)}
        onKeyDown={(e) => key(e, i)}
      >
        <KindBadge kind={dim ? 'neutral' : kindOf(k)} icon={meta.icon} size={36} solid={on} />
        <span className="sh-kind-l">{meta.label}</span>
      </button>;
    })}
  </div>;
}

// ------------------------------------------------------------------ the sheet
export function ReportSheet({ open, onClose, type: preset }: { open: boolean; onClose: () => void; type?: string }) {
  const me = useStore((s) => sel.me(s));
  const [type, setType] = useState<string | null>(null);
  const [text, setText] = useState('');
  const [urgent, setUrgent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const visit = useRef(0); // one per opening, so a send that finishes late never closes a later visit
  const sending = useRef(false);
  const area = useRef<HTMLTextAreaElement | null>(null);
  const root = useRef<HTMLDivElement | null>(null);
  const [node, setNode] = useState<HTMLDivElement | null>(null);
  const setRoot = useMemo(() => (el: HTMLDivElement | null) => { root.current = el; setNode(el); }, []);
  const edges = useEdges(node);
  // The box starts at two lines and grows with the text, up to about six.
  const fit = () => {
    const el = area.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, GROW_MAX)}px`;
  };

  // A fresh form every time the sheet opens (with the kind the caller chose, if any).
  useEffect(() => {
    if (!open) return;
    visit.current += 1;
    const t = preset && KIND[preset] ? preset : null;
    setType(t);
    setText('');
    setUrgent(t ? URGENT_BY_DEFAULT.has(t) : false);
    setError(null);
    if (area.current) area.current.style.height = '';
  }, [open, preset]);

  const choose = (k: string) => {
    if (k === type) return;
    buzz();
    setType(k);
    setUrgent(URGENT_BY_DEFAULT.has(k));
  };

  const send = async () => {
    if (!type || sending.current) return;
    const mine = visit.current;
    sending.current = true;
    setError(null);
    try {
      // The store files the task, lets the dispatcher pick someone and says who is coming (notice or banner).
      await actions.report({ type, description: text.trim() || kindMeta(type).label, urgent });
      buzz('send');
      if (visit.current === mine && getState().sheet?.name === 'report') onClose();
    } catch (e) {
      if (visit.current === mine) {
        buzz('error');
        setError('Raportul nu a plecat. Încearcă din nou.');
      }
    } finally {
      sending.current = false;
    }
  };

  const place = placeOf(me);
  const footer = <div className={cx('sh-report-foot', edges.more && 'more')}><Button title="Trimite raportul" icon="send" disabled={!type} onClick={send} /></div>;

  return <Sheet open={open} onClose={onClose} title="Raportează" tall footer={footer}>
    <div className={cx('sh-report', edges.top && 'scrolled')} ref={setRoot}>
      <div className="sh-topfade" aria-hidden="true" />
      <h3 id="shr-q" className="t-title3 sh-q">Ce s-a întâmplat?</h3>
      <p id="shr-q-sub" className="t-callout c-2 sh-q-sub">Devine sarcină pentru cel mai apropiat coleg.</p>
      <KindGrid value={type} onChange={choose} />
      <label className="sh-sec" htmlFor="shr-desc">Detalii<span className="sh-opt">opțional</span></label>
      <textarea
        ref={area}
        id="shr-desc"
        className="field sh-desc"
        rows={2}
        maxLength={MAX}
        value={text}
        placeholder={(type && PLACEHOLDER[type]) || 'Descrie pe scurt ce vezi'}
        onChange={(e) => { setText(e.currentTarget.value.slice(0, MAX)); fit(); }}
      />
      {text.length >= MAX - 60 ? <div className="sh-count tnum" aria-live="polite">{text.length}/{MAX}</div> : null}
      <List className="sh-list">
        <div className={cx('row static sh-urgent', urgent && 'on')} onClick={(e) => { if (!(e.target as Element).closest('.sw')) setUrgent((v) => !v); }}>
          <span className={cx('row-ic', urgent ? 'k-crit' : 'neutral')}><Icon name="bolt" size={20} /></span>
          <span className="grow">
            <span className="row-t sh-block">Urgent</span>
            <span className="row-s sh-block">Coordonatorii primesc alertă imediat</span>
          </span>
          <Switch checked={urgent} onChange={setUrgent} label="Urgent" kind="crit" />
        </div>
        <Row
          static
          icon="pin"
          neutral
          title={place ? `Locația ta · ${place}` : 'Locația ta'}
          sub={place ? 'Se trimite automat' : 'Fără GPS acum. Scrie în detalii unde ești.'}
          chevron={false}
        />
      </List>
      {error ? <Notice kind="crit" icon="alert" text={error} style={{ marginTop: 12 }} /> : null}
    </div>
  </Sheet>;
}

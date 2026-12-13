"use client";
// Beacon UI kit (design/beacon-redesign/DESIGN.md): the same components as the phone app, in React.
import type { CSSProperties, KeyboardEvent, PointerEvent, ReactNode, RefObject, UIEvent } from "react";
import { useState, useEffect, useRef, useMemo } from "react";
import { kindOf, kindMeta, deptMeta, STATUS_COLOR, STEPS, initials, dayShort } from "./labels.ts";
import { serverNowIso } from "./clock.ts";
import { ICONS } from "./icons.ts";
import type { StaffStatus } from "./types.ts";

export const cx = (...a: (string | number | false | null | undefined)[]) => a.filter(Boolean).join(' ');
let gidSeq = 0;

// ------------------------------------------------------------------ Icon
export function Icon({ name, size = 22, stroke = 1.8, color = 'currentColor', style, className: cls, label }: { name: string; size?: number; stroke?: number; color?: string; style?: CSSProperties; className?: string; label?: string }) {
  const parts = ICONS[name] ?? [];
  return <svg
    width={size}
    height={size}
    viewBox="0 0 24 24"
    fill="none"
    stroke={color}
    strokeWidth={stroke}
    strokeLinecap="round"
    strokeLinejoin="round"
    className={cls}
    style={style}
    aria-hidden={label ? undefined : 'true'}
    role={label ? 'img' : undefined}
    aria-label={label}
  >
    {parts.map((p, i) =>
      'd' in p
        ? <path key={i} d={p.d} fill={p.fill ? color : 'none'} stroke={p.fill ? 'none' : color} />
        : 'circle' in p
          ? <circle key={i} cx={p.circle[0]} cy={p.circle[1]} r={p.circle[2]} />
          : <circle key={i} cx={p.dot[0]} cy={p.dot[1]} r={p.dot[2]} fill={color} stroke="none" />,
    )}
  </svg>;
}

// ------------------------------------------------------------------ Buttons
// variant: primary (ink) | secondary (fill) | tinted (signal tint, needs a k-* class) | ghost
export function Button({ title, icon, variant = 'primary', size, kind, loading, disabled, onClick, style, className: cls, label, type = 'button' }: { title: string; icon?: string; variant?: 'primary' | 'secondary' | 'tinted' | 'ghost'; size?: 'sm' | 'xs'; kind?: string; loading?: boolean; disabled?: boolean; onClick?: () => unknown; style?: CSSProperties; className?: string; label?: string; type?: 'button' | 'submit' }) {
  const [busy, setBusy] = useState(false);
  const run = async () => {
    if (!onClick) return;
    const r = onClick();
    if (r instanceof Promise) {
      setBusy(true);
      try { await r; } finally { setBusy(false); }
    }
  };
  const spinning = loading || busy;
  return <button
    type={type}
    className={cx('btn', `btn-${variant}`, size && `btn-${size}`, kind && `k-${kind}`, cls)}
    style={style}
    disabled={disabled || spinning}
    aria-busy={spinning ? 'true' : undefined}
    aria-label={label}
    onClick={run}
  >
    {spinning ? <span className="spin" aria-hidden="true" /> : icon ? <Icon name={icon} size={size === 'sm' || size === 'xs' ? 18 : 20} stroke={2} /> : null}
    <span>{title}</span>
  </button>;
}

// Round icon-only button; 40 px drawn, 48 px to the finger.
export function IconButton({ icon, label, onClick, variant = 'fill', size = 40, iconSize, badge, className: cls, style, pressed, expanded, haspopup, id, disabled, title }: { title?: string; icon: string; label: string; onClick?: () => void; variant?: 'fill' | 'card' | 'glass' | 'plain'; size?: number; iconSize?: number; badge?: number; className?: string; style?: CSSProperties; pressed?: boolean; expanded?: boolean; haspopup?: 'dialog' | 'menu'; id?: string; disabled?: boolean }) {
  // The visible circle can be small; the hit area (::before) always reaches 44px.
  return <button
    type="button"
    id={id}
    title={title}
    className={cx('ibtn', variant !== 'fill' && `ibtn-${variant}`, cls)}
    style={{ width: size, height: size, '--hit': `${Math.max(4, (44 - size) / 2)}px`, ...style }}
    aria-label={label}
    aria-pressed={pressed == null ? undefined : !!pressed}
    aria-expanded={expanded == null ? undefined : !!expanded}
    aria-haspopup={haspopup}
    disabled={disabled}
    onClick={onClick}
  >
    <Icon name={icon} size={iconSize ?? Math.round(size * 0.5)} stroke={1.9} />
    {badge ? <span className="badge" style={{ position: 'absolute', top: -3, right: -3 }}>{badge > 99 ? '99+' : badge}</span> : null}
  </button>;
}

// ------------------------------------------------------------------ Chips, badges, kind badge, avatar
// tone: tint (signal tint, default) | plain (neutral fill) | line (outline)
export function Chip({ label, icon, kind, tone = 'tint', dot, live, className: cls, style }: { label: ReactNode; icon?: string; kind?: string; tone?: 'tint' | 'plain' | 'line'; dot?: boolean; live?: boolean; className?: string; style?: CSSProperties }) {
  return <span className={cx('chip', tone !== 'tint' && tone, kind && `k-${kind}`, cls)} style={style}>
    {dot ? <span className={cx('pdot', live && 'live')} /> : null}
    {icon ? <Icon name={icon} size={14} stroke={2.1} /> : null}
    {label}
  </span>;
}

export function Badge({ n, dot, style }: { n?: number; dot?: boolean; style?: CSSProperties }) {
  if (!n && !dot) return null;
  const count = n ?? 0;
  return <span className={cx('badge', dot && 'dot')} style={style} aria-label={dot ? 'nou' : `${n} necitite`}>{dot ? '' : count > 99 ? '99+' : count}</span>;
}

// Tinted circle with the kind's icon (Bevel's metric glyph). solid = gradient fill, white glyph.
export function KindBadge({ type, kind, icon, size = 44, solid, square, className: cls, style }: { type?: string; kind?: string; icon?: string; size?: number; solid?: boolean; square?: boolean; className?: string; style?: CSSProperties }) {
  const k = kind ?? kindOf(type);
  const ic = icon ?? kindMeta(type ?? k).icon;
  return <span className={cx('kb', `k-${k}`, solid && 'solid', square && 'square', cls)} style={{ width: size, height: size, ...style }} aria-hidden="true"><Icon name={ic} size={Math.round(size * 0.48)} stroke={solid ? 2.1 : 1.9} /></span>;
}

// Initials on the department tint. status: liber | ocupat | pauza | offline -> ring (big) or dot (small)
export function Avatar({ name = '?', dept, size = 40, status, ring, className: cls, style }: { name?: string; dept?: string | null; size?: number; status?: StaffStatus | null; ring?: boolean; className?: string; style?: CSSProperties }) {
  const d = deptMeta(dept);
  const st = status ? STATUS_COLOR[status] : undefined;
  return <span
    className={cx('av', `k-${d.kind}`, st && ring && 'ringed', cls)}
    style={{ width: size, height: size, fontSize: Math.max(13, Math.round(size * 0.36)), '--status': st, ...style }}
    aria-hidden="true"
  >{initials(name)}{st && !ring ? <span className="st" /> : null}</span>;
}

// ------------------------------------------------------------------ Ring (progress arc, gradient, round caps)
export function Ring({ value = 0, size = 176, stroke = 14, kind, track, children, label, className: cls }: { value?: number; size?: number; stroke?: number; kind?: string; track?: string; children?: ReactNode; label?: string; className?: string }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const [shown, setShown] = useState(0);
  useEffect(() => {
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setShown(value)));
    return () => cancelAnimationFrame(id);
  }, [value]);
  const gid = useMemo(() => `rg${++gidSeq}`, []);
  const v = Math.min(1, Math.max(0, shown));
  return <div className={cx('ring', kind && `k-${kind}`, cls)} style={{ width: size, height: size }} role="img" aria-label={label}>
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`}>
      <defs>
        <linearGradient id={gid} x1="0" y1="0" x2="1" y2="1"><stop offset="0" style={{ stopColor: 'var(--k-2)' }} /><stop offset="1" style={{ stopColor: 'var(--k)' }} /></linearGradient>
      </defs>
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" style={{ stroke: track ?? 'var(--fill)' }} strokeWidth={stroke} />
      {v > 0.001
        ? <circle
          className="arc"
          cx={size / 2}
          cy={size / 2}
          r={r}
          fill="none"
          stroke={`url(#${gid})`}
          strokeWidth={stroke}
          strokeLinecap="round"
          strokeDasharray={c}
          strokeDashoffset={c * (1 - v)}
        />
        : null}
    </svg>
    <div className="mid">{children}</div>
  </div>;
}

// ------------------------------------------------------------------ Steps (Asignat → Pe drum → Am ajuns → Rezolvat)
export function Steps({ step = 0, kind, steps = STEPS }: { step?: number; kind?: string; steps?: { key: string; label: string }[] }) {
  return <div
    className={cx('steps', kind && `k-${kind}`)}
    role="progressbar"
    aria-valuemin={1}
    aria-valuemax={steps.length}
    aria-valuenow={step + 1}
    aria-valuetext={`Pasul ${step + 1} din ${steps.length}: ${steps[step]?.label}`}
  >
    {steps.map((s, i) => <div key={s.key} className={cx('step', i < step && 'done', i === step && 'now')}><div className="step-bar" /><div className="step-l">{s.label}</div></div>)}
  </div>;
}

// A figure with its unit set small: <Fig v="240" u="m" />
export const Fig = ({ v, u, className: cls }: { v: ReactNode; u?: string; className?: string }) => <span className={cx('tnum', cls)}>{v}{u ? <span className="unit">{u}</span> : null}</span>;

// Bevel tile: the kind's glyph, a big figure, a short label under it (wraps rather than truncates).
export function Tile({ icon, kind, label, value, unit, trend, onClick }: { icon: string; kind?: string; label: string; value: ReactNode; unit?: string; trend?: ReactNode; onClick?: () => void }) {
  const Tag = onClick ? 'button' : 'div';
  return <Tag
    type={onClick ? 'button' : undefined}
    className={cx('card tile', onClick && 'tap', kind && `k-${kind}`)}
    onClick={onClick}
    style={onClick ? { border: 0, textAlign: 'left', font: 'inherit', color: 'inherit', width: '100%' } : undefined}
  >
    {icon ? <span className="tile-ic"><Icon name={icon} size={18} stroke={2} /></span> : null}
    <div className="tile-v"><Fig v={value} u={unit} /></div>
    <div className="tile-l">{label}</div>
    {trend ? <div className="trend" style={{ marginTop: 4 }}>{trend}</div> : null}
  </Tag>;
}

// ------------------------------------------------------------------ Sections, lists, rows
export function Section({ title, action, onAction, children, style }: { title: ReactNode; action?: string | null; onAction?: () => void; children?: ReactNode; style?: CSSProperties }) {
  return <div style={style}>
    <div className="sec"><h2>{title}</h2>{action ? <button type="button" className="link" onClick={onAction}>{action}</button> : null}</div>
    {children}
  </div>;
}

export const List = ({ children, style, className: cls, id }: { children?: ReactNode; style?: CSSProperties; className?: string; id?: string }) => <div id={id} className={cx('list', cls)} style={style}>{children}</div>;

// A list row. Leading: icon (tinted circle), avatar node, or nothing. Trailing: value text, badge, chevron.
export function Row({ icon, kind, neutral, lead, title, sub, end, badge, chevron = true, onClick, busy, static: isStatic, inset, label, children }: { icon?: string; kind?: string; neutral?: boolean; lead?: ReactNode; title: ReactNode; sub?: ReactNode; end?: ReactNode; badge?: number; chevron?: boolean; onClick?: () => void; busy?: boolean; static?: boolean; inset?: number; label?: string; children?: ReactNode }) {
  const Tag = isStatic || !onClick ? 'div' : 'button';
  return <Tag
    type={Tag === 'button' ? 'button' : undefined}
    className={cx('row', (isStatic || !onClick) && 'static', kind && `k-${kind}`)}
    style={inset != null ? { '--inset': `${inset}px` } : undefined}
    onClick={onClick}
    aria-label={label}
    aria-busy={busy ? 'true' : undefined}
  >
    {lead ?? (icon ? <span className={cx('row-ic', neutral && 'neutral')}><Icon name={icon} size={20} /></span> : null)}
    <span className="grow">
      <span className="row-t" style={{ display: 'block' }}>{title}</span>
      {sub ? <span className="row-s clamp2" style={{ display: 'block' }}>{sub}</span> : null}
      {children}
    </span>
    <span className="row-end">
      {end}
      {busy ? <span
        className="spin"
        style={{ width: 18, height: 18, borderRadius: '50%', border: '2px solid currentColor', borderRightColor: 'transparent', animation: 'spin .7s linear infinite' }}
      /> : <Badge n={badge} />}
      {Tag === 'button' && chevron ? <Icon name="right" size={18} stroke={2} className="chev" /> : null}
    </span>
  </Tag>;
}

// ------------------------------------------------------------------ Choice controls
// iOS track segmented control for 2-3 exclusive settings.
export function Segmented<T extends string>({ options, value, onChange, label, style }: { options: { value: T; label: string; icon?: string }[]; value: T; onChange: (v: T) => void; label?: string; style?: CSSProperties }) {
  const i = Math.max(0, options.findIndex((o) => o.value === value));
  const n = options.length;
  const key = (e: KeyboardEvent<HTMLElement>) => {
    const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
    if (!d) return;
    e.preventDefault();
    const j = (i + d + n) % n;
    onChange(options[j].value);
    e.currentTarget.parentElement?.querySelectorAll('button')[j].focus();
  };
  return <div className="seg" role="radiogroup" aria-label={label} style={style}>
    <span className="thumb" style={{ width: `calc((100% - 6px) / ${n})`, transform: `translateX(${i * 100}%)` }} />
    {options.map((o, j) => <button
      key={o.value}
      type="button"
      role="radio"
      aria-checked={o.value === value}
      tabIndex={j === i ? 0 : -1}
      onKeyDown={key}
      onClick={() => onChange(o.value)}
    >{o.icon ? <Icon name={o.icon} size={16} stroke={2} /> : null}{o.label}</button>)}
  </div>;
}

// Black active pill row (filters, layers). Scrolls sideways when it does not fit.
export function Pills<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string; icon?: string; n?: number }[]; value: T; onChange: (v: T) => void; label?: string }) {
  const on = (v: T) => value === v;
  return <div className="pills" role="group" aria-label={label}>
    {options.map((o) => <button key={o.value} type="button" className="pill" aria-pressed={on(o.value)} onClick={() => onChange(o.value)}>
      {o.icon ? <Icon name={o.icon} size={16} stroke={2} /> : null}
      {o.label}
      {o.n ? <span className="n"><span className="sr-only">{', '}</span>{o.n}</span> : null}
    </button>)}
  </div>;
}

export function Switch({ checked, onChange, label, kind = 'ok', id, describedBy }: { checked: boolean; onChange: (on: boolean) => void; label: string; kind?: string; id?: string; describedBy?: string }) {
  return <button
    type="button"
    id={id}
    role="switch"
    className={cx('sw', `k-${kind}`)}
    aria-checked={!!checked}
    aria-label={label}
    aria-describedby={describedBy}
    onClick={() => onChange(!checked)}
  />;
}

export function Search({ value, onInput, placeholder = 'Caută', label, id }: { value: string; onInput: (v: string) => void; placeholder?: string; label?: string; id?: string }) {
  return <label className="search">
    <Icon name="search" size={18} stroke={2} />
    <input id={id} type="search" value={value} placeholder={placeholder} aria-label={label ?? placeholder} onChange={(e) => onInput(e.currentTarget.value)} />
    {value ? <button
      type="button"
      className="ibtn ibtn-plain"
      style={{ width: 28, height: 28, marginRight: -8, '--hit': 8 }}
      aria-label="Șterge căutarea"
      onClick={() => onInput('')}
    ><Icon name="close" size={16} stroke={2.2} /></button> : null}
  </label>;
}

// ------------------------------------------------------------------ Insight, notice, empty
// Beacon Intelligence: the spark orb, a bold line, a sentence.
export function Insight({ title, body, icon = 'spark', card = true, action }: { title: string; body?: string; icon?: string; card?: boolean; action?: ReactNode }) {
  const inner = <div className="insight">
    <span className="orb"><Icon name={icon} size={16} stroke={1.6} /></span>
    <div className="grow"><div className="insight-t">{title}</div>{body ? <div className="insight-b">{body}</div> : null}{action}</div>
  </div>;
  return card ? <div className="card" style={{ padding: '16px 18px' }}>{inner}</div> : inner;
}

export function Notice({ kind = 'neutral', icon = 'info', text, action, style }: { kind?: string; icon?: string; text: string; action?: ReactNode; style?: CSSProperties }) {
  return <div className={cx('notice', `k-${kind}`)} style={style} role="status" aria-live="polite"><Icon name={icon} size={18} stroke={2} /><div className="grow">{text}</div>{action}</div>;
}

export function Empty({ icon = 'chat', kind = 'neutral', title, detail, children }: { icon?: string; kind?: string; title: string; detail?: string | null; children?: ReactNode }) {
  return <div className="empty">
    <KindBadge kind={kind} icon={icon} size={56} />
    <div className="t-headline" style={{ color: 'var(--text)' }}>{title}</div>
    {detail ? <div className="t-callout c-2" style={{ maxWidth: 280 }}>{detail}</div> : null}
    {children}
  </div>;
}

// ------------------------------------------------------------------ Slide to confirm
// For actions that close something for the whole team: a stray tap in a pocket must not fire them. Drag
// past 80 % (or flick) to confirm; letting go early springs the knob home. Keyboard: Enter on the knob.
export function Slide({ label, busyLabel = 'Se trimite…', onConfirm, kind }: { label: string; busyLabel?: string; onConfirm: () => Promise<unknown>; kind?: string }) {
  const track = useRef<HTMLDivElement | null>(null);
  const [x, setX] = useState(0);
  const [drag, setDrag] = useState(false);
  const [state, setState] = useState<'idle' | 'busy' | 'done'>('idle');
  const g = useRef<{ x0: number; t: number; last: number; v: number } | null>(null);
  const max = () => (track.current ? track.current.clientWidth - 62 : 240);
  const confirm = async () => {
    setX(max());
    setState('busy');
    try { await onConfirm(); setState('done'); } catch { setState('idle'); setX(0); }
  };
  const down = (e: PointerEvent<HTMLElement>) => {
    if (state !== 'idle') return;
    e.currentTarget.setPointerCapture?.(e.pointerId);
    g.current = { x0: e.clientX - x, t: performance.now(), last: e.clientX, v: 0 };
    setDrag(true);
  };
  const move = (e: PointerEvent<HTMLElement>) => {
    if (!g.current) return;
    g.current.v = (e.clientX - g.current.last) / Math.max(1, performance.now() - g.current.t);
    g.current.t = performance.now();
    g.current.last = e.clientX;
    setX(Math.max(0, Math.min(max(), e.clientX - g.current.x0)));
  };
  const up = () => {
    if (!g.current) return;
    const fling = g.current.v > 1.1;
    g.current = null;
    setDrag(false);
    if (x > max() * 0.8 || (fling && x > max() * 0.35)) confirm();
    else setX(0);
  };
  const pct = max() ? x / max() : 0;
  return <div ref={track} className={cx('slide', kind && `k-${kind}`, state === 'busy' && 'busy', state === 'done' && 'done')}>
    <div className="slide-fill" style={{ width: x + 62, transition: drag ? 'none' : 'width .45s cubic-bezier(.3,1.3,.5,1)' }} />
    <div className="slide-label" style={{ opacity: state === 'idle' ? 1 - pct * 1.4 : 1 }}>{state === 'idle' ? label : state === 'busy' ? busyLabel : 'Gata'}</div>
    <button
      type="button"
      className="slide-knob"
      aria-label={`Glisează pentru: ${label}. Apasă Enter pentru a confirma.`}
      style={{ transform: `translateX(${x}px)`, transition: drag ? 'none' : 'transform .45s cubic-bezier(.3,1.3,.5,1)' }}
      onPointerDown={down}
      onPointerMove={move}
      onPointerUp={up}
      onPointerCancel={up}
      onKeyDown={(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), state === 'idle' && confirm())}
    >
      {state === 'busy' ? <span
        className="spin"
        style={{ width: 20, height: 20, borderRadius: '50%', border: '2.2px solid currentColor', borderRightColor: 'transparent', animation: 'spin .7s linear infinite' }}
      /> : <Icon name={state === 'done' ? 'check' : 'right'} size={24} stroke={2.4} />}
    </button>
  </div>;
}

// ------------------------------------------------------------------ Sheet
// Bottom sheet: rises on the drawer curve, leaves faster, drag the header down to close.
export function Sheet({ open, onClose, title, children, footer, tall, leading, trailing, label }: { open: boolean; onClose: () => void; title: string; children: ReactNode; footer?: ReactNode; tall?: boolean; leading?: ReactNode; trailing?: ReactNode; label?: string }) {
  const [mounted, setMounted] = useState(open);
  const [on, setOn] = useState(false);
  const [dy, setDy] = useState(0);
  const g = useRef<{ y0: number; t: number } | null>(null);
  const el = useRef<HTMLDivElement | null>(null);
  const closeRef = useRef(onClose);
  closeRef.current = onClose;
  useEffect(() => {
    if (open) {
      setMounted(true);
      const id = requestAnimationFrame(() => requestAnimationFrame(() => setOn(true)));
      return () => cancelAnimationFrame(id);
    }
    setOn(false);
    const t = setTimeout(() => setMounted(false), 280);
    return () => clearTimeout(t);
  }, [open]);
  useEffect(() => { if (on) el.current?.focus({ preventScroll: true }); }, [on]);
  // Tab stays inside the open sheet; on close, focus goes back to whatever opened it.
  useEffect(() => {
    if (!open) return undefined;
    const opener = document.activeElement as HTMLElement | null;
    const onKey = (e: globalThis.KeyboardEvent) => {
      const sheet = el.current;
      if (!sheet) return;
      // The focused button can disappear inside the sheet: Escape then lands on the page.
      if (e.key === 'Escape' && document.activeElement === document.body) closeRef.current();
      if (e.key !== 'Tab') return;
      const items = [...sheet.querySelectorAll<HTMLButtonElement>('button, [href], input, textarea, select, [tabindex]')].filter((x) => !x.disabled && x.tabIndex >= 0 && x.offsetParent !== null);
      if (!items.length) return;
      const at = document.activeElement;
      const inside = sheet.contains(at) && at !== sheet;
      if (e.shiftKey && (!inside || at === items[0])) { e.preventDefault(); items[items.length - 1].focus(); }
      else if (!e.shiftKey && (!inside || at === items[items.length - 1])) { e.preventDefault(); items[0].focus(); }
    };
    document.addEventListener('keydown', onKey);
    return () => {
      document.removeEventListener('keydown', onKey);
      if (opener?.isConnected && opener.focus && !opener.closest('[hidden]')) opener.focus({ preventScroll: true });
    };
  }, [open]);
  if (!mounted) return null;
  const down = (e: PointerEvent<HTMLElement>) => { if ((e.target as Element).closest('button')) return; e.currentTarget.setPointerCapture?.(e.pointerId); g.current = { y0: e.clientY, t: performance.now() }; };
  const move = (e: PointerEvent<HTMLElement>) => { if (g.current) setDy(Math.max(0, e.clientY - g.current.y0)); };
  const up = (e: PointerEvent<HTMLElement>) => {
    if (!g.current) return;
    const v = (e.clientY - g.current.y0) / Math.max(1, performance.now() - g.current.t);
    g.current = null;
    if (dy > 120 || v > 0.6) onClose();
    setDy(0);
  };
  return <>
    <div className={cx('scrim', on && 'on')} onClick={onClose} />
    <div
      ref={el}
      tabIndex={-1}
      className={cx('sheet', on && 'on', tall && 'tall', dy > 0 && 'dragging')}
      style={{ '--drag': `${dy}px` }}
      role="dialog"
      aria-modal="true"
      aria-label={label ?? title}
      onKeyDown={(e) => e.key === 'Escape' && onClose()}
    >
      <div onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up} style={{ touchAction: 'none' }}>
        <div className="grabber" />
        <div className="sheet-head">
          <div>{leading}</div>
          <h2>{title}</h2>
          <div>{trailing ?? <IconButton icon="close" label="Închide" size={34} iconSize={17} onClick={onClose} />}</div>
        </div>
      </div>
      <div className="sheet-body">{children}</div>
      {footer ? <div className="sheet-foot">{footer}</div> : null}
    </div>
  </>;
}

// ------------------------------------------------------------------ Screen scaffold
// Glow behind, large-title header that scrolls away, compact glass bar that fades in.
export function Screen({ title, kicker, actions, glow, children, barLeading, barTrailing, scrollRef, onScroll, noHeader, padBottom }: { title: string; kicker?: ReactNode; actions?: ReactNode; glow?: string; children?: ReactNode; barLeading?: ReactNode; barTrailing?: ReactNode; scrollRef?: RefObject<HTMLDivElement | null>; onScroll?: (e: UIEvent<HTMLDivElement>) => void; noHeader?: boolean; padBottom?: number | string }) {
  const ref = useRef<HTMLDivElement | null>(null);
  const [compact, setCompact] = useState(false);
  const sc = scrollRef ?? ref;
  return <>
    {glow ? <div className={cx('glow', `k-${glow}`)} aria-hidden="true" /> : null}
    <div className={cx('bar', compact && 'on')} aria-hidden={compact ? undefined : 'true'}><div>{barLeading}</div><div className="bar-title">{title}</div><div>{barTrailing ?? actions}</div></div>
    <div
      className="scroll"
      ref={sc}
      style={padBottom != null ? { paddingBottom: padBottom } : undefined}
      onScroll={(e) => { const c = e.currentTarget.scrollTop > 46; if (c !== compact) setCompact(c); onScroll?.(e); }}
    >
      {noHeader ? null : <header className="head">
        <div className="head-top">
          <div className="grow">{kicker ? <div className="head-kicker">{kicker}</div> : null}<h1 className="t-large">{title}</h1></div>
          {actions ? <div className="head-actions">{actions}</div> : null}
        </div>
      </header>}
      {children}
    </div>
  </>;
}

// "Sâm, 18 iul · Date simulate": the one place each screen marks its demo data.
export const Kicker = ({ text }: { text?: string }) => <><span>{text ?? dayShort(serverNowIso())}</span><span className="sim">Date simulate</span></>;

// Small helper: run a callback every `ms` (re-render clocks).
export const useTick = (ms = 30000) => {
  const [, set] = useState(0);
  useEffect(() => { const id = setInterval(() => set((n) => n + 1), ms); return () => clearInterval(id); }, [ms]);
};

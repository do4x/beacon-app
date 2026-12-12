// The Beacon redesign's building blocks (design/beacon-redesign/js/ui.js) for the web. Colours and type roles: app/globals.css.
import type { ButtonHTMLAttributes, KeyboardEvent, ReactNode } from "react";
import type { DeptId } from "../lib/staffChat.ts";
import { Icon, type IconName } from "./Icon.tsx";

/** Signal colours (`.k-…` in globals.css): the task types and departments, plus the states. */
export type Kind = DeptId | "copil_pierdut" | "aglomeratie" | "toaleta" | "altele" | "brand" | "ok" | "warn" | "crit" | "me" | "neutral";
export type Tone = "critical" | "warn" | "ok" | "accent" | "sky" | "neutral";
const TONE_KIND: Record<Tone, Kind> = { critical: "crit", warn: "warn", ok: "ok", accent: "brand", sky: "me", neutral: "neutral" };

/** Small pill on the signal's tint. `dot` = a status dot, `live` = the dot pulses. */
export function Tag({ children, tone = "neutral", icon, title, dot, live }: { children: ReactNode; tone?: Tone; icon?: IconName; title?: string; dot?: boolean; live?: boolean }) {
  return (
    <span title={title} className={`k-${TONE_KIND[tone]} inline-flex h-6 shrink-0 items-center gap-1.5 whitespace-nowrap rounded-full bg-k-tint px-2.5 text-[12px] font-semibold text-k-ink`}>
      {(dot || live) && <span className={`h-[7px] w-[7px] rounded-full bg-k ${live ? "live-dot" : ""}`} />}
      {icon && <Icon name={icon} size={13} stroke={2.2} />}{children}
    </span>
  );
}

const VARIANT = {
  ink: "bg-ink text-on-ink hover:bg-ink/85",
  soft: "bg-sunk text-fg hover:bg-press",
  danger: "bg-critical-soft text-critical-text hover:bg-critical-soft/70",
};
/** One ink button per card (the main action); everything else is soft. */
export function Button({ variant = "ink", icon, children, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANT; icon?: IconName }) {
  return (
    <button type="button" {...props} className={`inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 text-[13.5px] font-semibold tracking-[-0.01em] disabled:opacity-40 ${VARIANT[variant]} ${className}`}>
      {icon && <Icon name={icon} size={16} />}{children}
    </button>
  );
}

export function IconButton({ name, label, className = "", ...props }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "name"> & { name: IconName; label: string }) {
  return (
    <button type="button" title={label} aria-label={label} {...props}
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full bg-surface text-fg shadow-(--shadow-card) hover:bg-sunk ${className}`}>
      <Icon name={name} size={19} />
    </button>
  );
}

/** Round send button of the chat composers. */
export function SendButton({ disabled }: { disabled: boolean }) {
  return (
    <button disabled={disabled} aria-label="Trimite" title="Trimite" className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${disabled ? "bg-sunk text-fg3" : "bg-ink text-on-ink"}`}>
      <Icon name="send" size={18} stroke={2.4} />
    </button>
  );
}

/** Map layer switch: black when on, glass when off. */
export function Chip({ on, onClick, icon, children, title }: { on: boolean; onClick: () => void; icon?: IconName; children: ReactNode; title?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} title={title}
      className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-semibold ${on ? "bg-ink text-on-ink" : "text-fg2 hover:bg-sunk"}`}>
      {icon && <Icon name={icon} size={15} stroke={2.2} />}{children}
    </button>
  );
}

export function Badge({ n, className = "" }: { n?: number; className?: string }) {
  if (!n) return null;
  return <span className={`inline-grid h-[18px] min-w-[18px] place-items-center rounded-full bg-critical px-1 text-[11px] font-bold leading-none text-white ${className}`}>{n > 99 ? "99+" : n}</span>;
}

/** White card; `signal` outlines it in a signal colour (urgent or new). */
export function Card({ children, className = "", signal }: { children: ReactNode; className?: string; signal?: Kind }) {
  return <div className={`card p-4 ${signal ? `k-${signal} card-signal` : ""} ${className}`}>{children}</div>;
}

/** The round glyph of a kind: tinted, or `solid` with its gradient. */
export function KindBadge({ kind, icon, size = 40, solid }: { kind: Kind; icon: IconName; size?: number; solid?: boolean }) {
  return (
    <span aria-hidden="true" className={`k-${kind} grid shrink-0 place-items-center rounded-full ${solid ? "bg-signal text-white" : "bg-k-tint text-k-ink"}`} style={{ width: size, height: size }}>
      <Icon name={icon} size={Math.round(size * 0.5)} />
    </span>
  );
}

/** A figure with its unit small and grey: 240 m. */
export function Fig({ v, u }: { v: ReactNode; u?: string }) {
  return <span className="tabular-nums">{v}{u && <span className="ml-[0.14em] text-[0.6em] font-medium tracking-normal text-fg3">{u}</span>}</span>;
}

/** Key figures side by side, the label under the number. */
export function Stats({ items }: { items: { v: ReactNode; u?: string; label: string }[] }) {
  return (
    <dl className="flex">
      {items.map((x) => (
        <div key={x.label} className="flex min-w-0 flex-1 flex-col-reverse border-l border-line pl-4 first:border-l-0 first:pl-0">
          <dt className="t-foot truncate text-fg3">{x.label}</dt><dd className="t-metric"><Fig v={x.v} u={x.u} /></dd>
        </div>
      ))}
    </dl>
  );
}

/** Progress as capsules in the kind's colour; the current one breathes. `now` = steps.length means all done. */
export function Steps({ steps, now, kind }: { steps: string[]; now: number; kind: Kind }) {
  return (
    <ol className={`k-${kind} flex gap-1.5`}>
      {steps.map((label, i) => (
        <li key={label} aria-current={i === now ? "step" : undefined} className="min-w-0 flex-1">
          <span className={`block h-1.5 rounded-full ${i < now ? "bg-k" : i === now ? "breathe bg-signal" : "bg-sunk"}`} />
          <span className={`t-foot mt-1.5 block truncate ${i === now ? "!font-semibold text-fg" : "text-fg3"}`}>{label}</span>
        </li>
      ))}
    </ol>
  );
}

/** Gauge ring in the kind's colour, 0..1, with the figure inside. */
export function Ring({ value, kind, size = 56, stroke = 5, children }: { value: number; kind: Kind; size?: number; stroke?: number; children: ReactNode }) {
  const r = (size - stroke) / 2, len = 2 * Math.PI * r, v = Math.min(1, Math.max(0, value));
  return (
    <span className={`k-${kind} relative grid shrink-0 place-items-center`} style={{ width: size, height: size }}>
      <svg width={size} height={size} aria-hidden="true" className="absolute inset-0 -rotate-90" fill="none" strokeWidth={stroke}>
        <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--c-sunk)" />
        {v > 0 && <circle cx={size / 2} cy={size / 2} r={r} stroke="var(--k)" strokeLinecap="round" strokeDasharray={`${v * len} ${len}`} className="transition-[stroke-dasharray] duration-700" />}
      </svg>
      <span className="relative">{children}</span>
    </span>
  );
}

/** Track control for 2-3 exclusive choices. */
export function Segmented<T extends string>({ options, value, onChange, label, wide }: { wide?: boolean; options: { value: T; label: string }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex h-9 shrink-0 rounded-full bg-sunk p-[3px]">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className={`${wide ? "flex-1" : ""} whitespace-nowrap rounded-full px-3.5 text-[13px] font-semibold ${o.value === value ? "bg-(--c-thumb) text-fg shadow-sm" : "text-fg3 hover:text-fg"}`}>{o.label}</button>
      ))}
    </div>
  );
}

/** Filter pills, the active one in ink. Scrolls sideways when they do not fit. */
export function Pills<T extends string>({ options, value, onChange, label }: { options: { value: T; label: string; n?: number }[]; value: T; onChange: (v: T) => void; label: string }) {
  return (
    <div role="group" aria-label={label} className="flex shrink-0 gap-1.5 overflow-x-auto py-1 [scrollbar-width:none]">
      {options.map((o) => (
        <button key={o.value} type="button" aria-pressed={o.value === value} onClick={() => onChange(o.value)}
          className={`inline-flex h-8 shrink-0 items-center gap-1.5 rounded-full px-3.5 text-[13px] font-semibold ${o.value === value ? "bg-ink text-on-ink" : "bg-surface shadow-(--shadow-card) hover:bg-sunk"}`}>
          {o.label}{!!o.n && <span className="tabular-nums opacity-60">{o.n}</span>}
        </button>
      ))}
    </div>
  );
}

export function Search({ value, onChange, placeholder, label = placeholder, autoFocus, onKeyDown }: { value: string; onChange: (v: string) => void; placeholder: string; label?: string; autoFocus?: boolean; onKeyDown?: (e: KeyboardEvent<HTMLInputElement>) => void }) {
  return (
    <label className="flex h-10 min-w-0 flex-1 items-center gap-2 rounded-full bg-sunk px-3.5 text-fg3 focus-within:ring-2 focus-within:ring-me">
      <Icon name="search" size={17} />
      <input autoFocus={autoFocus} value={value} onChange={(e) => onChange(e.target.value)} onKeyDown={onKeyDown} placeholder={placeholder} aria-label={label}
        className="h-full min-w-0 flex-1 bg-transparent text-[14px] text-fg outline-none placeholder:text-fg3" />
      {value && <button type="button" aria-label="Șterge căutarea" onClick={() => onChange("")} className="-mr-1.5 grid h-7 w-7 place-items-center rounded-full hover:text-fg"><Icon name="close" size={14} /></button>}
    </label>
  );
}

export function Switch({ checked, onChange, label, kind = "ok", ...props }: { checked: boolean; onChange: () => void; label: string; kind?: Kind; title?: string; tabIndex?: number }) {
  return (
    <button type="button" role="switch" aria-checked={checked} aria-label={label} onClick={onChange} {...props}
      className={`k-${kind} relative h-6 w-10 shrink-0 rounded-full ${checked ? "bg-k" : "bg-press"}`}>
      <span className={`absolute top-0.5 h-5 w-5 rounded-full bg-white shadow-sm transition-[left] ${checked ? "left-[18px]" : "left-0.5"}`} />
    </button>
  );
}

export function Section({ title, action }: { title: string; action?: ReactNode }) {
  return <div className="flex items-baseline justify-between gap-3 px-1 pt-2"><h3 className="t-section">{title}</h3>{action}</div>;
}

/** Initials on the person's department tint. */
export function Avatar({ name, dept, size = 36 }: { name: string; dept?: DeptId | null; size?: number }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  return (
    <span aria-hidden="true" className={`k-${dept ?? "neutral"} grid shrink-0 place-items-center rounded-full bg-k-tint font-semibold text-k-ink`}
      style={{ width: size, height: size, fontSize: size * 0.36 }}>{initials}</span>
  );
}

export function Notice({ children, tone = "neutral", icon = "alert" }: { children: ReactNode; tone?: Tone; icon?: IconName }) {
  return <div role="status" className={`flex items-center gap-2.5 k-${TONE_KIND[tone]} rounded-2xl bg-k-tint p-3 text-[13px] font-medium leading-snug text-k-ink`}><Icon name={icon} size={18} /><span className="min-w-0 flex-1">{children}</span></div>;
}

export function Empty({ children, icon = "check" }: { children: ReactNode; icon?: IconName }) {
  return (
    <div className="grid place-items-center gap-3 px-6 py-14 text-center text-[13px] text-fg3">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-sunk"><Icon name={icon} size={22} /></span>
      <p className="max-w-64">{children}</p>
    </div>
  );
}

export const SELECT = "h-9 min-w-0 rounded-full bg-sunk px-3 text-[13px] font-medium text-fg";

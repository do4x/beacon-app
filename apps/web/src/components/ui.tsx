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

/** Map layer switch: black when on, glass when off. */
export function Chip({ on, onClick, icon, children, title }: { on: boolean; onClick: () => void; icon?: IconName; children: ReactNode; title?: string }) {
  return (
    <button type="button" onClick={onClick} aria-pressed={on} title={title}
      className={`inline-flex h-8 items-center gap-1.5 whitespace-nowrap rounded-full px-3 text-[13px] font-semibold ${on ? "bg-ink text-on-ink" : "text-fg2 hover:bg-sunk"}`}>
      {icon && <Icon name={icon} size={15} stroke={2.2} />}{children}
    </button>
  );
}

/** The round glyph of a kind: tinted, or `solid` with its gradient. */
export function KindBadge({ kind, icon, size = 40, solid }: { kind: Kind; icon: IconName; size?: number; solid?: boolean }) {
  return (
    <span aria-hidden="true" className={`k-${kind} grid shrink-0 place-items-center rounded-full ${solid ? "bg-signal text-white" : "bg-k-tint text-k-ink"}`} style={{ width: size, height: size }}>
      <Icon name={icon} size={Math.round(size * 0.5)} />
    </span>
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


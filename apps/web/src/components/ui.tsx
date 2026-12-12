// Beacon's building blocks (crowd-ops-mobile/src/ui/index.js) for the web. Colours and type roles: app/globals.css.
import type { ButtonHTMLAttributes, ReactNode } from "react";
import { Icon, type IconName } from "./Icon.tsx";

export type Tone = "critical" | "warn" | "ok" | "accent" | "sky" | "neutral";
const SOFT: Record<Tone, string> = {
  critical: "bg-critical-soft text-critical-text", warn: "bg-warn-soft text-warn-text", ok: "bg-ok-soft text-ok-text",
  accent: "bg-accent-soft text-accent", sky: "bg-sky-soft text-sky-text", neutral: "bg-sunk text-fg2",
};
const SOLID: Record<Tone, string> = {
  critical: "bg-critical text-white", warn: "bg-warn text-on-fill", ok: "bg-ok text-white",
  accent: "bg-fill text-on-fill", sky: "bg-sky text-on-fill", neutral: "bg-ink text-on-ink",
};

export function Tag({ children, tone = "neutral", solid, icon, title }: { children: ReactNode; tone?: Tone; solid?: boolean; icon?: IconName; title?: string }) {
  return (
    <span title={title} className={`t-eyebrow inline-flex items-center gap-1 whitespace-nowrap rounded-full px-2 py-1 ${(solid ? SOLID : SOFT)[tone]}`}>
      {icon && <Icon name={icon} size={12} stroke={2.4} />}{children}
    </span>
  );
}

const VARIANT = {
  accent: "bg-fill text-on-fill hover:bg-fill/85",
  ink: "bg-ink text-on-ink hover:bg-ink/85",
  soft: "bg-sunk text-fg hover:bg-line",
  danger: "bg-critical-soft text-critical-text hover:bg-critical-soft/70",
  glass: "bg-white/12 text-white hover:bg-white/20", // on the black hero card
};
export function Button({ variant = "accent", icon, children, className = "", ...props }: ButtonHTMLAttributes<HTMLButtonElement> & { variant?: keyof typeof VARIANT; icon?: IconName }) {
  return (
    <button type="button" {...props} className={`inline-flex h-9 items-center justify-center gap-1.5 whitespace-nowrap rounded-full px-4 font-display text-[13px] font-bold disabled:opacity-45 ${VARIANT[variant]} ${className}`}>
      {icon && <Icon name={icon} size={16} stroke={2.2} />}{children}
    </button>
  );
}

export function IconButton({ name, label, className = "", ...props }: Omit<ButtonHTMLAttributes<HTMLButtonElement>, "name"> & { name: IconName; label: string }) {
  return (
    <button type="button" title={label} aria-label={label} {...props}
      className={`grid h-10 w-10 shrink-0 place-items-center rounded-full border border-line bg-surface text-fg hover:bg-sunk ${className}`}>
      <Icon name={name} size={19} />
    </button>
  );
}

/** Round send button of the chat composers. */
export function SendButton({ disabled }: { disabled: boolean }) {
  return (
    <button disabled={disabled} aria-label="Trimite" title="Trimite" className={`grid h-10 w-10 shrink-0 place-items-center rounded-full ${disabled ? "bg-sunk text-fg3" : "bg-fill text-on-fill"}`}>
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

export function Card({ children, className = "" }: { children: ReactNode; className?: string }) {
  return <div className={`rounded-card border border-line bg-surface p-4 ${className}`}>{children}</div>;
}

export function IconTile({ name, tone = "neutral" }: { name: IconName; tone?: Tone }) {
  return <span className={`grid h-10 w-10 shrink-0 place-items-center rounded-[14px] ${SOFT[tone]}`}><Icon name={name} size={19} /></span>;
}

/** Initials on the person's department colour. */
export function Avatar({ name, color, size = 36 }: { name: string; color?: string; size?: number }) {
  const initials = name.split(/\s+/).filter(Boolean).slice(0, 2).map((w) => w[0].toUpperCase()).join("");
  return (
    <span aria-hidden="true" className="grid shrink-0 place-items-center rounded-full font-display font-bold text-[#0b0b12]"
      style={{ width: size, height: size, fontSize: size * 0.38, background: color ?? "#9ca3af" }}>{initials}</span>
  );
}

export function Notice({ children, tone = "neutral", icon = "alert" }: { children: ReactNode; tone?: Tone; icon?: IconName }) {
  return <div role="status" className={`flex items-center gap-2.5 rounded-[14px] p-3 text-[13px] leading-snug ${SOFT[tone]}`}><Icon name={icon} size={18} /><span className="min-w-0 flex-1">{children}</span></div>;
}

export function Empty({ children, icon = "check" }: { children: ReactNode; icon?: IconName }) {
  return (
    <div className="grid place-items-center gap-3 px-6 py-14 text-center text-[13px] text-fg3">
      <span className="grid h-12 w-12 place-items-center rounded-full bg-sunk"><Icon name={icon} size={22} /></span>
      <p className="max-w-64">{children}</p>
    </div>
  );
}

export const SELECT = "h-9 min-w-0 rounded-full border border-line bg-surface px-3 text-[13px] text-fg";

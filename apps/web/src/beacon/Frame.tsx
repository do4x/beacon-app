"use client";
// The phone itself: tabs, the new-task banner and the window around it. On a phone-sized window it is the whole page;
// on a laptop the four screens stand side by side, each in its own phone, sharing one state.
// Two pages use it: the team's screens (Shell.tsx) and operations (ops/OpsShell.tsx).
import { useEffect, useRef, useState, type ComponentType, type CSSProperties, type PointerEvent, type ReactNode } from "react";
import { actions, startLive, useScheme, useStore } from "./store.ts";
import type { ToastInfo } from "./types.ts";
import { Chip, Icon, KindBadge, cx } from "./ui.tsx";
import { MIN_WIDTH as WEB_MIN_WIDTH } from "./web/kit.tsx";

export interface Tab<K extends string> { key: K; label: string; icon: string; hash: string; Screen: ComponentType; /** A full-screen map: no fade under the tab bar. */ map?: boolean }
interface Props<K extends string> {
  tabs: Tab<K>[];
  /** The tab in front; with four phones, the phone last used. */
  tab: K;
  onTab: (k: K) => void;
  /** Four phones: one of them was touched. Defaults to `onTab`. */
  onUse?: (k: K) => void;
  /** Counts on the tabs, as seen from tab `on`. */
  badges: (on: K) => Partial<Record<K, number>>;
  /** What covers the whole phone that shows `on` (a conversation): the tab bar goes away. */
  cover?: (on: K) => ReactNode;
  /** Sheets of the phone that shows `on`; `alone`: it is the only phone. */
  sheets?: (on: K, alone: boolean) => ReactNode;
  /** The phone that gets the new-task banner when there are four. */
  toastOn: K;
  /** Four phones: the one a link has just jumped to. */
  pulse?: { tab: K; n: number } | null;
  link: { href: string; label: string };
  /** A laptop-sized window shows this instead of the four phones (the web layout of `/`). */
  web?: ReactNode;
}

/** Floating glass bar with a lens that springs to the active tab. */
function TabBar<K extends string>({ tabs, tab, onTab, badges }: Pick<Props<K>, "tabs" | "tab" | "onTab"> & { badges: Partial<Record<K, number>> }) {
  const i = tabs.findIndex((t) => t.key === tab);
  return (
    <nav className="tabbar" role="tablist" aria-label="Secțiuni">
      <span className="tab-lens" style={{ transform: `translateX(${i * 100}%)` }} />
      {tabs.map((t) => {
        const count = badges[t.key];
        return (
          <button key={t.key} type="button" role="tab" className="tab" aria-selected={t.key === tab} onClick={() => onTab(t.key)}>
            <Icon name={t.icon} size={24} stroke={t.key === tab ? 2 : 1.8} />
            <span>{t.label}</span>
            {count ? <span className="badge">{count > 99 ? "99+" : count}</span> : null}
          </button>
        );
      })}
    </nav>
  );
}

/** A new task for me. Drops from the top edge and leaves the same way: flick it up to put it away, tap to open the task. */
export function Toast() {
  const toast = useStore((x) => x.toast);
  const [on, setOn] = useState(false);
  const [shown, setShown] = useState<ToastInfo | null>(null);
  const [dy, setDy] = useState(0);
  const drag = useRef<{ y0: number; moved: boolean } | null>(null);
  const timer = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const arm = () => { clearTimeout(timer.current); timer.current = setTimeout(actions.dismissToast, 6500); };
  useEffect(() => {
    if (!toast) { setOn(false); return; }
    setShown(toast);
    const id = requestAnimationFrame(() => requestAnimationFrame(() => setOn(true)));
    arm();
    return () => { cancelAnimationFrame(id); clearTimeout(timer.current); };
  }, [toast?.id]); // eslint-disable-line react-hooks/exhaustive-deps
  if (!shown) return null;

  const open = () => { actions.focus(shown.id); actions.dismissToast(); };
  const down = (e: PointerEvent<HTMLElement>) => { e.currentTarget.setPointerCapture(e.pointerId); clearTimeout(timer.current); drag.current = { y0: e.clientY, moved: false }; };
  const move = (e: PointerEvent<HTMLElement>) => {
    if (!drag.current) return;
    const d = e.clientY - drag.current.y0;
    if (Math.abs(d) > 4) drag.current.moved = true;
    setDy(Math.min(18, d));
  };
  const up = () => {
    if (!drag.current) return;
    const { moved } = drag.current;
    drag.current = null;
    if (dy < -28) actions.dismissToast();
    else if (!moved) open();
    else arm();
    setDy(0);
  };
  return (
    <div
      className={cx("toast", on && "on", dy !== 0 && "dragging")} style={{ "--drag": `${dy}px` }} role="alert" aria-live="assertive" tabIndex={on ? 0 : -1}
      onPointerDown={down} onPointerMove={move} onPointerUp={up} onPointerCancel={up}
      onKeyDown={(e) => { if (e.key === "Enter") open(); if (e.key === "Escape") actions.dismissToast(); }}
    >
      <KindBadge kind={shown.kind} size={42} solid />
      <div className="grow">
        <div className="toast-t">{shown.title}</div>
        <div className="toast-s ellipsis">{shown.body}</div>
      </div>
      {shown.urgent ? <Chip label="Urgent" kind="crit" dot live /> : <Icon name="right" size={18} stroke={2} style={{ opacity: 0.6 }} />}
    </div>
  );
}

/** One phone. `only`: the one screen it shows (four phones); else the active tab. */
function App<K extends string>({ only, ...p }: Props<K> & { only?: K }) {
  const tab = only ?? p.tab;
  const scheme = useScheme();
  // A screen stays mounted once visited, so it keeps its scroll and its state.
  const [visited, setVisited] = useState<K[]>([tab]);
  if (!visited.includes(tab)) setVisited([...visited, tab]);
  const cover = p.cover?.(tab);
  return (
    <div className={`app theme-${scheme}`} data-tab={tab} data-map={p.tabs.find((t) => t.key === tab)?.map ? "" : undefined}>
      {p.tabs.filter((t) => visited.includes(t.key)).map(({ key, Screen }) => (
        <section key={key} className="screen" hidden={key !== tab}><Screen /></section>
      ))}
      {cover ? (cover === true ? null : <section className="screen cover">{cover}</section>) : <><div className="edge-fade" aria-hidden="true" /><TabBar tabs={p.tabs} tab={tab} onTab={p.onTab} badges={p.badges(tab)} /></>}
      {p.sheets?.(tab, !only)}
      {!only || only === p.toastOn ? <Toast /> : null}
    </div>
  );
}

/** `pulse`: changes each time a link jumps to this phone, which then lights up. */
function Device({ scale, pulse, children }: { scale: number; pulse?: number; children: ReactNode }) {
  const scheme = useScheme();
  const frame = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (pulse) frame.current?.animate([{ outlineColor: "#0A84FF" }, { outlineColor: "#0A84FF", offset: 0.45 }, { outlineColor: "#0A84FF00" }], { duration: 1100, easing: "ease-out" });
  }, [pulse]);
  const home: CSSProperties = { color: scheme === "dark" ? "#FFF" : "#000" };
  return (
    <div className="device-wrap" style={{ width: 414 * scale, height: 868 * scale }}>
      <div ref={frame} className={cx("device", `theme-${scheme}`)} style={{ transform: `scale(${scale})` }}>
        {children}
        <div className="home-ind" style={home} />
      </div>
    </div>
  );
}

/** Laptop: the four screens side by side. The active tab is the phone last used; a link to another screen lights its phone up. */
function Wall<K extends string>({ scale, ...p }: Props<K> & { scale: number }) {
  const online = useStore((x) => x.online);
  return (
    <div className="wall">
      <header className="wall-bar">
        <h1>Beacon</h1>
        <p>{online === false ? "Conexiune întreruptă. Încercăm să ne reconectăm." : "Date simulate · în timp real"}</p>
        <a className="wall-link" href={p.link.href}>{p.link.label}</a>
      </header>
      <div className="wall-phones" style={{ gap: 24 * scale }}>
        {p.tabs.map(({ key }) => {
          const use = () => { if (p.tab !== key) (p.onUse ?? p.onTab)(key); };
          return <div key={key} onPointerDownCapture={use} onFocusCapture={use}><Device scale={scale} pulse={p.pulse?.tab === key ? p.pulse.n : undefined}><App {...p} only={key} /></Device></div>;
        })}
      </div>
    </div>
  );
}

type Layout = { kind: "page" } | { kind: "web" } | { kind: "phone" | "wall"; scale: number };
function layoutNow(web: boolean): Layout {
  const w = window.innerWidth, h = window.innerHeight;
  if (web && w >= WEB_MIN_WIDTH) return { kind: "web" };
  if (w >= 1000 && h >= 500) return { kind: "wall", scale: Math.min(1, (h - 84) / 868, (w - 48) / (4 * 414 + 3 * 24)) };
  if (w >= 560 && h >= 600) return { kind: "phone", scale: Math.min(1, (h - 40) / 868) };
  return { kind: "page" };
}

export function Frame<K extends string>(p: Props<K>) {
  const { tabs, tab } = p;
  const web = p.web != null;
  const [layout, setLayout] = useState(() => layoutNow(web));
  const scheme = useScheme();
  const s = useStore((x) => ({ ready: x.ready, online: x.online }));
  useEffect(startLive, []);
  // The address keeps the tab: #harta
  const latest = useRef(p);
  latest.current = p;
  useEffect(() => {
    const resize = () => setLayout(layoutNow(latest.current.web != null));
    const hash = () => {
      const to = latest.current.tabs.find((t) => t.hash === location.hash)?.key;
      if (to && to !== latest.current.tab) (latest.current.onUse ?? latest.current.onTab)(to);
    };
    hash();
    window.addEventListener("resize", resize);
    window.addEventListener("hashchange", hash);
    return () => { window.removeEventListener("resize", resize); window.removeEventListener("hashchange", hash); };
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = scheme; }, [scheme]);
  const single = layout.kind !== "wall";
  useEffect(() => {
    const { hash } = tabs.find((t) => t.key === tab)!;
    if (single && location.hash !== hash) history.replaceState(history.state, "", hash);
  }, [tabs, tab, single]);

  if (!s.ready) return <div className="stage"><p className="boot">{s.online === false ? "Serverul nu răspunde. Încercăm din nou…" : "Se încarcă Beacon…"}</p></div>;
  if (layout.kind === "web") return <>{p.web}</>;
  if (layout.kind === "wall") return <Wall {...p} scale={layout.scale} />;
  if (layout.kind === "page") return <div className="stage bare"><App {...p} /></div>;
  return <div className="stage"><Device scale={layout.scale}><App {...p} /></Device></div>;
}

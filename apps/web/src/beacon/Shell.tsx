"use client";
// The phone: theme, tabs, sheets and the new-task banner. On a phone-sized window it is the whole page; on a laptop
// the four screens stand side by side, each in its own phone, sharing one state.
import { useEffect, useRef, useState, type CSSProperties, type PointerEvent } from "react";
import { actions, getState, sel, setState, startLive, useScheme, useStore } from "./store.ts";
import { AssistantScreen } from "./screens/AssistantScreen.tsx";
import { ChatScreen, NewDmSheet } from "./screens/ChatScreen.tsx";
import { MapScreen } from "./screens/MapScreen.tsx";
import { TaskScreen } from "./screens/TaskScreen.tsx";
import { ProfileSheet } from "./sheets/ProfileSheet.tsx";
import { ReportSheet } from "./sheets/ReportSheet.tsx";
import type { TabKey, ToastInfo } from "./types.ts";
import { Chip, Icon, KindBadge, cx } from "./ui.tsx";

const TABS: { key: TabKey; label: string; icon: string; hash: string; Screen: () => React.ReactNode }[] = [
  { key: "task", label: "Sarcină", icon: "task", hash: "#sarcina", Screen: TaskScreen },
  { key: "map", label: "Hartă", icon: "map", hash: "#harta", Screen: MapScreen },
  { key: "chat", label: "Chat", icon: "chat", hash: "#chat", Screen: ChatScreen },
  { key: "assistant", label: "Asistent", icon: "spark", hash: "#asistent", Screen: AssistantScreen },
];

/** Floating glass bar with a lens that springs to the active tab. */
function TabBar({ tab }: { tab: TabKey }) {
  const n = useStore((x) => ({ task: tab === "task" ? 0 : sel.myTasks(x).length, chat: sel.unread(x) }));
  const i = TABS.findIndex((t) => t.key === tab);
  const badges: Partial<Record<TabKey, number>> = n;
  return (
    <nav className="tabbar" role="tablist" aria-label="Secțiuni">
      <span className="tab-lens" style={{ transform: `translateX(${i * 100}%)` }} />
      {TABS.map((t) => {
        const count = badges[t.key];
        return (
          <button key={t.key} type="button" role="tab" className="tab" aria-selected={t.key === tab} onClick={() => actions.setTab(t.key)}>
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
function Toast() {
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

function Sheets() {
  const sheet = useStore((x) => x.sheet);
  return (
    <>
      <ProfileSheet open={sheet?.name === "profile"} onClose={actions.closeSheet} />
      <ReportSheet open={sheet?.name === "report"} onClose={actions.closeSheet} type={sheet?.props.type} />
      <NewDmSheet open={sheet?.name === "newdm"} onClose={actions.closeSheet} />
    </>
  );
}

/** One phone. `only`: the one screen it shows (four phones); else the active tab. */
function App({ only }: { only?: TabKey }) {
  const s = useStore((x) => ({ tab: only ?? x.tab, inThread: !!x.openChannel, sheets: !only || x.sheetTab === only }));
  const scheme = useScheme();
  // A screen stays mounted once visited, so it keeps its scroll and its state.
  const [visited, setVisited] = useState<TabKey[]>([s.tab]);
  if (!visited.includes(s.tab)) setVisited([...visited, s.tab]);
  return (
    <div className={`app theme-${scheme}`} data-tab={s.tab}>
      {TABS.filter((t) => visited.includes(t.key)).map(({ key, Screen }) => (
        <section key={key} className="screen" hidden={key !== s.tab}><Screen /></section>
      ))}
      {s.tab === "chat" && s.inThread ? null : <><div className="edge-fade" aria-hidden="true" /><TabBar tab={s.tab} /></>}
      {s.sheets ? <Sheets /> : null}
      {!only || only === "task" ? <Toast /> : null}
    </div>
  );
}

/** `pulse`: changes each time a link jumps to this phone, which then lights up. */
function Device({ scale, only, pulse }: { scale: number; only?: TabKey; pulse?: number }) {
  const scheme = useScheme();
  const frame = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (pulse) frame.current?.animate([{ outlineColor: "#0A84FF" }, { outlineColor: "#0A84FF", offset: 0.45 }, { outlineColor: "#0A84FF00" }], { duration: 1100, easing: "ease-out" });
  }, [pulse]);
  const home: CSSProperties = { color: scheme === "dark" ? "#FFF" : "#000" };
  return (
    <div className="device-wrap" style={{ width: 414 * scale, height: 868 * scale }}>
      <div ref={frame} className={cx("device", `theme-${scheme}`)} style={{ transform: `scale(${scale})` }}>
        <App only={only} />
        <div className="home-ind" style={home} />
      </div>
    </div>
  );
}

/** Laptop: the four screens side by side. The active tab is the phone last used; a link to another screen lights its phone up. */
function Wall({ scale }: { scale: number }) {
  const s = useStore((x) => ({ pulse: x.pulse, online: x.online }));
  return (
    <div className="wall">
      <header className="wall-bar">
        <h1>Beacon</h1>
        <p>{s.online === false ? "Conexiune întreruptă. Încercăm să ne reconectăm." : "Date simulate · în timp real"}</p>
        <a className="wall-link" href="/operatiuni">Alerte, camere și semnale</a>
      </header>
      <div className="wall-phones" style={{ gap: 24 * scale }}>
        {TABS.map(({ key }) => {
          const use = () => { if (getState().tab !== key) setState({ tab: key }); };
          return <div key={key} onPointerDownCapture={use} onFocusCapture={use}><Device scale={scale} only={key} pulse={s.pulse?.tab === key ? s.pulse.n : undefined} /></div>;
        })}
      </div>
    </div>
  );
}

type Layout = { kind: "page" } | { kind: "phone" | "wall"; scale: number };
function layoutNow(): Layout {
  const w = window.innerWidth, h = window.innerHeight;
  if (w >= 1000 && h >= 500) return { kind: "wall", scale: Math.min(1, (h - 84) / 868, (w - 48) / (4 * 414 + 3 * 24)) };
  if (w >= 560 && h >= 600) return { kind: "phone", scale: Math.min(1, (h - 40) / 868) };
  return { kind: "page" };
}

const fromHash = () => TABS.find((t) => t.hash === location.hash)?.key;

export default function Shell() {
  const [layout, setLayout] = useState(layoutNow);
  const scheme = useScheme();
  const s = useStore((x) => ({ ready: x.ready, online: x.online, tab: x.tab }));
  useEffect(startLive, []);
  useEffect(() => {
    const resize = () => setLayout(layoutNow());
    const hash = () => { const tab = fromHash(); if (tab && tab !== getState().tab) setState({ tab, openChannel: null }); };
    hash();
    window.addEventListener("resize", resize);
    window.addEventListener("hashchange", hash);
    return () => { window.removeEventListener("resize", resize); window.removeEventListener("hashchange", hash); };
  }, []);
  useEffect(() => { document.documentElement.dataset.theme = scheme; }, [scheme]);
  const single = layout.kind !== "wall";
  useEffect(() => {
    const hash = TABS.find((t) => t.key === s.tab)!.hash;
    if (single && location.hash !== hash) history.replaceState(history.state, "", hash);
  }, [s.tab, single]);

  if (!s.ready) return <div className="stage"><p className="boot">{s.online === false ? "Serverul nu răspunde. Încercăm din nou…" : "Se încarcă Beacon…"}</p></div>;
  if (layout.kind === "wall") return <Wall scale={layout.scale} />;
  if (layout.kind === "page") return <div className="stage bare"><App /></div>;
  return <div className="stage"><Device scale={layout.scale} /></div>;
}

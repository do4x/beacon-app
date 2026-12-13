"use client";
// The web layout of `/` on a laptop (design/beacon-redesign/js/web/shell.js): side menu, the page area, dialogs,
// the new-task banner and notices. Narrower windows get the phone (Frame.tsx decides).
import { useEffect, useState, type ComponentType, type ReactNode } from "react";
import { Toast } from "../Frame.tsx";
import type { Tab } from "../Frame.tsx";
import { STATUS, ROLE_WORD, deptMeta } from "../labels.ts";
import { actions, sel, useScheme, useStore } from "../store.ts";
import type { TabKey } from "../types.ts";
import { Avatar, Button, Icon, cx } from "../ui.tsx";
import { DemoMenu, demoOn } from "./DemoMenu.tsx";
import { RAIL_WIDTH, WebMode, useViewport } from "./kit.tsx";
import { TaskPage } from "./TaskPage.tsx";
import { MapPage } from "./MapPage.tsx";
import { ChatPage } from "./ChatPage.tsx";
import { AssistantPage } from "./AssistantPage.tsx";
import { DialogExtras } from "./dialogs.tsx";

const PAGES: Record<TabKey, ComponentType<{ active: boolean }>> = { task: TaskPage, map: MapPage, chat: ChatPage, assistant: AssistantPage };

function Sidebar({ tabs, rail, link }: { tabs: Tab<TabKey>[]; rail: boolean; link: { href: string; label: string; short: string } }) {
  const s = useStore((x) => ({ tab: x.tab, tasks: sel.myTasks(x).length, unread: sel.unread(x), me: sel.me(x) }));
  const badges: Partial<Record<TabKey, number>> = { task: s.tab === "task" ? 0 : s.tasks, chat: s.unread };
  const me = s.me;
  const st = me?.on_shift === false ? "offline" : me?.status ?? "offline";
  const role = me ? ROLE_WORD[me.department] ?? deptMeta(me.department).name : "";
  const tip = (t: string) => (rail ? t : undefined);
  const [demo] = useState(demoOn);
  return (
    <aside className={cx("web-side", rail && "rail")} aria-label="Meniu">
      <div className="web-brand">
        <span className="web-mark" aria-hidden="true"><Icon name="task" size={20} stroke={2.1} /></span>
        {rail ? null : <span className="grow"><span className="web-brand-t">Beacon</span><span className="web-brand-s">NIBIRU 2026 · staff</span></span>}
      </div>
      <nav className="web-nav" aria-label="Secțiuni">
        {tabs.map((t) => {
          const n = badges[t.key];
          return (
            <button key={t.key} type="button" className="web-nav-item" aria-current={t.key === s.tab ? "page" : undefined} aria-label={tip(t.label)} title={tip(t.label)} onClick={() => actions.setTab(t.key)}>
              <Icon name={t.icon} size={22} stroke={t.key === s.tab ? 2 : 1.8} />
              {rail ? null : <span className="grow">{t.label}</span>}
              {n ? <span className="badge" aria-label={t.key === "chat" ? `${n} necitite` : `${n} sarcini`}>{n > 99 ? "99+" : n}</span> : null}
            </button>
          );
        })}
      </nav>
      <div className="web-side-cta">
        {rail
          ? <button type="button" className="web-nav-item" aria-label="Raportează un incident" title="Raportează un incident" onClick={() => actions.openSheet("report")}><Icon name="megaphone" size={22} stroke={1.8} /></button>
          : <Button title="Raportează" icon="megaphone" variant="secondary" size="sm" style={{ width: "100%", height: 44 }} onClick={() => actions.openSheet("report")} />}
      </div>
      <div className="web-side-foot">
        {demo ? <DemoMenu rail={rail} /> : null}
        <a className="web-nav-item" href={link.href} aria-label={tip(link.label)} title={tip(link.label)}>
          <Icon name="signal" size={22} stroke={1.8} />
          {rail ? null : <span className="grow">{link.short}</span>}
        </a>
        <button type="button" className="web-me" aria-label={me ? `Profil: ${me.name}, ${STATUS[st]?.label}` : "Profil"} title={tip("Profil")} onClick={() => actions.openSheet("profile")}>
          <Avatar name={me?.name ?? "?"} dept={me?.department} size={40} status={st} ring />
          {rail ? null : <span className="grow"><span className="web-me-t ellipsis">{me?.name ?? "Alege un cont"}</span><span className="web-me-s">{[role, me?.zone_name].filter(Boolean).join(" · ")}</span></span>}
        </button>
      </div>
    </aside>
  );
}

/** "Raport trimis…" and the like: one line at the top of the page, wherever I am. */
function Snack() {
  const n = useStore((x) => x.notice);
  if (!n) return null;
  return (
    <div className={`web-snack k-${n.kind ?? "neutral"}`} role="status" aria-live="polite" key={n.id}>
      <span className="web-snack-ic"><Icon name={n.icon ?? "info"} size={18} stroke={2.2} /></span>
      <span>{n.text}</span>
    </div>
  );
}

export function WebShell({ tabs, sheets, link }: { tabs: Tab<TabKey>[]; sheets: ReactNode; link: { href: string; label: string; short: string } }) {
  const { w } = useViewport();
  const tab = useStore((x) => x.tab);
  const scheme = useScheme();
  // A page stays mounted once visited, so it keeps its scroll and its state.
  const [visited, setVisited] = useState<TabKey[]>([tab]);
  if (!visited.includes(tab)) setVisited([...visited, tab]);
  useEffect(() => { document.querySelector("meta[name=theme-color]")?.setAttribute("content", scheme === "dark" ? "#0A0B0F" : "#F3F3F5"); }, [scheme]);

  const rail = w < RAIL_WIDTH;
  return (
    <WebMode.Provider value={true}>
      <div className={`app web theme-${scheme}`} data-tab={tab}>
        <Sidebar tabs={tabs} rail={rail} link={link} />
        <main className="web-main">
          {tabs.filter((t) => visited.includes(t.key)).map((t) => {
            const P = PAGES[t.key];
            return (
              <section key={t.key} className={`web-page web-page-${t.key}`} hidden={t.key !== tab} aria-hidden={t.key !== tab ? "true" : undefined} aria-label={t.label}>
                <P active={t.key === tab} />
              </section>
            );
          })}
          <Snack />
        </main>
        {sheets}
        <Toast />
        <DialogExtras />
      </div>
    </WebMode.Provider>
  );
}

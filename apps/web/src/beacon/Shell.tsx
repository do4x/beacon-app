"use client";
// The home page: the team's four phone screens and their sheets; on a laptop, the web layout (web/WebShell.tsx).
import { Frame, type Tab } from "./Frame.tsx";
import { actions, sel, setState, useStore } from "./store.ts";
import { AssistantScreen } from "./screens/AssistantScreen.tsx";
import { ChatScreen, NewDmSheet } from "./screens/ChatScreen.tsx";
import { MapScreen } from "./screens/MapScreen.tsx";
import { TaskScreen } from "./screens/TaskScreen.tsx";
import { ProfileSheet } from "./sheets/ProfileSheet.tsx";
import { ReportSheet } from "./sheets/ReportSheet.tsx";
import type { TabKey } from "./types.ts";
import { WebShell } from "./web/WebShell.tsx";

const TABS: Tab<TabKey>[] = [
  { key: "task", label: "Sarcină", icon: "task", hash: "#sarcina", Screen: TaskScreen },
  { key: "map", label: "Hartă", icon: "map", hash: "#harta", Screen: MapScreen, map: true },
  { key: "chat", label: "Chat", icon: "chat", hash: "#chat", Screen: ChatScreen },
  { key: "assistant", label: "Asistent", icon: "spark", hash: "#asistent", Screen: AssistantScreen },
];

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

export default function Shell() {
  const s = useStore((x) => ({ tab: x.tab, thread: !!x.openChannel, pulse: x.pulse, sheetTab: x.sheetTab, tasks: sel.myTasks(x).length, unread: sel.unread(x) }));
  return (
    <Frame
      tabs={TABS}
      tab={s.tab}
      onTab={actions.setTab}
      onUse={(tab) => setState({ tab })}
      badges={(on) => ({ task: on === "task" ? 0 : s.tasks, chat: s.unread })}
      cover={(on) => on === "chat" && s.thread}
      sheets={(on, alone) => (alone || s.sheetTab === on ? <Sheets /> : null)}
      toastOn="task"
      pulse={s.pulse}
      link={{ href: "/operatiuni", label: "Alerte, camere și semnale" }}
      web={<WebShell tabs={TABS} sheets={<Sheets />} link={{ href: "/operatiuni", label: "Alerte, camere și semnale", short: "Operațiuni" }} />}
    />
  );
}

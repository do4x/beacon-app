"use client";
// Web page (placeholder): the phone screen in a centred column until the desktop page is built.
import { TaskScreen } from "../screens/TaskScreen.tsx";
import { Pane } from "./kit.tsx";

export function TaskPage(_: { active: boolean }) {
  return <div className="web-fallback"><Pane><TaskScreen /></Pane></div>;
}

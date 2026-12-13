"use client";
// Web page (placeholder): the phone screen in a centred column until the desktop page is built.
import { AssistantScreen } from "../screens/AssistantScreen.tsx";
import { Pane } from "./kit.tsx";

export function AssistantPage(_: { active: boolean }) {
  return <div className="web-fallback"><Pane><AssistantScreen /></Pane></div>;
}

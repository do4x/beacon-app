"use client";
// Web page (placeholder): the phone screen in a centred column until the desktop page is built.
import { ChatScreen } from "../screens/ChatScreen.tsx";
import { Pane } from "./kit.tsx";

export function ChatPage(_: { active: boolean }) {
  return <div className="web-fallback"><Pane><ChatScreen /></Pane></div>;
}

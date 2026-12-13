"use client";
// Web page (placeholder): the phone screen in a centred column until the desktop page is built.
import { MapScreen } from "../screens/MapScreen.tsx";
import { Pane } from "./kit.tsx";

export function MapPage(_: { active: boolean }) {
  return <div className="web-fallback"><Pane><MapScreen /></Pane></div>;
}

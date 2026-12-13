"use client";
import dynamic from "next/dynamic";
import "../beacon/css/tokens.css";
import "../beacon/css/page.css";
import "../beacon/css/app.css";
import "../beacon/css/task.css";
import "../beacon/css/map.css";
import "../beacon/css/chat.css";
import "../beacon/css/assistant.css";
import "../beacon/css/sheets.css";
import "../beacon/css/web.css";
import "../beacon/css/web-task.css";
import "../beacon/css/web-map.css";
import "../beacon/css/web-chat.css";
import "../beacon/css/web-assistant.css";
import "../beacon/css/web-dialogs.css";

// The phone screens (src/beacon). They read the window and localStorage when they start: client-side only.
const Shell = dynamic(() => import("../beacon/Shell.tsx"), { ssr: false, loading: () => <div className="stage"><p className="boot">Se încarcă Beacon…</p></div> });

export default function Page() {
  return <Shell />;
}

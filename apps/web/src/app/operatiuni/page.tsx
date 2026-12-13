"use client";
import dynamic from "next/dynamic";
import "../../beacon/css/tokens.css";
import "../../beacon/css/page.css";
import "../../beacon/css/app.css";
import "../../beacon/css/task.css";
import "../../beacon/css/map.css";
import "../../beacon/css/chat.css";
import "../../beacon/css/sheets.css";
import "../../beacon/css/ops.css";

// The operations phones (src/beacon/ops). They read the window and localStorage when they start: client-side only.
const OpsShell = dynamic(() => import("../../beacon/ops/OpsShell.tsx"), { ssr: false, loading: () => <div className="stage"><p className="boot">Se încarcă Beacon…</p></div> });

export default function Page() {
  return <OpsShell />;
}

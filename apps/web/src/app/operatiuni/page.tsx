"use client";
import dynamic from "next/dynamic";
import "leaflet/dist/leaflet.css";
import "../globals.css";

// The operations dashboard (the home page is src/beacon: the phone screens). Leaflet touches `window` at import time: render client-side only.
const Staff = dynamic(() => import("../../views/Staff.tsx").then((m) => m.Staff), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-fg3">Se încarcă dashboard-ul…</div>,
});

export default function Page() {
  return <Staff />;
}

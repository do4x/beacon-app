"use client";
import dynamic from "next/dynamic";

// The staff dashboard is the home page (/staff redirects here, next.config.ts). Leaflet touches `window` at import time: render client-side only.
const Staff = dynamic(() => import("../views/Staff.tsx").then((m) => m.Staff), {
  ssr: false,
  loading: () => <div className="grid h-full place-items-center text-fg3">Se încarcă dashboard-ul…</div>,
});

export default function Page() {
  return <Staff />;
}

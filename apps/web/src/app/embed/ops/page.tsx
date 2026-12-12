"use client";
import dynamic from "next/dynamic";
import "leaflet/dist/leaflet.css";
import "../../globals.css";

// In-app WebView page for the Expo app (apps/mobile). Leaflet needs `window`: client-side only.
const View = dynamic(() => import("../../../views/EmbedOps.tsx").then((m) => m.EmbedOps), {
  ssr: false,
  loading: () => <div className="grid h-[100dvh] place-items-center bg-bg text-fg3">Se încarcă harta…</div>,
});

export default function Page() {
  return <View />;
}

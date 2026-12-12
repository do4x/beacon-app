"use client";
import dynamic from "next/dynamic";
import "leaflet/dist/leaflet.css";
import "../globals.css";

const Map3DTest = dynamic(() => import("../../views/Map3DTest.tsx").then((m) => m.Map3DTest), { ssr: false });

export default function Page() {
  return <Map3DTest />;
}

// Beacon's line icons (crowd-ops-mobile/src/ui/Icon.js): 24 x 24, 2 px round strokes; `fill` shapes are solid.
import type { ReactElement } from "react";

type Part = { d: string; fill?: boolean } | { circle: [number, number, number] } | { dot: [number, number, number] };
const ICONS = {
  task: [{ circle: [12, 12, 9] }, { circle: [12, 12, 4.5] }, { dot: [12, 12, 1.6] }],
  map: [{ d: "M9 4.5 3.5 6.6v13l5.5-2.1 6 2.1 5.5-2.1v-13L15 6.6 9 4.5z" }, { d: "M9 4.5v13M15 6.6v13" }],
  chat: [{ d: "M5 4.5h14a2 2 0 0 1 2 2v9a2 2 0 0 1-2 2h-8.5L6 21v-3.5H5a2 2 0 0 1-2-2v-9a2 2 0 0 1 2-2z" }],
  spark: [
    { d: "M11 3.5c.7 4.6 2 5.9 6.5 6.5-4.5.7-5.8 2-6.5 6.5-.7-4.5-2-5.8-6.5-6.5 4.5-.6 5.8-1.9 6.5-6.5z", fill: true },
    { d: "M18.5 14.5c.3 1.9 1 2.6 2.8 2.8-1.8.3-2.5 1-2.8 2.8-.3-1.8-1-2.5-2.8-2.8 1.8-.2 2.5-.9 2.8-2.8z", fill: true },
  ],
  send: [{ d: "M12 19.5V5M5.5 11.5 12 5l6.5 6.5" }],
  check: [{ d: "M5 12.5l4.5 4.5L19 7.5" }],
  checks: [{ d: "M2.5 12.5l4 4L15 8" }, { d: "M11.5 16l.5.5L21 8" }],
  down: [{ d: "M6 9l6 6 6-6" }],
  right: [{ d: "M9 5.5l6.5 6.5L9 18.5" }],
  left: [{ d: "M15 5.5 8.5 12l6.5 6.5" }],
  close: [{ d: "M6 6l12 12M18 6 6 18" }],
  plus: [{ d: "M12 5v14M5 12h14" }],
  person: [{ circle: [12, 8, 4] }, { d: "M4.5 20.5c1.4-3.8 4.2-5.6 7.5-5.6s6.1 1.8 7.5 5.6" }],
  users: [{ circle: [9, 8, 3.5] }, { d: "M2.5 20c1-3.6 3.5-5.2 6.5-5.2s5.5 1.6 6.5 5.2" }, { d: "M15.5 4.6a3.5 3.5 0 0 1 0 6.8M17.5 14.9c2 .6 3.3 2.2 4 5.1" }],
  layers: [{ d: "M12 3.5 21 8.5l-9 5-9-5 9-5z" }, { d: "M3 13l9 5 9-5" }],
  locate: [{ circle: [12, 12, 6.5] }, { dot: [12, 12, 2.2] }, { d: "M12 2v3M12 19v3M2 12h3M19 12h3" }],
  megaphone: [{ d: "M3.5 10v4a1 1 0 0 0 1 1H7l6.5 4.5v-15L7 9H4.5a1 1 0 0 0-1 1z" }, { d: "M17 8.5a5 5 0 0 1 0 7" }],
  hash: [{ d: "M5 9h15M4 15h15M10.5 4 8.5 20M15.5 4l-2 16" }],
  alert: [{ d: "M12 3.8 21.5 20h-19L12 3.8z" }, { d: "M12 10v4.5" }, { dot: [12, 17.3, 1.2] }],
  clock: [{ circle: [12, 12, 9] }, { d: "M12 7v5.2l3.2 2" }],
  lock: [{ d: "M6.5 10.5h11a1 1 0 0 1 1 1v8a1 1 0 0 1-1 1h-11a1 1 0 0 1-1-1v-8a1 1 0 0 1 1-1z" }, { d: "M8.5 10.5V8a3.5 3.5 0 0 1 7 0v2.5" }],
  walk: [{ circle: [13, 4.5, 1.8] }, { d: "M10 21l2-6 2.5 2.5V21M9 11.5 11 8l3.5 1.5L16 13M11 8l-1 5" }],
  sun: [{ circle: [12, 12, 4.2] }, { d: "M12 2.5v2.2M12 19.3v2.2M2.5 12h2.2M19.3 12h2.2M5.3 5.3l1.6 1.6M17.1 17.1l1.6 1.6M5.3 18.7l1.6-1.6M17.1 6.9l1.6-1.6" }],
  moon: [{ d: "M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z" }],
  refresh: [{ d: "M20 11a8 8 0 0 0-14.3-4.5L4 8.5M4 4v4.5h4.5" }, { d: "M4 13a8 8 0 0 0 14.3 4.5L20 15.5M20 20v-4.5h-4.5" }],
  flame: [{ d: "M12 21c3.9 0 6.5-2.6 6.5-6.3 0-4.2-3.4-6-4.4-10.2-2.2 1.6-3.3 3.7-3.1 6.2-1.4-.6-2.2-1.8-2.4-3.2-1.9 1.8-3.1 4.2-3.1 7.2C5.5 18.4 8.1 21 12 21z" }],
  pin: [{ d: "M12 21s6.5-5.6 6.5-11.2a6.5 6.5 0 0 0-13 0C5.5 15.4 12 21 12 21z" }, { circle: [12, 9.8, 2.3] }],
  server: [{ d: "M5 4.5h14a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 9V6A1.5 1.5 0 0 1 5 4.5zM5 13.5h14a1.5 1.5 0 0 1 1.5 1.5v3a1.5 1.5 0 0 1-1.5 1.5H5A1.5 1.5 0 0 1 3.5 18v-3A1.5 1.5 0 0 1 5 13.5z" }, { dot: [7.5, 7.5, 1.1] }, { dot: [7.5, 16.5, 1.1] }],
  cross: [{ d: "M9.5 4h5v5.5H20v5h-5.5V20h-5v-5.5H4v-5h5.5V4z" }],
  shield: [{ d: "M12 3.5 19 6v5.5c0 4.5-3 7.6-7 9-4-1.4-7-4.5-7-9V6l7-2.5z" }],
  child: [{ circle: [12, 5.5, 2.4] }, { d: "M7 11.5l5-2.6 5 2.6M12 8.9v5.6M9 21l3-6.5 3 6.5" }],
  broom: [{ d: "M15.5 3.5 12 11" }, { d: "M7 11h9.5l2 9h-13.5L7 11z" }, { d: "M10 15v5M13.5 15v5" }],
  wrench: [{ d: "M14.8 4.6a4.6 4.6 0 0 0-4.2 6.2L4.4 17a2.1 2.1 0 0 0 3 3l6.2-6.2a4.6 4.6 0 0 0 6.1-4.4l-2.9 2.9-2.4-.6-.6-2.4 2.9-2.9a4.6 4.6 0 0 0-1.9-.8z" }],
  cup: [{ d: "M6 4h12l-1.6 15.2a1.6 1.6 0 0 1-1.6 1.3H9.2a1.6 1.6 0 0 1-1.6-1.3L6 4z" }, { d: "M6.6 9.5h10.8" }],
  coffee: [{ d: "M4.5 9h12v5a5 5 0 0 1-5 5h-2a5 5 0 0 1-5-5V9z" }, { d: "M16.5 10.5h1.5a2.5 2.5 0 0 1 0 5h-1.8M8 3.5v2.5M12 3.5v2.5" }],
  search: [{ circle: [11, 11, 6.5] }, { d: "M16 16l4.5 4.5" }],
  compose: [{ d: "M12 4.5H6.5a2 2 0 0 0-2 2v11a2 2 0 0 0 2 2h11a2 2 0 0 0 2-2V12" }, { d: "M18.2 3.6a1.6 1.6 0 0 1 2.2 2.2L12.5 13.7l-3 .8.8-3 7.9-7.9z" }],
  // web only
  camera: [{ d: "M4 7.5 16 4l1.6 5.6-12 3.5L4 7.5z" }, { d: "M9.5 12v3.5a2 2 0 0 1-2 2H3.5M3.5 14.5v6M17.2 8l3.3-1 .6 2-3.4 1" }],
  signal: [{ d: "M5 5a10 10 0 0 0 0 14M19 5a10 10 0 0 1 0 14M8 8a5.6 5.6 0 0 0 0 8M16 8a5.6 5.6 0 0 1 0 8" }, { dot: [12, 12, 1.8] }],
  music: [{ d: "M9 18V5.5l11-2V16" }, { circle: [6.5, 18, 2.5] }, { circle: [17.5, 16, 2.5] }],
  drop: [{ d: "M12 3.5s6 6.3 6 10.8a6 6 0 0 1-12 0C6 9.8 12 3.5 12 3.5z" }],
  bus: [{ d: "M6 4.5h12a1.5 1.5 0 0 1 1.5 1.5v11h-15V6A1.5 1.5 0 0 1 6 4.5zM4.5 12h15M7 17v2.5M17 17v2.5" }, { dot: [8, 14.6, 1] }, { dot: [16, 14.6, 1] }],
} satisfies Record<string, Part[]>;

export type IconName = keyof typeof ICONS;
const partsOf = (name: IconName): Part[] => ICONS[name];

export function Icon({ name, size = 20, stroke = 1.8, className = "" }: { name: IconName; size?: number; stroke?: number; className?: string }): ReactElement {
  return (
    <svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={stroke} strokeLinecap="round" strokeLinejoin="round"
      aria-hidden="true" className={`shrink-0 ${className}`}>
      {partsOf(name).map((p, i) =>
        "circle" in p ? <circle key={i} cx={p.circle[0]} cy={p.circle[1]} r={p.circle[2]} />
          : "dot" in p ? <circle key={i} cx={p.dot[0]} cy={p.dot[1]} r={p.dot[2]} fill="currentColor" stroke="none" />
            : <path key={i} d={p.d} {...(p.fill ? { fill: "currentColor", stroke: "none" } : {})} />)}
    </svg>
  );
}

/** The same icon as an HTML string, for Leaflet's divIcon. */
export function iconHtml(name: IconName, size: number, color: string) {
  const inner = partsOf(name).map((p) =>
    "circle" in p ? `<circle cx="${p.circle[0]}" cy="${p.circle[1]}" r="${p.circle[2]}"/>`
      : "dot" in p ? `<circle cx="${p.dot[0]}" cy="${p.dot[1]}" r="${p.dot[2]}" fill="${color}" stroke="none"/>`
        : `<path d="${p.d}"${p.fill ? ` fill="${color}" stroke="none"` : ""}/>`).join("");
  return `<svg width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" stroke="${color}" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round">${inner}</svg>`;
}

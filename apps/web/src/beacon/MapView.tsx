"use client";
// The official NIBIRU 2026 map (assets/day.webp, night.webp, heat.webp). Everything on it is in image pixels
// of that map, the frame the server uses for staff GPS, tasks and walking routes. As in the phone app,
// pins and the route live in an unscaled layer that follows the transform, so they keep their size.
import type { KeyboardEvent, MutableRefObject, PointerEvent, ReactNode } from "react";
import { useState, useEffect, useRef } from "react";
import { kindMeta, deptMeta, fmtNum } from "./labels.ts";
import { MAP_SATELLITE } from "../../../../packages/shared/geo.ts";
import type { HeatMotion } from "../lib/heatMotion.ts";
import { cx, Icon, Avatar } from "./ui.tsx";
import type { Route, Hotspot, Heat, StaffStatus, Point } from "./types.ts";

interface View { s: number; tx: number; ty: number }
interface Insets { top: number; bottom: number; left?: number; right?: number }
/** Room kept clear of overlays when framing. left / right default to side. */
export interface Pad extends Insets { side?: number }
/** For controls outside the map (the web layout's zoom buttons, page-level keys). */
export interface MapApi { zoomBy: (factor: number) => void; panBy: (dx: number, dy: number) => void; untouched: () => boolean }
interface Box { x0: number; y0: number; x1: number; y1: number }
type Size2 = [number, number];
/** What to frame: points or a box, with its own zoom limits. */
export interface Frame { pts?: (Point | null)[]; box?: Box; maxFit?: number; minBox?: Size2; pad?: Partial<Pad> }
export interface Pin extends Point { id: string; name: string; dept: string; status?: StaffStatus; crew?: boolean; ring?: string | null; label?: string }
/** An area drawn on the map, in image pixels. */
export interface Shape { key: string; points: [number, number][]; color: string; fill: number; strong?: boolean }
interface Target extends Point { kind: string; urgent: boolean; label?: string }
export type CrowdClass = 'liber' | 'aerisit' | 'plin' | 'monitor' | 'risc';

const W = 3840;
const H = 2016;
const GROUNDS = { x0: 1430, y0: 300, x1: 3620, y1: 2000 };
const MAX_SCALE = 1.6;
const FAR = 0.24; // zoomed out past this, colleagues are dots: initials would only pile up
export const MAP = { W, H, GROUNDS };

// The poster title printed on the official map ("NIBIRU / HARTA OFICIALA 2026", right above the Central Stage)
// sits on a flat field. `untitled` covers it with two strips cut from that same field just above it (image
// pixels; identical in day.webp and night.webp), so no colour is invented and the heat layer still lies on top.
const TITLE_PATCH = [
  { x: 2736, y: 136, w: 820, h: 132, sx: 2736, sy: 4 },
  { x: 2736, y: 268, w: 820, h: 132, sx: 2736, sy: 4 },
];

// Like labels on a map: a colleague whose avatar would cover a pin already drawn (another colleague, the task,
// me, a crowd figure, another incident) becomes a dot. The open one and the crew always keep their avatar; of two
// others, the free one does (who can help). Positions are compared at the current scale only (a pan moves all).
function dotted(people: Pin[], s: number, selectedId: string | null | undefined, obstacles: (Point & { r: number })[]) {
  const placed = obstacles.map((o) => ({ x: o.x * s, y: o.y * s, r: o.r }));
  const rank = (p: Pin) => (p.id === selectedId ? 3 : p.crew ? 2 : p.status === 'liber' ? 1 : 0);
  const dots = new Set();
  for (const p of [...people].sort((a, b) => rank(b) - rank(a))) {
    const x = p.x * s;
    const y = p.y * s;
    if (rank(p) < 2 && placed.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + 13)) dots.add(p.id);
    else placed.push({ x, y, r: rank(p) === 3 ? 20 : 13 }); // the open one is drawn raised (scaled 1.22 + ring)
  }
  return dots;
}

const minScale = (w: number, h: number) => Math.min(Math.max(w / W, h / H), w / (GROUNDS.x1 - GROUNDS.x0 + 400));
// Content smaller than the view is centred; larger content may not show an empty edge. With insets (the
// overlays' height, overscroll) the edge may slide under the overlays, so what lies near the top or bottom of
// the sheet can still be brought to the clear middle of the screen.
const clampAxis = (t: number, view: number, content: number, a: number = 0, b: number = 0) =>
  content <= view - a - b ? a + (view - a - b - content) / 2 : Math.min(a, Math.max(view - b - content, t));
const clampView = (v: View, w: number, h: number, ins: Insets | null) => {
  const s = Math.min(MAX_SCALE, Math.max(minScale(w, h), v.s));
  return { s, tx: clampAxis(v.tx, w, W * s, ins?.left || 0, ins?.right || 0), ty: clampAxis(v.ty, h, H * s, ins?.top || 0, ins?.bottom || 0) };
};
// Scale and offset that show the box inside the view, leaving room for overlays: at the top and bottom, and (on
// a wide screen, where panels float beside the map) on the left and right. pad.left / pad.right default to pad.side.
// room: the scale the clear rectangle has space for (below view.s the box does not fit in it even at the farthest
// zoom); miss: how far (px) the box's centre lands outside the rectangle, when the sheet's edges stop the map short.
function fitBox(box: Box, w: number, h: number, pad: Pad, maxS: number = 0.75, minBox: Size2 = [1100, 800], ins: Insets | null) {
  const l = pad.left ?? pad.side ?? 0;
  const r = pad.right ?? pad.side ?? 0;
  const bw = Math.max(minBox[0], box.x1 - box.x0);
  const bh = Math.max(minBox[1], box.y1 - box.y0);
  const fit = Math.min(maxS, (w - l - r) / bw, (h - pad.top - pad.bottom) / bh);
  const s = Math.min(MAX_SCALE, Math.max(minScale(w, h), fit));
  const cx0 = (box.x0 + box.x1) / 2;
  const cy0 = (box.y0 + box.y1) / 2;
  const view = clampView({ s, tx: l + (w - l - r) / 2 - cx0 * s, ty: pad.top + (h - pad.top - pad.bottom) / 2 - cy0 * s }, w, h, ins);
  const px = cx0 * view.s + view.tx;
  const py = cy0 * view.s + view.ty;
  const miss = Math.max(0, l - px, px - (w - r)) + Math.max(0, pad.top - py, py - (h - pad.bottom));
  return { view, room: fit, miss };
}
const boxOf = (pts: Point[]) => ({ x0: Math.min(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), x1: Math.max(...pts.map((p) => p.x)), y1: Math.max(...pts.map((p) => p.y)) });
const ease = (t: number) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

export const heatClass = (v: number): CrowdClass => (v >= 5 ? 'risc' : v >= 3.5 ? 'monitor' : v >= 2 ? 'plin' : v >= 1 ? 'aerisit' : 'liber');

/** The moving heat: a copy of `motion`'s picture, stretched over the ground it covers. */
function HeatLayer({ motion }: { motion: HeatMotion }) {
  const ref = useRef<HTMLCanvasElement | null>(null);
  useEffect(() => motion.watch(() => {
    const g = ref.current?.getContext('2d');
    if (!g) return;
    g.globalCompositeOperation = 'copy'; // replaces what was there, transparent ground included
    g.drawImage(motion.canvas, 0, 0);
  }), [motion]);
  const { x, y, w, h } = motion.box;
  return <canvas ref={ref} className="map-heat on" aria-hidden="true" width={motion.canvas.width} height={motion.canvas.height} style={{ left: x, top: y, width: w, height: h }} />;
}

interface Spot extends Hotspot { key: number; gone?: boolean }
const SAME_SPOT = 90; // map pixels (~25 m): the same crowd a moment later, its label moves; farther, another one comes in
const SPOT_OUT = 260; // ms, as in css/map.css
/** The crowd figures keep their identity from one moment to the next, and the ones that end stay a little, to fade out. */
function useSpots(now: Hotspot[]) {
  const [spots, setSpots] = useState<Spot[]>([]);
  const n = useRef(0);
  const sig = now.map((h) => `${Math.round(h.x)},${Math.round(h.y)},${h.max.toFixed(1)}`).join();
  useEffect(() => {
    setSpots((old) => {
      const left = [...old];
      const next = now.map((h): Spot => {
        const i = left.findIndex((o) => Math.hypot(o.x - h.x, o.y - h.y) < SAME_SPOT);
        return { ...h, key: i < 0 ? ++n.current : left.splice(i, 1)[0].key };
      });
      return [...next, ...left.map((o) => ({ ...o, gone: true }))];
    });
    const t = setTimeout(() => setSpots((all) => (all.some((x) => x.gone) ? all.filter((x) => !x.gone) : all)), SPOT_OUT);
    return () => clearTimeout(t);
  }, [sig]); // eslint-disable-line react-hooks/exhaustive-deps
  return spots;
}

/**
 * MapView props:
 *   night, heat (a picture), motion (the live crowd, instead of it): layers; me {x,y}; target {x,y,kind,urgent,label}; route [[x,y],...];
 *   people [{id,x,y,name,dept,status?,crew?,ring?,label?}]; hotspots [{x,y,max}]; interactive (pan, pinch, wheel,
 *   keys); pad {top,bottom,side}; frameKey (re-frame); maxFit (closest zoom when framing); minBox; onPerson(id);
 *   children (overlay controls)
 * Optional, for the Hartă tab:
 *   frame {pts:[{x,y}] | box:{x0,y0,x1,y1}, maxFit?, minBox?, pad?}: what to frame instead of the route / me + target
 *   overscroll {top,bottom}: how far the sheet's edge may slide under overlays (px), so the edges can be centred;
 *     the sheet's top and bottom edges then get .map-edge elements, to fade them into the background
 *   routes [{id, points:[[x,y],...], kind}]: other people's walking routes, dotted in the kind colour, under mine
 *   marks [{key, x, y, node}]: extra pins in map space (other incidents), above the people
 *   selectedId: the person whose card is open, drawn raised; onTarget: makes the task pin a button;
 *   onTap(p): a tap on the bare map, in image pixels (closes cards and menus)
 *   untitled: hide the poster title printed on the map; declutter: colleagues that would cover another pin
 *     become dots; routeDashed: my route is an estimate (straight line), drawn dashed;
 *   shapes: areas under the pins (zones); satellite: the photo-like view instead of the illustration;
 *   under: a drawing in image pixels, below the pins (the cameras' fields);
 *   reveal {x, y, key}: pan just enough to bring that point out from under the overlays (an opened card)
 * Optional, for the web layout (panels float beside the map):
 *   pad may carry left / right (instead of side), and may be a list of pads: each one a clear rectangle between
 *     the overlays. Framing takes the first the box fits in, unless a later one shows it clearly larger (12 %);
 *     when it fits in none, the roomiest; one the sheet's edge keeps the box out of is passed over.
 *   overscroll may carry left / right as well (the sheet's side edges then get .map-edge-x elements)
 *   api: a ref that receives { zoomBy(factor), panBy(dx, dy), untouched() }; untouched() is true until the user
 *     moves the map after the last framing
 *   onZoomEdge(-1 | 0 | 1): the map reached its farthest / closest zoom (to disable a zoom button)
 */
export function MapView({ night, heat, motion, me, target, route, routes, people = [], hotspots = [], marks, interactive = true, pad = { top: 64, bottom: 48, side: 36 }, frameKey, frame, overscroll, maxFit = 0.75, minBox, onPerson, onTarget, onTap, selectedId, untitled, declutter, routeDashed, reveal, shapes, satellite, under, api, onZoomEdge, children, label = 'Harta oficială NIBIRU 2026' }: { night?: boolean; heat?: Heat['image'] | null; motion?: HeatMotion | null; me?: Point | null; target?: Target | null; route?: Route['points']; routes?: { id: string; points: [number, number][]; kind: string | null }[]; people?: Pin[]; hotspots?: Hotspot[]; marks?: (Point & { key: string; node: ReactNode })[]; interactive?: boolean; pad?: Pad | Pad[]; frameKey?: number; frame?: Frame; overscroll?: Insets; maxFit?: number; minBox?: Size2; onPerson?: (id: string) => void; onTarget?: () => void; onTap?: (p: Point) => void; selectedId?: string | null; untitled?: boolean; declutter?: boolean; routeDashed?: boolean; reveal?: (Point & { key: string }) | null; shapes?: Shape[]; satellite?: boolean; under?: ReactNode; api?: MutableRefObject<MapApi | null>; onZoomEdge?: (edge: -1 | 0 | 1) => void; children?: ReactNode; label?: string }) {
  const spots = useSpots(hotspots);
  const ref = useRef<HTMLDivElement | null>(null);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);
  const [v, setV] = useState({ s: 0.2, tx: 0, ty: 0 });
  const vRef = useRef(v);
  vRef.current = v;
  const anim = useRef(0);
  const goal = useRef<View | null>(null); // where the running animation ends, so a reveal can aim from there
  const stop = () => { cancelAnimationFrame(anim.current); goal.current = null; };
  const framed = useRef(false);
  const touched = useRef(false); // the user moved the map since it was last framed
  const pads = Array.isArray(pad) ? pad : [pad];
  const padKey = pads.map((p) => `${p.top},${p.bottom},${p.left ?? ''},${p.right ?? ''}`).join('|');
  const ins = overscroll && interactive ? overscroll : null;
  const insRef = useRef(ins);
  insRef.current = ins;
  const ptrs = useRef(new Map<number, Point>());
  const g = useRef<{ d: number } | null>(null);
  const tap = useRef<{ x: number; y: number; t: number } | null>(null);
  const [grab, setGrab] = useState(false);

  useEffect(() => {
    const el = ref.current;
    if (!el) return;
    const ro = new ResizeObserver(() => {
      const r = el.getBoundingClientRect();
      const w = el.clientWidth;
      const h = el.clientHeight;
      if (w > 10 && h > 10 && r.width > 0) setSize((p) => (p && p.w === w && p.h === h ? p : { w, h }));
    });
    ro.observe(el);
    return () => ro.disconnect();
  }, []);
  useEffect(() => () => cancelAnimationFrame(anim.current), []);

  // What to frame: an explicit frame, else the route (or me + target), else me inside the grounds, else the grounds.
  const pts = frame?.pts?.length ? frame.pts.filter((p): p is Point => !!p) : route?.length ? route.map(([x, y]) => ({ x, y })) : [me, target].filter((p): p is Point => !!p);
  const fitMax = frame?.maxFit ?? maxFit;
  const fitMin = frame?.minBox ?? minBox;
  const box = frame?.box ?? (pts.length >= 2 ? boxOf(pts) : pts.length === 1 ? { x0: pts[0].x - 380, x1: pts[0].x + 380, y0: pts[0].y - 300, y1: pts[0].y + 300 } : GROUNDS);
  const boxKey = `${Math.round(box.x0)},${Math.round(box.y0)},${Math.round(box.x1)},${Math.round(box.y1)}|${fitMax}|${fitMin ?? ''}`;

  const animateTo = (to: View, ms: number = 520) => {
    cancelAnimationFrame(anim.current);
    const from = vRef.current;
    const t0 = performance.now();
    const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    goal.current = null;
    if (reduce || ms === 0) return setV(to);
    goal.current = to;
    const step = (t: number) => {
      const k = Math.min(1, (t - t0) / ms);
      const e = ease(k);
      setV({ s: from.s + (to.s - from.s) * e, tx: from.tx + (to.tx - from.tx) * e, ty: from.ty + (to.ty - from.ty) * e });
      if (k < 1) anim.current = requestAnimationFrame(step);
      else goal.current = null;
    };
    anim.current = requestAnimationFrame(step);
  };

  useEffect(() => {
    if (!size) return;
    // Of several clear rectangles: the first, unless a later one shows the box clearly larger. One the map cannot
    // bring the box into, or the box does not fit in, only counts when no other will do.
    const fits = pads.map((p) => fitBox(box, size.w, size.h, frame?.pad ? { ...p, ...frame.pad } : p, fitMax, fitMin, insRef.current));
    const reach = fits.filter((f) => f.miss < 1);
    const roomy = reach.filter((f) => f.room >= f.view.s * 0.98);
    const fit = roomy.length
      ? roomy.reduce((best, f) => (f.view.s > best.view.s * 1.12 ? f : best))
      : reach.length
        ? reach.reduce((best, f) => (f.room > best.room * 1.02 ? f : best))
        : fits.reduce((best, f) => (f.miss < best.miss - 1 ? f : best));
    animateTo(fit.view, framed.current ? 520 : 0);
    framed.current = true;
    touched.current = false;
  }, [size?.w, size?.h, boxKey, frameKey]); // eslint-disable-line react-hooks/exhaustive-deps
  // Overlays that shrink (a shorter card, the legend hidden) take their overscroll with them: re-clamp, no re-frame.
  useEffect(() => {
    if (!size || !framed.current) return;
    setV((c) => clampView(c, size.w, size.h, insRef.current));
  }, [ins?.top, ins?.bottom, ins?.left, ins?.right]); // eslint-disable-line react-hooks/exhaustive-deps
  // A point that must be seen (the colleague whose card just opened) but sits under an overlay or off screen:
  // move the map as little as needed, never zoom. Runs again when the overlays change height (the card grew).
  useEffect(() => {
    if (!reveal || reveal.x == null || !size || !framed.current) return;
    const c = goal.current ?? vRef.current; // mid-flight (a re-frame), aim from where the map is heading
    // Hidden means cut by the screen's side or under the overlays (pad already keeps some air): a pin that can be
    // seen whole stays put, so tapping one near the edge does not shove the rest of the map aside.
    // With several clear rectangles: the one the map can actually bring the point into, and of those the nearest.
    const px = reveal.x * c.s + c.tx;
    const py = reveal.y * c.s + c.ty;
    let best: { dx: number; dy: number; d: number; miss: number; to: View } | null = null;
    for (const p of pads) {
      const x0 = p.left != null ? p.left + 16 : 24;
      const x1 = size.w - (p.right != null ? p.right + 16 : 24);
      const y0 = p.top + 16;
      const y1 = size.h - p.bottom - 16;
      if (x0 >= x1 || y0 >= y1) continue;
      const dx = px < x0 ? x0 - px : px > x1 ? x1 - px : 0;
      const dy = py < y0 ? y0 - py : py > y1 ? y1 - py : 0;
      const to = clampView({ s: c.s, tx: c.tx + dx, ty: c.ty + dy }, size.w, size.h, insRef.current);
      const qx = reveal.x * to.s + to.tx;
      const qy = reveal.y * to.s + to.ty;
      const miss = Math.max(0, x0 - qx, qx - x1) + Math.max(0, y0 - qy, qy - y1);
      const d = Math.abs(dx) + Math.abs(dy);
      if (!best || miss < best.miss - 0.5 || (miss < best.miss + 0.5 && d < best.d)) best = { dx, dy, d, miss, to };
    }
    if (!best || (Math.abs(best.dx) < 1 && Math.abs(best.dy) < 1)) return;
    animateTo(best.to, 380);
  }, [reveal?.key, padKey, size?.w, size?.h]); // eslint-disable-line react-hooks/exhaustive-deps

  // ---------------------------------------------------------------- gestures (pointer events)
  const zoomAt = (fx: number, fy: number, factor: number) => {
    if (!size) return;
    touched.current = true;
    const c = vRef.current;
    const next = Math.min(MAX_SCALE, Math.max(minScale(size.w, size.h), c.s * factor));
    const k = next / c.s;
    setV(clampView({ s: next, tx: fx - (fx - c.tx) * k, ty: fy - (fy - c.ty) * k }, size.w, size.h, insRef.current));
  };
  const panBy = (dx: number, dy: number) => {
    if (!size) return;
    touched.current = true;
    const c = vRef.current;
    setV(clampView({ s: c.s, tx: c.tx + dx, ty: c.ty + dy }, size.w, size.h, insRef.current));
  };
  const local = (e: { clientX: number; clientY: number }) => {
    const el = ref.current!;
    const r = el.getBoundingClientRect();
    const scale = r.width / el.clientWidth || 1; // the phone frame may be scaled
    return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
  };
  // A finger that lands on a pin may still drag the map: it is only captured (and the pin's click dropped)
  // once it travels, so pins can have 44 px targets without getting in the way of panning.
  const held = useRef(new Map<number, Point>()); // pointer id -> where it went down on a pin
  const capture = (id: number) => {
    try { ref.current?.setPointerCapture(id); } catch { /* pointer already gone */ }
  };
  const onDown = (e: PointerEvent<HTMLElement>) => {
    if (!interactive) return;
    const onPin = !!(e.target as Element).closest('button');
    stop();
    const p = local(e);
    // A tap is one finger that goes down and up on the bare map without travelling.
    tap.current = ptrs.current.size === 0 && !onPin ? { x: p.x, y: p.y, t: performance.now() } : null;
    ptrs.current.set(e.pointerId, p);
    g.current = null;
    if (onPin) return held.current.set(e.pointerId, p);
    capture(e.pointerId);
    setGrab(true);
  };
  const onMove = (e: PointerEvent<HTMLElement>) => {
    if (!interactive || !ptrs.current.has(e.pointerId) || !size) return;
    const p = local(e);
    const start = held.current.get(e.pointerId);
    if (start) {
      if (Math.hypot(p.x - start.x, p.y - start.y) < 8) return;
      held.current.delete(e.pointerId);
      capture(e.pointerId);
      setGrab(true);
    }
    const prev = ptrs.current.get(e.pointerId) ?? p;
    ptrs.current.set(e.pointerId, p);
    if (tap.current && Math.hypot(p.x - tap.current.x, p.y - tap.current.y) > 6) tap.current = null;
    const list = [...ptrs.current.values()];
    const c = vRef.current;
    if (list.length === 1) {
      touched.current = true;
      setV(clampView({ s: c.s, tx: c.tx + (p.x - prev.x), ty: c.ty + (p.y - prev.y) }, size.w, size.h, insRef.current));
    } else if (list.length >= 2) {
      const [a, b] = list;
      const d = Math.hypot(a.x - b.x, a.y - b.y);
      const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
      if (g.current?.d) zoomAt(mid.x, mid.y, d / g.current.d);
      g.current = { d };
    }
  };
  const onUp = (e: PointerEvent<HTMLElement>) => {
    held.current.delete(e.pointerId);
    if (!ptrs.current.has(e.pointerId)) return;
    ptrs.current.delete(e.pointerId);
    if (ptrs.current.size < 2) g.current = null;
    if (!ptrs.current.size) {
      setGrab(false);
      if (tap.current && e.type === 'pointerup' && performance.now() - tap.current.t < 450) {
        const c = vRef.current;
        onTap?.({ x: Math.round((tap.current.x - c.tx) / c.s), y: Math.round((tap.current.y - c.ty) / c.s) });
      }
      tap.current = null;
    }
  };
  const onWheel = (e: WheelEvent) => {
    if (!interactive) return;
    e.preventDefault();
    stop(); // a wheel during a re-frame takes over from it
    const p = local(e);
    zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0022));
  };
  useEffect(() => {
    const el = ref.current;
    if (!el || !interactive) return;
    el.addEventListener('wheel', onWheel, { passive: false });
    return () => el.removeEventListener('wheel', onWheel);
  });
  // Keyboard: arrows move the map, + and - zoom around the middle (only while the map itself has focus).
  const onKey = (e: KeyboardEvent<HTMLElement>) => {
    if (!interactive || e.target !== ref.current || !size) return;
    const k = e.key;
    const step = e.shiftKey ? 240 : 90;
    if (k === 'ArrowLeft') panBy(step, 0);
    else if (k === 'ArrowRight') panBy(-step, 0);
    else if (k === 'ArrowUp') panBy(0, step);
    else if (k === 'ArrowDown') panBy(0, -step);
    else if (k === '+' || k === '=') zoomAt(size.w / 2, size.h / 2, 1.4);
    else if (k === '-' || k === '_') zoomAt(size.w / 2, size.h / 2, 1 / 1.4);
    else return;
    stop();
    e.preventDefault();
  };

  // For controls outside the map (zoom buttons, page-level keys): zooming is animated, around the middle of the
  // first clear rectangle.
  if (api) {
    api.current = {
      zoomBy: (factor) => {
        if (!size || !interactive) return;
        const c = goal.current ?? vRef.current;
        const p = pads[0];
        const fx = ((p.left ?? 0) + size.w - (p.right ?? 0)) / 2;
        const fy = size.h / 2;
        const next = Math.min(MAX_SCALE, Math.max(minScale(size.w, size.h), c.s * factor));
        const k = next / c.s;
        touched.current = true;
        animateTo(clampView({ s: next, tx: fx - (fx - c.tx) * k, ty: fy - (fy - c.ty) * k }, size.w, size.h, insRef.current), 240);
      },
      panBy: (dx, dy) => { if (interactive) { stop(); panBy(dx, dy); } },
      untouched: () => !touched.current,
    };
  }
  const zoomEdge: -1 | 0 | 1 = !size ? 0 : v.s <= minScale(size.w, size.h) + 1e-4 ? -1 : v.s >= MAX_SCALE - 1e-4 ? 1 : 0;
  useEffect(() => { onZoomEdge?.(zoomEdge); }, [zoomEdge]); // eslint-disable-line react-hooks/exhaustive-deps

  const at = (x: number, y: number) => ({ left: 0, top: 0, transform: `translate(${x * v.s + v.tx}px, ${y * v.s + v.ty}px)` });
  const line = (list: [number, number][] | null | undefined) => (list && list.length > 1 ? list.map(([x, y]) => `${(x * v.s + v.tx).toFixed(1)},${(y * v.s + v.ty).toFixed(1)}`).join(' ') : null);
  const routePts = line(route);
  const others = (routes || []).map((r) => ({ ...r, d: line(r.points) ?? '' })).filter((r) => r.d);
  const far = v.s < FAR;
  const src = night ? '/beacon/night.webp' : '/beacon/day.webp';
  const dots = declutter && !far
    ? dotted(people, v.s, selectedId, [
        ...(target ? [{ x: target.x, y: target.y, r: 20 }] : []),
        ...(me ? [{ x: me.x, y: me.y, r: 14 }] : []),
        ...(heat || motion ? hotspots.map((hs) => ({ x: hs.x, y: hs.y, r: 18 })) : []),
        ...(marks || []).map((m) => ({ x: m.x, y: m.y, r: 16 })),
      ])
    : null;
  const a11y = interactive
    ? { role: 'region', 'aria-roledescription': 'hartă', tabIndex: 0, 'aria-keyshortcuts': 'ArrowUp ArrowDown ArrowLeft ArrowRight + -' }
    : { role: 'img' };

  return <div
    ref={ref}
    className={cx('map', grab && 'grabbing', far && 'far')}
    style={interactive ? undefined : { cursor: 'inherit', touchAction: 'auto' }}
    onPointerDown={onDown}
    onPointerMove={onMove}
    onPointerUp={onUp}
    onPointerCancel={onUp}
    onKeyDown={onKey}
    onDoubleClick={(e) => { if (interactive && !(e.target as Element).closest('button')) { const p = local(e); zoomAt(p.x, p.y, 1.8); } }}
    aria-label={label}
    {...a11y}
  >
    <div className="map-layer" style={{ transform: `translate(${v.tx}px, ${v.ty}px) scale(${v.s})` }}>
      <img src={src} alt="" draggable="false" />
      {satellite ? <img className="map-sat" src={MAP_SATELLITE.url} alt="" draggable="false" style={{ left: MAP_SATELLITE.x0, top: MAP_SATELLITE.y0, width: MAP_SATELLITE.width, height: MAP_SATELLITE.height }} /> : null}
      {untitled && !satellite
        ? TITLE_PATCH.map((r, i) => <div
          key={`t${i}`}
          className="map-patch"
          aria-hidden="true"
          style={{ position: 'absolute', left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px`, backgroundImage: `url(${src})`, backgroundSize: `${W}px ${H}px`, backgroundPosition: `${-r.sx}px ${-r.sy}px`, backgroundRepeat: 'no-repeat', pointerEvents: 'none' }}
        />)
        : null}
      {motion ? <HeatLayer motion={motion} /> : heat ? <img className="map-heat on" src={heat.url} alt="" draggable="false" style={{ left: heat.x, top: heat.y, width: heat.w, height: heat.h }} /> : null}
      {shapes?.length ? <svg className="map-shapes" viewBox={`0 0 ${W} ${H}`} aria-hidden="true">
        {shapes.map((z) => <polygon key={z.key} points={z.points.map((p) => p.join(',')).join(' ')} fill={z.color} fillOpacity={z.fill} stroke={z.color} strokeWidth={z.strong ? 3.5 : 1.5} strokeLinejoin="round" vectorEffect="non-scaling-stroke" />)}
      </svg> : null}
      {under}
    </div>
    {size && ins && v.ty > -1 ? <div className="map-edge" style={{ transform: `translateY(${v.ty}px)` }} /> : null}
    {size && ins && v.ty + H * v.s < size.h + 1 ? <div className="map-edge end" style={{ transform: `translateY(${v.ty + H * v.s}px)` }} /> : null}
    {size && ins?.left && v.tx > 1 ? <div className="map-edge-x" style={{ transform: `translateX(${v.tx}px)` }} /> : null}
    {size && ins?.right && v.tx + W * v.s < size.w - 1 ? <div className="map-edge-x end" style={{ transform: `translateX(${v.tx + W * v.s}px)` }} /> : null}
    {size ? <div className="map-over">
      {routePts || others.length ? <svg aria-hidden="true">
        {others.map((r) => <g key={r.id} className={`k-${r.kind ?? 'neutral'}`}>
          <polyline className="route-case" points={r.d} fill="none" stroke="#FFFFFF" strokeWidth="7" strokeLinecap="round" strokeLinejoin="round" opacity="0.92" />
          <polyline
            className="route-other"
            points={r.d}
            fill="none"
            style={{ stroke: 'var(--k)' }}
            strokeWidth="4"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray="0.1 7.5"
          />
        </g>)}
        {routePts ? <>
          <polyline
            className="route-case"
            points={routePts}
            fill="none"
            stroke="#FFFFFF"
            strokeWidth="9"
            strokeLinecap="round"
            strokeLinejoin="round"
            opacity="0.95"
            strokeDasharray={routeDashed ? '6 14' : undefined}
          />
          <polyline
            className="route-me"
            points={routePts}
            fill="none"
            style={{ stroke: 'var(--me)' }}
            strokeWidth="5"
            strokeLinecap="round"
            strokeLinejoin="round"
            strokeDasharray={routeDashed ? '6 14' : undefined}
          />
        </> : null}
      </svg> : null}
      {heat || motion ? spots.map((hs) => {
        // A hotspot right under the task pin shows its figure just below the pin instead of hiding behind it.
        const tx0 = target ? target.x * v.s + v.tx : 0;
        const ty0 = target ? target.y * v.s + v.ty : 0;
        const under = target && Math.hypot(hs.x * v.s + v.tx - tx0, hs.y * v.s + v.ty - ty0) < 34;
        return <div
          key={`h${hs.key}`}
          className={cx('mpin spot', hs.gone && 'gone', under && 'lifted')}
          style={under ? { left: 0, top: 0, transform: `translate(${tx0}px, ${ty0 + 39}px)` } : at(hs.x, hs.y)}
        ><span className={`hot hot-${heatClass(hs.max)}`}>{fmtNum(hs.max, 1)}</span></div>;
      }) : null}
      {people.map((p) => {
        const dot = (far && !p.crew && selectedId !== p.id) || !!dots?.has(p.id);
        return <div key={p.id} className={cx('mpin', p.crew && 'crew', p.crew && p.ring && `k-${p.ring}`, selectedId === p.id && 'sel')} style={at(p.x, p.y)}>
          <button
            type="button"
            className={cx('mate-btn', dot && 'dot')}
            data-id={p.id}
            data-name={p.name}
            aria-label={p.label ?? p.name}
            aria-pressed={selectedId == null ? undefined : selectedId === p.id}
            onClick={() => onPerson?.(p.id)}
          >
            {dot
              ? <span className={`mate-dot k-${deptMeta(p.dept).kind}`} aria-hidden="true" />
              : <Avatar name={p.name} dept={p.dept} size={30} status={p.status} className="mate" />}
          </button>
        </div>;
      })}
      {(marks || []).map((m) => <div key={m.key} className="mpin" style={at(m.x, m.y)}>{m.node}</div>)}
      {target ? <div className={cx('mpin', `k-${target.kind}`)} style={at(target.x, target.y)}>
        {onTarget
          ? <button type="button" className={cx('inc-pin', 'inc-btn', target.urgent && 'urgent')} aria-label={target.label ?? 'Locul sarcinii'} onClick={onTarget}><Icon name={kindMeta(target.kind).icon} size={18} stroke={2.2} /></button>
          : <div className={cx('inc-pin', target.urgent && 'urgent')}><Icon name={kindMeta(target.kind).icon} size={18} stroke={2.2} /></div>}
      </div> : null}
      {me ? <div className="mpin" style={at(me.x, me.y)}><div className="me-dot" /></div> : null}
    </div> : null}
    {children}
  </div>;
}

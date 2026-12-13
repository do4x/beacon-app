// What floats over a full-screen map, measured: framing keeps the subject clear of the header, legend and bottom card.
import { useLayoutEffect, useRef, useState } from "react";

/** `hold`: keep the last measure (the layers panel is open: the map must not move under it). */
export function useOverlays(hold = false) {
  const held = useRef(hold);
  held.current = hold;
  const root = useRef<HTMLDivElement | null>(null);
  const topRef = useRef<HTMLDivElement | null>(null);
  const cardRef = useRef<HTMLDivElement | null>(null);
  const [pad, setPad] = useState({ top: 150, bottom: 230, side: 28 });
  useLayoutEffect(() => {
    const measure = () => {
      if (held.current) return;
      const r = root.current?.getBoundingClientRect();
      if (!root.current || !r?.height) return; // hidden tab
      const k0 = r.height / (root.current.clientHeight || r.height) || 1; // the phone frame may be scaled
      const top = topRef.current ? (topRef.current.getBoundingClientRect().bottom - r.top) / k0 + 14 : 150;
      const card = cardRef.current ? (r.bottom - cardRef.current.getBoundingClientRect().top) / k0 + 14 : 230;
      setPad((p) => (Math.abs(p.top - top) < 2 && Math.abs(p.bottom - card) < 2 ? p : { top: Math.round(top), bottom: Math.round(card), side: 28 }));
    };
    measure();
    const ro = new ResizeObserver(measure);
    [root.current, topRef.current, cardRef.current].forEach((el) => el && ro.observe(el));
    return () => ro.disconnect();
  }, [hold]);
  /** The clear part of the map right now, also while `hold` is on: to bring a point next to a taller card. */
  const clear = () => {
    const r = root.current!.getBoundingClientRect(), k0 = r.height / root.current!.clientHeight || 1;
    return { top: Math.round((topRef.current!.getBoundingClientRect().bottom - r.top) / k0 + 14), bottom: Math.round((r.bottom - cardRef.current!.getBoundingClientRect().top) / k0 + 14) };
  };
  return { root, topRef, cardRef, pad, clear };
}

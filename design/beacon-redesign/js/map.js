// The official NIBIRU 2026 map (assets/day.webp, night.webp, heat.webp). Everything on it is in image pixels
// of that map, the frame the server uses for staff GPS, tasks and walking routes. Port of FestivalMap.js:
// pins and the route live in an unscaled layer that follows the transform, so they keep their size.
(function () {
  const B = window.B;
  const { useState, useEffect, useRef } = window.preactHooks;
  const html = B.html;
  const cx = B.cx;

  const W = 3840;
  const H = 2016;
  const GROUNDS = { x0: 1430, y0: 300, x1: 3620, y1: 2000 };
  const MAX_SCALE = 1.6;
  const FAR = 0.24; // zoomed out past this, colleagues are dots: initials would only pile up
  B.MAP = { W, H, GROUNDS };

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
  function dotted(people, s, selectedId, obstacles) {
    const placed = obstacles.map((o) => ({ x: o.x * s, y: o.y * s, r: o.r }));
    const rank = (p) => (p.id === selectedId ? 3 : p.crew ? 2 : p.status === 'liber' ? 1 : 0);
    const dots = new Set();
    for (const p of [...people].sort((a, b) => rank(b) - rank(a))) {
      const x = p.x * s;
      const y = p.y * s;
      if (rank(p) < 2 && placed.some((o) => Math.hypot(o.x - x, o.y - y) < o.r + 13)) dots.add(p.id);
      else placed.push({ x, y, r: rank(p) === 3 ? 20 : 13 }); // the open one is drawn raised (scaled 1.22 + ring)
    }
    return dots;
  }

  const minScale = (w, h) => Math.min(Math.max(w / W, h / H), w / (GROUNDS.x1 - GROUNDS.x0 + 400));
  // Content smaller than the view is centred; larger content may not show an empty edge. With insets (the
  // overlays' height, overscroll) the edge may slide under the overlays, so what lies near the top or bottom of
  // the sheet can still be brought to the clear middle of the screen.
  const clampAxis = (t, view, content, a = 0, b = 0) =>
    content <= view - a - b ? a + (view - a - b - content) / 2 : Math.min(a, Math.max(view - b - content, t));
  const clampView = (v, w, h, ins) => {
    const s = Math.min(MAX_SCALE, Math.max(minScale(w, h), v.s));
    return { s, tx: clampAxis(v.tx, w, W * s, ins?.left || 0, ins?.right || 0), ty: clampAxis(v.ty, h, H * s, ins?.top || 0, ins?.bottom || 0) };
  };
  // Scale and offset that show the box inside the view, leaving room for overlays: at the top and bottom, and (on
  // a wide screen, where panels float beside the map) on the left and right. pad.left / pad.right default to pad.side.
  function fitBox(box, w, h, pad, maxS = 0.75, minBox = [1100, 800], ins) {
    const l = pad.left ?? pad.side ?? 0;
    const r = pad.right ?? pad.side ?? 0;
    const bw = Math.max(minBox[0], box.x1 - box.x0);
    const bh = Math.max(minBox[1], box.y1 - box.y0);
    const fit = Math.min(maxS, (w - l - r) / bw, (h - pad.top - pad.bottom) / bh);
    const s = Math.min(MAX_SCALE, Math.max(minScale(w, h), fit));
    const cx0 = (box.x0 + box.x1) / 2;
    const cy0 = (box.y0 + box.y1) / 2;
    const view = clampView({ s, tx: l + (w - l - r) / 2 - cx0 * s, ty: pad.top + (h - pad.top - pad.bottom) / 2 - cy0 * s }, w, h, ins);
    // room: the scale the clear rectangle has space for. Below view.s the box does not fit in it even at the
    // farthest zoom, and part of it stays under the overlays. miss: how far (px) the box's centre lands outside
    // the rectangle, when the sheet's edges stop the map short of it.
    const px = cx0 * view.s + view.tx;
    const py = cy0 * view.s + view.ty;
    const miss = Math.max(0, l - px, px - (w - r)) + Math.max(0, pad.top - py, py - (h - pad.bottom));
    return { view, room: fit, miss };
  }
  const boxOf = (pts) => ({ x0: Math.min(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), x1: Math.max(...pts.map((p) => p.x)), y1: Math.max(...pts.map((p) => p.y)) });
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  B.heatClass = (v) => (v >= 5 ? 'risc' : v >= 3.5 ? 'monitor' : v >= 2 ? 'plin' : v >= 1 ? 'aerisit' : 'liber');

  /**
   * MapView props:
   *   night, heat: layers; me {x,y}; target {x,y,kind,urgent,label}; route [[x,y],...];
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
   *   onTap: a tap on the bare map (closes cards and menus)
   *   untitled: hide the poster title printed on the map; declutter: colleagues that would cover another pin
   *     become dots; routeDashed: my route is an estimate (straight line), drawn dashed;
   *   reveal {x, y, key}: pan just enough to bring that point out from under the overlays (an opened card)
   * Optional, for the web layout (panels float beside the map):
   *   pad may carry left / right (instead of side), and may be a list of pads: each one a clear rectangle between
   *     the overlays. Framing takes the first the box fits in, unless a later one shows it clearly larger (12 %);
   *     when it fits in none (the map cannot zoom out that far), the roomiest; one the sheet's edge keeps the box
   *     out of is passed over. Reveal is content with any of them.
   *   overscroll may carry left / right as well (the sheet's side edges then get .map-edge-x elements)
   *   api: a ref that receives { zoomBy(factor), panBy(dx, dy), untouched() } (zoom buttons, page-level keys);
   *     untouched() is true until the user moves the map after the last framing
   *   onZoomEdge(-1 | 0 | 1): the map reached its farthest / closest zoom (to disable a zoom button)
   */
  B.MapView = function MapView({ night, heat, me, target, route, routes, people = [], hotspots = [], marks, interactive = true, pad = { top: 64, bottom: 48, side: 36 }, frameKey, frame, overscroll, maxFit = 0.75, minBox, onPerson, onTarget, onTap, selectedId, untitled, declutter, routeDashed, reveal, api, onZoomEdge, children, label = 'Harta oficială NIBIRU 2026' }) {
    const ref = useRef(null);
    const [size, setSize] = useState(null);
    const [v, setV] = useState({ s: 0.2, tx: 0, ty: 0 });
    const vRef = useRef(v);
    vRef.current = v;
    const anim = useRef(0);
    const goal = useRef(null); // where the running animation ends, so a reveal can aim from there
    const stop = () => { cancelAnimationFrame(anim.current); goal.current = null; };
    const framed = useRef(false);
    const touched = useRef(false); // the user moved the map since it was last framed
    const pads = Array.isArray(pad) ? pad : [pad];
    const padKey = pads.map((p) => `${p.top},${p.bottom},${p.left ?? ''},${p.right ?? ''}`).join('|');
    const ins = overscroll && interactive ? overscroll : null;
    const insRef = useRef(ins);
    insRef.current = ins;
    const ptrs = useRef(new Map());
    const g = useRef(null);
    const tap = useRef(null);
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
    const pts = frame?.pts?.length ? frame.pts.filter(Boolean) : route?.length ? route.map(([x, y]) => ({ x, y })) : [me, target].filter(Boolean);
    const fitMax = frame?.maxFit ?? maxFit;
    const fitMin = frame?.minBox ?? minBox;
    const box = frame?.box ?? (pts.length >= 2 ? boxOf(pts) : pts.length === 1 ? { x0: pts[0].x - 380, x1: pts[0].x + 380, y0: pts[0].y - 300, y1: pts[0].y + 300 } : GROUNDS);
    const boxKey = `${Math.round(box.x0)},${Math.round(box.y0)},${Math.round(box.x1)},${Math.round(box.y1)}|${fitMax}|${fitMin ?? ''}`;

    const animateTo = (to, ms = 520) => {
      cancelAnimationFrame(anim.current);
      const from = vRef.current;
      const t0 = performance.now();
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      goal.current = null;
      if (reduce || ms === 0) return setV(to);
      goal.current = to;
      const step = (t) => {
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
      // Of several clear rectangles: the first, unless a later one shows the box clearly larger. One the map
      // cannot bring the box into (near the sheet's edge) or the box does not fit in (the map cannot zoom out that
      // far) only counts when no other will do: then the one that reaches it, and of those the roomiest.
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
      // With several clear rectangles: the one the map can actually bring the point into (its edges may stop
      // it short), and of those the nearest.
      const px = reveal.x * c.s + c.tx;
      const py = reveal.y * c.s + c.ty;
      let best = null;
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
    const zoomAt = (fx, fy, factor) => {
      if (!size) return;
      touched.current = true;
      const c = vRef.current;
      const next = Math.min(MAX_SCALE, Math.max(minScale(size.w, size.h), c.s * factor));
      const k = next / c.s;
      setV(clampView({ s: next, tx: fx - (fx - c.tx) * k, ty: fy - (fy - c.ty) * k }, size.w, size.h, insRef.current));
    };
    const panBy = (dx, dy) => {
      if (!size) return;
      touched.current = true;
      const c = vRef.current;
      setV(clampView({ s: c.s, tx: c.tx + dx, ty: c.ty + dy }, size.w, size.h, insRef.current));
    };
    const local = (e) => {
      const r = ref.current.getBoundingClientRect();
      const scale = r.width / ref.current.clientWidth || 1; // the phone frame may be scaled
      return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
    };
    // A finger that lands on a pin may still drag the map: it is only captured (and the pin's click dropped)
    // once it travels, so pins can have 44 px targets without getting in the way of panning.
    const held = useRef(new Map()); // pointer id -> where it went down on a pin
    const capture = (id) => {
      try { ref.current.setPointerCapture?.(id); } catch (err) { /* pointer already gone */ }
    };
    const onDown = (e) => {
      if (!interactive) return;
      const onPin = !!e.target.closest('button');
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
    const onMove = (e) => {
      if (!interactive || !ptrs.current.has(e.pointerId) || !size) return;
      const p = local(e);
      const start = held.current.get(e.pointerId);
      if (start) {
        if (Math.hypot(p.x - start.x, p.y - start.y) < 8) return;
        held.current.delete(e.pointerId);
        capture(e.pointerId);
        setGrab(true);
      }
      const prev = ptrs.current.get(e.pointerId);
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
    const onUp = (e) => {
      held.current.delete(e.pointerId);
      if (!ptrs.current.has(e.pointerId)) return;
      ptrs.current.delete(e.pointerId);
      if (ptrs.current.size < 2) g.current = null;
      if (!ptrs.current.size) {
        setGrab(false);
        if (tap.current && e.type === 'pointerup' && performance.now() - tap.current.t < 450) onTap?.();
        tap.current = null;
      }
    };
    const onWheel = (e) => {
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
    const onKey = (e) => {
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

    // For controls outside the map (zoom buttons, page-level keys). Zooming is animated, around the middle of
    // the first clear rectangle.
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
    const zoomEdge = !size ? 0 : v.s <= minScale(size.w, size.h) + 1e-4 ? -1 : v.s >= MAX_SCALE - 1e-4 ? 1 : 0;
    useEffect(() => { onZoomEdge?.(zoomEdge); }, [zoomEdge]); // eslint-disable-line react-hooks/exhaustive-deps

    const at = (x, y) => ({ left: 0, top: 0, transform: `translate(${x * v.s + v.tx}px, ${y * v.s + v.ty}px)` });
    const line = (list) => (list?.length > 1 ? list.map(([x, y]) => `${(x * v.s + v.tx).toFixed(1)},${(y * v.s + v.ty).toFixed(1)}`).join(' ') : null);
    const routePts = line(route);
    const others = (routes || []).map((r) => ({ ...r, d: line(r.points) })).filter((r) => r.d);
    const far = v.s < FAR;
    const src = night ? 'assets/night.webp' : 'assets/day.webp';
    const dots = declutter && !far
      ? dotted(people, v.s, selectedId, [
          ...(target ? [{ x: target.x, y: target.y, r: 20 }] : []),
          ...(me ? [{ x: me.x, y: me.y, r: 14 }] : []),
          ...(heat ? hotspots.map((hs) => ({ x: hs.x, y: hs.y, r: 18 })) : []),
          ...(marks || []).map((m) => ({ x: m.x, y: m.y, r: 16 })),
        ])
      : null;
    const a11y = interactive
      ? { role: 'region', 'aria-roledescription': 'hartă', tabindex: '0', 'aria-keyshortcuts': 'ArrowUp ArrowDown ArrowLeft ArrowRight + -' }
      : { role: 'img' };

    return html`<div ref=${ref} class=${cx('map', grab && 'grabbing', far && 'far')} style=${interactive ? undefined : { cursor: 'inherit', touchAction: 'auto' }}
        onPointerDown=${onDown} onPointerMove=${onMove} onPointerUp=${onUp} onPointerCancel=${onUp} onKeyDown=${onKey}
        onDblClick=${(e) => { if (interactive && !e.target.closest('button')) { const p = local(e); zoomAt(p.x, p.y, 1.8); } }}
        aria-label=${label} ...${a11y}>
      <div class="map-layer" style=${{ transform: `translate(${v.tx}px, ${v.ty}px) scale(${v.s})` }}>
        <img src=${src} alt="" draggable="false" />
        ${untitled
          ? TITLE_PATCH.map((r, i) => html`<div key=${`t${i}`} class="map-patch" aria-hidden="true" style=${{ position: 'absolute', left: `${r.x}px`, top: `${r.y}px`, width: `${r.w}px`, height: `${r.h}px`, backgroundImage: `url(${src})`, backgroundSize: `${W}px ${H}px`, backgroundPosition: `${-r.sx}px ${-r.sy}px`, backgroundRepeat: 'no-repeat', pointerEvents: 'none' }}></div>`)
          : null}
        <img class=${cx('map-heat', heat && 'on')} src="assets/heat.webp" alt="" draggable="false" />
      </div>
      ${size && ins && v.ty > -1 ? html`<div class="map-edge" style=${{ transform: `translateY(${v.ty}px)` }}></div>` : null}
      ${size && ins && v.ty + H * v.s < size.h + 1 ? html`<div class="map-edge end" style=${{ transform: `translateY(${v.ty + H * v.s}px)` }}></div>` : null}
      ${size && ins?.left && v.tx > 1 ? html`<div class="map-edge-x" style=${{ transform: `translateX(${v.tx}px)` }}></div>` : null}
      ${size && ins?.right && v.tx + W * v.s < size.w - 1 ? html`<div class="map-edge-x end" style=${{ transform: `translateX(${v.tx + W * v.s}px)` }}></div>` : null}
      ${size ? html`<div class="map-over">
        ${routePts || others.length ? html`<svg aria-hidden="true">
          ${others.map((r) => html`<g key=${r.id} class=${`k-${r.kind ?? 'neutral'}`}>
            <polyline class="route-case" points=${r.d} fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" opacity="0.92" />
            <polyline class="route-other" points=${r.d} fill="none" style="stroke: var(--k)" stroke-width="4" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray="0.1 7.5" />
          </g>`)}
          ${routePts ? html`<polyline class="route-case" points=${routePts} fill="none" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" opacity="0.95" stroke-dasharray=${routeDashed ? '6 14' : undefined} />
          <polyline class="route-me" points=${routePts} fill="none" style="stroke: var(--me)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" stroke-dasharray=${routeDashed ? '6 14' : undefined} />` : null}
        </svg>` : null}
        ${heat ? hotspots.map((hs, i) => {
          // A hotspot right under the task pin shows its figure just below the pin instead of hiding behind it.
          const tx0 = target ? target.x * v.s + v.tx : null;
          const ty0 = target ? target.y * v.s + v.ty : null;
          const under = target && Math.hypot(hs.x * v.s + v.tx - tx0, hs.y * v.s + v.ty - ty0) < 34;
          return html`<div key=${`h${i}`} class=${cx('mpin', under && 'lifted')} style=${under ? { left: 0, top: 0, transform: `translate(${tx0}px, ${ty0 + 39}px)` } : at(hs.x, hs.y)}>
            <span class=${`hot hot-${B.heatClass(hs.max)}`}>${B.num(hs.max, 1)}</span>
          </div>`;
        }) : null}
        ${people.map((p) => {
          const dot = (far && !p.crew && selectedId !== p.id) || !!dots?.has(p.id);
          return html`<div key=${p.id} class=${cx('mpin', p.crew && 'crew', p.crew && p.ring && `k-${p.ring}`, selectedId === p.id && 'sel')} style=${at(p.x, p.y)}>
            <button type="button" class=${cx('mate-btn', dot && 'dot')} data-id=${p.id} data-name=${p.name} aria-label=${p.label ?? p.name} aria-pressed=${selectedId == null ? undefined : String(selectedId === p.id)} onClick=${() => onPerson?.(p.id)}>
              ${dot
                ? html`<span class=${`mate-dot k-${B.deptMeta(p.dept).kind}`} aria-hidden="true"></span>`
                : html`<${B.Avatar} name=${p.name} dept=${p.dept} size=${30} status=${p.status} class="mate" />`}
            </button>
          </div>`;
        })}
        ${(marks || []).map((m) => html`<div key=${m.key} class="mpin" style=${at(m.x, m.y)}>${m.node}</div>`)}
        ${target ? html`<div class=${cx('mpin', `k-${target.kind}`)} style=${at(target.x, target.y)}>
          ${onTarget
            ? html`<button type="button" class=${cx('inc-pin', 'inc-btn', target.urgent && 'urgent')} aria-label=${target.label ?? 'Locul sarcinii'} onClick=${onTarget}><${B.Icon} name=${B.kindMeta(target.kind).icon} size=${18} stroke=${2.2} /></button>`
            : html`<div class=${cx('inc-pin', target.urgent && 'urgent')}><${B.Icon} name=${B.kindMeta(target.kind).icon} size=${18} stroke=${2.2} /></div>`}
        </div>` : null}
        ${me ? html`<div class="mpin" style=${at(me.x, me.y)}><div class="me-dot"></div></div>` : null}
      </div>` : null}
      ${children}
    </div>`;
  };
})();

// The official NIBIRU 2026 map (assets/day.webp, night.webp, heat.webp). Everything on it is in image pixels
// of that map, the frame the server uses for staff GPS, tasks and walking routes. Port of FestivalMap.js:
// pins and the route live in an unscaled layer that follows the transform, so they keep their size.
(function () {
  const B = window.B;
  const { useState, useEffect, useRef, useMemo } = window.preactHooks;
  const html = B.html;

  const W = 3840;
  const H = 2016;
  const GROUNDS = { x0: 1430, y0: 300, x1: 3620, y1: 2000 };
  const MAX_SCALE = 1.6;
  B.MAP = { W, H, GROUNDS };

  const minScale = (w, h) => Math.min(Math.max(w / W, h / H), w / (GROUNDS.x1 - GROUNDS.x0 + 400));
  const clampAxis = (t, view, content) => (content <= view ? (view - content) / 2 : Math.min(0, Math.max(view - content, t)));
  const clampView = (v, w, h) => {
    const s = Math.min(MAX_SCALE, Math.max(minScale(w, h), v.s));
    return { s, tx: clampAxis(v.tx, w, W * s), ty: clampAxis(v.ty, h, H * s) };
  };
  // Scale and offset that show the box inside the view, leaving room for overlays at the top and bottom.
  function fitBox(box, w, h, pad, maxS = 0.75, minBox = [1100, 800]) {
    const bw = Math.max(minBox[0], box.x1 - box.x0);
    const bh = Math.max(minBox[1], box.y1 - box.y0);
    const fit = Math.min(maxS, (w - pad.side * 2) / bw, (h - pad.top - pad.bottom) / bh);
    const s = Math.min(MAX_SCALE, Math.max(minScale(w, h), fit));
    const cx = (box.x0 + box.x1) / 2;
    const cy = (box.y0 + box.y1) / 2;
    return clampView({ s, tx: w / 2 - cx * s, ty: pad.top + (h - pad.top - pad.bottom) / 2 - cy * s }, w, h);
  }
  const boxOf = (pts) => ({ x0: Math.min(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), x1: Math.max(...pts.map((p) => p.x)), y1: Math.max(...pts.map((p) => p.y)) });
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  B.heatClass = (v) => (v >= 5 ? 'risc' : v >= 3.5 ? 'monitor' : v >= 2 ? 'plin' : v >= 1 ? 'aerisit' : 'liber');

  /**
   * MapView props:
   *   night, heat: layers; me {x,y}; target {x,y,kind,urgent}; route [[x,y],...]; people [{id,x,y,name,dept}]
   *   hotspots [{x,y,max}]; interactive (pan, pinch, wheel); pad {top,bottom,side}; frameKey (re-frame);
   *   maxFit (closest zoom when framing); minBox; onPerson(id); children (overlay controls)
   */
  B.MapView = function MapView({ night, heat, me, target, route, people = [], hotspots = [], interactive = true, pad = { top: 64, bottom: 48, side: 36 }, frameKey, maxFit = 0.75, minBox, onPerson, children, label = 'Harta oficială NIBIRU 2026' }) {
    const ref = useRef(null);
    const [size, setSize] = useState(null);
    const [v, setV] = useState({ s: 0.2, tx: 0, ty: 0 });
    const vRef = useRef(v);
    vRef.current = v;
    const anim = useRef(0);
    const framed = useRef(false);
    const ptrs = useRef(new Map());
    const g = useRef(null);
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

    // What to frame: the route (or me + target), else me inside the grounds, else the grounds.
    const pts = route?.length ? route.map(([x, y]) => ({ x, y })) : [me, target].filter(Boolean);
    const box = pts.length >= 2 ? boxOf(pts) : pts.length === 1 ? { x0: pts[0].x - 380, x1: pts[0].x + 380, y0: pts[0].y - 300, y1: pts[0].y + 300 } : GROUNDS;
    const boxKey = `${Math.round(box.x0)},${Math.round(box.y0)},${Math.round(box.x1)},${Math.round(box.y1)}`;

    const animateTo = (to, ms = 520) => {
      cancelAnimationFrame(anim.current);
      const from = vRef.current;
      const t0 = performance.now();
      const reduce = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      if (reduce || ms === 0) return setV(to);
      const step = (t) => {
        const k = Math.min(1, (t - t0) / ms);
        const e = ease(k);
        setV({ s: from.s + (to.s - from.s) * e, tx: from.tx + (to.tx - from.tx) * e, ty: from.ty + (to.ty - from.ty) * e });
        if (k < 1) anim.current = requestAnimationFrame(step);
      };
      anim.current = requestAnimationFrame(step);
    };

    useEffect(() => {
      if (!size) return;
      const fit = fitBox(box, size.w, size.h, pad, maxFit, minBox);
      animateTo(fit, framed.current ? 520 : 0);
      framed.current = true;
    }, [size?.w, size?.h, boxKey, frameKey]); // eslint-disable-line react-hooks/exhaustive-deps

    // ---------------------------------------------------------------- gestures (pointer events)
    const zoomAt = (fx, fy, factor) => {
      if (!size) return;
      const c = vRef.current;
      const next = Math.min(MAX_SCALE, Math.max(minScale(size.w, size.h), c.s * factor));
      const k = next / c.s;
      setV(clampView({ s: next, tx: fx - (fx - c.tx) * k, ty: fy - (fy - c.ty) * k }, size.w, size.h));
    };
    const local = (e) => {
      const r = ref.current.getBoundingClientRect();
      const scale = r.width / ref.current.clientWidth || 1; // the phone frame may be scaled
      return { x: (e.clientX - r.left) / scale, y: (e.clientY - r.top) / scale };
    };
    const onDown = (e) => {
      if (!interactive || e.target.closest('button')) return;
      cancelAnimationFrame(anim.current);
      ref.current.setPointerCapture?.(e.pointerId);
      ptrs.current.set(e.pointerId, local(e));
      g.current = null;
      setGrab(true);
    };
    const onMove = (e) => {
      if (!interactive || !ptrs.current.has(e.pointerId) || !size) return;
      const p = local(e);
      const prev = ptrs.current.get(e.pointerId);
      ptrs.current.set(e.pointerId, p);
      const list = [...ptrs.current.values()];
      const c = vRef.current;
      if (list.length === 1) {
        setV(clampView({ s: c.s, tx: c.tx + (p.x - prev.x), ty: c.ty + (p.y - prev.y) }, size.w, size.h));
      } else if (list.length >= 2) {
        const [a, b] = list;
        const d = Math.hypot(a.x - b.x, a.y - b.y);
        const mid = { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 };
        if (g.current?.d) zoomAt(mid.x, mid.y, d / g.current.d);
        g.current = { d };
      }
    };
    const onUp = (e) => {
      ptrs.current.delete(e.pointerId);
      if (ptrs.current.size < 2) g.current = null;
      if (!ptrs.current.size) setGrab(false);
    };
    const onWheel = (e) => {
      if (!interactive) return;
      e.preventDefault();
      const p = local(e);
      zoomAt(p.x, p.y, Math.exp(-e.deltaY * 0.0022));
    };
    useEffect(() => {
      const el = ref.current;
      if (!el || !interactive) return;
      el.addEventListener('wheel', onWheel, { passive: false });
      return () => el.removeEventListener('wheel', onWheel);
    });

    const at = (x, y) => ({ left: 0, top: 0, transform: `translate(${x * v.s + v.tx}px, ${y * v.s + v.ty}px)` });
    const routePts = route?.length > 1 ? route.map(([x, y]) => `${(x * v.s + v.tx).toFixed(1)},${(y * v.s + v.ty).toFixed(1)}`).join(' ') : null;

    return html`<div ref=${ref} class=${B.cx('map', grab && 'grabbing')} style=${interactive ? undefined : { cursor: 'inherit', touchAction: 'auto' }}
        onPointerDown=${onDown} onPointerMove=${onMove} onPointerUp=${onUp} onPointerCancel=${onUp}
        onDblClick=${(e) => { if (interactive) { const p = local(e); zoomAt(p.x, p.y, 1.8); } }}
        role="img" aria-label=${label}>
      <div class="map-layer" style=${{ transform: `translate(${v.tx}px, ${v.ty}px) scale(${v.s})` }}>
        <img src=${night ? 'assets/night.webp' : 'assets/day.webp'} alt="" draggable="false" />
        <img class=${B.cx('map-heat', heat && 'on')} src="assets/heat.webp" alt="" draggable="false" />
      </div>
      ${size ? html`<div class="map-over">
        ${routePts ? html`<svg aria-hidden="true">
          <polyline points=${routePts} fill="none" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" opacity="0.95" />
          <polyline points=${routePts} fill="none" style="stroke: var(--me)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />
        </svg>` : null}
        ${heat ? hotspots.map((hs, i) => html`<div key=${`h${i}`} class="mpin" style=${at(hs.x, hs.y)}>
          <span class=${`hot hot-${B.heatClass(hs.max)}`}>${B.num(hs.max, 1)}</span>
        </div>`) : null}
        ${people.map((p) => html`<div key=${p.id} class="mpin" style=${at(p.x, p.y)}>
          <button type="button" class="mate-btn" aria-label=${p.name} onClick=${() => onPerson?.(p.id)}>
            <${B.Avatar} name=${p.name} dept=${p.dept} size=${26} class="mate" />
          </button>
        </div>`)}
        ${target ? html`<div class=${B.cx('mpin', `k-${target.kind}`)} style=${at(target.x, target.y)}>
          <div class=${B.cx('inc-pin', target.urgent && 'urgent')}><${B.Icon} name=${B.kindMeta(target.kind).icon} size=${18} stroke=${2.2} /></div>
        </div>` : null}
        ${me ? html`<div class="mpin" style=${at(me.x, me.y)}><div class="me-dot"></div></div>` : null}
      </div>` : null}
      ${children}
    </div>`;
  };
})();

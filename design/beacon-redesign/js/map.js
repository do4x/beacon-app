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
    const cx0 = (box.x0 + box.x1) / 2;
    const cy0 = (box.y0 + box.y1) / 2;
    return clampView({ s, tx: w / 2 - cx0 * s, ty: pad.top + (h - pad.top - pad.bottom) / 2 - cy0 * s }, w, h);
  }
  const boxOf = (pts) => ({ x0: Math.min(...pts.map((p) => p.x)), y0: Math.min(...pts.map((p) => p.y)), x1: Math.max(...pts.map((p) => p.x)), y1: Math.max(...pts.map((p) => p.y)) });
  const ease = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);

  B.heatClass = (v) => (v >= 5 ? 'risc' : v >= 3.5 ? 'monitor' : v >= 2 ? 'plin' : v >= 1 ? 'aerisit' : 'liber');

  /**
   * MapView props:
   *   night, heat: layers; me {x,y}; target {x,y,kind,urgent,label}; route [[x,y],...];
   *   people [{id,x,y,name,dept,status?,crew?,tag?,label?}]; hotspots [{x,y,max}]; interactive (pan, pinch, wheel,
   *   keys); pad {top,bottom,side}; frameKey (re-frame); maxFit (closest zoom when framing); minBox; onPerson(id);
   *   children (overlay controls)
   * Optional, for the Hartă tab:
   *   frame {pts:[{x,y}] | box:{x0,y0,x1,y1}, maxFit?, minBox?}: what to frame instead of the route / me + target
   *   routes [{id, points:[[x,y],...], kind}]: other people's walking routes, dotted in the kind colour, under mine
   *   marks [{key, x, y, node}]: extra pins in map space (other incidents), under the people
   *   selectedId: the person whose card is open, drawn raised; onTarget: makes the task pin a button;
   *   onTap: a tap on the bare map (closes cards and menus)
   */
  B.MapView = function MapView({ night, heat, me, target, route, routes, people = [], hotspots = [], marks, interactive = true, pad = { top: 64, bottom: 48, side: 36 }, frameKey, frame, maxFit = 0.75, minBox, onPerson, onTarget, onTap, selectedId, children, label = 'Harta oficială NIBIRU 2026' }) {
    const ref = useRef(null);
    const [size, setSize] = useState(null);
    const [v, setV] = useState({ s: 0.2, tx: 0, ty: 0 });
    const vRef = useRef(v);
    vRef.current = v;
    const anim = useRef(0);
    const framed = useRef(false);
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
      const fit = fitBox(box, size.w, size.h, pad, fitMax, fitMin);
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
    const panBy = (dx, dy) => {
      if (!size) return;
      const c = vRef.current;
      setV(clampView({ s: c.s, tx: c.tx + dx, ty: c.ty + dy }, size.w, size.h));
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
      const p = local(e);
      // A tap is one finger that goes down and up without travelling.
      tap.current = ptrs.current.size === 0 ? { x: p.x, y: p.y, t: performance.now() } : null;
      ptrs.current.set(e.pointerId, p);
      g.current = null;
      setGrab(true);
    };
    const onMove = (e) => {
      if (!interactive || !ptrs.current.has(e.pointerId) || !size) return;
      const p = local(e);
      const prev = ptrs.current.get(e.pointerId);
      ptrs.current.set(e.pointerId, p);
      if (tap.current && Math.hypot(p.x - tap.current.x, p.y - tap.current.y) > 6) tap.current = null;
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
      cancelAnimationFrame(anim.current);
      e.preventDefault();
    };

    const at = (x, y) => ({ left: 0, top: 0, transform: `translate(${x * v.s + v.tx}px, ${y * v.s + v.ty}px)` });
    const line = (list) => (list?.length > 1 ? list.map(([x, y]) => `${(x * v.s + v.tx).toFixed(1)},${(y * v.s + v.ty).toFixed(1)}`).join(' ') : null);
    const routePts = line(route);
    const others = (routes || []).map((r) => ({ ...r, d: line(r.points) })).filter((r) => r.d);
    const far = v.s < FAR;
    const a11y = interactive
      ? { role: 'region', 'aria-roledescription': 'hartă', tabindex: '0', 'aria-keyshortcuts': 'ArrowUp ArrowDown ArrowLeft ArrowRight + -' }
      : { role: 'img' };

    return html`<div ref=${ref} class=${cx('map', grab && 'grabbing', far && 'far')} style=${interactive ? undefined : { cursor: 'inherit', touchAction: 'auto' }}
        onPointerDown=${onDown} onPointerMove=${onMove} onPointerUp=${onUp} onPointerCancel=${onUp} onKeyDown=${onKey}
        onDblClick=${(e) => { if (interactive && !e.target.closest('button')) { const p = local(e); zoomAt(p.x, p.y, 1.8); } }}
        aria-label=${label} ...${a11y}>
      <div class="map-layer" style=${{ transform: `translate(${v.tx}px, ${v.ty}px) scale(${v.s})` }}>
        <img src=${night ? 'assets/night.webp' : 'assets/day.webp'} alt="" draggable="false" />
        <img class=${cx('map-heat', heat && 'on')} src="assets/heat.webp" alt="" draggable="false" />
      </div>
      ${size ? html`<div class="map-over">
        ${routePts || others.length ? html`<svg aria-hidden="true">
          ${others.map((r) => html`<g key=${r.id} class=${`k-${r.kind ?? 'neutral'}`}>
            <polyline class="route-case" points=${r.d} fill="none" stroke="#FFFFFF" stroke-width="7" stroke-linecap="round" stroke-linejoin="round" opacity="0.9" />
            <polyline class="route-other" points=${r.d} fill="none" style="stroke: var(--k)" stroke-width="3.5" stroke-linecap="round" stroke-linejoin="round" />
          </g>`)}
          ${routePts ? html`<polyline class="route-case" points=${routePts} fill="none" stroke="#FFFFFF" stroke-width="9" stroke-linecap="round" stroke-linejoin="round" opacity="0.95" />
          <polyline class="route-me" points=${routePts} fill="none" style="stroke: var(--me)" stroke-width="5" stroke-linecap="round" stroke-linejoin="round" />` : null}
        </svg>` : null}
        ${heat ? hotspots.map((hs, i) => html`<div key=${`h${i}`} class="mpin" style=${at(hs.x, hs.y)}>
          <span class=${`hot hot-${B.heatClass(hs.max)}`}>${B.num(hs.max, 1)}</span>
        </div>`) : null}
        ${(marks || []).map((m) => html`<div key=${m.key} class="mpin" style=${at(m.x, m.y)}>${m.node}</div>`)}
        ${people.map((p) => {
          const dot = far && !p.crew && selectedId !== p.id;
          return html`<div key=${p.id} class=${cx('mpin', p.crew && 'crew', selectedId === p.id && 'sel')} style=${at(p.x, p.y)}>
            <button type="button" class=${cx('mate-btn', dot && 'dot')} aria-label=${p.label ?? p.name} aria-pressed=${selectedId == null ? undefined : String(selectedId === p.id)} onClick=${() => onPerson?.(p.id)}>
              ${dot
                ? html`<span class=${`mate-dot k-${B.deptMeta(p.dept).kind}`} aria-hidden="true"></span>`
                : html`<${B.Avatar} name=${p.name} dept=${p.dept} size=${26} status=${p.status} class="mate" />`}
            </button>
            ${p.tag && !dot ? html`<span class="mate-tag" aria-hidden="true">${p.tag}</span>` : null}
          </div>`;
        })}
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

// Beacon UI kit (DESIGN.md). Each component here becomes one file in crowd-ops-mobile/src/ui/ in the Expo port,
// with the same name and props. Preact + htm, no build step.
(function () {
  const B = window.B;
  const { h, Fragment } = window.preact;
  const { useState, useEffect, useRef, useMemo, useLayoutEffect } = window.preactHooks;
  const html = (B.html = window.htm.bind(h));
  B.Fragment = Fragment;
  const cx = (B.cx = (...a) => a.filter(Boolean).join(' '));
  let gidSeq = 0;

  // ------------------------------------------------------------------ Icon
  B.Icon = function Icon({ name, size = 22, stroke = 1.8, color = 'currentColor', style, class: cls, label }) {
    const parts = window.BEACON_ICONS[name] || [];
    return html`<svg width=${size} height=${size} viewBox="0 0 24 24" fill="none" stroke=${color} stroke-width=${stroke} stroke-linecap="round" stroke-linejoin="round" class=${cls} style=${style} aria-hidden=${label ? undefined : 'true'} role=${label ? 'img' : undefined} aria-label=${label}>
      ${parts.map((p, i) =>
        p.d
          ? html`<path key=${i} d=${p.d} fill=${p.fill ? color : 'none'} stroke=${p.fill ? 'none' : color} />`
          : p.circle
            ? html`<circle key=${i} cx=${p.circle[0]} cy=${p.circle[1]} r=${p.circle[2]} />`
            : html`<circle key=${i} cx=${p.dot[0]} cy=${p.dot[1]} r=${p.dot[2]} fill=${color} stroke="none" />`,
      )}
    </svg>`;
  };
  const Icon = B.Icon;

  // ------------------------------------------------------------------ Buttons
  // variant: primary (ink) | secondary (fill) | tinted (signal tint, needs a k-* class) | ghost
  B.Button = function Button({ title, icon, variant = 'primary', size, kind, loading, disabled, onClick, style, class: cls, label, type = 'button' }) {
    const [busy, setBusy] = useState(false);
    const run = async (e) => {
      if (!onClick) return;
      const r = onClick(e);
      if (r && typeof r.then === 'function') {
        setBusy(true);
        try { await r; } finally { setBusy(false); }
      }
    };
    const spinning = loading || busy;
    return html`<button type=${type} class=${cx('btn', `btn-${variant}`, size && `btn-${size}`, kind && `k-${kind}`, cls)} style=${style} disabled=${disabled || spinning} aria-busy=${spinning ? 'true' : undefined} aria-label=${label} onClick=${run}>
      ${spinning ? html`<span class="spin" aria-hidden="true"></span>` : icon ? html`<${Icon} name=${icon} size=${size === 'sm' || size === 'xs' ? 18 : 20} stroke=${2} />` : null}
      <span>${title}</span>
    </button>`;
  };

  // Round icon-only button; 40 px drawn, 48 px to the finger.
  B.IconButton = function IconButton({ icon, label, onClick, variant = 'fill', size = 40, iconSize, badge, class: cls, style, pressed, expanded, haspopup, id, disabled, title }) {
    // The visible circle can be small; the hit area (::before) always reaches 44px.
    return html`<button type="button" id=${id} class=${cx('ibtn', variant !== 'fill' && `ibtn-${variant}`, cls)} style=${{ width: size, height: size, '--hit': `${Math.max(4, (44 - size) / 2)}px`, ...style }} aria-label=${label} aria-pressed=${pressed == null ? undefined : String(!!pressed)} aria-expanded=${expanded == null ? undefined : String(!!expanded)} aria-haspopup=${haspopup} disabled=${disabled} title=${title} onClick=${onClick}>
      <${Icon} name=${icon} size=${iconSize ?? Math.round(size * 0.5)} stroke=${1.9} />
      ${badge ? html`<span class="badge" style="position:absolute;top:-3px;right:-3px">${badge > 99 ? '99+' : badge}</span>` : null}
    </button>`;
  };

  // ------------------------------------------------------------------ Chips, badges, kind badge, avatar
  // tone: tint (signal tint, default) | plain (neutral fill) | line (outline)
  B.Chip = function Chip({ label, icon, kind, tone = 'tint', dot, live, class: cls, style }) {
    return html`<span class=${cx('chip', tone !== 'tint' && tone, kind && `k-${kind}`, cls)} style=${style}>
      ${dot ? html`<span class=${cx('pdot', live && 'live')}></span>` : null}
      ${icon ? html`<${Icon} name=${icon} size=${14} stroke=${2.1} />` : null}
      ${label}
    </span>`;
  };

  B.Badge = function Badge({ n, dot, style }) {
    if (!n && !dot) return null;
    return html`<span class=${cx('badge', dot && 'dot')} style=${style} aria-label=${dot ? 'nou' : `${n} necitite`}>${dot ? '' : n > 99 ? '99+' : n}</span>`;
  };

  // Tinted circle with the kind's icon (Bevel's metric glyph). solid = gradient fill, white glyph.
  B.KindBadge = function KindBadge({ type, kind, icon, size = 44, solid, square, class: cls, style }) {
    const k = kind ?? B.kind(type);
    const ic = icon ?? B.kindMeta(type ?? k).icon;
    return html`<span class=${cx('kb', `k-${k}`, solid && 'solid', square && 'square', cls)} style=${{ width: size, height: size, ...style }} aria-hidden="true">
      <${Icon} name=${ic} size=${Math.round(size * 0.48)} stroke=${solid ? 2.1 : 1.9} />
    </span>`;
  };

  // Initials on the department tint. status: liber | ocupat | pauza | offline -> ring (big) or dot (small)
  B.Avatar = function Avatar({ name = '?', dept, size = 40, status, ring, class: cls, style }) {
    const d = B.deptMeta(dept);
    const st = status ? B.STATUS_COLOR[status] : null;
    return html`<span class=${cx('av', `k-${d.kind}`, st && ring && 'ringed', cls)} style=${{ width: size, height: size, fontSize: Math.max(13, Math.round(size * 0.36)), '--status': st, ...style }} aria-hidden="true">
      ${B.initials(name)}
      ${st && !ring ? html`<span class="st"></span>` : null}
    </span>`;
  };

  // ------------------------------------------------------------------ Ring (progress arc, gradient, round caps)
  B.Ring = function Ring({ value = 0, size = 176, stroke = 14, kind, track, children, label, class: cls }) {
    const r = (size - stroke) / 2;
    const c = 2 * Math.PI * r;
    const [shown, setShown] = useState(0);
    useEffect(() => {
      const id = requestAnimationFrame(() => requestAnimationFrame(() => setShown(value)));
      return () => cancelAnimationFrame(id);
    }, [value]);
    const gid = useMemo(() => `rg${++gidSeq}`, []);
    const v = Math.min(1, Math.max(0, shown));
    return html`<div class=${cx('ring', kind && `k-${kind}`, cls)} style=${{ width: size, height: size }} role="img" aria-label=${label}>
      <svg width=${size} height=${size} viewBox=${`0 0 ${size} ${size}`}>
        <defs>
          <linearGradient id=${gid} x1="0" y1="0" x2="1" y2="1">
            <stop offset="0" style="stop-color: var(--k-2)" />
            <stop offset="1" style="stop-color: var(--k)" />
          </linearGradient>
        </defs>
        <circle cx=${size / 2} cy=${size / 2} r=${r} fill="none" style=${{ stroke: track ?? 'var(--fill)' }} stroke-width=${stroke} />
        ${v > 0.001
          ? html`<circle class="arc" cx=${size / 2} cy=${size / 2} r=${r} fill="none" stroke=${`url(#${gid})`} stroke-width=${stroke} stroke-linecap="round" stroke-dasharray=${c} stroke-dashoffset=${c * (1 - v)} />`
          : null}
      </svg>
      <div class="mid">${children}</div>
    </div>`;
  };

  // ------------------------------------------------------------------ Steps (Asignat → Pe drum → Am ajuns → Rezolvat)
  B.Steps = function Steps({ step = 0, kind, steps = B.STEPS }) {
    return html`<div class=${cx('steps', kind && `k-${kind}`)} role="progressbar" aria-valuemin="1" aria-valuemax=${steps.length} aria-valuenow=${step + 1} aria-valuetext=${`Pasul ${step + 1} din ${steps.length}: ${steps[step]?.label}`}>
      ${steps.map((s, i) => html`<div key=${s.key} class=${cx('step', i < step && 'done', i === step && 'now')}>
        <div class="step-bar"></div>
        <div class="step-l">${s.label}</div>
      </div>`)}
    </div>`;
  };

  // A figure with its unit set small: <Fig v="240" u="m" />
  B.Fig = ({ v, u, class: cls }) => html`<span class=${cx('tnum', cls)}>${v}${u ? html`<span class="unit">${u}</span>` : null}</span>`;

  // Bevel tile: the kind's glyph, a big figure, a short label under it (wraps rather than truncates).
  B.Tile = function Tile({ icon, kind, label, value, unit, trend, onClick }) {
    const Tag = onClick ? 'button' : 'div';
    return html`<${Tag} type=${onClick ? 'button' : undefined} class=${cx('card tile', onClick && 'tap', kind && `k-${kind}`)} onClick=${onClick} style=${onClick ? 'border:0;text-align:left;font:inherit;color:inherit;width:100%' : undefined}>
      ${icon ? html`<span class="tile-ic"><${Icon} name=${icon} size=${18} stroke=${2} /></span>` : null}
      <div class="tile-v"><${B.Fig} v=${value} u=${unit} /></div>
      <div class="tile-l">${label}</div>
      ${trend ? html`<div class="trend" style="margin-top:4px">${trend}</div>` : null}
    </${Tag}>`;
  };

  // ------------------------------------------------------------------ Sections, lists, rows
  B.Section = function Section({ title, action, onAction, children, style }) {
    return html`<div style=${style}>
      <div class="sec"><h2>${title}</h2>${action ? html`<button type="button" class="link" onClick=${onAction}>${action}</button>` : null}</div>
      ${children}
    </div>`;
  };

  B.List = ({ children, style, class: cls, id }) => html`<div id=${id} class=${cx('list', cls)} style=${style}>${children}</div>`;

  // A list row. Leading: icon (tinted circle), avatar node, or nothing. Trailing: value text, badge, chevron.
  B.Row = function Row({ icon, kind, neutral, lead, title, sub, end, badge, chevron = true, onClick, busy, static: isStatic, inset, label, children }) {
    const Tag = isStatic || !onClick ? 'div' : 'button';
    return html`<${Tag} type=${Tag === 'button' ? 'button' : undefined} class=${cx('row', (isStatic || !onClick) && 'static', kind && `k-${kind}`)} style=${inset != null ? { '--inset': `${inset}px` } : undefined} onClick=${onClick} aria-label=${label} aria-busy=${busy ? 'true' : undefined}>
      ${lead ?? (icon ? html`<span class=${cx('row-ic', neutral && 'neutral')}><${Icon} name=${icon} size=${20} /></span>` : null)}
      <span class="grow">
        <span class="row-t" style="display:block">${title}</span>
        ${sub ? html`<span class="row-s clamp2" style="display:block">${sub}</span>` : null}
        ${children}
      </span>
      <span class="row-end">
        ${end}
        ${busy ? html`<span class="spin" style="width:18px;height:18px;border-radius:50%;border:2px solid currentColor;border-right-color:transparent;animation:spin .7s linear infinite"></span>` : html`<${B.Badge} n=${badge} />`}
        ${Tag === 'button' && chevron ? html`<${Icon} name="right" size=${18} stroke=${2} class="chev" />` : null}
      </span>
    </${Tag}>`;
  };

  // ------------------------------------------------------------------ Choice controls
  // iOS track segmented control for 2-3 exclusive settings.
  B.Segmented = function Segmented({ options, value, onChange, label, style }) {
    const i = Math.max(0, options.findIndex((o) => o.value === value));
    const n = options.length;
    const key = (e) => {
      const d = e.key === 'ArrowRight' || e.key === 'ArrowDown' ? 1 : e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 0;
      if (!d) return;
      e.preventDefault();
      const j = (i + d + n) % n;
      onChange(options[j].value);
      e.currentTarget.parentNode.querySelectorAll('button')[j]?.focus();
    };
    return html`<div class="seg" role="radiogroup" aria-label=${label} style=${style}>
      <span class="thumb" style=${{ width: `calc((100% - 6px) / ${n})`, transform: `translateX(${i * 100}%)` }}></span>
      ${options.map((o, j) => html`<button key=${o.value} type="button" role="radio" aria-checked=${String(o.value === value)} tabindex=${j === i ? 0 : -1} onKeyDown=${key} onClick=${() => onChange(o.value)}>
        ${o.icon ? html`<${Icon} name=${o.icon} size=${16} stroke=${2} />` : null}${o.label}
      </button>`)}
    </div>`;
  };

  // Black active pill row (filters, layers). Scrolls sideways when it does not fit.
  B.Pills = function Pills({ options, value, onChange, label, multi }) {
    const on = (v) => (multi ? value.includes(v) : value === v);
    return html`<div class="pills" role="group" aria-label=${label}>
      ${options.map((o) => html`<button key=${o.value} type="button" class="pill" aria-pressed=${String(on(o.value))} onClick=${() => onChange(o.value)}>
        ${o.icon ? html`<${Icon} name=${o.icon} size=${16} stroke=${2} />` : null}${o.label}${o.n ? html`<span class="n"><span class="sr-only">, </span>${o.n}</span>` : null}
      </button>`)}
    </div>`;
  };

  B.Switch = function Switch({ checked, onChange, label, kind = 'ok', id, describedBy }) {
    return html`<button type="button" id=${id} role="switch" class=${cx('sw', `k-${kind}`)} aria-checked=${String(!!checked)} aria-label=${label} aria-describedby=${describedBy} onClick=${() => onChange(!checked)}></button>`;
  };

  B.Search = function Search({ value, onInput, placeholder = 'Caută', label, id }) {
    return html`<label class="search">
      <${Icon} name="search" size=${18} stroke=${2} />
      <input id=${id} type="search" value=${value} placeholder=${placeholder} aria-label=${label ?? placeholder} onInput=${(e) => onInput(e.currentTarget.value)} />
      ${value ? html`<button type="button" class="ibtn ibtn-plain" style="width:28px;height:28px;margin-right:-8px;--hit:8px" aria-label="Șterge căutarea" onClick=${() => onInput('')}><${Icon} name="close" size=${16} stroke=${2.2} /></button>` : null}
    </label>`;
  };

  // ------------------------------------------------------------------ Insight, notice, empty
  // Beacon Intelligence: the spark orb, a bold line, a sentence.
  B.Insight = function Insight({ title, body, icon = 'spark', card = true, action }) {
    const inner = html`<div class="insight">
      <span class="orb"><${Icon} name=${icon} size=${16} stroke=${1.6} /></span>
      <div class="grow"><div class="insight-t">${title}</div>${body ? html`<div class="insight-b">${body}</div>` : null}${action}</div>
    </div>`;
    return card ? html`<div class="card" style="padding:16px 18px">${inner}</div>` : inner;
  };

  B.Notice = function Notice({ kind = 'neutral', icon = 'info', text, action, style }) {
    return html`<div class=${cx('notice', `k-${kind}`)} style=${style} role="status" aria-live="polite">
      <${Icon} name=${icon} size=${18} stroke=${2} />
      <div class="grow">${text}</div>
      ${action}
    </div>`;
  };

  B.Empty = function Empty({ icon = 'chat', kind = 'neutral', title, detail, children }) {
    return html`<div class="empty">
      <${B.KindBadge} kind=${kind} icon=${icon} size=${56} />
      <div class="t-headline" style="color:var(--text)">${title}</div>
      ${detail ? html`<div class="t-callout c-2" style="max-width:280px">${detail}</div>` : null}
      ${children}
    </div>`;
  };

  // ------------------------------------------------------------------ Slide to confirm
  // For actions that close something for the whole team: a stray tap in a pocket must not fire them. Drag
  // past 80 % (or flick) to confirm; letting go early springs the knob home. Keyboard: Enter on the knob.
  B.Slide = function Slide({ label, busyLabel = 'Se trimite…', onConfirm, kind }) {
    const track = useRef(null);
    const [x, setX] = useState(0);
    const [drag, setDrag] = useState(false);
    const [state, setState] = useState('idle'); // idle | busy | done
    const g = useRef(null);
    const max = () => (track.current ? track.current.clientWidth - 62 : 240);
    const confirm = async () => {
      setX(max());
      setState('busy');
      try { await onConfirm?.(); setState('done'); } catch (e) { setState('idle'); setX(0); }
    };
    const down = (e) => {
      if (state !== 'idle') return;
      e.currentTarget.setPointerCapture?.(e.pointerId);
      g.current = { x0: e.clientX - x, t: performance.now(), last: e.clientX };
      setDrag(true);
    };
    const move = (e) => {
      if (!g.current) return;
      g.current.v = (e.clientX - g.current.last) / Math.max(1, performance.now() - g.current.t);
      g.current.t = performance.now();
      g.current.last = e.clientX;
      setX(Math.max(0, Math.min(max(), e.clientX - g.current.x0)));
    };
    const up = () => {
      if (!g.current) return;
      const fling = (g.current.v ?? 0) > 1.1;
      g.current = null;
      setDrag(false);
      if (x > max() * 0.8 || (fling && x > max() * 0.35)) confirm();
      else setX(0);
    };
    const pct = max() ? x / max() : 0;
    return html`<div ref=${track} class=${cx('slide', kind && `k-${kind}`, state === 'busy' && 'busy', state === 'done' && 'done')}>
      <div class="slide-fill" style=${{ width: x + 62, transition: drag ? 'none' : 'width .45s cubic-bezier(.3,1.3,.5,1)' }}></div>
      <div class="slide-label" style=${{ opacity: state === 'idle' ? 1 - pct * 1.4 : 1 }}>${state === 'idle' ? label : state === 'busy' ? busyLabel : 'Gata'}</div>
      <button type="button" class="slide-knob" aria-label=${`Glisează pentru: ${label}. Apasă Enter pentru a confirma.`}
        style=${{ transform: `translateX(${x}px)`, transition: drag ? 'none' : 'transform .45s cubic-bezier(.3,1.3,.5,1)' }}
        onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up}
        onKeyDown=${(e) => (e.key === 'Enter' || e.key === ' ') && (e.preventDefault(), state === 'idle' && confirm())}>
        ${state === 'busy' ? html`<span class="spin" style="width:20px;height:20px;border-radius:50%;border:2.2px solid currentColor;border-right-color:transparent;animation:spin .7s linear infinite"></span>` : html`<${Icon} name=${state === 'done' ? 'check' : 'right'} size=${24} stroke=${2.4} />`}
      </button>
    </div>`;
  };

  // ------------------------------------------------------------------ Sheet
  // Bottom sheet: rises on the drawer curve, leaves faster, drag the header down to close.
  B.Sheet = function Sheet({ open, onClose, title, children, footer, tall, leading, trailing, label }) {
    const [mounted, setMounted] = useState(open);
    const [on, setOn] = useState(false);
    const [dy, setDy] = useState(0);
    const g = useRef(null);
    const el = useRef(null);
    useEffect(() => {
      if (open) {
        setMounted(true);
        const id = requestAnimationFrame(() => requestAnimationFrame(() => setOn(true)));
        return () => cancelAnimationFrame(id);
      }
      setOn(false);
      const t = setTimeout(() => setMounted(false), 280);
      return () => clearTimeout(t);
    }, [open]);
    useEffect(() => { if (on) el.current?.focus({ preventScroll: true }); }, [on]);
    // Tab stays inside the open sheet; on close, focus goes back to whatever opened it.
    useEffect(() => {
      if (!open) return undefined;
      const opener = document.activeElement;
      const onKey = (e) => {
        if (e.key !== 'Tab') return;
        const sheet = el.current;
        if (!sheet) return;
        const items = [...sheet.querySelectorAll('button, [href], input, textarea, select, [tabindex]')].filter((x) => !x.disabled && x.tabIndex >= 0 && x.offsetParent !== null);
        if (!items.length) return;
        const at = document.activeElement;
        const inside = sheet.contains(at) && at !== sheet;
        if (e.shiftKey && (!inside || at === items[0])) { e.preventDefault(); items[items.length - 1].focus(); }
        else if (!e.shiftKey && (!inside || at === items[items.length - 1])) { e.preventDefault(); items[0].focus(); }
      };
      document.addEventListener('keydown', onKey);
      return () => {
        document.removeEventListener('keydown', onKey);
        if (opener?.isConnected && opener.focus && !opener.closest('[hidden]')) opener.focus({ preventScroll: true });
      };
    }, [open]);
    if (!mounted) return null;
    const down = (e) => { if (e.target.closest('button')) return; e.currentTarget.setPointerCapture?.(e.pointerId); g.current = { y0: e.clientY, t: performance.now() }; };
    const move = (e) => { if (g.current) setDy(Math.max(0, e.clientY - g.current.y0)); };
    const up = (e) => {
      if (!g.current) return;
      const v = (e.clientY - g.current.y0) / Math.max(1, performance.now() - g.current.t);
      g.current = null;
      if (dy > 120 || v > 0.6) onClose?.();
      setDy(0);
    };
    return html`<${Fragment}>
      <div class=${cx('scrim', on && 'on')} onClick=${onClose}></div>
      <div ref=${el} tabindex="-1" class=${cx('sheet', on && 'on', tall && 'tall', dy > 0 && 'dragging')} style=${{ '--drag': `${dy}px` }} role="dialog" aria-modal="true" aria-label=${label ?? title} onKeyDown=${(e) => e.key === 'Escape' && onClose?.()}>
        <div onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} style="touch-action:none">
          <div class="grabber"></div>
          <div class="sheet-head">
            <div>${leading}</div>
            <h2>${title}</h2>
            <div>${trailing ?? html`<${B.IconButton} icon="close" label="Închide" size=${34} iconSize=${17} onClick=${onClose} />`}</div>
          </div>
        </div>
        <div class="sheet-body">${children}</div>
        ${footer ? html`<div class="sheet-foot">${footer}</div>` : null}
      </div>
    </${Fragment}>`;
  };

  // ------------------------------------------------------------------ Screen scaffold
  // Glow behind, large-title header that scrolls away, compact glass bar that fades in.
  B.Screen = function Screen({ title, kicker, actions, glow, children, barLeading, barTrailing, scrollRef, onScroll, noHeader, padBottom }) {
    const ref = useRef(null);
    const [compact, setCompact] = useState(false);
    const sc = scrollRef ?? ref;
    return html`<${Fragment}>
      ${glow ? html`<div class=${cx('glow', `k-${glow}`)} aria-hidden="true"></div>` : null}
      <div class=${cx('bar', compact && 'on')} aria-hidden=${compact ? undefined : 'true'}>
        <div>${barLeading}</div>
        <div class="bar-title">${title}</div>
        <div>${barTrailing ?? actions}</div>
      </div>
      <div class="scroll" ref=${sc} style=${padBottom != null ? { paddingBottom: padBottom } : undefined} onScroll=${(e) => { const c = e.currentTarget.scrollTop > 46; if (c !== compact) setCompact(c); onScroll?.(e); }}>
        ${noHeader ? null : html`<header class="head">
          <div class="head-top">
            <div class="grow">
              ${kicker ? html`<div class="head-kicker">${kicker}</div>` : null}
              <h1 class="t-large">${title}</h1>
            </div>
            ${actions ? html`<div class="head-actions">${actions}</div>` : null}
          </div>
        </header>`}
        ${children}
      </div>
    </${Fragment}>`;
  };

  // "Sâm, 18 iul · Date simulate": the one place each screen marks its demo data.
  B.Kicker = ({ text }) => html`<span>${text ?? B.dayShort(B.nowIso())}</span><span class="sim">Date simulate</span>`;

  // Small helper: run a callback every `ms` (re-render clocks).
  B.useTick = (ms = 30000) => {
    const [, set] = useState(0);
    useEffect(() => { const id = setInterval(() => set((n) => n + 1), ms); return () => clearInterval(id); }, [ms]);
  };
})();

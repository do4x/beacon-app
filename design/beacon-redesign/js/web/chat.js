// Web page: Chat. Two panes side by side: the conversation list (title, search, filters, sections) and the open
// conversation (header, messages in a readable column, composer). On a very wide window a third column shows what
// the conversation is about: the incident's task and crew, the colleague, the members, the announcement receipts.
// Everything is composed from the phone screen's parts (B.ChatParts, js/screens/chat.js); only the layout is new.
(function () {
  const B = window.B;
  const html = B.html;
  const { useState, useEffect, useRef, useLayoutEffect } = window.preactHooks;
  const { Icon, Button, IconButton, KindBadge, Avatar, Chip, Search, Pills, List, Row, Ring, Steps, Section, Kicker, Fig } = B;
  const A = B.actions;
  const W = B.Web;
  const P = B.ChatParts;
  const cx = B.cx;

  // From this window width up there is room for the details column next to a full-width thread.
  const INFO_MIN = 1700;
  const cap = (t) => (t ? t[0].toUpperCase() + t.slice(1) : t);
  const finePointer = () => !!window.matchMedia?.('(hover: hover) and (pointer: fine)').matches;
  const statusChip = (st) => html`<${Chip} label=${B.STATUS[st]?.label ?? 'Offline'} kind=${B.STATUS[st]?.kind ?? 'neutral'} dot />`;

  W.Pages.chat = function ChatPage({ active }) {
    const meId = B.useStore((x) => x.meId);
    // Search and filter start clean for another account, as on the phone.
    return html`<${WebChat} key=${meId} active=${active} />`;
  };

  function WebChat({ active }) {
    const open = B.useStore((x) => x.openChannel);
    const { w } = W.useViewport();
    const root = useRef(null);
    const wide = w >= INFO_MIN;

    // Classic scrollbars take room, overlay ones do not: the panes pad for whichever this browser draws.
    useLayoutEffect(() => {
      const sc = root.current?.querySelector('.wc-list-scroll');
      if (sc) root.current.style.setProperty('--wc-sb', `${Math.max(0, sc.offsetWidth - sc.clientWidth)}px`);
    }, []);

    // Opening a conversation puts the cursor in the composer (pointer devices only: a touch keyboard would jump
    // up); closing it with Escape hands the focus back to its row.
    const prev = useRef(null);
    useEffect(() => {
      const was = prev.current;
      prev.current = open;
      if (!active || was === open) return undefined;
      const id = requestAnimationFrame(() => {
        const el = root.current;
        if (!el || B.getState().sheet) return;
        if (open) {
          if (finePointer()) el.querySelector('.wc-thread .cmp-input')?.focus({ preventScroll: true });
        } else if (was) {
          const ae = document.activeElement;
          const row = [...el.querySelectorAll('.wc-list [data-ch]')].find((x) => x.dataset.ch === was);
          if (row && (!ae || ae === document.body || !ae.isConnected)) row.focus({ preventScroll: true });
        }
      });
      return () => cancelAnimationFrame(id);
    }, [open, active]);

    // "Mesaj nou" on a computer: the dialog opens with the cursor in its search field, ready for a name (the
    // sheet itself takes the focus first; a touch screen keeps it there so the keyboard does not jump up).
    const newDm = B.useStore((x) => x.sheet?.name === 'newdm');
    useEffect(() => {
      if (!newDm || !finePointer()) return undefined;
      const t = setTimeout(() => {
        const field = document.querySelector('.app.web .sheet .sh-newdm .search input');
        const sheet = field?.closest('.sheet');
        const ae = document.activeElement;
        if (field && (!ae || ae === document.body || ae === sheet || !sheet.contains(ae))) field.focus({ preventScroll: true });
      }, 140);
      return () => clearTimeout(t);
    }, [newDm]);

    return html`<div class="wc scr-chat" ref=${root}>
      <${ListPane} open=${open} />
      <section class="wc-main">
        ${open
          ? html`<div class=${cx('wc-conv', wide && 'has-info')}>
              <div class="wc-thread"><${P.Thread} key=${open} id=${open} head=${WebHead} /></div>
              ${wide ? html`<${Info} key=${open} id=${open} />` : null}
            </div>`
          : html`<${EmptyPane} />`}
      </section>
    </div>`;
  }

  // ------------------------------------------------------------------ left: the conversation list
  function ListPane({ open }) {
    const s = B.useStore((x) => x);
    const [ui, setUi] = useState({ query: '', filter: 'all', closed: false, closedAll: false });
    const set = (patch) => setUi((u) => ({ ...u, ...patch }));
    const m = P.useListModel(s, ui, open);
    const head = useRef(null);
    const [stuck, setStuck] = useState(false);
    const onScroll = (e) => {
      const el = e.currentTarget;
      // The list only ever scrolls up and down (a script or a focus jump could still nudge it sideways).
      if (el.scrollLeft) el.scrollLeft = 0;
      const on = el.scrollTop > (head.current?.offsetHeight ?? 80) - 2;
      if (on !== stuck) setStuck(on);
    };
    return html`<aside class="wc-list" aria-label="Conversații">
      <div class="wc-list-scroll" data-ch-list onScroll=${onScroll}>
        <div class=${cx('glow wc-glow', `k-${m.glow}`)} aria-hidden="true"></div>
        <header class="wc-list-head" ref=${head}>
          <div class="head-kicker"><${Kicker} /></div>
          <h1 class="t-large">Chat</h1>
        </header>
        <div class=${cx('wc-tools', stuck && 'stuck')}>
          <div class="grow"><${Search} value=${ui.query} onInput=${(v) => set({ query: v })} placeholder="Caută în conversații" label="Caută conversații" /></div>
          <span class="wc-compose-tip" title="Mesaj nou"><${IconButton} icon="compose" label="Mesaj nou" variant="card" size=${44} iconSize=${20} class="wc-compose" onClick=${() => A.openSheet('newdm')} /></span>
        </div>
        <${PillRow}>
          <${Pills} options=${m.options} value=${m.filter} label="Filtrează conversațiile" onChange=${(v) => set({ filter: m.pickFilter(v) })} />
        </${PillRow}>
        <div class="wc-items"><${P.ListItems} s=${s} m=${m} ui=${ui} set=${set} selected=${open} /></div>
      </div>
    </aside>`;
  }

  // The filter pills stay on one line; the arrow at the edge (or a sideways swipe) reaches the rest. The wheel is
  // left alone: over this row it scrolls the list like anywhere else in the pane.
  function PillRow({ children }) {
    const box = useRef(null);
    const [edge, setEdge] = useState({ l: false, r: false });
    const row = () => box.current?.querySelector('.pills');
    const measure = () => {
      const el = row();
      if (!el) return;
      const l = el.scrollLeft > 4;
      const r = el.scrollLeft + el.clientWidth < el.scrollWidth - 4;
      setEdge((e) => (e.l === l && e.r === r ? e : { l, r }));
    };
    useEffect(() => {
      const el = row();
      if (!el) return undefined;
      measure();
      // A pill reached with Tab comes fully into view, clear of the arrows. Keyboard focus only: moving the row
      // under a pointer between press and release would lose the click.
      const reveal = (e) => {
        const pill = e.target.closest?.('.pill');
        if (!pill || !pill.matches(':focus-visible') || el.scrollWidth <= el.clientWidth) return;
        const r = pill.getBoundingClientRect();
        const box = el.getBoundingClientRect();
        const pad = 76;
        if (r.left < box.left + pad) el.scrollLeft -= box.left + pad - r.left;
        else if (r.right > box.right - pad) el.scrollLeft += r.right - (box.right - pad);
      };
      el.addEventListener('scroll', measure, { passive: true });
      el.addEventListener('focusin', reveal);
      const ro = typeof ResizeObserver === 'undefined' ? null : new ResizeObserver(measure);
      ro?.observe(el);
      return () => { el.removeEventListener('scroll', measure); el.removeEventListener('focusin', reveal); ro?.disconnect(); };
    }, []);
    useEffect(measure);
    const go = (d) => row()?.scrollBy({ left: d * 180, behavior: 'smooth' });
    // The arrows are a pointer shortcut; the keyboard reaches every pill with Tab, which scrolls it into view.
    const arrow = (side, d) => html`<button type="button" class=${`wc-pills-go ${side}`} tabindex="-1" aria-hidden="true" onClick=${() => go(d)}>
      <${Icon} name=${d < 0 ? 'left' : 'right'} size=${16} stroke=${2.2} />
    </button>`;
    return html`<div class=${cx('wc-pills', edge.l && 'more-l', edge.r && 'more-r')} ref=${box}>
      ${children}
      ${edge.l ? arrow('l', -1) : null}
      ${edge.r ? arrow('r', 1) : null}
    </div>`;
  }

  // ------------------------------------------------------------------ right: thread header (no back button)
  const crewOf = (t) => t?.assignees ?? [];
  const crewLabel = (n) => (n === 1 ? '1 om pe caz' : `${n} pe caz`);
  const isDone = (c, t) => !!c?.archived || t?.status === 'rezolvat';

  // One header for every width: where the details column shows (wide windows) it leaves the incident's context
  // and the task shortcut to that column.
  function WebHead({ s, c, headRef }) {
    const { w } = W.useViewport();
    const withContext = w < INFO_MIN;
    const { title, sub, task } = P.headInfo(s, c);
    const inc = c?.kind === 'incident' ? P.incidentInfo(s, c) : null;
    const t = inc?.task ?? null;
    const crew = crewOf(t);
    return html`<header class="th-head wc-head" ref=${headRef}>
      <div class="wc-head-row">
        ${c ? html`<${P.ChannelAvatar} s=${s} c=${c} size=${42} dot=${false} />` : null}
        <div class="th-id">
          <h1 class="th-title">${title}</h1>
          ${sub ? html`<div class="th-sub">${sub}</div>` : null}
        </div>
        ${task && withContext ? html`<${Button} title="Deschide sarcina" icon="task" variant="secondary" size="sm" class="th-act" onClick=${() => A.focus(task.id)} />` : null}
      </div>
      ${withContext && t
        ? html`<div class=${`wc-ctx k-${B.kind(t.type)}`} role="note" aria-label="Despre incident">
            ${isDone(c, t)
              ? html`<${Chip} label="Rezolvat" kind="ok" icon="check" />`
              : t.priority === 'urgent'
                ? html`<${Chip} label="Urgent" kind="crit" dot live />`
                : html`<${Chip} label="Normal" tone="plain" />`}
            <p class="wc-ctx-d ellipsis">${B.noEmoji(t.description)}</p>
            ${crew.length
              ? html`<span class="wc-ctx-crew">
                  <span class="avs" aria-hidden="true">${crew.slice(0, 4).map((a) => html`<${Avatar} key=${a.staff_id} name=${a.name} dept=${a.department} size=${28} />`)}</span>
                  <span>${crewLabel(crew.length)}</span>
                </span>`
              : null}
          </div>`
        : null}
    </header>`;
  }

  // ------------------------------------------------------------------ right: nothing open
  function EmptyPane() {
    const s = B.useStore((x) => x);
    const mine = B.sel.myChannels(s);
    const task = B.sel.task(s);
    const inc = mine.find((c) => c.id === task?.channel_id && !c.archived) ?? mine.find((c) => c.kind === 'incident' && !c.archived) ?? null;
    const bc = mine.find((c) => P.isBroadcast(c)) ?? null;
    const waiting = bc ? P.waitingAcks(s, bc.id).length : 0;
    const coord = B.sel.me(s)?.role === 'coordinator';
    return html`<div class="wc-empty">
      <div class="wc-empty-in">
        <${KindBadge} kind="neutral" icon="chat" size=${64} />
        <h2 class="t-title2">Alege o conversație</h2>
        <p class="t-callout c-2">Deschide una din listă sau pornește de aici.</p>
        <${List} class="wc-short">
          ${inc
            ? html`<${Row} lead=${html`<${P.ChannelAvatar} s=${s} c=${inc} size=${40} />`} title=${P.titleOf(s, inc)}
                sub=${inc.id === task?.channel_id ? 'Conversația sarcinii tale' : 'Incident în desfășurare'} badge=${inc.unread} inset=${70} onClick=${() => A.goToChannel(inc.id)} />`
            : null}
          ${bc
            ? html`<${Row} icon="megaphone" kind="brand" title="Anunțuri"
                sub=${waiting ? `${B.deN(waiting, 'anunț', 'anunțuri')} de confirmat` : coord ? 'Scrie un anunț pentru tot staff-ul' : 'Toate anunțurile sunt confirmate'} badge=${waiting} onClick=${() => A.goToChannel(bc.id)} />`
            : null}
          <${Row} icon="compose" neutral title="Mesaj nou" sub="Scrie-i unui coleg sau unui coordonator" onClick=${() => A.openSheet('newdm')} />
        </${List}>
      </div>
    </div>`;
  }

  // ------------------------------------------------------------------ far right (wide windows): what this is about
  function Info({ id }) {
    const s = B.useStore((x) => x);
    const c = s.channels[id] ?? null;
    if (!c) return null;
    const pid = P.partnerId(c, s.meId);
    return html`<aside class="wc-info" aria-label="Detalii">
      ${c.kind === 'incident' ? html`<${IncidentInfo} s=${s} c=${c} />` : pid ? html`<${PersonInfo} s=${s} id=${pid} />` : P.isBroadcast(c) ? html`<${BroadcastInfo} s=${s} c=${c} />` : html`<${GroupInfo} s=${s} c=${c} />`}
    </aside>`;
  }

  const personRow = (p, sub) => html`<${Row} key=${p.id} static inset=${68} lead=${html`<${Avatar} name=${p.name} dept=${p.department} size=${38} status=${P.statusOf(p)} />`} title=${p.name} sub=${sub} />`;

  function IncidentInfo({ s, c }) {
    const i = P.incidentInfo(s, c);
    const t = i.task;
    const { task: mine } = P.headInfo(s, c);
    const done = isDone(c, t);
    const role = t ? B.sel.roleOn(t, s.meId) : null;
    const route = t && role === 'worker' && !done ? B.sel.route(s, t) : null;
    const crew = crewOf(t);
    return html`<${B.Fragment}>
      <div class=${`card wc-info-card k-${B.kind(i.type)}`}>
        <div class="wc-info-top">
          ${done ? html`<${KindBadge} type=${i.type} kind="neutral" size=${46} />` : html`<${KindBadge} type=${i.type} size=${46} solid />`}
          <div class="grow">
            <div class="t-headline">${B.kindMeta(i.type).label}</div>
            ${i.zone ? html`<div class="t-foot c-2">${i.zone}</div>` : null}
          </div>
        </div>
        <div class="wc-info-chips">
          ${done ? html`<${Chip} label="Rezolvat" kind="ok" icon="check" />` : t?.priority === 'urgent' ? html`<${Chip} label="Urgent" kind="crit" dot live />` : null}
          ${!done && t?.status === 'in_coada' ? html`<${Chip} label="În coadă" tone="plain" />` : null}
          ${!done && t ? html`<${Chip} label=${cap(B.ago(t.created_at))} tone="plain" icon="clock" />` : null}
        </div>
        ${t?.description ? html`<p class="wc-info-d selectable">${B.noEmoji(t.description)}</p>` : null}
        ${route
          ? html`<div class="stats wc-info-figs">
              <div><div class="stat-v"><${Fig} v=${B.dist(route.m)[0]} u=${B.dist(route.m)[1]} /></div><div class="stat-l">până acolo</div></div>
              <div><div class="stat-v"><${Fig} v=${route.min} u="min" /></div><div class="stat-l">pe jos</div></div>
            </div>`
          : null}
        ${t && role === 'worker' && !done ? html`<div class="wc-info-steps"><${Steps} step=${B.sel.step(s, t)} kind=${B.kind(t.type)} /></div>` : null}
        ${mine ? html`<${Button} title="Deschide sarcina" icon="task" class="wc-info-btn" onClick=${() => A.focus(mine.id)} />` : null}
      </div>
      ${crew.length
        ? html`<${Section} title="Echipa">
            <${List}>
              ${crew.map((a) => {
                const p = B.sel.person(s, a.staff_id) ?? { id: a.staff_id, name: a.name, department: a.department };
                const what = a.role === 'coordinator' ? 'Coordonator' : B.deptMeta(a.department).name;
                return personRow(p, [a.staff_id === s.meId ? 'Tu' : null, what, a.role === 'worker' && a.distance_m != null && !done ? B.dist(a.distance_m).join(' ') : null].filter(Boolean).join(' · '));
              })}
            </${List}>
          </${Section}>`
        : null}
    </${B.Fragment}>`;
  }

  function PersonInfo({ s, id }) {
    const p = B.sel.person(s, id);
    if (!p) return null;
    const st = P.statusOf(p);
    const d = P.distanceTo(B.sel.me(s), p);
    return html`<div class="card wc-info-card wc-info-person">
      <${Avatar} name=${p.name} dept=${p.department} size=${76} status=${st} ring />
      <div class="t-title3">${p.name}</div>
      <div class="t-callout c-2">${P.roleLong(p)}</div>
      <div class="wc-info-chips center">${statusChip(st)}</div>
      <dl class="wc-info-facts">
        ${p.zone_name ? html`<div><dt><${Icon} name="pin" size=${18} />Zonă</dt><dd>${p.zone_name}</dd></div>` : null}
        ${d != null ? html`<div><dt><${Icon} name="walk" size=${18} />De la tine</dt><dd class="tnum">${B.dist(d).join(' ')}</dd></div>` : null}
        <div><dt><${Icon} name="clock" size=${18} />Tură</dt><dd>${p.on_shift === false ? 'În afara turei' : 'În tură'}</dd></div>
      </dl>
    </div>`;
  }

  function GroupInfo({ s, c }) {
    const people = (c.member_ids || []).map((x) => B.sel.person(s, x)).filter(Boolean);
    const rank = (p) => (p.id === s.meId ? 0 : p.role === 'coordinator' ? 1 : p.on_shift === false ? 3 : 2);
    people.sort((a, b) => rank(a) - rank(b) || String(a.name).localeCompare(String(b.name), 'ro'));
    const onShift = people.filter((p) => p.on_shift !== false).length;
    return html`<${B.Fragment}>
      <div class="card wc-info-card">
        <div class="wc-info-top">
          <${P.ChannelAvatar} s=${s} c=${c} size=${46} />
          <div class="grow">
            <div class="t-headline">${P.titleOf(s, c)}</div>
            <div class="t-foot c-2">${c.kind === 'zone' ? 'Canalul zonei' : c.kind === 'department' ? 'Canalul departamentului' : 'Conversație de grup'}</div>
          </div>
        </div>
        <div class="stats wc-info-figs">
          <div><div class="stat-v tnum">${people.length}</div><div class="stat-l">${people.length === 1 ? 'membru' : 'membri'}</div></div>
          <div><div class="stat-v tnum">${onShift}</div><div class="stat-l">în tură acum</div></div>
        </div>
      </div>
      ${people.length
        ? html`<${Section} title="Membri">
            <${List}>${people.map((p) => personRow(p, [p.id === s.meId ? 'Tu' : null, P.roleShort(p), p.on_shift === false ? 'În afara turei' : null].filter(Boolean).join(' · ')))}</${List}>
          </${Section}>`
        : null}
    </${B.Fragment}>`;
  }

  function BroadcastInfo({ s, c }) {
    const list = (s.messages[c.id] || []).filter((m) => m.kind !== 'system');
    const last = list[list.length - 1] ?? null;
    const waiting = P.waitingAcks(s, c.id).length;
    const r = last ? P.receiptOf(s, c, last) : null;
    return html`<div class="card wc-info-card wc-info-person k-brand">
      ${r
        ? html`<${Ring} value=${r.total ? r.read / r.total : 0} size=${132} stroke=${12} kind="brand" label=${`Ultimul anunț: citit de ${r.read} din ${r.total}`}>
            <div class="t-title1 tnum">${r.read}</div>
            <div class="t-foot c-2 tnum">din ${r.total}</div>
          </${Ring}>`
        : html`<${KindBadge} kind="brand" icon="megaphone" size=${64} />`}
      <div class="t-title3">${r ? 'Au confirmat ultimul anunț' : 'Anunțuri'}</div>
      <div class="t-callout c-2">${last ? `${P.authorName(s, last.author_id)}, ${B.clockTime(last.created_at)}` : 'Încă nu s-a trimis niciun anunț.'}</div>
      <dl class="wc-info-facts">
        <div><dt><${Icon} name="megaphone" size=${18} />Anunțuri</dt><dd class="tnum">${list.length}</dd></div>
        <div><dt><${Icon} name="check" size=${18} />De confirmat de tine</dt><dd class="tnum">${waiting}</dd></div>
      </dl>
    </div>`;
  }
})();

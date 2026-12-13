// Web page: Asistent. The phone's conversation (js/screens/assistant.js: greeting and suggestions, turns, receipts,
// the working line, the composer) in a centred column, the composer docked at the bottom of that column, and from
// 1280px up a quiet "Context" rail with what the assistant knows about me right now; each row asks about itself.
// Also here: the one piece of dialog behaviour the web adds (Cmd/Ctrl+Enter sends the report).
(function () {
  const B = window.B;
  const html = B.html;
  const { useEffect, useRef, useState } = window.preactHooks;
  const { Button, List, Row, Kicker } = B;
  const W = B.Web;
  const P = B.AssistantParts; // exported by js/screens/assistant.js

  // ------------------------------------------------------------------ dialogs: keyboard
  // Raportează: Cmd/Ctrl+Enter sends when the form is valid (a kind is chosen and nothing is on its way). Enter
  // alone never does: in the details box it starts a new line.
  const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || '');
  document.documentElement.classList.toggle('is-mac', isMac); // css/web-dialogs.css words the hint with it
  document.addEventListener('keydown', (e) => {
    if (e.key !== 'Enter' || !(e.metaKey || e.ctrlKey) || e.isComposing || e.repeat) return;
    if (B.getState().sheet?.name !== 'report') return;
    const send = document.querySelector('.app.web > .sheet .sh-report-foot .btn');
    if (!send) return;
    e.preventDefault();
    if (!send.disabled) send.click();
  });

  // Scrollbars take room in some browsers and none in others (overlay scrollbars, hidden ones). The dialogs and this
  // page keep their insets equal on both sides, so the CSS needs the real widths: --wd-bar for a dialog's body
  // (css/web-dialogs.css), --wa-bar for a thin page scrollbar (css/web-assistant.css).
  const barWidth = (cls) => {
    const el = document.createElement('div');
    el.className = cls;
    document.body.appendChild(el);
    const w = el.offsetWidth - el.clientWidth;
    el.remove();
    return `${Math.max(0, w)}px`;
  };
  document.documentElement.style.setProperty('--wd-bar', barWidth('wd-probe'));
  document.documentElement.style.setProperty('--wa-bar', barWidth('wa-probe'));

  if (!W || !P) return; // without the phone screen's parts the shell keeps its fallback

  // ------------------------------------------------------------------ context: what the assistant knows now
  const HEAT_KIND = { risc: 'crit', monitor: 'aglomeratie', plin: 'warn', aerisit: 'ok', liber: 'ok' };
  const shortZone = (name = '') => String(name).replace(/\s*\([^)]*\)\s*$/, '') || name;

  // Each fact: what it shows and the question it sends. Read from the same state the answers come from.
  function facts(s) {
    const c = P.ctxOf(s, '');
    const { me } = c;
    if (!me) return [];
    const out = [];
    const coord = me.role === 'coordinator';

    // My task: kind, zone, step.
    const t = c.task;
    if (t) {
      const role = B.sel.roleOn(t, s.meId);
      const step = Math.min(B.STEPS.length - 1, B.sel.step(s, t));
      const where = role === 'coordinator' ? 'supervizezi incidentul' : `pasul ${step + 1} din ${B.STEPS.length}, ${B.STEPS[step].label.toLowerCase()}`;
      const rest = c.mine.length - 1;
      const line = [t.priority === 'urgent' ? 'urgentă' : null, where, rest > 0 ? (rest === 1 ? 'încă una' : `încă ${rest}`) : null].filter(Boolean).join(' · ');
      out.push({
        key: 'task', icon: B.kindMeta(t.type).icon, kind: B.kind(t.type),
        title: `${B.kindMeta(t.type).label} · ${shortZone(t.zone_name)}`,
        sub: line[0].toUpperCase() + line.slice(1),
        q: 'Ce sarcini am?',
      });
    } else {
      const off = me.on_shift === false || me.status === 'offline';
      out.push({
        key: 'task', icon: 'task',
        title: 'Nicio sarcină acum',
        sub: off ? 'Ești în afara turei' : me.status === 'pauza' ? 'Ești în pauză' : [B.STATUS[me.status]?.label, shortZone(me.zone_name)].filter(Boolean).join(' · '),
        q: 'Ce sarcini am?',
      });
    }

    // Coordinators: the whole night.
    if (coord) {
      const open = s.ops.tasks.filter((x) => x.status !== 'rezolvat');
      const urgent = open.filter((x) => x.priority === 'urgent').length;
      const queued = s.ops.queue?.length ?? 0;
      out.push({
        key: 'active', icon: 'queue',
        title: open.length ? B.deN(open.length, 'sarcină activă', 'sarcini active') : 'Nicio sarcină activă',
        sub: `${urgent} ${urgent === 1 ? 'urgentă' : 'urgente'} · ${queued ? `${queued} în coadă` : 'coada e goală'}`,
        q: 'Ce sarcini active avem?',
      });
    }

    // Unread messages.
    const unread = B.sel.myChannels(s).filter((x) => x.unread > 0 && !x.archived);
    const n = unread.reduce((a, x) => a + x.unread, 0);
    const news = unread.some((x) => x.kind === 'broadcast');
    out.push({
      key: 'unread', icon: 'chat',
      title: n ? B.deN(n, 'mesaj necitit', 'mesaje necitite') : 'Niciun mesaj necitit',
      sub: n ? `În ${unread.length === 1 ? 'o conversație' : `${unread.length} conversații`}${news ? ', cu un anunț nou' : ''}` : 'Ești la zi',
      q: 'Am mesaje necitite?',
    });

    // The nearest free colleagues.
    const near = s.ops.people
      .filter((p) => p.id !== me.id && p.role !== 'coordinator' && P.isFree(p))
      .map((p) => ({ p, m: P.walkM(p.last_gps, me.last_gps) }))
      .sort((a, b) => (a.m ?? 1e9) - (b.m ?? 1e9));
    out.push({
      key: 'free', icon: 'users',
      title: near.length ? `${near.length} ${near.length === 1 ? 'coleg liber' : 'colegi liberi'}` : 'Niciun coleg liber',
      sub: !near.length ? 'Ce raportezi intră în coadă' : near[0].m == null ? near[0].p.name : `${near[0].p.name} e la ${P.fmtM(near[0].m)}`,
      q: 'Cine e liber lângă mine?',
    });

    // The crowd peak.
    const top = P.hotZones()[0];
    if (top) {
      const cls = B.heatClass ? B.heatClass(top.max) : null;
      out.push({
        key: 'crowd', icon: 'flame', kind: HEAT_KIND[cls] ?? null,
        title: html`<span class="tnum">${B.num(top.max, 1)}</span><span class="wa-unit">pers/m²</span>`,
        say: `${B.num(top.max, 1)} persoane pe metru pătrat`,
        sub: [`Vârf la ${shortZone(top.zone?.name ?? 'centrul festivalului')}`, P.HEAT_LABEL[cls]].filter(Boolean).join(' · '),
        q: 'Unde e cel mai aglomerat?',
      });
    }
    return out;
  }

  function Context({ busy, onAsk }) {
    const s = B.useStore((x) => x);
    B.useTick(30000);
    const rows = facts(s);
    if (!rows.length) return null;
    return html`<aside class="wa-rail" aria-label="Context">
      <div class="wa-rail-h">
        <h2 class="t-title3">Context</h2>
        <p class="wa-rail-s">Ce știe asistentul despre tine acum. Apasă un rând ca să întrebi.</p>
      </div>
      <${List} class=${B.cx('wa-ctx', busy && 'is-busy')}>
        ${rows.map((r) => html`<${Row} key=${r.key} icon=${r.icon} kind=${r.kind} neutral=${!r.kind} title=${r.title} sub=${r.sub} chevron=${false}
          label=${`${r.say ?? (typeof r.title === 'string' ? r.title : '')}. ${r.sub}. Întreabă: ${r.q}`}
          onClick=${(e) => onAsk(r.q, e)} />`)}
      </${List}>
    </aside>`;
  }

  // ------------------------------------------------------------------ the page
  W.Pages.assistant = function AssistantPage({ active }) {
    const sc = useRef(null);
    const dock = useRef(null);
    const input = useRef(null);
    const [dockH, setDockH] = useState(0);
    const { s, turns, last, lastUser, has, ask, reset, onScroll } = P.useConversation({ sc, input, dep: dockH, focusOnAsk: true });

    // The composer grows with the text: keep the newest turn above it.
    useEffect(() => {
      const el = dock.current;
      if (!el || !window.ResizeObserver) return undefined;
      const ro = new ResizeObserver(() => setDockH(Math.round(el.offsetHeight)));
      ro.observe(el);
      return () => ro.disconnect();
    }, []);

    // Opening the page puts the caret in the composer (unless a dialog is up: it owns the focus).
    useEffect(() => {
      if (!active || B.getState().sheet) return undefined;
      const id = requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
      return () => cancelAnimationFrame(id);
    }, [active]);

    const newChat = () => { reset(); input.current?.focus({ preventScroll: true }); };

    return html`<div class=${B.cx('scr-assistant wa', has ? 'wa-has' : 'wa-new-state')}>
      <div class=${`glow web-glow k-${s.glow}`} aria-hidden="true"></div>
      <div class="wa-head">
        <div class="web-wrap">
          <header class="web-head">
            <div class="grow">
              <div class="head-kicker"><${Kicker} /></div>
              <h1 class="t-large">Asistent</h1>
            </div>
            ${has ? html`<div class="head-actions">
              <${Button} title=${P.copy().newConversation} icon="compose" variant="secondary" size="sm" class="wa-new" disabled=${s.busy} onClick=${newChat} />
            </div>` : null}
          </header>
        </div>
      </div>
      <div class="wa-scroll" ref=${sc} onScroll=${onScroll}>
        <div class="web-wrap wa-wrap">
          <div class="wa-conv">
            <div class="wa-col wa-stage">
              ${has
                ? html`<div class="as-log" role="log" aria-live="polite" aria-label="Conversația cu asistentul">
                    ${turns.map((t) => html`<${P.Turn} key=${t.id} t=${t} latest=${t === last} busy=${s.busy} onAsk=${ask} />`)}
                    ${s.busy ? html`<${P.Typing} q=${lastUser?.text ?? ''} />` : null}
                  </div>`
                : html`<${P.Empty} onPick=${ask} off=${s.off} />`}
            </div>
            <div class="wa-dock" ref=${dock}>
              <div class="wa-col">
                <${P.Composer} busy=${s.busy} onSend=${ask} inputRef=${input} maxHeight=${200} />
                <p class="wa-keys" aria-hidden="true">Enter trimite · Shift + Enter trece pe rând nou</p>
              </div>
            </div>
          </div>
          <${Context} busy=${s.busy} onAsk=${ask} />
        </div>
      </div>
    </div>`;
  };
})();

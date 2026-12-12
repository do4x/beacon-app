// Raportează: what I see becomes a task for the nearest free colleague (the dispatcher picks, maybe me).
// One required choice (what happened), then optional details, urgent, and my position, which goes along on its own.
// Port of crowd-ops-mobile/src/components/ReportSheet.js. Open with B.actions.openSheet('report') or, with a kind
// already chosen, B.actions.openSheet('report', { type: 'medical' }).
(function () {
  const B = window.B;
  const html = B.html;
  const { useState, useEffect, useRef, useMemo } = window.preactHooks;
  const { Icon, Button, KindBadge, List, Row, Switch, Notice, Sheet } = B;
  const A = B.actions;

  B.Sheets = B.Sheets || {};

  const MAX = 300;
  const GROW_MAX = 168;
  const COLS = 3;
  // Someone hurt or a lost child: urgent unless the reporter says otherwise.
  const URGENT_BY_DEFAULT = new Set(['medical', 'copil_pierdut']);
  const kinds = () => (B.REPORT_KINDS?.length ? B.REPORT_KINDS : Object.keys(B.KIND));

  const PLACEHOLDER = {
    medical: 'Ce vezi? Ex.: persoană leșinată lângă bar',
    securitate: 'Ce se întâmplă? Ex.: ceartă la intrarea în Arena',
    copil_pierdut: 'Cum arată copilul? Ex.: fetiță de 6 ani, rochie roșie',
    aglomeratie: 'Unde e înghesuiala? Ex.: împingeri la bariera din față',
    toaleta: 'Ce nu merge? Ex.: toaletele de lângă scenă sunt înfundate',
    curatenie: 'Ce trebuie curățat? Ex.: pahare sparte pe alee',
    tehnic: 'Ce s-a defectat? Ex.: stâlp de iluminat stins pe alee',
    bar_logistica: 'Ce lipsește? Ex.: barul a rămas fără apă',
    altele: 'Descrie pe scurt ce ai observat',
  };

  const buzz = (ms = 10) => {
    try {
      if (navigator.userActivation?.hasBeenActive) navigator.vibrate?.(ms);
    } catch (e) {
      /* not allowed in this frame */
    }
  };

  // The zone the task will carry: the one whose centre is nearest my last GPS fix, as the dispatcher files it
  // (store.js createTask); else the zone I am assigned to.
  function placeOf(me) {
    const pos = me?.last_gps;
    let best = null;
    if (pos) {
      for (const z of window.BEACON_DATA?.zones ?? []) {
        const c = z?.centroid;
        if (!c) continue;
        const d = Math.hypot(c.x - pos.x, c.y - pos.y);
        if (!best || d < best.d) best = { name: z.name, d };
      }
    }
    return best?.name ?? me?.zone_name ?? null;
  }

  // B.Sheet takes the focus when it opens. Keep Tab inside the sheet (the screen behind is under the scrim) and
  // give the focus back to whatever opened it when it closes.

  // Where the form sits in the sheet's scrolling body: scrolled away from the top (fade under the title) and
  // with more below the fold (fade above the button). On most phones it all fits and neither shows.
  function useEdges(node) {
    const [edges, setEdges] = useState({ top: false, more: false });
    useEffect(() => {
      const body = node?.closest('.sheet-body');
      if (!body) return undefined;
      const check = () => {
        const top = body.scrollTop > 2;
        const more = body.scrollHeight - body.scrollTop - body.clientHeight > 2;
        setEdges((e) => (e.top === top && e.more === more ? e : { top, more }));
      };
      check();
      body.addEventListener('scroll', check, { passive: true });
      const ro = typeof ResizeObserver === 'function' ? new ResizeObserver(check) : null;
      ro?.observe(body);
      ro?.observe(node);
      return () => {
        body.removeEventListener('scroll', check);
        ro?.disconnect();
      };
    }, [node]);
    return edges;
  }

  // ------------------------------------------------------------------ what happened: 3 x 3 kinds, one choice
  // A radio group: one tab stop, arrows move the choice (up and down by a row), Home and End jump to the ends.
  function KindGrid({ value, onChange }) {
    const list = kinds();
    const refs = useRef([]);
    const tabAt = Math.max(0, list.indexOf(value));
    const key = (e, i) => {
      const n = list.length;
      const j = {
        ArrowRight: (i + 1) % n,
        ArrowLeft: (i - 1 + n) % n,
        ArrowDown: i + COLS < n ? i + COLS : i,
        ArrowUp: i - COLS >= 0 ? i - COLS : i,
        Home: 0,
        End: n - 1,
      }[e.key];
      if (j == null) return;
      e.preventDefault();
      onChange(list[j]);
      refs.current[j]?.focus();
    };
    return html`<div class="sh-kinds" role="radiogroup" aria-labelledby="shr-q" aria-describedby="shr-q-sub">
      ${list.map((k, i) => {
        const meta = B.kindMeta(k);
        const on = k === value;
        const dim = !!value && !on;
        return html`<button key=${k} ref=${(el) => (refs.current[i] = el)} type="button" role="radio" aria-checked=${String(on)} tabindex=${i === tabAt ? 0 : -1}
            class=${B.cx('sh-kind', `k-${B.kind(k)}`, dim && 'dim')} onClick=${() => onChange(k)} onKeyDown=${(e) => key(e, i)}>
          <${KindBadge} kind=${dim ? 'neutral' : B.kind(k)} icon=${meta.icon} size=${36} solid=${on} />
          <span class="sh-kind-l">${meta.label}</span>
        </button>`;
      })}
    </div>`;
  }

  // ------------------------------------------------------------------ the sheet
  B.Sheets.report = function ReportSheet({ open, onClose, type: preset }) {
    const me = B.useStore((s) => B.sel.me(s));
    const [type, setType] = useState(null);
    const [text, setText] = useState('');
    const [urgent, setUrgent] = useState(false);
    const [error, setError] = useState(null);
    const visit = useRef(0); // one per opening, so a send that finishes late never closes a later visit
    const sending = useRef(false);
    const area = useRef(null);
    const root = useRef(null);
    const [node, setNode] = useState(null);
    const setRoot = useMemo(() => (el) => { root.current = el; setNode(el); }, []);
    const edges = useEdges(node);
    // The box starts at two lines and grows with the text, up to about six.
    const fit = () => {
      const el = area.current;
      if (!el) return;
      el.style.height = 'auto';
      el.style.height = `${Math.min(el.scrollHeight, GROW_MAX)}px`;
    };

    // A fresh form every time the sheet opens (with the kind the caller chose, if any).
    useEffect(() => {
      if (!open) return;
      visit.current += 1;
      const t = preset && B.KIND[preset] ? preset : null;
      setType(t);
      setText('');
      setUrgent(t ? URGENT_BY_DEFAULT.has(t) : false);
      setError(null);
      if (area.current) area.current.style.height = '';
    }, [open, preset]);

    const choose = (k) => {
      if (k === type) return;
      buzz();
      setType(k);
      setUrgent(URGENT_BY_DEFAULT.has(k));
    };

    const send = async () => {
      if (!type || sending.current) return;
      const mine = visit.current;
      sending.current = true;
      setError(null);
      try {
        // The store files the task, lets the dispatcher pick someone and says who is coming (notice or banner).
        await A.report({ type, description: text.trim() || B.kindMeta(type).label, urgent });
        buzz(20);
        if (visit.current === mine && B.getState().sheet?.name === 'report') onClose?.();
      } catch (e) {
        if (visit.current === mine) {
          buzz([30, 60, 30]);
          setError('Raportul nu a plecat. Încearcă din nou.');
        }
      } finally {
        sending.current = false;
      }
    };

    const place = placeOf(me);
    const footer = html`<div class=${B.cx('sh-report-foot', edges.more && 'more')}>
      <${Button} title="Trimite raportul" icon="send" disabled=${!type} onClick=${send} />
    </div>`;

    return html`<${Sheet} open=${open} onClose=${onClose} title="Raportează" tall footer=${footer}>
      <div class=${B.cx('sh-report', edges.top && 'scrolled')} ref=${setRoot}>
        <div class="sh-topfade" aria-hidden="true"></div>
        <h3 id="shr-q" class="t-title3 sh-q">Ce s-a întâmplat?</h3>
        <p id="shr-q-sub" class="t-callout c-2 sh-q-sub">Devine sarcină pentru cel mai apropiat coleg.</p>
        <${KindGrid} value=${type} onChange=${choose} />

        <label class="sh-sec" for="shr-desc">Detalii<span class="sh-opt">opțional</span></label>
        <textarea ref=${area} id="shr-desc" class="field sh-desc" rows="2" maxlength=${MAX} value=${text}
          placeholder=${(type && PLACEHOLDER[type]) || 'Descrie pe scurt ce vezi'}
          onInput=${(e) => { setText(e.currentTarget.value.slice(0, MAX)); fit(); }}></textarea>
        ${text.length >= MAX - 60 ? html`<div class="sh-count tnum" aria-live="polite">${text.length}/${MAX}</div>` : null}

        <${List} class="sh-list">
          <div class=${B.cx('row static sh-urgent', urgent && 'on')} onClick=${(e) => { if (!e.target.closest('.sw')) setUrgent((v) => !v); }}>
            <span class=${B.cx('row-ic', urgent ? 'k-crit' : 'neutral')}><${Icon} name="bolt" size=${20} /></span>
            <span class="grow">
              <span class="row-t sh-block">Urgent</span>
              <span class="row-s sh-block">Coordonatorii primesc alertă imediat</span>
            </span>
            <${Switch} checked=${urgent} onChange=${setUrgent} label="Urgent" kind="crit" />
          </div>
          <${Row} static icon="pin" neutral title=${place ? `Locația ta · ${place}` : 'Locația ta'} sub=${place ? 'Se trimite automat' : 'Fără GPS acum. Scrie în detalii unde ești.'} chevron=${false} />
        </${List}>

        ${error ? html`<${Notice} kind="crit" icon="alert" text=${error} style="margin-top:12px" />` : null}
      </div>
    </${Sheet}>`;
  };
})();

// The web shell: side menu, the page area, dialogs, the new-task banner and the demo menu.
// On a narrow window it hands over to the phone layout (B.MobileApp), so one link works on any screen.
(function () {
  const B = window.B;
  const html = B.html;
  const { render } = window.preact;
  const { useState, useEffect, useRef } = window.preactHooks;
  const { Icon, Avatar, Button } = B;
  const A = B.actions;
  const W = B.Web;

  // Until a page registers itself, the phone screen is shown in a centred column.
  const fallbacks = {};
  const Fallback = (key) => (fallbacks[key] ??= () => html`<div class="web-fallback"><${W.Pane}><${B.Screens[key]} /></${W.Pane}></div>`);

  // ------------------------------------------------------------------ demo menu (scenarios for the presentation)
  function DemoMenu({ rail }) {
    const [open, setOpen] = useState(false);
    const box = useRef(null);
    useEffect(() => {
      if (!open) return undefined;
      const out = (e) => { if (!box.current?.contains(e.target)) setOpen(false); };
      const key = (e) => { if (e.key === 'Escape') { setOpen(false); box.current?.querySelector('button')?.focus(); } };
      document.addEventListener('pointerdown', out);
      document.addEventListener('keydown', key);
      return () => { document.removeEventListener('pointerdown', out); document.removeEventListener('keydown', key); };
    }, [open]);
    const groups = [...new Set(B.SCENARIOS.map((x) => x.group))];
    return html`<div class="web-demo" ref=${box}>
      <button type="button" class=${B.cx('web-nav-item', open && 'open')} aria-haspopup="true" aria-expanded=${String(open)} aria-label=${rail ? 'Scenarii demo' : undefined} title=${rail ? 'Scenarii demo' : undefined} onClick=${() => setOpen((v) => !v)}>
        <${Icon} name="bolt" size=${22} stroke=${1.8} />
        ${rail ? null : html`<span class="grow">Scenarii demo</span><${Icon} name="right" size=${16} stroke=${2} class="chev" />`}
      </button>
      ${open ? html`<div class="web-pop" role="menu" aria-label="Scenarii demo">
        ${groups.map((g) => html`<div key=${g} class="web-pop-group">
          <div class="web-pop-title">${g}</div>
          ${B.SCENARIOS.filter((x) => x.group === g).map((x) => html`<button key=${x.id} type="button" role="menuitem" class="web-pop-item" onClick=${() => { setOpen(false); x.run(); }}>
            <span class=${`web-pop-dot k-${x.kind}`}></span>
            <span class="grow"><span class="web-pop-t">${x.title}</span><span class="web-pop-s">${x.sub}</span></span>
          </button>`)}
        </div>`)}
        <p class="web-pop-note">Date simulate. Nicio acțiune nu pleacă spre un server real.</p>
      </div>` : null}
    </div>`;
  }

  // ------------------------------------------------------------------ side menu
  function Sidebar({ rail }) {
    const s = B.useStore((x) => ({ tab: x.tab, tasks: B.sel.myTasks(x).length, unread: B.sel.unread(x), me: B.sel.me(x) }));
    const badges = { task: s.tab === 'task' ? 0 : s.tasks, chat: s.unread };
    const me = s.me;
    const st = me?.on_shift === false ? 'offline' : me?.status ?? 'offline';
    const role = me ? (B.ROLE_WORD?.[me.department] ?? B.deptMeta(me.department).name) : '';
    return html`<aside class=${B.cx('web-side', rail && 'rail')} aria-label="Meniu">
      <div class="web-brand">
        <span class="web-mark" aria-hidden="true"><${Icon} name="task" size=${20} stroke=${2.1} /></span>
        ${rail ? null : html`<span class="grow"><span class="web-brand-t">Beacon</span><span class="web-brand-s">NIBIRU 2026 · staff</span></span>`}
      </div>
      <nav class="web-nav" aria-label="Secțiuni">
        ${B.TABS.map((t) => html`<button key=${t.key} type="button" class="web-nav-item" aria-current=${t.key === s.tab ? 'page' : undefined} aria-label=${rail ? t.label : undefined} title=${rail ? t.label : undefined} onClick=${() => A.setTab(t.key)}>
          <${Icon} name=${t.icon} size=${22} stroke=${t.key === s.tab ? 2 : 1.8} />
          ${rail ? null : html`<span class="grow">${t.label}</span>`}
          ${badges[t.key] ? html`<span class="badge" aria-label=${t.key === 'chat' ? `${badges[t.key]} necitite` : `${badges[t.key]} sarcini`}>${badges[t.key] > 99 ? '99+' : badges[t.key]}</span>` : null}
        </button>`)}
      </nav>
      <div class="web-side-cta">
        ${rail
          ? html`<button type="button" class="web-nav-item" aria-label="Raportează un incident" title="Raportează un incident" onClick=${() => A.openSheet('report')}><${Icon} name="megaphone" size=${22} stroke=${1.8} /></button>`
          : html`<${Button} title="Raportează" icon="megaphone" variant="secondary" size="sm" style="width:100%;height:44px" onClick=${() => A.openSheet('report')} />`}
      </div>
      <div class="web-side-foot">
        <${DemoMenu} rail=${rail} />
        <button type="button" class="web-me" aria-label=${me ? `Profil: ${me.name}, ${B.STATUS[st]?.label}` : 'Profil'} title=${rail ? 'Profil' : undefined} onClick=${() => A.openSheet('profile')}>
          <${Avatar} name=${me?.name ?? '?'} dept=${me?.department} size=${40} status=${st} ring />
          ${rail ? null : html`<span class="grow"><span class="web-me-t ellipsis">${me?.name ?? 'Alege un cont'}</span><span class="web-me-s ellipsis">${[role, me?.zone_name].filter(Boolean).join(' · ')}</span></span>`}
        </button>
      </div>
    </aside>`;
  }

  // "Raport trimis…" and the like: one line at the bottom of the page, wherever I am.
  function Snack() {
    const n = B.useStore((x) => x.notice);
    if (!n) return null;
    return html`<div class=${`web-snack k-${n.kind ?? 'neutral'}`} role="status" aria-live="polite" key=${n.id}>
      <span class="web-snack-ic"><${Icon} name=${n.icon ?? 'info'} size=${18} stroke=${2.2} /></span>
      <span>${n.text}</span>
    </div>`;
  }

  // ------------------------------------------------------------------ the web app
  function WebApp() {
    const { w } = W.useViewport();
    const tab = B.useStore((x) => x.tab);
    const scheme = B.useScheme();
    const [visited, setVisited] = useState(() => new Set([tab]));
    if (!visited.has(tab)) setVisited(new Set(visited).add(tab));

    useEffect(() => {
      const t = B.TABS.find((x) => x.key === tab);
      if (t && location.hash !== `#${t.hash}`) try { history.replaceState(null, '', `#${t.hash}`); } catch (e) { /* sandboxed */ }
    }, [tab]);
    useEffect(() => { document.querySelector('meta[name=theme-color]')?.setAttribute('content', scheme === 'dark' ? '#0A0B0F' : '#F3F3F5'); }, [scheme]);

    // A narrow window gets the phone layout.
    if (w < W.MIN_WIDTH) return html`<div class="stage bare"><${B.MobileApp} framed=${false} /></div>`;

    const rail = w < W.RAIL_WIDTH;
    return html`<div class=${`app web theme-${scheme}`} data-tab=${tab}>
      <${Sidebar} rail=${rail} />
      <main class="web-main">
        ${B.TABS.map((t) => {
          if (!visited.has(t.key)) return null;
          const Page = W.Pages[t.key] ?? Fallback(t.key);
          return html`<section key=${t.key} class=${`web-page web-page-${t.key}`} hidden=${t.key !== tab} aria-hidden=${t.key !== tab ? 'true' : undefined} aria-label=${t.label}><${Page} active=${t.key === tab} /></section>`;
        })}
        <${Snack} />
      </main>
      <${B.SheetHost} />
      <${B.Toast} />
    </div>`;
  }

  render(html`<${WebApp} />`, document.getElementById('root'));
})();

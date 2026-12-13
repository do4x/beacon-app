// Web layout kit: the page scaffold every web page uses, and a pane that hosts a phone screen unchanged.
// Pages register themselves as B.Web.Pages.<tab> (task, map, chat, assistant); js/web/shell.js renders them.
(function () {
  const B = window.B;
  const html = B.html;
  const { useState, useEffect } = window.preactHooks;

  const W = (B.Web = B.Web || {});
  W.Pages = W.Pages || {};

  // Width the web layout needs; below it web.html shows the phone layout (B.MobileApp).
  W.MIN_WIDTH = 900;
  // Below this the side menu is an icon rail.
  W.RAIL_WIDTH = 1180;

  W.useViewport = () => {
    const read = () => ({ w: window.innerWidth, h: window.innerHeight });
    const [v, setV] = useState(read);
    useEffect(() => {
      const on = () => setV(read());
      window.addEventListener('resize', on);
      return () => window.removeEventListener('resize', on);
    }, []);
    return v;
  };

  // A scrolling page: ambient glow, a header (date line, large title, actions on the right), then the content in a
  // centred column. `glow` is a kind name (medical, ok, neutral…), as on the phone.
  //   <${W.Page} title="Sarcină" glow="medical" actions=${…}>…</${W.Page}>
  W.Page = function Page({ title, kicker, actions, glow, children, narrow, class: cls, scrollRef, onScroll }) {
    return html`<div class=${B.cx('web-scroll', cls)} ref=${scrollRef} onScroll=${onScroll}>
      ${glow ? html`<div class=${B.cx('glow web-glow', `k-${glow}`)} aria-hidden="true"></div>` : null}
      <div class=${B.cx('web-wrap', narrow && 'narrow')}>
        <header class="web-head">
          <div class="grow">
            <div class="head-kicker">${kicker ?? html`<${B.Kicker} />`}</div>
            <h1 class="t-large">${title}</h1>
          </div>
          ${actions ? html`<div class="head-actions">${actions}</div>` : null}
        </header>
        ${children}
      </div>
    </div>`;
  };

  // A positioned box that hosts a phone screen component (B.Screens.*) or any full-height phone-style view:
  // inside it `.screen`, `.scroll`, `.bar` and the safe areas behave as on the phone.
  //   <${W.Pane} class="wc-thread"><${Thread} … /></${W.Pane}>
  W.Pane = function Pane({ children, class: cls, style, label }) {
    return html`<div class=${B.cx('web-pane', cls)} style=${style} aria-label=${label}><section class="screen">${children}</section></div>`;
  };
})();

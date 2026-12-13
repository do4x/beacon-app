"use client";
// Web layout kit (design/beacon-redesign/js/web/kit.js): the page scaffold every web page uses, and a pane that hosts
// a phone-style view unchanged. The pages live next to this file; WebShell.tsx shows them.
import { createContext, useContext, useEffect, useState, type CSSProperties, type ReactNode, type RefObject, type UIEvent } from "react";
import { Kicker, cx } from "../ui.tsx";

/** True inside the web layout: shared parts (sheets, cards) word things for a computer, not a phone. */
export const WebMode = createContext(false);
export const useWeb = () => useContext(WebMode);

/** Window width the web layout needs; below it `/` shows the phone. */
export const MIN_WIDTH = 900;
/** Below this the side menu is an icon rail. */
export const RAIL_WIDTH = 1180;

export function useViewport() {
  const read = () => ({ w: window.innerWidth, h: window.innerHeight });
  const [v, setV] = useState(read);
  useEffect(() => {
    const on = () => setV(read());
    window.addEventListener("resize", on);
    return () => window.removeEventListener("resize", on);
  }, []);
  return v;
}

/** A scrolling page: ambient glow, a header (date line, large title, actions on the right), then the content in a
 *  centred column. `glow` is a kind name (medical, ok, neutral…), as on the phone. */
export function Page({ title, kicker, actions, glow, children, narrow, className, scrollRef, onScroll }: {
  title: string; kicker?: ReactNode; actions?: ReactNode; glow?: string; children?: ReactNode; narrow?: boolean; className?: string;
  scrollRef?: RefObject<HTMLDivElement | null>; onScroll?: (e: UIEvent<HTMLDivElement>) => void;
}) {
  return (
    <div className={cx("web-scroll", className)} ref={scrollRef} onScroll={onScroll}>
      {glow ? <div className={cx("glow web-glow", `k-${glow}`)} aria-hidden="true" /> : null}
      <div className={cx("web-wrap", narrow && "narrow")}>
        <header className="web-head">
          <div className="grow">
            <div className="head-kicker">{kicker ?? <Kicker />}</div>
            <h1 className="t-large">{title}</h1>
          </div>
          {actions ? <div className="head-actions">{actions}</div> : null}
        </header>
        {children}
      </div>
    </div>
  );
}

/** A positioned box that hosts a phone screen or any full-height phone-style view: inside it `.screen`, `.scroll`,
 *  `.bar` and the safe areas behave as on the phone. */
export function Pane({ children, className, style, label }: { children?: ReactNode; className?: string; style?: CSSProperties; label?: string }) {
  return <div className={cx("web-pane", className)} style={style} aria-label={label}><section className="screen">{children}</section></div>;
}

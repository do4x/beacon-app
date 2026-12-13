"use client";
// Dialog behaviour the web layout adds (design/beacon-redesign/js/web/assistant.js), rendered once by WebShell:
//  - Raportează: Cmd/Ctrl+Enter sends when the form is valid (a kind is chosen and nothing is on its way). Enter alone
//    never does: in the details box it starts a new line. `is-mac` on <html> words the hint (css/web-dialogs.css).
//  - Scrollbars take room in some browsers and none in others. The dialogs and the Asistent page keep their insets
//    equal on both sides, so the CSS gets the real widths: --wd-bar for a dialog's body (.wd-probe,
//    css/web-dialogs.css), --wa-bar for the Asistent page's thin scrollbar (.wa-probe, css/web-assistant.css).
import { useEffect } from "react";
import { getState } from "../store.ts";

const barWidth = (cls: string) => {
  const el = document.createElement("div");
  el.className = cls;
  document.body.appendChild(el);
  const w = el.offsetWidth - el.clientWidth;
  el.remove();
  return `${Math.max(0, w)}px`;
};

export function DialogExtras() {
  useEffect(() => {
    const root = document.documentElement;
    const isMac = /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent || "");
    root.classList.toggle("is-mac", isMac);
    root.style.setProperty("--wd-bar", barWidth("wd-probe"));
    root.style.setProperty("--wa-bar", barWidth("wa-probe"));

    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Enter" || !(e.metaKey || e.ctrlKey) || e.isComposing || e.repeat) return;
      if (getState().sheet?.name !== "report") return;
      const send = document.querySelector<HTMLButtonElement>(".app.web > .sheet .sh-report-foot .btn");
      if (!send) return;
      e.preventDefault();
      if (!send.disabled) send.click();
    };
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("keydown", onKey);
      root.classList.remove("is-mac");
      root.style.removeProperty("--wd-bar");
      root.style.removeProperty("--wa-bar");
    };
  }, []);
  return null;
}

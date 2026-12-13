"use client";
// Web page: Asistent (design/beacon-redesign/js/web/assistant.js). The phone's conversation (screens/AssistantScreen:
// greeting and suggestions, turns, receipts, the working line, the composer) in a centred column, the composer docked
// at the bottom of that column, and from 1280px up a quiet "Context" rail (assistant/context.tsx). Styles:
// css/web-assistant.css, everything under .wa (the root also carries .scr-assistant for the phone parts' look).
import { useEffect, useRef, useState } from "react";
import { getState } from "../store.ts";
import { Button, Kicker } from "../ui.tsx";
import { COPY, Composer, Intro, TurnView, Typing, useConversation } from "../screens/AssistantScreen.tsx";
import { Context } from "./assistant/context.tsx";

export function AssistantPage({ active }: { active: boolean }) {
  const sc = useRef<HTMLDivElement | null>(null);
  const dock = useRef<HTMLDivElement | null>(null);
  const input = useRef<HTMLTextAreaElement | null>(null);
  const [dockH, setDockH] = useState(0);
  const { s, turns, lastUser, has, ask, reset, onScroll } = useConversation({ sc, input, dep: dockH, focusOnAsk: true });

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
    if (!active || getState().sheet) return undefined;
    const id = requestAnimationFrame(() => input.current?.focus({ preventScroll: true }));
    return () => cancelAnimationFrame(id);
  }, [active]);

  const newChat = () => { reset(); input.current?.focus({ preventScroll: true }); };

  return <div className="scr-assistant wa">
    <div className={`glow web-glow k-${s.glow}`} aria-hidden="true" />
    <div className="wa-head">
      <div className="web-wrap">
        <header className="web-head">
          <div className="grow">
            <div className="head-kicker"><Kicker /></div>
            <h1 className="t-large">Asistent</h1>
          </div>
          {has ? <div className="head-actions">
            <Button title={COPY.newConversation} icon="compose" variant="secondary" size="sm" className="wa-new" disabled={s.busy} onClick={newChat} />
          </div> : null}
        </header>
      </div>
    </div>
    <div className="wa-scroll" ref={sc} onScroll={onScroll}>
      <div className="web-wrap wa-wrap">
        <div className="wa-conv">
          <div className="wa-col wa-stage">
            {has
              ? <div className="as-log" role="log" aria-live="polite" aria-label="Conversația cu asistentul">
                {turns.map((t) => <TurnView key={t.id} t={t} />)}
                {s.busy ? <Typing q={lastUser?.text ?? ''} /> : null}
              </div>
              : <Intro onPick={ask} off={s.off} />}
          </div>
          <div className="wa-dock" ref={dock}>
            <div className="wa-col">
              <Composer busy={s.busy} onSend={ask} inputRef={input} maxHeight={200} />
              <p className="wa-keys" aria-hidden="true">Enter trimite · Shift + Enter trece pe rând nou</p>
            </div>
          </div>
        </div>
        <Context busy={s.busy} onAsk={ask} />
      </div>
    </div>
  </div>;
}

"use client";
// "Scenarii demo" at the bottom of the side menu, only with ?scenarii=1 (/?demo=1 already redirects to the simulator
// on /operatiuni, next.config.ts). The prototype's
// scenarios (design/beacon-redesign/js/app.js) start from a local reset; here they act on the live demo server, so
// there is no reset (it would wipe the shared state for everyone connected) and a scenario that needs a task says so.
import { useEffect, useRef, useState } from "react";
import { BROADCAST_ID } from "../labels.ts";
import { actions, getState, notify, sel, setState } from "../store.ts";
import type { State } from "../types.ts";
import { Icon, cx } from "../ui.tsx";

export const demoOn = () => new URLSearchParams(window.location.search).has("scenarii");

const needTask = () => notify({ kind: "neutral", icon: "info", text: "Nu ai o sarcină acum. Alege întâi „Sarcină nouă”." });
const myTask = () => sel.task(getState());

/** Someone on shift, free, without a task; preferably one with an unread announcement. */
function freePerson(s: State) {
  const free = s.ops.people.filter((p) => p.role !== "coordinator" && p.on_shift && p.status === "liber" && !sel.myTasks({ ...s, meId: p.id }).length);
  return free.find((p) => p.id === s.meId) ?? free[0] ?? null;
}
function beIdle() {
  const p = freePerson(getState());
  if (!p) { notify({ kind: "neutral", icon: "info", text: "Nu e niciun coleg liber acum." }); return false; }
  if (p.id !== getState().meId) actions.switchMe(p.id);
  actions.setTab("task");
  return true;
}

interface Scenario { id: string; group: string; title: string; sub: string; kind: string; run: () => void }
const SCENARIOS: Scenario[] = [
  { id: "nou", group: "Sarcină", title: "Sarcină nouă", sub: "Creată pe server, pentru tine", kind: "medical", run: () => { actions.setTab("task"); void actions.simulateTask(); } },
  { id: "drum", group: "Sarcină", title: "Pe drum", sub: "Glisează pentru a închide", kind: "medical", run: () => { const t = myTask(); if (!t) return needTask(); setState((s) => ({ steps: { ...s.steps, [t.id]: 2 } })); actions.setTab("task"); } },
  { id: "coord", group: "Sarcină", title: "Coordonator", sub: "Supervizează incidentul", kind: "coordonare", run: () => { const t = myTask(); const c = t?.assignees.find((a) => a.role === "coordinator"); if (!t || !c) return needTask(); actions.switchMe(c.staff_id); setState({ focusId: t.id }); actions.setTab("task"); } },
  { id: "liber", group: "Sarcină", title: "Liber, fără sarcină", sub: "Tura, starea, anunțurile", kind: "ok", run: () => { beIdle(); } },
  { id: "pauza", group: "Sarcină", title: "În pauză", sub: "Starea se schimbă pe server", kind: "neutral", run: () => { if (beIdle()) void actions.setStatus("pauza").catch(() => {}); } },
  { id: "harta", group: "Ecrane", title: "Hartă și aglomerație", sub: "Traseu, echipă, densitate", kind: "me", run: () => actions.setTab("map") },
  { id: "chat", group: "Ecrane", title: "Chat", sub: "Canale după tip", kind: "securitate", run: () => actions.setTab("chat") },
  { id: "incident", group: "Ecrane", title: "Conversația incidentului", sub: "Echipa și coordonatorul", kind: "medical", run: () => { const t = myTask(); if (!t?.channel_id) return needTask(); actions.goToChannel(t.channel_id); } },
  { id: "dm", group: "Ecrane", title: "Mesaj direct", sub: "Cu coordonatorul sarcinii", kind: "me", run: () => { const c = myTask()?.assignees.find((a) => a.role === "coordinator"); if (!c) return needTask(); void actions.dm(c.staff_id); } },
  { id: "anunt", group: "Ecrane", title: "Anunțuri", sub: "„Am citit” și confirmări", kind: "brand", run: () => actions.goToChannel(BROADCAST_ID) },
  { id: "asistent", group: "Ecrane", title: "Asistent", sub: "Răspunsuri și acțiuni", kind: "brand", run: () => actions.setTab("assistant") },
  { id: "profil", group: "Dialoguri", title: "Profil", sub: "Stare, aspect, cont de test", kind: "neutral", run: () => actions.openSheet("profile") },
  { id: "raport", group: "Dialoguri", title: "Raportează un incident", sub: "Tip, detalii, urgent", kind: "crit", run: () => actions.openSheet("report") },
];

export function DemoMenu({ rail }: { rail: boolean }) {
  const [open, setOpen] = useState(false);
  const box = useRef<HTMLDivElement | null>(null);
  useEffect(() => {
    if (!open) return undefined;
    const out = (e: PointerEvent) => { if (!box.current?.contains(e.target as Node)) setOpen(false); };
    const key = (e: KeyboardEvent) => { if (e.key === "Escape") { setOpen(false); box.current?.querySelector("button")?.focus(); } };
    document.addEventListener("pointerdown", out);
    document.addEventListener("keydown", key);
    return () => { document.removeEventListener("pointerdown", out); document.removeEventListener("keydown", key); };
  }, [open]);
  const groups = [...new Set(SCENARIOS.map((x) => x.group))];
  return (
    <div className="web-demo" ref={box}>
      <button type="button" className={cx("web-nav-item", open && "open")} aria-haspopup="true" aria-expanded={open} aria-label={rail ? "Scenarii demo" : undefined} title={rail ? "Scenarii demo" : undefined} onClick={() => setOpen((v) => !v)}>
        <Icon name="bolt" size={22} stroke={1.8} />
        {rail ? null : <><span className="grow">Scenarii demo</span><Icon name="right" size={16} stroke={2} className="chev" /></>}
      </button>
      {open ? (
        <div className="web-pop" role="menu" aria-label="Scenarii demo">
          {groups.map((g) => (
            <div key={g} className="web-pop-group">
              <div className="web-pop-title">{g}</div>
              {SCENARIOS.filter((x) => x.group === g).map((x) => (
                <button key={x.id} type="button" role="menuitem" className="web-pop-item" onClick={() => { setOpen(false); x.run(); }}>
                  <span className={`web-pop-dot k-${x.kind}`} />
                  <span className="grow"><span className="web-pop-t">{x.title}</span><span className="web-pop-s">{x.sub}</span></span>
                </button>
              ))}
            </div>
          ))}
          <p className="web-pop-note">Date simulate. Scenariile rulează pe serverul demo, deci le văd toți cei conectați.</p>
        </div>
      ) : null}
    </div>
  );
}

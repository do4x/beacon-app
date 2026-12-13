// What lies on the map and which moment the crowd heatmap shows: now, in 10 / 20 / 30 minutes, or any hour of a festival
// night. One low panel over the map, the same on / and /operatiuni.
import { useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { useHeatMotion, type HeatMotion } from "../lib/heatMotion.ts";
import { hourSteps, snapSource, timeControl, useForecast, type ForecastCtl, type ForecastFile, type When } from "../lib/useForecast.ts";
import { emptyHeat, heatStats, loadCrowd, type Crowd } from "./heat.ts";
import type { Heat } from "./types.ts";
import { Icon, IconButton, cx } from "./ui.tsx";

const HOURS = [0, 10, 20, 30];
const ENDS = ["pointerup", "pointercancel", "blur"];
const day = (t: string) => `${t.slice(8, 10)}.${t.slice(5, 7)}`;

/** The crowd at the chosen moment, for a map that has no camera plan of its own; `live` is what it shows for "now". */
export function useHeatAt(live: Heat, on: boolean) {
  const [crowd, setCrowd] = useState<Crowd | null>(null);
  useEffect(() => { let alive = true; loadCrowd().then((c) => { if (alive) setCrowd(c); }, () => {}); return () => { alive = false; }; }, []);
  const forecast = useForecast(on, crowd?.base ?? null);
  const motion = useHeatMotion(true, crowd?.plan ?? null, crowd?.base ?? null, forecast);
  const { moved, missing, snap } = forecast;
  const drawn = useMemo(() => (moved && crowd && snap ? heatStats(crowd.plan, snap) : null), [moved, crowd, snap]);
  return { forecast, motion, heat: !moved ? live : missing ? emptyHeat(live) : drawn ?? live };
}

/** What the map shows, in words: measured or predicted, from what, or why there is nothing. */
function say(f: ForecastCtl, recorded: string | null): { text: string; bad?: boolean } {
  const closed = f.err?.startsWith("Festivalul e inchis");
  if (f.missing) return { text: closed ? "Festivalul e închis la ora asta: nu există predicție." : "Serverul de predicții nu răspunde: nu există predicție pentru ora asta.", bad: true };
  if (f.err) return { text: `${closed ? "Festivalul e închis acum" : "Serverul de predicții nu răspunde"}. Harta arată ultimele date înregistrate${recorded ? `, ora ${recorded.slice(11, 16)}` : ""} (simulate).`, bad: !closed };
  if (f.busy || !f.snap) return { text: f.moved ? "Se calculează predicția…" : "Se încarcă…" };
  return { text: `${f.snap.ts.slice(11, 16)} · ${snapSource(f.snap)} (simulat)` };
}

function HeatControls({ f, motion, line, onDrag }: { line: ReactNode; f: ForecastCtl; motion: HeatMotion | null; onDrag: (on: boolean) => void }) {
  const { plus, ts, night, tonight, pick } = timeControl(f);
  const steps = useMemo(() => (night ? hourSteps(night, night === tonight ? f.now : null) : []), [night, tonight, f.now]);
  const at = ts ? Math.max(0, steps.findLastIndex((t) => t <= ts)) : 0;
  const whenAt = (i: number): When => (night === tonight && i === 0 ? { plus: 0 } : { ts: steps[i] });
  const go = (i: number) => { if (i !== at) f.setWhen(whenAt(i)); };
  const said = say(f, f.recorded);
  const dragging = useRef(false);
  const [held, setHeld] = useState<number | null>(null); // the thumb, between two steps

  // The whole night is loaded while the panel is open, the hours around the chosen one first; so are the quick times.
  const list = useMemo(() => [...HOURS.map((plus) => ({ plus })), ...steps.map((_, i) => i).sort((a, b) => Math.abs(a - at) - Math.abs(b - at)).map(whenAt)], [steps]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => (motion ? f.warm(list, (m) => { motion.prepare(m); }) : undefined), [list, motion, f.warm]);

  /** The heat between the two steps around the finger; an hour still on its way is replaced by the nearest one loaded. */
  const slide = (p: number) => {
    const near = (i: number, dir: number): ForecastFile | null => {
      for (let k = 0; k < steps.length; k++) for (const j of [i + k * dir, i - k * dir]) { const m = j >= 0 && j < steps.length ? f.peek(whenAt(j)) : null; if (m) return m; }
      return null;
    };
    const i = Math.floor(p), a = near(i, -1), b = near(Math.min(steps.length - 1, i + 1), 1);
    if (motion && a && b) motion.scrub(a, b, p - i);
  };
  // The finger can be lifted anywhere on the screen.
  const grab = () => {
    onDrag(true);
    dragging.current = true;
    const drop = () => { dragging.current = false; onDrag(false); setHeld(null); requestAnimationFrame(() => motion?.release()); ENDS.forEach((e) => window.removeEventListener(e, drop)); };
    ENDS.forEach((e) => window.addEventListener(e, drop));
  };
  return (
    <div className="ht" role="group" aria-label="Ora aglomerației">
      <div className="ht-when">
        <div className="ht-seg">{HOURS.map((n) => <button key={n} type="button" aria-pressed={plus === n} aria-label={n ? `Peste ${n} minute` : "Acum"} onClick={() => f.setWhen({ plus: n })}>{n ? `+${n}` : "Acum"}</button>)}</div>
        {f.nights.length ? <label className="ht-night"><span aria-hidden="true">{night ? day(night.data) : "Seara"}</span><Icon name="down" size={14} stroke={2.2} />
          <select aria-label="Seara" value={night?.noapte_id ?? ""} onChange={(e) => { const n = f.nights.find((x) => x.noapte_id === e.target.value); if (n) pick(n); else f.setWhen({ plus: 0 }); }}>
            {night ? null : <option value="">Altă seară…</option>}
            {f.nights.map((n) => <option key={n.noapte_id} value={n.noapte_id}>{day(n.data)} · {n.nume.replace(/^Nibiru Nights · /, "")}</option>)}
          </select>
        </label> : null}
      </div>
      <div className="ht-live">
      {steps.length > 1 && ts ? <label className="ht-hour">
        <input type="range" aria-label="Ora" aria-valuetext={ts.slice(11)} min={0} max={steps.length - 1} step={0.02} value={held ?? at} onPointerDown={grab}
          onChange={(e) => { const p = Number(e.currentTarget.value); if (dragging.current) { setHeld(p); slide(p); } go(Math.round(p)); }}
          onKeyDown={(e) => { const to = { ArrowLeft: at - 1, ArrowDown: at - 1, ArrowRight: at + 1, ArrowUp: at + 1, PageDown: at - 6, PageUp: at + 6, Home: 0, End: steps.length - 1 }[e.key]; if (to !== undefined) { e.preventDefault(); go(Math.min(steps.length - 1, Math.max(0, to))); } }} /><b className="tnum">{ts.slice(11)}</b>
      </label> : null}
      {line}
      </div>
      <p className={cx("ht-said", said.bad && "bad")} role="status">{said.text}</p>
    </div>
  );
}

/** Under the legend: the moment on the map. A tap opens the controls; away from now, a second button leads back. */
export function HeatPill({ f, open, onOpen }: { f: ForecastCtl; open: boolean; onOpen: () => void }) {
  const { ts, night, tonight } = timeControl(f);
  if (!ts && !f.err) return null;
  const what = !f.moved ? "Acum" : f.missing ? "Fără predicție" : "Predicție";
  const when = ts ? `${f.moved && night !== tonight ? `${day(ts)}, ` : ""}${ts.slice(11)}` : "date înregistrate";
  return (
    <div className="ht-pills">
      <button type="button" className={cx("ht-pill glass", f.moved && "moved")} aria-expanded={open} aria-label={`${what}, ${when}. Alege ora aglomerației.`} onClick={onOpen}>
        <Icon name="clock" size={16} stroke={2} /><span>{what}</span><b className="tnum">{when}</b><Icon name={open ? "down" : "right"} size={14} stroke={2.2} />
      </button>
      {f.moved ? <button type="button" className="ht-pill glass" onClick={() => f.setWhen({ plus: 0 })}><b>Înapoi la acum</b></button> : null}
    </div>
  );
}

export interface LayerChip { key: string; icon: string; kind: string; label: string; on: boolean; set: (on: boolean) => void }

/** The layers button's panel, in the map's bottom card slot: what the map shows, and the heatmap's hour. Low and without a
    scrim, and while the hour is dragged it clears the rest of the screen (`onDrag`), so the heat is seen changing. */
export function LayersPanel({ chips, f, motion, heat, line, more, onDrag, onClose }: { /** Who plays then. */ line: ReactNode; chips: LayerChip[]; f: ForecastCtl; motion: HeatMotion | null; heat: boolean; more?: { label: string; open: () => void }; onDrag: (on: boolean) => void; onClose: () => void }) {
  const close = useRef(onClose);
  close.current = onClose;
  const drag = useRef(onDrag);
  drag.current = onDrag;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector(".sheet")) close.current(); };
    window.addEventListener("keydown", onKey);
    return () => { window.removeEventListener("keydown", onKey); drag.current(false); };
  }, []);
  return (
    <div className="mp-card lp" role="group" aria-label="Straturi">
      <div className="lp-top">
        <div className="lp-chips">{chips.map((c) => <button key={c.key} type="button" className={cx("lp-chip", `k-${c.kind}`)} aria-pressed={c.on} onClick={() => c.set(!c.on)}><Icon name={c.icon} size={17} stroke={2} />{c.label}</button>)}</div>
        {more ? <IconButton icon="filter" label={more.label} size={36} iconSize={18} haspopup="dialog" onClick={more.open} /> : null}
        <IconButton icon="close" label="Închide straturile" size={36} iconSize={17} onClick={onClose} />
      </div>
      {heat ? <HeatControls f={f} motion={motion} line={line} onDrag={onDrag} /> : line}
    </div>
  );
}

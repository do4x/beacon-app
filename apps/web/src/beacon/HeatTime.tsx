// Which moment the crowd heatmap shows: now, in 10 / 20 / 30 minutes, or any hour of a festival night. The same controls
// sit in the layers menu and in a card over the map, so the heat is seen changing while the hour moves.
import { useEffect, useMemo, useState } from "react";
import { hourSteps, snapSource, timeControl, useForecast, type ForecastCtl } from "../lib/useForecast.ts";
import { drawHeat, emptyHeat, loadCrowd, type Crowd } from "./heat.ts";
import type { Heat } from "./types.ts";
import { Icon, IconButton, cx } from "./ui.tsx";

const HOURS = [0, 10, 20, 30];
const day = (t: string) => `${t.slice(8, 10)}.${t.slice(5, 7)}`;

/** The crowd at the chosen moment, for a map that has no camera plan of its own; `live` is what it shows for "now". */
export function useHeatAt(live: Heat, on: boolean) {
  const [crowd, setCrowd] = useState<Crowd | null>(null);
  useEffect(() => { let alive = true; loadCrowd().then((c) => { if (alive) setCrowd(c); }, () => {}); return () => { alive = false; }; }, []);
  const forecast = useForecast(on, crowd?.base ?? null);
  const { moved, missing, snap } = forecast;
  const drawn = useMemo(() => (moved && crowd && snap ? drawHeat(crowd.plan, snap) : null), [moved, crowd, snap]);
  return { forecast, heat: !moved ? live : missing ? emptyHeat(live) : drawn ?? live };
}

/** What the map shows, in words: measured or predicted, from what, or why there is nothing. */
function say(f: ForecastCtl, recorded: string | null): { text: string; bad?: boolean } {
  const closed = f.err?.startsWith("Festivalul e inchis");
  if (f.missing) return { text: closed ? "Festivalul e închis la ora asta: nu există predicție." : "Serverul de predicții nu răspunde: nu există predicție pentru ora asta.", bad: true };
  if (f.err) return { text: `${closed ? "Festivalul e închis acum" : "Serverul de predicții nu răspunde"}. Harta arată ultimele date înregistrate${recorded ? `, ora ${recorded.slice(11, 16)}` : ""} (simulate).`, bad: !closed };
  if (f.busy || !f.snap) return { text: f.moved ? "Se calculează predicția…" : "Se încarcă…" };
  return { text: `${f.snap.ts.slice(11, 16)} · ${snapSource(f.snap)} (simulat)` };
}

export function HeatControls({ f }: { f: ForecastCtl }) {
  const { plus, ts, night, tonight, pick } = timeControl(f);
  const steps = useMemo(() => (night ? hourSteps(night, night === tonight ? f.now : null) : []), [night, tonight, f.now]);
  const at = ts ? Math.max(0, steps.findLastIndex((t) => t <= ts)) : 0;
  const go = (i: number) => f.setWhen(night === tonight && i === 0 ? { plus: 0 } : { ts: steps[i] });
  const said = say(f, f.recorded);
  return (
    <div className="ht" role="group" aria-label="Ora aglomerației">
      <div className="ht-seg">{HOURS.map((n) => <button key={n} type="button" aria-pressed={plus === n} onClick={() => f.setWhen({ plus: n })}>{n ? `+${n} min` : "Acum"}</button>)}</div>
      {f.nights.length ? <label className="ht-night"><span>Seara</span>
        <select value={night?.noapte_id ?? ""} onChange={(e) => { const n = f.nights.find((x) => x.noapte_id === e.target.value); if (n) pick(n); else f.setWhen({ plus: 0 }); }}>
          {night ? null : <option value="">Altă seară…</option>}
          {f.nights.map((n) => <option key={n.noapte_id} value={n.noapte_id}>{day(n.data)} · {n.nume.replace(/^Nibiru Nights · /, "")}</option>)}
        </select><Icon name="down" size={16} stroke={2.2} />
      </label> : null}
      {steps.length > 1 && ts ? <label className="ht-hour">
        <input type="range" aria-label="Ora" aria-valuetext={ts.slice(11)} min={0} max={steps.length - 1} value={at} onChange={(e) => go(Number(e.currentTarget.value))} /><b className="tnum">{ts.slice(11)}</b>
      </label> : null}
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

/** The controls in the map's bottom card slot: the map stays in view above them. */
export function HeatCard({ f, onClose }: { f: ForecastCtl; onClose: () => void }) {
  return (
    <div className="mp-card ht-card">
      <div className="ht-top"><h2 className="t-headline">Ora aglomerației</h2><IconButton icon="close" label="Închide" size={36} iconSize={17} onClick={onClose} /></div>
      <HeatControls f={f} />
    </div>
  );
}

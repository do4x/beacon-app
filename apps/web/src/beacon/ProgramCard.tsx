// The night's concerts over the map: who plays at the chosen moment, who follows, who has finished; when each one starts
// and ends. The same card on / and /operatiuni.
import { useEffect, useMemo, useRef, useState } from "react";
import { duration, hhmm, inTime, shortStage } from "../../../../packages/shared/lineup.ts";
import { hourSteps, timeControl, type ForecastCtl } from "../lib/useForecast.ts";
import { serverNow } from "./clock.ts";
import { momentMs, nightOf, type Concert, type Program } from "./program.ts";
import { stageVars } from "./stages.ts";
import { Icon, IconButton, cx } from "./ui.tsx";

export const stageName = (c: Concert) => (c.stage ? shortStage(c.stage.name) : c.event.venue_poi_id);
// The two big stages first, then the better known artist.
const big = (c: Concert) => (c.event.venue_poi_id === "loc-a" || c.event.venue_poi_id === "loc-b" ? 1 : 0);
const byFame = (a: Concert, b: Concert) => big(b) - big(a) || (b.info?.artist_popularitate ?? 0) - (a.info?.artist_popularitate ?? 0);

/** In the layers panel: who plays at the chosen moment. Opens the programme. */
export function ProgramLine({ program, at, onOpen }: { program: Program | null; at: number; onOpen: () => void }) {
  if (!program) return null;
  const { now, next } = nightOf(program, at), top = [...now].sort(byFame);
  const said = top.length ? { k: "Cântă", t: top.slice(0, 2).map((c) => c.event.artist).join(", "), n: top.length - 2, who: top.slice(0, 2) } : next[0] ? { k: `La ${hhmm(next[0].start)}`, t: next[0].event.artist, n: 0, who: [next[0]] } : { k: "Niciun concert", t: "", n: 0, who: [] };
  return (
    <button type="button" className="pg-line" aria-label={`Programul serii. ${said.k} ${said.t}${said.n > 0 ? ` și încă ${said.n}` : ""}`} onClick={onOpen}>
      <Icon name="music" size={17} stroke={2} />{now.length ? null : <span className="pg-line-k">{said.k}</span>}<b>{said.who.map((c) => <span key={c.event.id} className="st" style={stageVars(c.event.venue_poi_id)}><i />{c.event.artist}</span>)}</b>{said.n > 0 ? <span className="pg-line-n">+{said.n}</span> : null}<span className="pg-line-go">Program<Icon name="right" size={14} stroke={2.2} /></span>
    </button>
  );
}

export function ProgramCard({ program, at, moved, f, stage, picked, onStage, onPick, onInfo, onBack, onClose }: {
  program: Program | null; at: number; moved: boolean; f: ForecastCtl;
  /** Only this stage's concerts. */
  stage: string | null; picked: string | null;
  onStage: (id: string | null) => void; onPick: (c: Concert) => void; onInfo?: (c: Concert) => void;
  onBack: () => void; onClose: () => void;
}) {
  const night = useMemo(() => (program ? nightOf(program, at) : null), [program, at]);
  const close = useRef(onClose);
  close.current = onClose;
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape" && !document.querySelector(".sheet")) close.current(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, []);
  const stages = night ? [...new Map(night.all.map((c) => [c.event.venue_poi_id, c])).values()] : [];
  const only = stages.some((c) => c.event.venue_poi_id === stage) ? stage : null;
  const here = (list: Concert[]) => (only ? list.filter((c) => c.event.venue_poi_id === only) : list);
  const list = night && { now: here([...night.now].sort(byFame)), next: here(night.next), over: here(night.over) };

  // A concert moves the hour to its start: the nearest step that has a prediction, or "now" if it plays now.
  const choose = (c: Concert) => {
    const now = serverNow(), { tonight } = timeControl(f), n = f.nights.find((x) => x.data === night!.key);
    if (c.start <= now && now < c.end) f.setWhen({ plus: 0 });
    else if (n && c.start > now) { const ts = hourSteps(n, n === tonight ? f.now : null).find((t) => momentMs(t) >= c.start); if (ts) f.setWhen({ ts }); }
    onPick(c);
  };
  const row = (c: Concert, state: "now" | "next" | "over") => (
    <li key={c.event.id} className={cx("st pg-row", state, c.event.id === picked && "picked")} style={stageVars(c.event.venue_poi_id)}>
      <button type="button" aria-pressed={c.event.id === picked} onClick={() => choose(c)}>
        <span className="pg-t"><b>{c.event.artist}</b><span className="pg-stage">{stageName(c)}</span></span>
        <span className="pg-s tnum"><span>{hhmm(c.start)} – {hhmm(c.end)}</span><span>{state === "now" ? `mai are ${duration(c.end - at)}` : state === "next" && !moved ? `începe ${inTime(c.start, at)}` : duration(c.end - c.start)}</span></span>
      </button>
      {onInfo && state !== "over" ? <IconButton icon="info" label={`Detalii despre ${c.event.artist}`} size={36} iconSize={19} variant="plain" onClick={() => onInfo(c)} /> : null}
    </li>
  );
  return (
    <section className="mp-card pg" aria-label="Programul serii">
      <div className="pg-top">
        <IconButton icon="left" label="Înapoi la straturi și oră" size={36} iconSize={18} onClick={onBack} />
        <h2>Programul serii{night ? <span className="tnum"> · {night.key.slice(8)}.{night.key.slice(5, 7)}</span> : null}</h2>
        <IconButton icon="close" label="Închide programul" size={36} iconSize={17} onClick={onClose} />
      </div>
      {stages.length > 1 ? <div className="pg-filter" role="group" aria-label="Scena">
        <button type="button" aria-pressed={!only} onClick={() => onStage(null)}>Toate</button>
        {stages.map((c) => { const id = c.event.venue_poi_id; return <button key={id} type="button" className="st" aria-pressed={only === id} style={stageVars(id)} onClick={() => onStage(only === id ? null : id)}><i />{stageName(c)}</button>; })}
      </div> : null}
      <div className="pg-list" tabIndex={-1}>
        {!night || !list ? <p className="pg-none">Se încarcă programul…</p> : <>
          {list.now.length ? <><h3>{moved ? `Cântă la ${hhmm(at)}` : "Cântă acum"}</h3><ul>{list.now.map((c) => row(c, "now"))}</ul></> : null}
          {list.next.length ? <><h3>Urmează</h3><ul>{list.next.map((c) => row(c, "next"))}</ul></> : null}
          {list.now.length || list.next.length ? null : <p className="pg-none">{night.all.length ? "Toate concertele serii s-au terminat." : "Niciun concert în seara asta."}</p>}
          {list.over.length ? <details><summary>S-au terminat <span className="tnum">({list.over.length})</span><Icon name="down" size={14} stroke={2.2} /></summary><ul>{list.over.map((c) => row(c, "over"))}</ul></details> : null}
          <p className="pg-note">Program fictiv, pentru demo.{program!.differs.has(night.key) ? " Predicțiile pentru seara asta sunt calculate cu alți artiști." : ""}</p>
        </>}
      </div>
    </section>
  );
}

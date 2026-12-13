// What the map shows and when (layers), who plays on which stage, and the demo controls.
import { useEffect, useState } from "react";
import { ARTIST_TYPE, duration, hhmm, inTime, stageColor, type StageLineup, type StageSlot } from "../../../../../packages/shared/lineup.ts";
import { api } from "../../lib/api.ts";
import { WINDOW_MIN } from "../../lib/opsLabels.ts";
import { snapSource, STEP_MIN, addMin, firstStep, ms, timeControl } from "../../lib/useForecast.ts";
import type { GridMode, Layers } from "../../lib/useCameras.ts";
import { serverNow } from "../clock.ts";
import { deN, fmtNum } from "../labels.ts";
import type { OpsTab } from "../types.ts";
import { Button, Chip, Empty, Icon, List, Pills, Section, Segmented, Sheet, Switch, cx, useTick } from "../ui.tsx";
import { Figures } from "./cards.tsx";
import { Trouble, useAction } from "./parts.tsx";
import { useOps, type MapTab } from "./state.tsx";

// ------------------------------------------------------------------ layers
function Toggle({ icon, kind, title, sub, on, set }: { icon: string; kind: string; title: string; sub?: string; on: boolean; set: (on: boolean) => void }) {
  return (
    <div className={cx("row static", `k-${kind}`)} onClick={(e) => { if (!(e.target as Element).closest(".sw")) set(!on); }}>
      <span className="row-ic"><Icon name={icon} size={20} /></span>
      <span className="grow"><span className="row-t" style={{ display: "block" }}>{title}</span>{sub ? <span className="row-s" style={{ display: "block" }}>{sub}</span> : null}</span>
      <Switch checked={on} onChange={set} label={title} />
    </div>
  );
}

const GRID: { value: GridMode; label: string }[] = [{ value: "off", label: "Ascuns" }, { value: "rezerva", label: "Fără rezervă" }, { value: "proprietar", label: "Proprietar" }, { value: "calitate", label: "Calitate" }, { value: "redundanta", label: "Nr. camere" }];
type Single = Exclude<keyof Layers, "grid">;

export function LayersSheet({ open, onClose, tab }: { open: boolean; onClose: () => void; tab: OpsTab }) {
  return <Sheet open={open} onClose={onClose} title="Ce arată harta" tall>{tab === "signals" ? null : <LayersBody tab={tab} />}</Sheet>;
}
function LayersBody({ tab }: { tab: MapTab }) {
  const { ui, setMap, setUi, set3d, cams, staff, demo, open } = useOps();
  const m = ui.maps[tab], is3d = ui.mode3d === tab;
  const { layers, setLayers, snap, forecast } = cams;
  const { plus, ts, night, pick } = timeControl(forecast);
  const heat = tab === "cameras" ? layers.heat : m.heat;
  const plan: [Single, string, string][] = [["cams", "Toate camerele", "camera"], ["fov", "Teren acoperit", "eye"], ["blind", "Zone oarbe", "alert"],
    ...(is3d ? [["frustums", "Câmpul fiecărei camere", "signal"]] : [["suggestions", "Sugestii de camere", "plus"], ["obstacles", "Obstacole", "lock"], ["mounts", "Puncte de montare", "pin"]]) as [Single, string, string][]];
  return (
    <div className="op-sheet">
      <div className="op-two">
        <Segmented label="Tipul hărții" value={is3d ? "3d" : "2d"} onChange={(v) => set3d(v === "3d" ? tab : null)} options={[{ value: "2d", label: "2D" }, { value: "3d", label: "3D" }]} />
        {is3d ? null : <Segmented label="Fundal" value={ui.satellite ? "sat" : "map"} onChange={(v) => setUi({ satellite: v === "sat" })} options={[{ value: "map", label: "Ilustrație" }, { value: "sat", label: "Satelit" }]} />}
      </div>

      <List style={{ marginTop: 16 }}>
        <Toggle icon="flame" kind="aglomeratie" title="Aglomerație" sub="Densitatea mulțimii" on={heat} set={(on) => (tab === "cameras" ? setLayers((l) => ({ ...l, heat: on })) : setMap(tab, { heat: on }))} />
        {is3d ? null : <>
          <Toggle icon="signal" kind="warn" title="Presiune pe zone" sub={`Mesaje și incidente, ultimele ${WINDOW_MIN} minute`} on={m.zones} set={(zones) => setMap(tab, { zones })} />
          <Toggle icon="music" kind="tehnic" title="Scene" sub="Cine cântă acum" on={m.stages} set={(stages) => setMap(tab, { stages })} />
          <Toggle icon="users" kind="me" title="Echipă" sub={`${deN(staff.people.filter((p) => p.on_shift).length, "coleg", "colegi")} în tură`} on={m.team} set={(team) => setMap(tab, { team, ...(team ? {} : { mate: null }) })} />
        </>}
      </List>

      <Section title="Ora aglomerației">
        <div className="card op-pad">
          <Pills label="Ora" value={plus == null ? "" : String(plus)} onChange={(v) => forecast.setWhen({ plus: Number(v) })} options={[0, 10, 20, 30].map((n) => ({ value: String(n), label: n ? `+${n} min` : "Acum" }))} />
          {forecast.nights.length ? <label className="op-select"><span>Seara</span>
            <select value={night?.noapte_id ?? ""} onChange={(e) => { const n = forecast.nights.find((x) => x.noapte_id === e.target.value); if (n) pick(n); else forecast.setWhen({ plus: 0 }); }}>
              {night ? null : <option value="">Altă seară…</option>}
              {forecast.nights.map((n) => <option key={n.noapte_id} value={n.noapte_id}>{n.data.slice(8)}.{n.data.slice(5, 7)} · {n.nume}</option>)}
            </select><Icon name="down" size={16} stroke={2.2} />
          </label> : null}
          {night && ts ? <label className="op-range"><input type="range" aria-label="Ora" min={0} max={Math.floor((ms(night.inchidere) - ms(firstStep(night))) / 60_000 / STEP_MIN)}
            value={Math.max(0, Math.round((ms(ts) - ms(firstStep(night))) / 60_000 / STEP_MIN))} onChange={(e) => forecast.setWhen({ ts: addMin(firstStep(night), Number(e.target.value) * STEP_MIN) })} /><b className="tnum">{ts.slice(11)}</b></label> : null}
          <p className={cx("t-foot op-why", forecast.err ? "op-bad" : "c-2")}>{forecast.err ? `Predicția nu răspunde: ${forecast.err}` : snap ? `Ora ${snap.ts.slice(11, 16)}, ${snapSource(snap)} (simulat)` : "Se încarcă…"}</p>
        </div>
      </Section>

      {tab === "cameras" ? <Section title="Planul de camere">
        <List>{plan.map(([k, title, icon]) => <Toggle key={k} icon={icon} kind="neutral" title={title} on={layers[k]} set={(on) => setLayers((l) => ({ ...l, [k]: on }))} />)}</List>
        <h3 className="op-label">Grila, 5 × 5 m</h3>
        <Pills label="Grila" value={layers.grid} onChange={(grid) => setLayers((l) => ({ ...l, grid }))} options={GRID} />
        {layers.grid !== "off" && layers.grid !== "rezerva" && !is3d ? <p className="t-foot c-2 op-why">Atinge o celulă pe hartă ca să vezi camerele ei.</p> : null}
      </Section> : null}
      {demo ? <div style={{ marginTop: 20 }}><Button title="Simulator demo" icon="clock" variant="secondary" onClick={() => open("demo", tab)} /></div> : null}
    </div>
  );
}

// ------------------------------------------------------------------ stages
const restOf = (l: StageLineup) => [l.current, ...l.upcoming].filter((x): x is StageSlot => !!x);
const Bar = ({ value, color }: { value: number; color: string }) => <div className="op-bar"><i style={{ width: `${Math.max(0, Math.min(1, value)) * 100}%`, background: color }} /></div>;

/** One row per stage: who is on now and until when, who follows. */
export function LineupSheet({ open, onClose, tab }: { open: boolean; onClose: () => void; tab: OpsTab }) {
  const { lineup, lineupData, open: go } = useOps();
  const now = serverNow();
  return (
    <Sheet open={open} onClose={onClose} title="Pe scene" tall>
      <div className="op-sheet">
        <p className="t-callout c-2 op-intro">Program fictiv, pentru demo.</p>
        {!lineupData ? <p className="t-callout c-2">Se încarcă programul…</p> : lineup.length === 0 ? <Empty icon="music" title="Niciun concert în următoarele 24 de ore" /> : null}
        {lineup.map((l) => {
          const main = l.current ?? l.upcoming[0], next = (l.current ? l.upcoming : l.upcoming.slice(1)).slice(0, 2);
          if (!main) return null;
          return (
            <button key={l.stage.id} type="button" className="card op-act" style={{ "--s": stageColor(l.stage.id) }} onClick={() => go("stage", tab, l.stage.id)}>
              <span className="op-act-k"><i />{l.stage.name}{l.current ? <Chip label="Live" kind="crit" dot live /> : null}</span>
              <span className="op-act-t">{main.event.artist}</span>
              <span className="t-foot c-2 tnum">{hhmm(main.start)}–{hhmm(main.end)} · {l.current ? `mai are ${duration(main.end - now)}` : `începe ${inTime(main.start, now)}`}</span>
              {l.current ? <Bar value={l.progress} color={stageColor(l.stage.id)} /> : null}
              <span className="t-foot c-2">{next.length ? `Urmează: ${next.map((x) => `${x.event.artist} ${hhmm(x.start)}`).join(" · ")}` : "Ultimul set în seara asta"}</span>
            </button>
          );
        })}
      </div>
    </Sheet>
  );
}

export function StageSheet({ id, open, onClose, tab }: { id?: string; open: boolean; onClose: () => void; tab: OpsTab }) {
  const { lineup, look } = useOps();
  const l = lineup.find((x) => x.stage.id === id);
  const [pick, setPick] = useState<string | null>(null);
  useEffect(() => setPick(null), [id, open]);
  const all = l ? restOf(l) : [];
  const slot = all.find((x) => x.event.id === pick) ?? all[0];
  const now = serverNow();
  const body = () => {
    if (!l || !slot) return <Empty icon="music" title="Niciun concert în următoarele ore" />;
    const { event: e, info } = slot, color = stageColor(l.stage.id), live = slot.start <= now && now < slot.end;
    const facts: [string, string | null | undefined][] = [
      ["Gen", info?.gen_muzical ?? e.genre], ["Tip", info?.tip && (ARTIST_TYPE[info.tip] ?? info.tip)], ["Țara", info?.tara],
      ["Popularitate", info?.artist_popularitate == null ? null : `${info.artist_popularitate} / 100`], ["Vârsta medie a publicului", info?.varsta_medie_public == null ? null : `${info.varsta_medie_public} ani`],
    ];
    const at = l.stage;
    return (
      <div className="op-sheet" style={{ "--s": color }}>
        <div className="op-act-k"><i />{at.name}{live ? <Chip label="Live acum" kind="crit" dot live /> : <Chip label={`Începe ${inTime(slot.start, now)}`} tone="plain" icon="clock" />}</div>
        <h3 className="t-title1 op-artist">{e.artist}</h3>
        {e.title !== e.artist ? <p className="t-callout c-2">{e.title}</p> : null}
        <div className="card op-pad" style={{ marginTop: 14 }}>
          <Figures items={[{ v: hhmm(slot.start), l: "start" }, { v: hhmm(slot.end), l: "final" }, { v: String(Math.round((slot.end - slot.start) / 60_000)), u: "min", l: "durată" }]} />
          {live ? <><Bar value={(now - slot.start) / (slot.end - slot.start)} color={color} /><p className="t-foot c-2 op-why">Mai are {duration(slot.end - now)}</p></> : null}
        </div>
        <dl className="card op-dl">{facts.filter(([, v]) => v).map(([k, v]) => <div key={k}><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
        {e.description ? <p className="t-foot c-2 op-why">{e.description}{info?.fictiv ? " Artist fictiv." : info ? " Cifre estimate." : ""}</p> : null}
        {all.length > 1 ? <Section title="În seara asta"><List>{all.map((x) => (
          <button key={x.event.id} type="button" className="row" aria-pressed={x === slot} onClick={() => setPick(x.event.id)}>
            <span className="tnum t-foot c-2 op-when">{hhmm(x.start)}–{hhmm(x.end)}</span><span className="grow row-t">{x.event.artist}</span>{x === slot ? <Icon name="check" size={18} stroke={2.4} /> : null}
          </button>
        ))}</List></Section> : null}
        {at.x != null && at.y != null ? <div style={{ marginTop: 16 }}><Button title="Arată scena pe hartă" icon="pin" variant="secondary" onClick={() => { if (tab !== "signals") look(tab, { point: { x: at.x!, y: at.y! }, stages: true }); onClose(); }} /></div> : null}
      </div>
    );
  };
  return <Sheet open={open} onClose={onClose} title="Scenă" tall>{body()}</Sheet>;
}

// ------------------------------------------------------------------ demo simulator (/operatiuni?demo=1)
interface SimStatus { state: "idle" | "running" | "paused" | "done"; t: number; duration: number; speed: number; phase: string; fired: number; total_messages: number; errors: number; clock: string }
const STATE = { idle: "Oprit", running: "Rulează", paused: "Pauză", done: "Gata" };

export function DemoSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  return <Sheet open={open} onClose={onClose} title="Simulator demo" tall>{open ? <DemoBody /> : null}</Sheet>;
}
function DemoBody() {
  const { reload } = useOps();
  const [s, setS] = useState<SimStatus | null>(null);
  const [wipe, setWipe] = useState(false);
  const { busy, err, run } = useAction();
  useTick(1000);
  const tick = Math.floor(Date.now() / 1000);
  useEffect(() => {
    let alive = true;
    api<SimStatus>("/api/demo/status").then((x) => { if (alive) setS(x); }, () => {});
    return () => { alive = false; };
  }, [tick]);
  const call = (path: string, json: unknown = {}) => run(async () => { const x = await api<SimStatus>(path, { method: "POST", json }); if (x.state) setS(x); await reload(); });
  const clock = (iso: string) => call("/api/demo/clock", { iso });
  const running = s?.state === "running";
  return (
    <div className="op-sheet">
      <div className="card op-pad">
        <Figures items={[{ v: s ? STATE[s.state] : "…", l: `${s?.t ?? 0} din ${s?.duration ?? 180} s` }, { v: s ? hhmm(Date.parse(s.clock)) : "–", l: "ora festivalului" }, { v: fmtNum(s?.fired ?? 0), u: `/ ${s?.total_messages ?? 0}`, l: `mesaje${s?.errors ? `, ${s.errors} erori` : ""}`, bad: !!s?.errors }]} />
        <Bar value={s ? s.t / s.duration : 0} color="var(--ink)" />
        <p className="t-foot c-2 op-why">{s?.phase || "Pornește povestea demo: mesaje, alerte și incidente."}</p>
      </div>
      <div className="op-foot">
        <Button title={running ? "Pauză" : s?.state === "paused" ? "Continuă" : "Start"} disabled={busy} onClick={() => call(running ? "/api/demo/pause" : s?.state === "paused" ? "/api/demo/resume" : "/api/demo/start")} />
        <Button title="Reset" variant="secondary" disabled={busy} onClick={() => call("/api/demo/reset")} />
      </div>
      <Section title="Viteză"><Segmented label="Viteză" value={String(s?.speed ?? 1)} onChange={(v) => call("/api/demo/speed", { speed: Number(v) })} options={["0.5", "1", "2", "4"].map((v) => ({ value: v, label: `${v.replace(".", ",")}×` }))} /></Section>
      <Section title="Ora festivalului"><div className="op-two"><Button size="sm" variant="secondary" title="Sâm 22:30" disabled={busy} onClick={() => clock("2026-08-15T22:30:00+03:00")} /><Button size="sm" variant="secondary" title="Dum 02:45" disabled={busy} onClick={() => clock("2026-08-16T02:45:00+03:00")} /></div></Section>
      <Section title="Altele">
        <Button variant="secondary" icon="signal" title="Caută alerte acum" disabled={busy} onClick={() => call("/api/signals/run")} />
        {wipe
          ? <div className="card op-pad k-crit" style={{ marginTop: 12 }}><p className="t-callout">Ștergi toate mesajele, incidentele și alertele, inclusiv cele reale? Nu se pot recupera.</p><div className="op-foot"><Button title="Șterge tot" disabled={busy} onClick={async () => { await call("/api/demo/reset", { all: true }); setWipe(false); }} /><Button title="Renunță" variant="secondary" onClick={() => setWipe(false)} /></div></div>
          : <div style={{ marginTop: 10 }}><Button variant="ghost" title="Șterge tot…" onClick={() => setWipe(true)} /></div>}
      </Section>
      <Trouble text={err} />
    </div>
  );
}

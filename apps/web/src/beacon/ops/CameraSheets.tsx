// The cameras' plan in full (SIMULATED): the list, the blind zones, where more cameras would help, the figures and
// files behind it, and one camera's details.
import { useMemo, useState, type ReactNode } from "react";
import { densityClass } from "../../../../../packages/shared/cameras/heatmap.ts";
import type { Plan, PlanCamera } from "../../../../../packages/shared/cameras/live.ts";
import { MOUNT_LABEL, REASON, ZONE_LABEL, backupsOf, camColor, fmt, pct } from "../../lib/useCameras.ts";
import { Button, Chip, Empty, Icon, List, Notice, Pills, Row, Search, Section, Sheet, Switch, cx } from "../ui.tsx";
import { Figures } from "./cards.tsx";
import { useOps } from "./state.tsx";

type Tab = "camere" | "zone" | "sugestii" | "date";
type Filter = "all" | "crowded" | "down";

export function CamerasSheet({ open, onClose }: { open: boolean; onClose: () => void }) {
  const { cams } = useOps();
  const { plan, tab, setTab, setLayers } = cams;
  const pick = (t: Tab) => { setTab(t); setLayers((l) => ({ ...l, suggestions: t === "sugestii" })); };
  const show = (x: number, y: number, r: number) => { cams.select(null); cams.goTo(x, y, r); onClose(); };
  return (
    <Sheet open={open} onClose={onClose} title="Camere" tall>
      {!plan ? <p className="t-callout c-2">Se încarcă planul de camere…</p> : <div className="op-sheet">
        <Pills label="Ce arată lista" value={tab} onChange={pick} options={[{ value: "camere", label: "Camere" }, { value: "zone", label: "Zone oarbe" }, { value: "sugestii", label: "Sugestii" }, { value: "date", label: "Date" }]} />
        {tab === "camere" ? <CameraList plan={plan} onClose={onClose} /> : null}
        {tab === "zone" ? <>
          <p className="t-callout c-2 op-intro">Teren liber pe care nu-l vede nicio cameră: {fmt(plan.report.suprafata_neacoperita_m2 / 10000, 2)} ha neacoperite și {fmt(plan.report.suprafata_in_spatele_obstacolelor_m2 / 10000, 2)} ha în spatele obstacolelor. Sunt listate cele de peste 10 m².</p>
          <List>{plan.zones.map((z) => <Row key={z.id} lead={<span className="op-swatch" style={(REASON[z.motiv] ?? REASON.neacoperit).css} />} title={z.id} sub={`${REASON[z.motiv]?.label ?? z.motiv}${z.obstacol ? ` (${z.obstacol})` : ""}`} end={<span className="tnum t-callout">{fmt(z.arie)} m²</span>} onClick={() => show(z.centru[0], z.centru[1], Math.max(25, Math.sqrt(z.arie)))} />)}</List>
        </> : null}
        {tab === "sugestii" ? <>
          <p className="t-callout c-2 op-intro">Unde ar ajuta cel mai mult o cameră în plus. „Stâlp nou” înseamnă un loc fără nicio structură azi.</p>
          <List>{plan.suggestions.map((g, i) => <Row key={i} lead={<span className="op-sug static">{i + 1}</span>} title={g.json.stalp_nou ? `Stâlp nou de ${g.json.inaltime_m} m` : `${MOUNT_LABEL[g.json.tip_montaj] ?? g.json.tip_montaj}: ${g.json.loc}`} sub={`${g.json.lat.toFixed(6)}, ${g.json.lon.toFixed(6)} · yaw ${g.json.yaw_deg}°`} end={<span className="tnum t-callout">+{fmt(g.castig)} m²</span>} onClick={() => show(g.x, g.y, 45)} />)}</List>
        </> : null}
        {tab === "date" ? <PlanData plan={plan} /> : null}
      </div>}
    </Sheet>
  );
}

/** Failed cameras first, then the most crowded ones. A tap brings the camera on the map. */
function CameraList({ plan, onClose }: { plan: Plan; onClose: () => void }) {
  const { cams } = useOps();
  const { down, crowdBy, scale, select, toggle, query, setQuery, sim, setSim, setDown, layers, camIndex, snap, outage, view } = cams;
  const [filter, setFilter] = useState<Filter>("all");
  const rows = useMemo(() => plan.cameras
    .map((c) => ({ c, off: down.has(c.id), crowd: crowdBy.get(c.id)?.cam ?? null, peak: down.has(c.id) ? -1 : crowdBy.get(c.id)?.cam.densitate_max_m2 ?? -1 }))
    .sort((a, b) => Number(b.off) - Number(a.off) || b.peak - a.peak || a.c.id.localeCompare(b.c.id)), [plan, crowdBy, down]);
  const q = query.trim().toLowerCase();
  const list = rows.filter(({ c, off, peak, crowd }) => (filter === "all" || (filter === "down" ? off : peak >= scale.watch))
    && (!q || `${c.id} ${c.loc} ${MOUNT_LABEL[c.tip] ?? ""} ${ZONE_LABEL[crowd?.tip_zona ?? ""] ?? ""}`.toLowerCase().includes(q)));
  return <>
    <div style={{ marginTop: 12 }}><Search value={query} onInput={setQuery} placeholder="O cameră, un bar, o scenă" label="Caută o cameră" /></div>
    <div style={{ marginTop: 12 }}><Pills label="Filtrează camerele" value={filter} onChange={setFilter} options={[{ value: "all", label: "Toate", n: plan.cameras.length }, ...(snap ? [{ value: "crowded" as const, label: "Aglomerate", n: rows.filter((r) => r.peak >= scale.watch).length }] : []), { value: "down", label: "Căzute", n: down.size }]} /></div>
    {sim || view === "faults" ? <div className={cx("card op-pad", sim && "k-crit")} style={{ marginTop: 8 }}>
      <div className="op-top"><div className="grow"><div className="t-headline">Simulare defecțiuni</div><p className="t-foot c-2" role="status">{!sim ? "Vezi ce se pierde dacă o cameră cade. Nu oprește nicio cameră reală." : down.size ? `${fmt(outage?.lostArea ?? 0)} m² nu se mai văd.` : "Oprește camere din comutatoarele listei. Nicio cameră reală nu e afectată."}</p></div><Switch checked={sim} onChange={setSim} label="Simulare defecțiuni" kind="crit" /></div>
      {down.size ? <div className="op-acts flat"><Button size="sm" variant="secondary" title="Repornește tot" onClick={() => setDown(new Set())} /></div> : null}
    </div> : null}
    {list.length ? <List style={{ marginTop: 12 }}>{list.map(({ c, off, crowd }) => (
      <div key={c.id} className="op-camrow">
        <Row icon="camera" kind={off ? "crit" : "me"} title={c.loc} sub={`${c.id}${crowd ? ` · ${ZONE_LABEL[crowd.tip_zona] ?? crowd.tip_zona}` : ""}${crowd && !off ? ` · ${fmt(crowd.persoane)} oameni` : ""}`} chevron={!sim}
          end={off ? <Chip label="Căzută" kind="crit" /> : <>{layers.grid === "proprietar" ? <i className="op-dot" style={{ background: camColor(camIndex.get(c.id) ?? 0) }} /> : null}{crowd ? <span className="tnum t-callout op-dens"><i className="op-dot" style={{ background: densityClass(scale, crowd.densitate_max_m2).color }} />{fmt(crowd.densitate_max_m2, 1)}<small>/m²</small></span> : null}</>}
          onClick={() => { select(c.id); onClose(); }} />
        {sim ? <Switch checked={!off} onChange={() => toggle(c.id)} label={`${off ? "Repornește" : "Oprește"} ${c.id} în simulare`} /> : null}
      </div>
    ))}</List> : <Empty icon="camera" title={q ? "Nicio cameră nu se potrivește" : filter === "down" ? "Nicio cameră căzută" : "Nicio cameră într-o zonă aglomerată"} />}
  </>;
}

const Facts = ({ items }: { items: [string, ReactNode][] }) => <dl className="card op-dl">{items.map(([k, v]) => <div key={k}><dt>{k}</dt><dd className="tnum">{v}</dd></div>)}</dl>;

function PlanData({ plan }: { plan: Plan }) {
  const r = plan.report, { lat, lon } = plan.scene.georef.origine;
  const files: [string, string, string][] = [
    ["cameras.json", "/api/cameras/cameras", "Poziție, orientare, câmp vizual și omografie pentru fiecare cameră"],
    ["grid.json", "/api/cameras/grid", "Celulele cu camerele lor: proprietar și rezerve"],
    ["coverage_report.json", "/api/cameras/report", "Procent acoperit, zone oarbe, sugestii"],
    ["snapshot.json", "/api/cameras/snapshot", "Aglomerația pe camere (simulată), pentru harta de densitate"],
  ];
  return <>
    <Notice kind="warn" icon="info" style={{ margin: "12px 0" }} text={`Totul este simulat: camerele nu există, pozițiile sunt propuse de algoritm, iar coordonatele GPS pornesc de la o origine fictivă (${lat}, ${lon}).`} />
    <Facts items={[
      ["Suprafața festivalului, fără clădiri", `${fmt(r.suprafata_libera_m2 / 10000, 2)} ha`],
      ["Acoperită de cel puțin o cameră", pct(r.procent_acoperit)],
      ["Acoperire ponderată (alei, scene, intrări)", pct(r.procent_acoperit_ponderat)],
      [`Celule de ${plan.grid.celula_m} × ${plan.grid.celula_m} m`, fmt(r.celule_total)],
      ["Cu proprietar", fmt(r.celule_cu_proprietar)],
      ["În zona principală a unei camere", fmt(r.celule_in_zona_principala)],
      ["Optimizarea s-a oprit la", r.motiv_oprire === "max_camere" ? "numărul maxim de camere" : r.motiv_oprire === "tinta_acoperire" ? "ținta de acoperire" : "câștig prea mic"],
    ]} />
    <Section title="Camere pe tip de montaj"><Facts items={Object.entries(r.camere_pe_tip_montaj).sort((a, b) => b[1] - a[1]).map(([k, v]) => [MOUNT_LABEL[k] ?? k, v])} /></Section>
    <Section title="Fișierele pentru echipă"><List>{files.map(([name, href, what]) => <a key={name} className="row op-link" href={href} target="_blank" rel="noreferrer"><span className="grow"><span className="row-t" style={{ display: "block" }}>{name}</span><span className="row-s" style={{ display: "block" }}>{what}</span></span><Icon name="openout" size={18} stroke={2} /></a>)}</List></Section>
    <p className="t-foot c-2 op-why">Generat la {new Date(r.generat_la).toLocaleString("ro-RO")}. Parametrii sunt în data/cameras/config.json; după modificări rulează „npm run cameras:build”.</p>
  </>;
}

// ------------------------------------------------------------------ one camera
export function CameraSheet({ id, open, onClose }: { id?: string; open: boolean; onClose: () => void }) {
  const { cams } = useOps();
  const c = id ? cams.plan?.byId.get(id) : null;
  return <Sheet open={open} onClose={onClose} title={c?.id ?? "Cameră"} tall>{c && cams.plan ? <CameraBody key={c.id} c={c} plan={cams.plan} /> : null}</Sheet>;
}
function CameraBody({ c, plan }: { c: PlanCamera; plan: Plan }) {
  const { cams, open } = useOps();
  const { down, sim, outage, crowdBy, scale } = cams;
  const [copied, setCopied] = useState(false);
  const off = down.has(c.id), crowd = crowdBy.get(c.id)?.cam, j = c.json;
  const backups = useMemo(() => backupsOf(plan, c.id, down), [plan, c.id, down]);
  const owned = outage ? outage.owners.filter((o) => o === c.id).length : 0;
  const matrix = (m: number[][], d: number) => <pre className="op-code">{m.map((r) => r.map((v) => v.toPrecision(d)).join("  ")).join("\n")}</pre>;
  const copy = async () => { await navigator.clipboard.writeText(JSON.stringify({ camera_id: j.camera_id, omografie: j.omografie, omografie_m: j.omografie_m })); setCopied(true); setTimeout(() => setCopied(false), 1500); };
  return (
    <div className="op-sheet">
      <div className="op-chips" style={{ marginTop: 0 }}><Chip label={off ? "Căzută" : "Activă"} kind={off ? "crit" : "ok"} dot />{crowd ? <Chip label={ZONE_LABEL[crowd.tip_zona] ?? crowd.tip_zona} tone="plain" icon="pin" /> : null}</div>
      <h3 className="t-title3" style={{ marginTop: 10 }}>{c.loc}</h3>
      {off ? <Notice kind="crit" icon="alert" style={{ marginTop: 14 }} text="Fără date cât timp camera e căzută: oamenii din zona ei nu sunt numărați." />
        : crowd ? <div className="card op-pad" style={{ marginTop: 14 }}>
          <Figures items={[{ v: fmt(crowd.persoane), l: "oameni" }, { v: fmt(crowd.densitate_max_m2, 1), u: "/m²", l: "densitate maximă", bad: crowd.densitate_max_m2 >= scale.alert }, { v: fmt(crowd.densitate_m2, 1), u: "/m²", l: "medie" }]} />
          <p className="t-foot c-2 op-why">{crowd.interval_persoane ? `Probabil între ${fmt(crowd.interval_persoane[0])} și ${fmt(crowd.interval_persoane[1])} de oameni, ` : ""}{densityClass(scale, crowd.densitate_max_m2).label} · {fmt(crowd.suprafata_detinuta_m2)} m²</p>
        </div> : null}
      {sim ? <div style={{ marginTop: 14 }}><Button variant="secondary" title={off ? "Repornește în simulare" : "Oprește în simulare"} onClick={() => cams.toggle(c.id)} /></div> : null}
      <Section title={off ? "Zona ei e preluată de" : "Dacă pică, o înlocuiesc"}><List>
        {backups.list.map((b) => <Row key={b.cam} icon="camera" kind="me" title={plan.byId.get(b.cam)?.loc ?? b.cam} sub={b.cam} end={<span className="tnum t-callout">{fmt(b.share * 100)}%</span>} onClick={() => { cams.select(b.cam); open("camera", "cameras", b.cam); }} />)}
        {backups.none > 0 ? <Row static icon="alert" kind="warn" title="Nicio altă cameră" sub="Rămâne nevăzut" end={<span className="tnum t-callout">{fmt(backups.none * 100)}%</span>} /> : null}
      </List></Section>
      <Section title="Date tehnice"><Facts items={[
        ["Montaj", `${MOUNT_LABEL[c.tip] ?? c.tip} · ${j.pozitie.inaltime_m} m`],
        ["Poziție (lat, lon)", `${j.pozitie.lat.toFixed(6)}, ${j.pozitie.lon.toFixed(6)}`],
        ["Poziție locală", `x ${j.pozitie.x_m} m · y ${j.pozitie.y_m} m`],
        ["Orientare", `yaw ${j.yaw_deg}° · tilt ${j.tilt_deg}°`],
        ["Obiectiv", `${j.fov_h_deg}° × ${j.fov_v_deg}° · ${j.rezolutie_px.join("×")} px`],
        ["Distanță utilă", `${j.distanta_max_m} m`],
        ["Suprafață utilă", `${fmt(j.suprafata_utila_m2)} m²`],
        ["Celule deținute", `${owned} acum · ${j.celule_proprietar} în plan`],
        ...(crowd ? [["Id în snapshot", crowd.camera_id] as [string, ReactNode]] : []),
      ]} /></Section>
      <details className="op-more">
        <summary>Omografie imagine → hartă</summary>
        <p className="t-foot c-2">[lon, lat, w] = H · [u, v, 1], apoi se împarte la w. Pixelul (0, 0) e colțul din stânga sus.</p>
        {matrix(j.omografie, 10)}
        <p className="t-foot c-2">Varianta în metri locali (x, y):</p>
        {matrix(j.omografie_m, 8)}
        <Button size="sm" variant="secondary" title={copied ? "Copiat" : "Copiază JSON"} onClick={copy} />
      </details>
      <p className="t-foot c-2 op-why">Cameră simulată: {plan.scene.camera.model}.</p>
    </div>
  );
}

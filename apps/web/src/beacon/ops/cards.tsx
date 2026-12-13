// The card at the bottom of each operations map: the alert or case in front (swipe for the next), the tapped zone,
// a chosen camera or grid cell, or the figures of the cameras' view.
import { useEffect, useRef, type ReactNode } from "react";
import { missingPeople } from "../../../../../packages/shared/assign.ts";
import { densityClass } from "../../../../../packages/shared/cameras/heatmap.ts";
import type { Alert, Zone } from "../../../../../packages/shared/types.ts";
import { INTENT_LABEL, WINDOW_MIN, alertMeta } from "../../lib/opsLabels.ts";
import { staffApi } from "../../lib/staffChat.ts";
import { ZONE_LABEL, crowdTotals, fmt, pct, spotName } from "../../lib/useCameras.ts";
import { deN } from "../labels.ts";
import { zoneAt } from "../places.ts";
import { notify } from "../store.ts";
import type { Point } from "../types.ts";
import { Button, Chip, Fig, Icon, IconButton, KindBadge, cx } from "../ui.tsx";
import { CaseChips, Trouble, caseSince, since, teamLine, useAction } from "./parts.tsx";
import { post, useOps, type Case, type MapTab } from "./state.tsx";

/** One card per screen width; a swipe brings the next one and moves the map to it. */
export function Deck<T extends { id: string }>({ items, at, onAt, children }: { items: T[]; at: string; onAt: (id: string) => void; children: (x: T) => ReactNode }) {
  const el = useRef<HTMLDivElement | null>(null);
  const settle = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const index = Math.max(0, items.findIndex((x) => x.id === at));
  const step = () => { const [a, b] = el.current!.children as unknown as HTMLElement[]; return b ? b.offsetLeft - a.offsetLeft : 0; };
  const order = items.map((x) => x.id).join();
  useEffect(() => {
    const d = el.current;
    if (!d || !step()) return;
    const x = index * step();
    if (Math.abs(d.scrollLeft - x) > 4) d.scrollTo({ left: x, behavior: "smooth" });
  }, [index, order]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => () => clearTimeout(settle.current), []);
  const onScroll = () => {
    clearTimeout(settle.current);
    settle.current = setTimeout(() => {
      const d = el.current;
      if (!d || !step()) return;
      const next = items[Math.round(d.scrollLeft / step())];
      if (next && next.id !== at) onAt(next.id);
    }, 140);
  };
  return <div ref={el} className={cx("op-deck", items.length > 1 && "many")} onScroll={onScroll}>{items.map((x) => <div key={x.id} className="op-slide" inert={x.id !== at}>{children(x)}</div>)}</div>;
}

function Head({ kind, icon, label, chips, title, sub, onClick, said, text }: { kind: string; icon: string; label: string; chips?: ReactNode; title: string; sub?: ReactNode; onClick?: () => void; said?: string; text?: string }) {
  return (
    <button type="button" className="mp-task" onClick={onClick} aria-label={said}>
      <KindBadge kind={kind} icon={icon} size={48} solid />
      <span className="grow">
        <span className="mp-task-k"><span className="ellipsis">{label}</span>{chips}</span>
        <span className="mp-task-t">{title}</span>
        {text ? <span className="op-text clamp2">{text}</span> : null}
        {sub ? <span className="mp-task-s">{sub}</span> : null}
      </span>
      <Icon name="right" size={18} stroke={2} className="chev" />
    </button>
  );
}

export async function dispatchAlert(id: string, reload: () => Promise<unknown>) {
  await post(`/api/alerts/${encodeURIComponent(id)}/dispatch`);
  await reload();
  notify({ kind: "ok", icon: "check", text: "Echipa a fost trimisă. Urmărește cazul la Incidente." });
}

export function AlertCard({ a }: { a: Alert }) {
  const { zoneName, open, data, reload } = useOps();
  const { busy, err, run } = useAction();
  const meta = alertMeta(a.kind);
  const forecast = a.kind === "crowd_forecast", taken = a.status === "assigned";
  const resolve = () => run(() => data.patchAlert(a.id, { status: "resolved" }));
  const detail = () => open("alert", "alerts", a.id);
  return (
    <div className={cx("mp-card mp-taskcard", `k-${meta.kind}`)}>
      <Head kind={meta.kind} icon={meta.icon} label={meta.label} title={zoneName(a.zone_id)} text={a.message} onClick={detail}
        sub={<span className="ellipsis">{since(a)}{a.assigned_to ? ` · ${a.assigned_to}` : ""}</span>} said={`${meta.label}, ${zoneName(a.zone_id)}. Deschide alerta.`} />
      <div className="op-acts">
        {forecast
          ? <Button size="sm" icon="walk" title="Trimite echipa" loading={busy} onClick={() => run(() => dispatchAlert(a.id, reload))} />
          : taken
            ? <Button size="sm" icon="check" title="Rezolvă" loading={busy} onClick={resolve} />
            : <Button size="sm" icon="users" title="Asignează" onClick={detail} />}
        {taken && !forecast
          ? <Button size="sm" variant="secondary" title="Detalii" onClick={detail} />
          : <Button size="sm" variant="secondary" title={forecast ? "Ignoră" : "Rezolvă"} disabled={busy} onClick={resolve} />}
      </div>
      {err ? <div className="op-pad"><Trouble text={err} /></div> : null}
    </div>
  );
}

/** "Preia cazul" (who = by) or "Deleagă cazul". */
export const takeCase = (c: Case, who: string, by: string) => (c.incident ? staffApi.assignIncident(c.incident.id, who, by) : staffApi.assign(c.task!.id, who, by));

export function CaseCard({ c }: { c: Case }) {
  const { open, meId, reload, chat } = useOps();
  const { busy, err, run } = useAction();
  const detail = () => open("case", "incidents", c.id);
  const channel = c.task?.channel_id;
  return (
    <div className={cx("mp-card mp-taskcard", `k-${c.kind}`, c.severity === 3 && "urgent")}>
      <Head kind={c.kind} icon={c.icon} label={c.label} chips={<CaseChips c={c} />} title={c.zone} text={c.description} onClick={detail}
        sub={<><Icon name="users" size={15} stroke={2.1} /><span className="ellipsis">{caseSince(c)} · {teamLine(c)}</span></>} said={`${c.label}, ${c.zone}. ${teamLine(c)}. Deschide cazul.`} />
      {c.missing ? <p className="op-warn">Echipă incompletă: {missingPeople(c.missing)}.</p> : null}
      <div className="op-acts">
        {c.workers.length || c.assigning
          ? <Button size="sm" title="Detalii" onClick={detail} />
          : <Button size="sm" title="Preia cazul" loading={busy} onClick={() => run(async () => { await takeCase(c, meId, meId); await reload(); })} />}
        {channel
          ? <Button size="sm" variant="secondary" icon="chat" title="Chat" onClick={() => chat(channel)} />
          : !c.workers.length ? <Button size="sm" variant="secondary" title="Deleagă" onClick={detail} /> : null}
      </div>
      {err ? <div className="op-pad"><Trouble text={err} /></div> : null}
    </div>
  );
}

/** Nothing needs anyone. */
export function Calm({ tab }: { tab: MapTab }) {
  const { open, data } = useOps();
  const offline = data.mode === "offline";
  const alerts = tab === "alerts";
  return (
    <div className="mp-card mp-note">
      <KindBadge kind={offline ? "neutral" : "ok"} icon={offline ? "server" : "check"} size={44} />
      <span className="grow">
        <span className="mp-row-t">{offline ? "Serverul nu răspunde" : alerts ? "Nicio alertă activă" : "Niciun incident deschis"}</span>
        <span className="op-text">{offline ? "Încercăm să ne reconectăm." : alerts ? "Verificăm zonele la fiecare 30 de secunde." : "Atinge harta ca să raportezi unul."}</span>
      </span>
      {offline ? null : <Button size="sm" variant="secondary" title="Istoric" onClick={() => open(alerts ? "alerts" : "cases", tab)} />}
    </div>
  );
}

export function Figures({ items }: { items: { v: string; u?: string; l: string; bad?: boolean }[] }) {
  return <div className="op-figs">{items.map((x) => <div key={x.l} className={cx(x.bad && "bad")}><div className="op-fig"><Fig v={x.v} u={x.u} /></div><div className="op-figl">{x.l}</div></div>)}</div>;
}
const CloseBtn = ({ label = "Închide", onClick }: { label?: string; onClick: () => void }) => <IconButton icon="close" label={label} size={36} iconSize={17} onClick={onClick} />;

/** A tapped zone: how much pressure there is on it, and why. */
export function ZoneCard({ zone, onClose }: { zone: Zone; onClose: () => void }) {
  const { pressure } = useOps();
  const p = pressure[zone.id];
  const why = Object.entries(p?.byIntent ?? {}).sort((a, b) => b[1] - a[1]).slice(0, 4).map(([k, v]) => `${INTENT_LABEL[k] ?? k} ${v}`).join(" · ");
  return (
    <div className="mp-card op-pad">
      <div className="op-top"><div className="grow"><div className="t-headline">{zone.name}</div><div className="t-foot c-2">Ultimele {WINDOW_MIN} minute</div></div><CloseBtn onClick={onClose} /></div>
      <Figures items={[
        { v: String(Math.round((p?.score ?? 0) * 100)), u: "%", l: "presiune" },
        { v: String(p?.messages ?? 0), l: p?.messages === 1 ? "mesaj" : "mesaje" },
        { v: String(p?.openIncidents ?? 0), l: p?.openIncidents === 1 ? "incident" : "incidente" },
      ]} />
      {why ? <p className="t-foot c-2 op-why">Fanii scriu despre: {why}</p> : null}
    </div>
  );
}

/** A place tapped on the map: a new incident there? */
export function DraftCard({ at, onClose }: { at: Point; onClose: () => void }) {
  const { open } = useOps();
  return (
    <div className="mp-card op-pad">
      <div className="op-top"><KindBadge kind="me" icon="pin" size={44} /><div className="grow"><div className="t-headline">{zoneAt(at)?.name ?? "Loc ales pe hartă"}</div><div className="t-foot c-2">Raportezi ceva aici?</div></div><CloseBtn label="Renunță" onClick={onClose} /></div>
      <div className="op-acts flat"><Button size="sm" icon="megaphone" title="Raportează" onClick={() => open("new", "incidents")} /></div>
    </div>
  );
}

// ------------------------------------------------------------------ cameras
export function CamerasCard() {
  const { cams, open } = useOps();
  const { plan, outage, view, down, crowd, snap, scale, hot, selected, crowdBy, cell } = cams;
  if (cams.err) return <div className="mp-card mp-note"><KindBadge kind="crit" icon="alert" size={44} /><span className="grow"><span className="mp-row-t">Planul de camere nu s-a încărcat</span><span className="op-text">{cams.err}</span></span></div>;
  if (!plan || !outage) return <div className="mp-card mp-note" role="status"><span className="t-callout c-2 grow">Se încarcă planul de camere…</span></div>;
  const cam = selected ? plan.byId.get(selected) : null;
  if (cam) {
    const off = down.has(cam.id), c = crowdBy.get(cam.id)?.cam;
    return (
      <div className="mp-card op-pad">
        <div className="op-top">
          <KindBadge kind={off ? "crit" : "me"} icon="camera" size={44} solid />
          <div className="grow"><div className="t-headline clamp2">{cam.loc}</div><div className="t-foot c-2">{cam.id}{c ? ` · ${ZONE_LABEL[c.tip_zona] ?? c.tip_zona}` : ""}</div></div>
          <CloseBtn onClick={() => cams.select(null)} />
        </div>
        {off ? <Figures items={[{ v: "–", l: "fără date cât timp e căzută", bad: true }]} /> : c ? <Figures items={[
          { v: fmt(c.persoane), l: "oameni văzuți" },
          { v: fmt(c.densitate_max_m2, 1), u: "/m²", l: `vârf, ${densityClass(scale, c.densitate_max_m2).label}`, bad: c.densitate_max_m2 >= scale.alert },
        ]} /> : null}
        <div className="op-acts flat">
          <Button size="sm" title="Detalii" onClick={() => open("camera", "cameras", cam.id)} />
          {cams.sim ? <Button size="sm" variant="secondary" title={off ? "Repornește" : "Oprește"} onClick={() => cams.toggle(cam.id)} /> : null}
        </div>
      </div>
    );
  }
  if (cell != null) return <CellCard />;
  const total = plan.cameras.length;
  const active = { v: `${total - down.size}`, u: `din ${total}`, l: "camere active", bad: down.size > 0 };
  const single = outage.count.reduce((n, k) => n + (k === 1 ? 1 : 0), 0);
  const { people, area } = crowdTotals(cams);
  const items = view === "crowd" && crowd && snap
    ? [{ v: fmt(hot.length), l: `zone peste ${fmt(scale.alert, 1)} pers/m²`, bad: hot.length > 0 }, { v: fmt(area ? people / area : 0, 2), u: "/m²", l: "densitate medie" }]
    : view === "faults"
      ? [active, down.size ? { v: fmt(outage.lostArea), u: "m²", l: "teren pierdut", bad: outage.lostArea > 0 } : { v: pct(single / plan.grid.celule.length).replace("%", ""), u: "%", l: "văzut de o singură cameră" }]
      : [{ v: pct(outage.procent).replace("%", ""), u: "%", l: "din teren acoperit", bad: outage.procent < plan.report.procent_acoperit - 1e-6 }, active];
  const simulate = () => {
    if (down.size) return cams.setDown(new Set());
    const c = plan.cameras[Math.floor(Math.random() * total)];
    cams.toggle(c.id);
    cams.select(c.id);
  };
  return (
    <div className="mp-card op-pad">
      {cams.sim ? <div className="op-simline"><Chip label="Simulare defecțiuni" kind="crit" dot /><button type="button" className="link" onClick={() => cams.setSim(false)}>Închide</button></div> : null}
      <Figures items={items} />
      {view === "crowd" && hot.length ? <p className="t-foot c-2 op-why">Cel mai aglomerat: {[...new Set(hot.map(spotName))].slice(0, 2).join(", ")}</p> : null}
      {cams.sim && down.size ? <p className="t-foot c-2 op-why">{[...down].sort().slice(0, 4).join(", ")}{down.size > 4 ? ` +${down.size - 4}` : ""}: {deN(outage.reassigned, "celulă preluată", "celule preluate")} de rezerve</p> : null}
      <div className="op-acts flat">
        <Button size="sm" icon="camera" title="Lista camerelor" onClick={() => open("cameras", "cameras")} />
        {view === "faults" && !cams.sim ? <Button size="sm" variant="secondary" title="Simulează" onClick={() => cams.setSim(true)} /> : null}
        {cams.sim ? <Button size="sm" variant="secondary" title={down.size ? "Repornește tot" : "Oprește una"} onClick={simulate} /> : null}
      </div>
    </div>
  );
}

/** One cell of the grid: who sees it, how well, and who takes over. */
function CellCard() {
  const { cams } = useOps();
  const { plan, outage, down, cell } = cams;
  const c = plan!.grid.celule[cell!], owner = outage!.owners[cell!];
  return (
    <div className="mp-card op-pad">
      <div className="op-top"><div className="grow"><div className="t-headline">Celula {c.id}</div><div className="t-foot c-2">{fmt(c.suprafata_m2, 1)} m² liberi · pondere {c.pondere}</div></div><CloseBtn onClick={() => cams.setCell(null)} /></div>
      {c.camere.length === 0 ? <p className="op-warn flat">Nicio cameră nu vede această celulă.</p> : <ul className="op-cell">
        {c.camere.map((x) => {
          const off = down.has(x.camera_id);
          return <li key={x.camera_id}><button type="button" onClick={() => { cams.setCell(null); cams.select(x.camera_id); }}><b>{x.camera_id}</b><span className="c-2">vede {fmt(x.procent * 100)}% · calitate {fmt(x.calitate, 2)}</span><span className={cx("op-role", off && "bad")}>{off ? "căzută" : x.camera_id === owner ? "proprietar" : "rezervă"}</span></button></li>;
        })}
      </ul>}
      {c.camere.length && !owner ? <p className="op-warn flat">Toate camerele celulei sunt căzute.</p> : null}
    </div>
  );
}

export const countOf = (tab: MapTab, n: number) => (tab === "alerts" ? deN(n, "alertă", "alerte") : deN(n, "caz", "cazuri"));

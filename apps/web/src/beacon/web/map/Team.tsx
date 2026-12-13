"use client";
// The web map's team list (design/beacon-redesign/js/web/map.js, Team): everyone on shift who is on the map, nearest
// first. Picking one is the same as tapping their pin.
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type KeyboardEvent } from "react";
import { DEPT, STATUS, deN, deptMeta, fmtDist, kindOf } from "../../labels.ts";
import { sel } from "../../store.ts";
import { Avatar, Button, Fig, Icon, IconButton, Pills, Search, cx } from "../../ui.tsx";
import { metres, zoneAt, type MapModel } from "../../screens/MapScreen.tsx";

// One word for the list ("Securitate · Central Stage"); the full role is on the colleague's card.
const ROLE: Record<string, string> = { medical: "Medic", securitate: "Securitate", curatenie: "Curățenie", bar_logistica: "Bar", tehnic: "Tehnician", coordonare: "Coordonator" };
const DEPT_PILL: Record<string, string> = { medical: "Medical", securitate: "Securitate", curatenie: "Curățenie", bar_logistica: "Bar", tehnic: "Tehnic", coordonare: "Coordonare" };
const fold = (t = "") => String(t).normalize("NFD").replace(/[̀-ͯ]/g, "").toLowerCase();
/** The row of a colleague, to give the keyboard back to it when their card closes. */
export const rowSel = (id: string) => `.wm-person[data-id="${id}"]`;

export function Team({ m, onPick, onClose }: { m: MapModel; onPick: (id: string) => void; onClose: () => void }) {
  const { s, myPos, mateId, crewIds, task, coordinator, teamCount } = m;
  const [q, setQ] = useState("");
  const [dept, setDept] = useState("all");
  const listRef = useRef<HTMLDivElement | null>(null);
  const pillsRef = useRef<HTMLDivElement | null>(null);

  const all = useMemo(() => {
    const list = s.ops.people
      .filter((p) => p.id !== s.meId && p.on_shift !== false && p.status !== "offline" && p.last_gps?.x != null)
      .map((p) => {
        const zone = p.zone_name ?? zoneAt(p.last_gps)?.name ?? null;
        const role = ROLE[p.department] ?? deptMeta(p.department).name;
        return { p, zone, role, m: metres(myPos, p.last_gps), key: fold(`${p.name} ${role} ${deptMeta(p.department).name} ${zone ?? ""}`) };
      });
    return list.sort((a, b) => (a.m ?? 1e9) - (b.m ?? 1e9) || a.p.name.localeCompare(b.p.name, "ro"));
  }, [s.ops.people, s.meId, myPos?.x, myPos?.y]); // eslint-disable-line react-hooks/exhaustive-deps

  const depts = Object.keys(DEPT).filter((d) => all.some((x) => x.p.department === d));
  const active = depts.includes(dept) ? dept : "all";
  const needle = fold(q.trim());
  const shown = all.filter((x) => (active === "all" || x.p.department === active) && (!needle || x.key.includes(needle)));
  const filtered = active !== "all" || !!needle;

  // The colleague picked on the map is brought into view in the list.
  useEffect(() => {
    if (!mateId) return;
    listRef.current?.querySelector(rowSel(mateId))?.scrollIntoView({ block: "nearest" });
  }, [mateId]);

  // Another search, filter or identity is another list: it starts from the top.
  useLayoutEffect(() => {
    if (listRef.current) listRef.current.scrollTop = 0;
  }, [needle, active, s.meId]);

  // The filter row scrolls sideways. With a mouse: the wheel moves it, as a trackpad would, and an arrow at either end
  // shows there is more and steps through it.
  const [more, setMore] = useState({ start: false, end: false });
  const pillRow = () => pillsRef.current?.querySelector<HTMLElement>(".pills") ?? null;
  const several = depts.length > 1;
  useEffect(() => {
    const el = pillRow();
    if (!el) return undefined;
    const sync = () => {
      const start = el.scrollLeft > 6;
      const end = el.scrollLeft < el.scrollWidth - el.clientWidth - 6;
      setMore((v) => (v.start === start && v.end === end ? v : { start, end }));
    };
    const onWheel = (e: WheelEvent) => {
      if (Math.abs(e.deltaY) <= Math.abs(e.deltaX) || el.scrollWidth <= el.clientWidth) return;
      el.scrollLeft += e.deltaY;
      e.preventDefault();
    };
    sync();
    el.addEventListener("scroll", sync, { passive: true });
    el.addEventListener("wheel", onWheel, { passive: false });
    const ro = new ResizeObserver(sync);
    ro.observe(el);
    return () => { el.removeEventListener("scroll", sync); el.removeEventListener("wheel", onWheel); ro.disconnect(); };
  }, [several]);
  const stepPills = (dir: number) => {
    const el = pillRow();
    if (!el) return;
    const calm = window.matchMedia?.("(prefers-reduced-motion: reduce)").matches;
    el.scrollBy({ left: dir * Math.max(140, el.clientWidth * 0.6), behavior: calm ? "auto" : "smooth" });
  };
  // The chosen filter is never left half under an arrow.
  useEffect(() => {
    const el = pillRow();
    const on = el?.querySelector<HTMLElement>(".pill[aria-pressed=true]");
    if (!el || !on) return;
    const box = el.getBoundingClientRect();
    const r = on.getBoundingClientRect();
    const x0 = r.left - box.left + el.scrollLeft;
    const lo = x0 + r.width + 48 - el.clientWidth; // scrolled at least this far, its end is clear
    const hi = x0 - 48; // at most this far, its start is
    if (el.scrollLeft < lo) el.scrollLeft = lo;
    else if (el.scrollLeft > hi) el.scrollLeft = Math.max(0, hi);
  }, [active]);

  // One stop for Tab (the row last used, else the picked one, else the first); arrows, Home and End walk the list.
  const [cur, setCur] = useState<string | null>(null);
  const stop = [cur, mateId].find((id) => id && shown.some((x) => x.p.id === id)) ?? shown[0]?.p.id ?? null;
  const onListKey = (e: KeyboardEvent<HTMLDivElement>) => {
    const rows = [...(listRef.current?.querySelectorAll<HTMLElement>(".wm-person") ?? [])];
    const i = rows.indexOf(document.activeElement as HTMLElement);
    const to = e.key === "ArrowDown" ? i + 1 : e.key === "ArrowUp" ? i - 1 : e.key === "Home" ? 0 : e.key === "End" ? rows.length - 1 : null;
    if (to == null || !rows.length) return;
    e.preventDefault();
    rows[Math.max(0, Math.min(rows.length - 1, to))].focus();
  };

  const kind = task ? kindOf(task.type) : null;
  // As on the colleague's card: a coordinator's crew is on "my incident", a worker's on "my task".
  const crewWord = coordinator ? "Pe incident" : "Pe sarcina ta";
  const crewSaid = coordinator ? "pe incidentul tău" : "pe sarcina ta";
  return (
    <aside className="wm-team glass" aria-label="Echipa în tură">
      <div className="wm-team-head">
        <div className="grow">
          <h2 className="wm-team-t">Echipă</h2>
          <div className="wm-team-s tnum" aria-live="polite">{filtered ? `${shown.length} din ${deN(teamCount, "coleg", "colegi")}` : teamCount ? `${deN(teamCount, "coleg", "colegi")} în tură` : "Niciun coleg în tură"}</div>
        </div>
        <IconButton icon="close" label="Ascunde lista echipei" size={36} iconSize={17} onClick={onClose} />
      </div>
      <div className="wm-team-tools">
        <div onKeyDown={(e) => { if (e.key === "Escape" && q) { e.stopPropagation(); e.nativeEvent.stopImmediatePropagation(); setQ(""); } }}>
          <Search value={q} onInput={setQ} placeholder="Caută un coleg sau o zonă" label="Caută în echipă" />
        </div>
        {several
          ? <div className={cx("wm-team-pills", more.start && "more-start", more.end && "more-end")} ref={pillsRef}>
            <Pills label="Departament" value={active} onChange={setDept}
              options={[{ value: "all", label: "Toți" }, ...depts.map((d) => ({ value: d, label: DEPT_PILL[d] ?? deptMeta(d).name }))]} />
            {more.start ? <button type="button" className="wm-pills-nav" tabIndex={-1} aria-hidden="true" onClick={() => stepPills(-1)}><Icon name="left" size={15} stroke={2.3} /></button> : null}
            {more.end ? <button type="button" className="wm-pills-nav end" tabIndex={-1} aria-hidden="true" onClick={() => stepPills(1)}><Icon name="right" size={15} stroke={2.3} /></button> : null}
          </div>
          : null}
      </div>
      <div className="wm-team-list" ref={listRef} onKeyDown={onListKey} role="group" aria-label="Colegi, cei mai aproape întâi">
        {shown.map(({ p, zone, role, m: dist }) => {
          const st = p.status ?? "offline";
          const crew = crewIds.has(p.id);
          const lead = crew && !!task && sel.roleOn(task, p.id) === "coordinator";
          const [dv, du] = fmtDist(dist);
          const picked = p.id === mateId;
          return (
            <button key={p.id} type="button" className={cx("wm-person", crew && "crew", crew && kind && `k-${kind}`)} data-id={p.id} aria-pressed={picked} tabIndex={p.id === stop ? 0 : -1} onFocus={() => setCur(p.id)}
              aria-label={`${p.name}, ${[role, zone].filter(Boolean).join(", ")}, ${(STATUS[st]?.label ?? st).toLowerCase()}${dist != null ? `, la ${dv} ${du}` : ""}${crew ? `, ${lead ? "te coordonează" : crewSaid}` : ""}. ${picked ? "Ascunde detaliile." : "Arată pe hartă."}`}
              onClick={() => onPick(p.id)}>
              <Avatar name={p.name} dept={p.department} size={40} status={st} />
              <span className="grow">
                <span className="wm-person-n ellipsis">{p.name}</span>
                <span className="wm-person-s ellipsis" title={zone ?? undefined}>{[crew ? (lead ? "Te coordonează" : crewWord) : role, zone].filter(Boolean).join(" · ")}</span>
              </span>
              {dist != null ? <span className="wm-person-d"><Fig v={dv} u={du} /></span> : null}
            </button>
          );
        })}
        {shown.length
          ? null
          : <div className="wm-team-empty">
            <div className="t-headline">Niciun coleg găsit</div>
            <div className="t-foot c-2">{filtered ? "Încearcă alt nume sau alt departament." : "Nimeni altcineva nu e în tură acum."}</div>
            {filtered ? <Button title="Arată toată echipa" variant="secondary" size="sm" onClick={() => { setQ(""); setDept("all"); }} /> : null}
          </div>}
      </div>
    </aside>
  );
}

"use client";
// Web page, Hartă (design/beacon-redesign/js/web/map.js): on a wide screen the map is the page. The same parts as the
// phone screen (screens/MapScreen.tsx: useMapModel, MapCard, Legend…) float over it as panels: top left the header,
// the crowd legend and the heatmap's hour; bottom left the card slot (my task / the crew / my zone / the colleague I
// picked, or the layers panel with the hour slider and the night's programme, as on the phone); on the right the team
// list, beside it the controls (layers, framing, locate, zoom).
import { useEffect, useLayoutEffect, useMemo, useRef, useState, type CSSProperties } from "react";
import { getState, actions } from "../store.ts";
import { HeatPill } from "../HeatTime.tsx";
import { MapView, type MapApi, type Pad } from "../MapView.tsx";
import { deN } from "../labels.ts";
import { Icon, IconButton, Kicker, cx } from "../ui.tsx";
import { Legend, MapCard, useMapModel } from "../screens/MapScreen.tsx";
import { Team, rowSel } from "./map/Team.tsx";

// Layout figures shared with css/web-map.css (set as custom properties on the root).
const INSET = 20; // panels to the page edge
const GAP = 16; // between a panel and what sits beside it
const CTRL = 48; // the controls column
const CARD_MAX = 176; // the tallest context card (a colleague, or a coordinator's task with its crew)
const ROOMY = 1100; // page width from which the team list opens by itself
const sizes = (w: number) => ({ col: 380, team: w < ROOMY ? 320 : 340 });

export function MapPage({ active }: { active: boolean }) {
  const activeRef = useRef(active);
  activeRef.current = active;
  // Escape belongs to this page only while it is the one shown and nothing lies over it: a dialog takes the key
  // first (noted before it closes, so one press closes one thing).
  const covered = useRef(false);
  useEffect(() => {
    const note = (e: KeyboardEvent) => { if (e.key === "Escape") covered.current = !!getState().sheet || !!document.querySelector(".web-pop"); };
    window.addEventListener("keydown", note, true);
    return () => window.removeEventListener("keydown", note, true);
  }, []);
  // Where a picked concert's stage is brought: the clear column between the left blocks and the right panels.
  const clearRef = useRef<() => Partial<Pad>>(() => ({}));
  const m = useMapModel({ keys: () => activeRef.current && !covered.current && !getState().sheet, clear: () => clearRef.current() });
  const { scheme, myPos, route, map, heatOn, teamOn, shown, forecast, motion, people, crewRoutes, hotspots, marks, under, frame, placed, reframe } = m;
  const { mateId, reveal, estimate, target, coordinator, frameLabel, teamCount, task, label } = m;
  const { panel, layersOpen, dragging, root, topRef, cardRef, openMate, openLayers, onTap } = m;

  const api = useRef<MapApi | null>(null);
  const [zoomEdge, setZoomEdge] = useState(0);
  // The page's size and the two left blocks, measured: framing keeps the route clear of every panel. Held while the
  // layers panel is open (it takes the card's place), so the map never moves under the hour slider.
  const held = useRef(layersOpen);
  held.current = layersOpen;
  const [geo, setGeo] = useState({ w: 1176, h: 900, top: 196, bottom: 144 });
  useLayoutEffect(() => {
    const measure = () => {
      const el = root.current;
      if (held.current || !el || !el.clientHeight) return; // panel open, or hidden page
      const t = topRef.current;
      const c = cardRef.current;
      const next = { w: el.clientWidth, h: el.clientHeight, top: t ? t.offsetTop + t.offsetHeight : 0, bottom: c ? el.clientHeight - c.offsetTop : 0 };
      setGeo((g) => (g.w === next.w && g.h === next.h && Math.abs(g.top - next.top) < 2 && Math.abs(g.bottom - next.bottom) < 2 ? g : next));
    };
    measure();
    const ro = new ResizeObserver(measure);
    [root.current, topRef.current, cardRef.current].forEach((el) => el && ro.observe(el));
    return () => ro.disconnect();
  }, [layersOpen]); // eslint-disable-line react-hooks/exhaustive-deps

  // The team list: open where there is room for it, until I choose otherwise. It needs the team layer.
  const [list, setList] = useState<boolean | null>(null);
  const teamOpen = teamOn && (list ?? geo.w >= ROOMY);
  const dims = sizes(geo.w);

  // Two clear rectangles between the panels: the column between the left blocks and the team list (preferred: nothing
  // ever grows into it), and the band between the legend and the context card.
  const right = (teamOpen ? INSET + dims.team + GAP : INSET) + CTRL + GAP;
  const left = INSET + dims.col;
  const pads = useMemo((): Pad[] => [
    { top: 28, bottom: 28, left: left + GAP + 8, right },
    // Room for the tallest card, so a colleague's card opening never covers what was framed.
    { top: geo.top + GAP, bottom: Math.max(geo.bottom, INSET + CARD_MAX) + GAP, left: 28, right },
  ], [left, right, geo.top, geo.bottom]);
  clearRef.current = () => pads[0];
  // The sheet's side edges may slide under the panels, so what lies near them can be brought into the clear.
  const overscroll = useMemo(() => ({ top: 0, bottom: 0, left: left + GAP, right: teamOpen ? INSET + dims.team + GAP : 0 }), [left, teamOpen, dims.team]);

  // The list opening or closing changes the clear area: frame again, unless I have moved the map myself.
  const mounted = useRef(false);
  useEffect(() => {
    if (!mounted.current) { mounted.current = true; return; }
    if (api.current?.untouched()) actions.setMap({ frameKey: getState().map.frameKey + 1 });
  }, [teamOpen]);

  // Keyboard, anywhere on the page: arrows move the map, + and − zoom. (Escape: useMapModel and the panels.)
  useEffect(() => {
    if (!active) return undefined;
    const onKey = (e: KeyboardEvent) => {
      if (e.defaultPrevented || e.metaKey || e.ctrlKey || e.altKey || getState().sheet) return;
      const t = e.target as HTMLElement | null;
      if (t !== document.body && !root.current?.contains(t)) return;
      if (t?.closest?.("input, textarea, select, [contenteditable=\"true\"]")) return;
      const k = e.key;
      const step = e.shiftKey ? 240 : 90;
      const arrow = k === "ArrowLeft" ? [step, 0] : k === "ArrowRight" ? [-step, 0] : k === "ArrowUp" ? [0, step] : k === "ArrowDown" ? [0, -step] : null;
      if (arrow) {
        if (t?.closest?.(".wm-team, .mp-cardslot, [role=radiogroup]")) return; // lists and panels keep their own arrows
        api.current?.panBy(arrow[0], arrow[1]);
      } else if (k === "+" || k === "=") api.current?.zoomBy(1.5);
      else if (k === "-" || k === "_") api.current?.zoomBy(1 / 1.5);
      else return;
      e.preventDefault();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [active]); // eslint-disable-line react-hooks/exhaustive-deps

  const pick = (id: string) => (id === mateId ? actions.setMap({ mate: null }) : openMate(id, rowSel));
  const showTeam = () => { actions.setMap({ team: true }); setList(true); };

  // The panels come before the map in the DOM, so the keyboard reaches them before the many pins; the controls
  // before the long team list.
  const vars = { "--wm-in": `${INSET}px`, "--wm-gap": `${GAP}px`, "--wm-col": `${dims.col}px`, "--wm-team": `${dims.team}px` } as CSSProperties;
  return (
    <div className={cx("scr-map wm", teamOpen && "team-open", dragging && "sliding", panel === "program" && "listing")} ref={root} style={vars}>
      <div className="wm-tl" ref={topRef}>
        <div className="mp-head glass">
          <h1 className="mp-title">Hartă</h1>
          <div className="head-kicker"><Kicker /></div>
        </div>
        {heatOn ? <Legend heat={shown} /> : null}
        {heatOn ? <HeatPill f={forecast} open={panel === "layers"} onOpen={openLayers} /> : null}
      </div>

      <div className="wm-bl mp-cardslot" ref={cardRef}>
        <MapCard m={m} />
      </div>

      <div className="wm-ctrls">
        <div className="mp-layers-wrap">
          <IconButton icon="layers" label="Straturi și ora aglomerației" variant="glass" size={CTRL} iconSize={22} pressed={layersOpen} onClick={openLayers} />
        </div>
        <IconButton icon={target && !coordinator ? "route" : "mapfit"} label={frameLabel} variant="glass" size={CTRL} iconSize={22} onClick={() => reframe(target ? "auto" : "all")} />
        {myPos ? <IconButton icon="locate" label="Centrează pe mine" variant="glass" size={CTRL} iconSize={22} onClick={() => reframe("me")} /> : null}
        <div className="wm-zoom glass" role="group" aria-label="Zoom">
          <button type="button" className="wm-zoom-b" aria-label="Mărește harta" disabled={zoomEdge === 1} onClick={() => api.current?.zoomBy(1.5)}><Icon name="plus" size={20} stroke={2} /></button>
          <button type="button" className="wm-zoom-b" aria-label="Micșorează harta" disabled={zoomEdge === -1} onClick={() => api.current?.zoomBy(1 / 1.5)}><Icon name="minus" size={20} stroke={2} /></button>
        </div>
      </div>

      {teamOpen
        ? <Team m={m} onPick={pick} onClose={() => setList(false)} />
        : <button type="button" className="wm-teambtn glass" aria-label={teamOn ? `Arată lista echipei, ${deN(teamCount, "coleg", "colegi")} în tură` : "Arată echipa pe hartă și lista colegilor"} onClick={showTeam}>
          <Icon name="users" size={20} stroke={1.9} />
          <span>Echipă</span>
          {teamCount ? <span className="n tnum" aria-hidden="true">{teamCount}</span> : null}
        </button>}

      <MapView
        night={scheme === "dark"}
        heat={heatOn ? shown.image : null}
        motion={heatOn ? motion : null}
        me={myPos}
        target={target}
        route={route?.points}
        routeDashed={estimate}
        routes={crewRoutes}
        people={people}
        hotspots={hotspots}
        marks={marks}
        under={under}
        selectedId={mateId}
        reveal={reveal}
        untitled
        declutter
        onPerson={(id) => (id === mateId ? actions.setMap({ mate: null }) : openMate(id, "pin"))}
        onTarget={task ? () => actions.focus(task.id) : undefined}
        onTap={onTap}
        frame={frame}
        frameKey={map.frameKey * 1000 + (placed?.n ?? 0)}
        pad={pads}
        overscroll={overscroll}
        api={api}
        onZoomEdge={setZoomEdge}
        maxFit={0.95}
        minBox={[340, 300]}
        label={label}
      />
    </div>
  );
}

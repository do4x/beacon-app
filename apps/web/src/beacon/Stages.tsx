// The stages on the map, each in its own colour: the outline on the ground and a pin. A stage that plays at the moment
// shown has a strong outline and the artist's name; the others are faint. `lit`: one stage is in front, the rest dim.
import { useMemo, type ReactNode } from "react";
import { hhmm, shortStage, stagesOf } from "../../../../packages/shared/lineup.ts";
import type { Program } from "./program.ts";
import { OUTLINES, RING, stageVars } from "./stages.ts";
import { MAP } from "./MapView.tsx";
import { cx } from "./ui.tsx";

export interface StageView { program: Program | null; at: number; lit?: string | null }
const at10 = (at: number) => Math.floor(at / 10_000) * 10_000;

/** `clear`: nothing is filled, so that the heat under the outlines keeps its colours. */
export function StageAreas({ program, at, lit, clear }: StageView & { clear: boolean }) {
  const t = at10(at), stages = useMemo(() => (program ? stagesOf(program.events, program.pois, t) : []), [program, t]);
  return (
    <svg className={cx("map-shapes st-areas", clear && "clear")} viewBox={`0 0 ${MAP.W} ${MAP.H}`} aria-hidden="true">
      {stages.map(({ poi, current }) => {
        const shape = (k: string) => (OUTLINES[poi.id] ? <polygon className={k} points={OUTLINES[poi.id]} /> : <circle className={k} cx={poi.x!} cy={poi.y!} r={RING} />);
        return <g key={poi.id} className={cx("st", current && "live", lit && (lit === poi.id ? "lit" : "dim"))} style={stageVars(poi.id)}>{shape("glow")}{shape("edge")}{shape("line")}</g>;
      })}
    </svg>
  );
}

export function stageMarks({ program, at, lit }: StageView, onTap: (id: string) => void): { key: string; x: number; y: number; node: ReactNode }[] {
  if (!program) return [];
  return stagesOf(program.events, program.pois, at).map(({ poi, current, next }) => {
    const said = current ? `cântă ${current.artist}, până la ${hhmm(Date.parse(current.ends_at))}` : next ? `urmează ${next.artist} la ${hhmm(Date.parse(next.starts_at))}` : "pauză";
    return { key: `s${poi.id}`, x: poi.x!, y: poi.y!, node: (
      <button type="button" className={cx("st st-pin", current && "live", lit && (lit === poi.id ? "lit" : "dim"))} style={stageVars(poi.id)} aria-label={`${poi.name}: ${said}`} onClick={() => onTap(poi.id)}>
        <i />{current || lit === poi.id ? <span>{current?.artist.includes(shortStage(poi.name)) ? null : <em>{shortStage(poi.name)}</em>}{current ? <b>{current.artist}</b> : null}</span> : null}
      </button>
    ) };
  });
}

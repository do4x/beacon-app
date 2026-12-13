// The cameras' plan on the phone map, in image pixels: what is covered, what is not, the grid, the chosen camera's field.
// Below the pins; the cameras themselves are pins (OpsMap).
import { memo, useMemo } from "react";
import type { MultiPoly, Pt } from "../../../../../packages/shared/cameras/types.ts";
import type { Plan } from "../../../../../packages/shared/cameras/live.ts";
import { COL, REASON, gridOpacity, type CamerasCtl } from "../../lib/useCameras.ts";
import { MAP } from "../MapView.tsx";

const ring = (plan: Plan, r: Pt[]) => `M${r.map((q) => plan.toPx(q[0], q[1]).map((v) => v.toFixed(1)).join(",")).join("L")}Z`;
const pathOf = (plan: Plan, m: MultiPoly) => m.map((p) => p.map((r) => ring(plan, r)).join("")).join("");
const Area = ({ d, color, fill, line = 1.5, dash }: { d: string; color: string; fill: number; line?: number; dash?: string }) =>
  <path d={d} fillRule="evenodd" fill={color} fillOpacity={fill} stroke={color} strokeWidth={line} strokeDasharray={dash} vectorEffect="non-scaling-stroke" />;

export const CamLayer = memo(function CamLayer({ plan, outage, covered, layers, grid, selected, down, cell }: Pick<CamerasCtl, "plan" | "outage" | "covered" | "layers" | "grid" | "selected" | "down" | "cell">) {
  const paths = useMemo(() => plan && {
    edge: plan.scene.contur.map((p) => ring(plan, p[0] as Pt[])).join(""),
    blind: plan.zones.map((z) => ({ id: z.id, dots: REASON[z.motiv]?.pattern === "cam-dots", d: z.poly.map((r) => ring(plan, r)).join("") })),
    obstacles: plan.scene.obstacole.map((o) => ({ id: o.id, tree: o.tip === "copac", d: ring(plan, o.contur as Pt[]) })),
    mounts: plan.scene.puncte_montare.filter((m) => !m.stalp_nou).map((m) => ({ id: m.id, used: m.camere.length > 0, at: plan.toPx(m.x, m.y) })),
  }, [plan]);
  const coveredPath = useMemo(() => (plan ? pathOf(plan, covered) : ""), [plan, covered]);
  const lostPath = useMemo(() => (plan && outage ? pathOf(plan, outage.lost) : ""), [plan, outage]);
  const gridUrl = useMemo(() => grid?.toDataURL() ?? null, [grid]);
  if (!plan || !paths) return null;
  const cam = selected ? plan.byId.get(selected) : null;
  const { coloane, randuri, celula_m: size, celule } = plan.grid;
  const [gx, gy] = plan.toPx(0, randuri * size), [gx1, gy1] = plan.toPx(coloane * size, 0);
  const at = cell == null ? null : celule[cell];
  const square = at && ring(plan, [[at.c * size, at.r * size], [(at.c + 1) * size, at.r * size], [(at.c + 1) * size, (at.r + 1) * size], [at.c * size, (at.r + 1) * size]]);
  return (
    <svg className="map-shapes" viewBox={`0 0 ${MAP.W} ${MAP.H}`} aria-hidden="true">
      <defs>
        <pattern id="op-hatch" width="22" height="22" patternUnits="userSpaceOnUse" patternTransform="rotate(45)"><rect width="22" height="22" fill="#6b6b78" fillOpacity=".34" /><rect width="5" height="22" fill="#d4d4de" fillOpacity=".5" /></pattern>
        <pattern id="op-dots" width="16" height="16" patternUnits="userSpaceOnUse"><rect width="16" height="16" fill="#6b6b78" fillOpacity=".45" /><circle cx="8" cy="8" r="3" fill="#e4e4ec" fillOpacity=".7" /></pattern>
      </defs>
      {/* The illustration is very bright: dimmed, so the plan on top stays readable. */}
      {layers.cams ? <rect x="14" y="14" width={MAP.W - 28} height={MAP.H - 28} fill="#0b0b12" fillOpacity=".5" /> : null}
      {gridUrl ? <image href={gridUrl} x={gx} y={gy} width={gx1 - gx} height={gy1 - gy} opacity={gridOpacity(layers.grid)} preserveAspectRatio="none" /> : null}
      {layers.fov && coveredPath ? <Area d={coveredPath} color={COL.covered} fill={0.36} /> : null}
      {lostPath ? <Area d={lostPath} color={COL.bad} fill={0.6} /> : null}
      {layers.blind ? paths.blind.map((z) => <path key={z.id} d={z.d} fillRule="evenodd" fill={`url(#${z.dots ? "op-dots" : "op-hatch"})`} />) : null}
      {layers.obstacles ? paths.obstacles.map((o) => <Area key={o.id} d={o.d} color={o.tree ? "#22a052" : "#cfcfd8"} fill={o.tree ? 0.2 : 0.35} line={1} />) : null}
      {layers.mounts ? paths.mounts.map((m) => <circle key={m.id} cx={m.at[0]} cy={m.at[1]} r={9} fill={m.used ? COL.camera : "#fff"} stroke={COL.edge} strokeWidth="3" />) : null}
      {layers.cams ? <path d={paths.edge} fill="none" stroke="#fff" strokeOpacity=".9" strokeWidth="2" strokeDasharray="6 5" vectorEffect="non-scaling-stroke" /> : null}
      {cam ? <>
        <Area d={pathOf(plan, cam.teoretic)} color={down.has(cam.id) ? COL.bad : COL.selected} fill={0} line={1.2} dash="3 6" />
        {down.has(cam.id) ? null : <Area d={pathOf(plan, cam.vizibil)} color={COL.selected} fill={0.28} line={2.5} />}
      </> : null}
      {square ? <Area d={square} color="#ffffff" fill={0.2} line={3} /> : null}
    </svg>
  );
});

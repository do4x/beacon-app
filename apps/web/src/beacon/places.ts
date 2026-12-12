// Places on the festival map (image pixels).
import { DEFAULT_PX_TO_M, distancePx, zoneForPoint } from "../../../../packages/shared/geo.ts";
import { getState } from "./store.ts";
import type { Point } from "./types.ts";

export const zoneAt = (p: Point | null | undefined) => (p ? zoneForPoint(p.x, p.y, getState().zones) : null);
/** Straight distance in metres. */
export const metres = (a: Point | null | undefined, b: Point | null | undefined) => (a && b ? distancePx(a, b) * DEFAULT_PX_TO_M : null);

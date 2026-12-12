// Client for the crowd prediction server (beacon-model/predictie/server.py, LightGBM). Optional: when it is not
// running, the app works as before and the heatmap falls back to data/cameras/snapshot.json.
import type { SnapshotFile } from "../../../packages/shared/cameras/heatmap.ts";
import { now } from "./clock.ts";
import { env } from "./env.ts";

/** A forecast in the snapshot.json format, without the camera polygons (the browser already has them). */
export type Forecast = SnapshotFile;
export interface ForecastStatus {
  acum: string;
  max_zile: number;
  nopti: { noapte_id: string; data: string; nume: string; deschidere: string; inchidere: string }[];
}
export class ForecastError extends Error {
  status: number;
  constructor(status: number, message: string) { super(message); this.status = status; }
}

/** The app's clock as local festival time, "2026-08-15T22:30" (the prediction server has no time zones). */
export const localNow = () =>
  new Intl.DateTimeFormat("sv-SE", { timeZone: "Europe/Bucharest", dateStyle: "short", timeStyle: "short" }).format(now()).replace(" ", "T");

async function get<T>(path: string, params: Record<string, string>): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${env.forecastUrl}${path}?${new URLSearchParams({ ...params, acum: localNow() })}`, { signal: AbortSignal.timeout(8000) });
  } catch {
    throw new ForecastError(503, "Predicții indisponibile: serverul de predicții nu rulează (npm run predict).");
  }
  const body = (await res.json().catch(() => null)) as (T & { eroare?: string }) | null;
  if (!res.ok || !body) throw new ForecastError(res.status === 400 ? 400 : 502, body?.eroare ?? "Răspuns invalid de la serverul de predicții");
  return body;
}

/** plus = minutes from now (0 = what the cameras see now); ts = exact local time. */
export const getForecast = (at: { plus: number } | { ts: string }) =>
  get<Forecast>("/heatmap", { geometrie: "0", ...("ts" in at ? { ts: at.ts } : { plus: String(at.plus) }) });
export const getForecastStatus = () => get<ForecastStatus>("/stare", {});

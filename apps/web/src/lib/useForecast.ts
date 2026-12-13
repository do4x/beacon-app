// Time control of the crowd heatmap: now, +10 / +20 / +30 min, or any hour of a festival night up to 14 days ahead.
// Data: /api/cameras/forecast (the LightGBM prediction server); without it only the snapshot file is shown.
import { useEffect, useMemo, useState } from "react";
import type { SnapshotCamera, SnapshotFile } from "../../../../packages/shared/cameras/heatmap.ts";
import { api } from "./api.ts";

type When = { plus: number } | { ts: string };
export interface Night { noapte_id: string; data: string; nume: string; deschidere: string; inchidere: string }
/** Forecasts come without the camera polygons. */
type ForecastFile = Omit<SnapshotFile, "camere"> & { camere: Omit<SnapshotCamera, "camp_vizual_detinut" | "camp_vizual_detinut_complet">[] };

export const STEP_MIN = 10;
const REFRESH_MS = 30_000;
// Festival-local times without a zone ("2026-08-15T22:30"): do the arithmetic as if they were UTC.
export const ms = (t: string) => Date.parse(`${t}:00Z`);
export const addMin = (t: string, min: number) => new Date(ms(t) + min * 60_000).toISOString().slice(0, 16);
export const firstStep = (n: Night) => addMin(n.deschidere, (STEP_MIN - (Number(n.deschidere.slice(14, 16)) % STEP_MIN)) % STEP_MIN);
const SOURCE = { live: "din camere", "live+plan": "din camere și program", plan: "din program și bilete" };

/** Anything that is not a camera reading. */
export const isForecast = (s: SnapshotFile) => !!s.predictie && (s.predictie.orizont_min > 0 || s.predictie.sursa !== "live");

/** "măsurat din camere", "predicție din program și bilete". */
export const snapSource = (s: SnapshotFile) => (s.predictie ? `${isForecast(s) ? "predicție" : "măsurat"} ${SOURCE[s.predictie.sursa]}` : "din camere");

export type ForecastCtl = ReturnType<typeof useForecast>;
export function useForecast(enabled: boolean, base: SnapshotFile | null) {
  const [when, setWhen] = useState<When>({ plus: 0 });
  const [data, setData] = useState<ForecastFile | null>(null);
  const [nights, setNights] = useState<Night[]>([]);
  const [now, setNow] = useState<string | null>(null); // the server's clock (the demo night), not the browser's
  const [err, setErr] = useState<string | null>(null);
  const [got, setGot] = useState<When | null>(null); // the moment `data` or `err` is about

  useEffect(() => {
    if (!enabled) return;
    let off = false;
    const q = "ts" in when ? `ts=${when.ts}` : `plus=${when.plus}`;
    const load = () => {
      api<{ acum: string; nopti: Night[] }>("/api/cameras/forecast/status").then((s) => { if (!off) { setNights(s.nopti); setNow(s.acum); } }, () => {});
      api<ForecastFile>(`/api/cameras/forecast?${q}`).then(
        (d) => { if (!off) { setData(d); setErr(null); setGot(when); } },
        (e) => { if (!off) { setData(null); setErr((e as Error).message); setGot(when); } },
      );
    };
    const first = setTimeout(load, 150); // the slider fires on every step
    const timer = setInterval(load, REFRESH_MS);
    return () => { off = true; clearTimeout(first); clearInterval(timer); };
  }, [enabled, when]);

  const snap = useMemo<SnapshotFile | null>(() => {
    if (!base || !data) return null;
    const by = new Map(base.camere.map((c) => [c.camera_id, c]));
    const camere = data.camere.flatMap((c) => {
      const b = by.get(c.camera_id);
      return b ? [{ ...c, camp_vizual_detinut: b.camp_vizual_detinut, camp_vizual_detinut_complet: b.camp_vizual_detinut_complet }] : [];
    });
    return { ...data, camere };
  }, [base, data]);
  const moved = !("plus" in when) || when.plus !== 0;
  return {
    when, setWhen, snap, nights, now, err,
    /** Another moment than now was chosen. */
    moved,
    /** There is nothing to show for it. */
    missing: moved && !!err,
    /** The answer for the chosen moment is on its way. */
    busy: enabled && got !== when,
    /** The hour of the recorded snapshot, shown for "now" when the prediction server does not answer. */
    recorded: base?.ts ?? null,
  };
}

/** The moment shown, the night it belongs to, and how to change it. */
export function timeControl({ when, setWhen, nights, now }: ForecastCtl) {
  const plus = "plus" in when ? when.plus : null;
  const ts = "ts" in when ? when.ts : now && addMin(now, when.plus);
  const nightAt = (t: string | null) => (t ? nights.find((n) => n.deschidere <= t && t <= n.inchidere) ?? null : null);
  const night = nightAt(ts);
  const tonight = nightAt(now); // the night in progress; selected by default, and picking it goes back to "Acum"
  const pick = (n: Night) => { if (n === tonight) return setWhen({ plus: 0 }); const peak = `${n.data}T22:30`; setWhen({ ts: peak >= firstStep(n) && peak <= n.inchidere ? peak : firstStep(n) }); };
  return { plus, ts, night, tonight, pick };
}

/** The hours of a night, every 10 minutes. `from`: start with this moment (tonight starts now). */
export function hourSteps(n: Night, from: string | null) {
  const steps = from ? [from] : [];
  for (let t = firstStep(n); t <= n.inchidere; t = addMin(t, STEP_MIN)) if (!from || t > from) steps.push(t);
  return steps;
}

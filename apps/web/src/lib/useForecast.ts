// Time control of the crowd heatmap: now, +10 / +20 / +30 min, or any hour of a festival night up to 14 days ahead.
// Data: /api/cameras/forecast (the LightGBM prediction server); without it only the snapshot file is shown.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import type { SnapshotCamera, SnapshotFile } from "../../../../packages/shared/cameras/heatmap.ts";
import { api } from "./api.ts";

export type When = { plus: number } | { ts: string };
export interface Night { noapte_id: string; data: string; nume: string; deschidere: string; inchidere: string }
/** Forecasts come without the camera polygons. */
export type ForecastFile = Omit<SnapshotFile, "camere"> & { camere: Omit<SnapshotCamera, "camp_vizual_detinut" | "camp_vizual_detinut_complet">[] };

const keyOf = (w: When) => ("ts" in w ? `ts=${w.ts}` : `plus=${w.plus}`);
export const STEP_MIN = 10;
const REFRESH_MS = 30_000;
const FRESH_MS = 120_000; // hours loaded ahead are asked for again after this
const AT_ONCE = 4;
const KEEP = 150;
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

  // Hours loaded ahead (`warm`): choosing one of them needs no waiting.
  const store = useRef(new Map<string, { file: ForecastFile; at: number }>());
  const load = useCallback((q: string) => api<ForecastFile>(`/api/cameras/forecast?${q}`).then((file) => { const all = store.current; all.delete(q); all.set(q, { file, at: Date.now() }); if (all.size > KEEP) all.delete(all.keys().next().value!); return file; }), []);

  useEffect(() => {
    if (!enabled) return;
    let off = false;
    const q = keyOf(when), kept = store.current.get(q);
    if (kept) { setData(kept.file); setErr(null); setGot(when); }
    const update = () => {
      api<{ acum: string; nopti: Night[] }>("/api/cameras/forecast/status").then((s) => { if (!off) { setNights(s.nopti); setNow(s.acum); } }, () => {});
      load(q).then(
        (d) => { if (!off) { setData(d); setErr(null); setGot(when); } },
        (e) => { if (!off) { setData(null); setErr((e as Error).message); setGot(when); } },
      );
    };
    const first = setTimeout(update, kept ? 600 : 150); // the slider fires on every step
    const timer = setInterval(update, REFRESH_MS);
    return () => { off = true; clearTimeout(first); clearInterval(timer); };
  }, [enabled, when, load]);

  /** The loaded forecast of a moment, if any. */
  const peek = useCallback((w: When) => store.current.get(keyOf(w))?.file ?? null, []);
  /** Loads these moments in the background, a few at a time; `each` gets every one of them. Returns what stops it. */
  const warm = useCallback((list: When[], each: (f: ForecastFile) => void) => {
    let off = false;
    const todo = list.map(keyOf);
    const next = async () => {
      for (let q = todo.shift(); q && !off; q = todo.shift()) {
        const kept = store.current.get(q);
        const file = kept && Date.now() - kept.at < FRESH_MS ? kept.file : await load(q).catch(() => kept?.file ?? null);
        if (file && !off) { each(file); await new Promise((r) => setTimeout(r)); }
      }
    };
    for (let i = 0; i < AT_ONCE; i++) void next();
    return () => { off = true; };
  }, [load]);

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
    when, setWhen, snap,
    /** The same moment as it was received, without the camera polygons. */
    file: data,
    nights, now, err, peek, warm,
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

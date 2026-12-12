// Time control of the crowd heatmap: now, +10 / +20 / +30 min, or any hour of a festival night up to 14 days ahead.
// Data: /api/cameras/forecast (the LightGBM prediction server); without it only the snapshot file is shown.
import { useEffect, useMemo, useState } from "react";
import type { SnapshotCamera, SnapshotFile } from "../../../../packages/shared/cameras/heatmap.ts";
import { api } from "../lib/api.ts";

type When = { plus: number } | { ts: string };
interface Night { noapte_id: string; data: string; nume: string; deschidere: string; inchidere: string }
/** Forecasts come without the camera polygons. */
type ForecastFile = Omit<SnapshotFile, "camere"> & { camere: Omit<SnapshotCamera, "camp_vizual_detinut" | "camp_vizual_detinut_complet">[] };

const STEP_MIN = 10, REFRESH_MS = 30_000;
// Festival-local times without a zone ("2026-08-15T22:30"): do the arithmetic as if they were UTC.
const ms = (t: string) => Date.parse(`${t}:00Z`);
const addMin = (t: string, min: number) => new Date(ms(t) + min * 60_000).toISOString().slice(0, 16);
const firstStep = (n: Night) => addMin(n.deschidere, (STEP_MIN - (Number(n.deschidere.slice(14, 16)) % STEP_MIN)) % STEP_MIN);
const SOURCE = { live: "din camere", "live+plan": "din camere și program", plan: "din program și bilete" };

/** Anything that is not a camera reading. */
export const isForecast = (s: SnapshotFile) => !!s.predictie && (s.predictie.orizont_min > 0 || s.predictie.sursa !== "live");
export const snapLabel = (s: SnapshotFile) => `${isForecast(s) ? "predicție" : "camere"} ${s.ts.slice(11, 16)}`;

export type ForecastCtl = ReturnType<typeof useForecast>;
export function useForecast(enabled: boolean, base: SnapshotFile | null) {
  const [when, setWhen] = useState<When>({ plus: 0 });
  const [data, setData] = useState<ForecastFile | null>(null);
  const [nights, setNights] = useState<Night[]>([]);
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let off = false;
    const q = "ts" in when ? `ts=${when.ts}` : `plus=${when.plus}`;
    const load = () => {
      api<{ nopti: Night[] }>("/api/cameras/forecast/status").then((s) => { if (!off) setNights(s.nopti); }, () => {});
      api<ForecastFile>(`/api/cameras/forecast?${q}`).then(
        (d) => { if (!off) { setData(d); setErr(null); } },
        (e) => { if (!off) { setData(null); setErr((e as Error).message); } },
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
  return { when, setWhen, snap, nights, err };
}

export function ForecastBar({ f }: { f: ForecastCtl }) {
  const { when, setWhen, nights, snap, err } = f;
  const ts = "ts" in when ? when.ts : null;
  const plus = "plus" in when ? when.plus : null;
  const night = ts ? nights.find((n) => n.deschidere <= ts && ts <= n.inchidere) ?? null : null;
  const pick = (n: Night) => { const peak = `${n.data}T22:30`; setWhen({ ts: peak >= firstStep(n) && peak <= n.inchidere ? peak : firstStep(n) }); };
  return (
    <div className="flex w-full flex-wrap items-center gap-1.5 border-t border-white/10 pt-1.5">
      <span className="px-1 text-white/55">Aglomerație</span>
      {[0, 10, 20, 30].map((m) => (
        <button key={m} aria-pressed={plus === m} onClick={() => setWhen({ plus: m })}
          className={`rounded-full border px-2.5 py-1 font-medium ${plus === m ? "border-pink bg-pink/25 text-white" : "border-white/15 text-white/60 hover:text-white"}`}>{m ? `+${m} min` : "Acum"}</button>
      ))}
      {nights.length > 0 && (
        <select aria-label="Seara prezisă" value={night?.noapte_id ?? ""} className="max-w-52 rounded-full border border-white/15 bg-night px-2 py-1 text-white"
          onChange={(e) => { const n = nights.find((x) => x.noapte_id === e.target.value); if (n) pick(n); else setWhen({ plus: 0 }); }}>
          <option value="">altă seară / oră…</option>
          {nights.map((n) => <option key={n.noapte_id} value={n.noapte_id}>{n.data.slice(8)}.{n.data.slice(5, 7)} · {n.nume}</option>)}
        </select>
      )}
      {night && ts && (
        <label className="flex min-w-48 flex-1 items-center gap-2">
          <input type="range" aria-label="Ora prezisă" className="min-w-0 flex-1" min={0} max={Math.floor((ms(night.inchidere) - ms(firstStep(night))) / 60_000 / STEP_MIN)}
            value={Math.max(0, Math.round((ms(ts) - ms(firstStep(night))) / 60_000 / STEP_MIN))}
            onChange={(e) => setWhen({ ts: addMin(firstStep(night), Number(e.target.value) * STEP_MIN) })} />
          <b className="font-mono">{ts.slice(11)}</b>
        </label>
      )}
      {err ? <span className="px-1 text-red-300">{err}</span>
        : snap?.predictie && <span className="px-1 text-white/55">{isForecast(snap) ? "predicție" : "măsurat"} {SOURCE[snap.predictie.sursa]} · simulat</span>}
    </div>
  );
}

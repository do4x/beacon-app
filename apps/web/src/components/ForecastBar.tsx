// Time control of the crowd heatmap: now, +10 / +20 / +30 min, or any hour of a festival night up to 14 days ahead.
// Data: /api/cameras/forecast (the LightGBM prediction server); without it only the snapshot file is shown.
import { useEffect, useMemo, useState } from "react";
import type { SnapshotCamera, SnapshotFile } from "../../../../packages/shared/cameras/heatmap.ts";
import { api } from "../lib/api.ts";
import { Chip } from "./ui.tsx";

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
  const [now, setNow] = useState<string | null>(null); // the server's clock (the demo night), not the browser's
  const [err, setErr] = useState<string | null>(null);

  useEffect(() => {
    if (!enabled) return;
    let off = false;
    const q = "ts" in when ? `ts=${when.ts}` : `plus=${when.plus}`;
    const load = () => {
      api<{ acum: string; nopti: Night[] }>("/api/cameras/forecast/status").then((s) => { if (!off) { setNights(s.nopti); setNow(s.acum); } }, () => {});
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
  return { when, setWhen, snap, nights, now, err };
}

export function ForecastBar({ f }: { f: ForecastCtl }) {
  const { when, setWhen, nights, now, snap, err } = f;
  const plus = "plus" in when ? when.plus : null;
  const ts = "ts" in when ? when.ts : now && addMin(now, when.plus);
  const nightAt = (t: string | null) => (t ? nights.find((n) => n.deschidere <= t && t <= n.inchidere) ?? null : null);
  const night = nightAt(ts);
  const tonight = nightAt(now); // the night in progress; selected by default, and picking it goes back to "Acum"
  const pick = (n: Night) => { if (n === tonight) return setWhen({ plus: 0 }); const peak = `${n.data}T22:30`; setWhen({ ts: peak >= firstStep(n) && peak <= n.inchidere ? peak : firstStep(n) }); };
  return (
    <div className="flex w-full flex-wrap items-center gap-1 border-t border-line pt-1.5 text-[13px]">
      {[0, 10, 20, 30].map((m) => (
        <Chip key={m} on={plus === m} onClick={() => setWhen({ plus: m })}>{m ? `+${m} min` : "Acum"}</Chip>
      ))}
      {nights.length > 0 && (
        <select aria-label="Seara prezisă" value={night?.noapte_id ?? ""} className="h-8 max-w-52 rounded-full bg-sunk px-3 font-semibold text-fg"
          onChange={(e) => { const n = nights.find((x) => x.noapte_id === e.target.value); if (n) pick(n); else setWhen({ plus: 0 }); }}>
          {!night && <option value="">Altă seară…</option>}
          {nights.map((n) => <option key={n.noapte_id} value={n.noapte_id}>{n.data.slice(8)}.{n.data.slice(5, 7)} · {n.nume}</option>)}
        </select>
      )}
      {night && ts && (
        <label className="flex min-w-48 flex-1 items-center gap-2">
          <input type="range" aria-label="Ora prezisă" className="min-w-0 flex-1 accent-accent" min={0} max={Math.floor((ms(night.inchidere) - ms(firstStep(night))) / 60_000 / STEP_MIN)}
            value={Math.max(0, Math.round((ms(ts) - ms(firstStep(night))) / 60_000 / STEP_MIN))}
            onChange={(e) => setWhen({ ts: addMin(firstStep(night), Number(e.target.value) * STEP_MIN) })} />
          <b className="tabular-nums">{ts.slice(11)}</b>
        </label>
      )}
      {err ? <span className="px-1 text-critical-text">{err}</span>
        : snap?.predictie && <span className="px-1 text-fg3">{isForecast(snap) ? "predicție" : "măsurat"} {SOURCE[snap.predictie.sursa]} · simulat</span>}
    </div>
  );
}

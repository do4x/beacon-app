// Time control of the crowd heatmap in the app's map: now, +10 / +20 / +30 min, or any hour of a festival night.
import { STEP_MIN, addMin, firstStep, ms, timeControl, type ForecastCtl } from "../lib/useForecast.ts";
import { Chip } from "./ui.tsx";

export function ForecastBar({ f }: { f: ForecastCtl }) {
  const { setWhen, nights, err } = f;
  const { plus, ts, night, pick } = timeControl(f);
  return (
    <div className="flex flex-wrap items-center gap-1 text-[13px]">
      {[0, 10, 20, 30].map((m) => (
        <Chip key={m} on={plus === m} onClick={() => setWhen({ plus: m })}>{m ? `+${m} min` : "Acum"}</Chip>
      ))}
      {nights.length > 0 && (
        <select aria-label="Seara prezisă" value={night?.noapte_id ?? ""} className="h-8 max-w-60 rounded-full bg-sunk px-3 font-semibold text-fg"
          onChange={(e) => { const n = nights.find((x) => x.noapte_id === e.target.value); if (n) pick(n); else setWhen({ plus: 0 }); }}>
          {!night && <option value="">Altă seară…</option>}
          {nights.map((n) => <option key={n.noapte_id} value={n.noapte_id}>{n.data.slice(8)}.{n.data.slice(5, 7)} · {n.nume}</option>)}
        </select>
      )}
      {night && ts && (
        <label className="flex min-w-44 flex-1 items-center gap-2 px-1.5">
          <input type="range" aria-label="Ora prezisă" className="min-w-0 flex-1 accent-ink" min={0} max={Math.floor((ms(night.inchidere) - ms(firstStep(night))) / 60_000 / STEP_MIN)}
            value={Math.max(0, Math.round((ms(ts) - ms(firstStep(night))) / 60_000 / STEP_MIN))}
            onChange={(e) => setWhen({ ts: addMin(firstStep(night), Number(e.target.value) * STEP_MIN) })} />
          <b className="font-semibold tabular-nums">{ts.slice(11)}</b>
        </label>
      )}
      {err && <span className="px-1 text-critical-text">{err}</span>}
    </div>
  );
}

// Always-visible lineup strip: one card per stage with the act on now (start–end + progress) and the next acts.
// Click a card for the artist details. MOCK schedule (data/events.json) + artist pool (artists/artisti_pool.json).
import { useEffect, useMemo, useState } from "react";
import { ARTIST_TYPE, buildLineup, duration, hhmm, inTime, stageColor, type StageLineup, type StageSlot } from "../../../../packages/shared/lineup.ts";
import type { LineupData } from "../lib/useLineup.ts";
import { Icon } from "./Icon.tsx";
import { Button, IconButton, Tag } from "./ui.tsx";

export function LineupStrip({ data, now, onFocus, select }: {
  data: LineupData | null; now: number; onFocus: (p: { x: number; y: number }) => void;
  /** Open a stage's dialog from outside (a click on the stage on the map). */
  select?: { stageId: string; at: number } | null;
}) {
  const minute = Math.floor(now / 15_000); // the strip only needs to move every 15 s
  const lineup = useMemo(() => (data ? buildLineup(data.events, data.pois, data.artists, now) : []), [data, minute]); // eslint-disable-line react-hooks/exhaustive-deps
  const [open, setOpen] = useState<{ stageId: string; slot: StageSlot } | null>(null);
  const openStage = open ? lineup.find((l) => l.stage.id === open.stageId) ?? null : null;
  useEffect(() => {
    if (!select) return;
    const l = lineup.find((x) => x.stage.id === select.stageId);
    const slot = l?.current ?? l?.upcoming[0];
    if (slot) setOpen({ stageId: select.stageId, slot });
  }, [select]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <section aria-label="Program pe scene" className="flex shrink-0 items-stretch gap-2 px-3 pb-3">
      <div className="hidden w-[92px] shrink-0 flex-col justify-center gap-1.5 pl-2 sm:flex">
        <p className="t-eyebrow flex items-center gap-1.5 text-fg3"><Icon name="music" size={14} />Pe scene</p>
        <Tag tone="warn" title="Program fictiv pentru demo (data/events.json)">Demo</Tag>
      </div>
      <div className="flex min-w-0 flex-1 snap-x gap-2 overflow-x-auto pb-0.5 [scrollbar-width:thin]">
        {!data && <p className="flex h-[84px] items-center px-3 text-xs text-fg3">Se încarcă programul…</p>}
        {data && lineup.length === 0 && <p className="flex h-[84px] items-center px-3 text-xs text-fg3">Niciun concert în următoarele 24 de ore.</p>}
        {lineup.map((l) => <StageCard key={l.stage.id} l={l} now={now} onOpen={(slot) => setOpen({ stageId: l.stage.id, slot })} />)}
      </div>
      {open && (
        <ArtistDialog slot={open.slot} stage={openStage} now={now} onClose={() => setOpen(null)}
          onPick={(slot) => setOpen({ stageId: open.stageId, slot })}
          onFocus={openStage?.stage.x != null && openStage.stage.y != null ? () => { onFocus({ x: openStage.stage.x!, y: openStage.stage.y! }); setOpen(null); } : undefined} />
      )}
    </section>
  );
}

function StageCard({ l, now, onOpen }: { l: StageLineup; now: number; onOpen: (s: StageSlot) => void }) {
  const main = l.current ?? l.upcoming[0];
  const next = l.current ? l.upcoming.slice(0, 2) : l.upcoming.slice(1, 3);
  if (!main) return null;
  const color = stageColor(l.stage.id);
  return (
    <div className="flex w-[250px] shrink-0 snap-start flex-col rounded-[20px] border border-l-4 border-line bg-surface px-3.5 py-2.5" style={{ borderLeftColor: color }}>
      <p className="flex min-w-0 items-center gap-1.5">
        <StageTag name={l.stage.name} color={color} />
        {l.current ? <span className="ml-auto flex shrink-0 items-center gap-1 text-[10px] font-bold text-critical-text"><span className="h-2 w-2 animate-pulse rounded-full bg-critical" />LIVE</span>
          : <span className="ml-auto shrink-0 text-fg3"><Icon name="clock" size={12} /></span>}
      </p>
      <button onClick={() => onOpen(main)} className="mt-1 min-w-0 text-left hover:text-accent">
        <p className="truncate text-[15px] font-bold leading-5">{main.event.artist}</p>
        <p className="text-xs text-fg2">
          {hhmm(main.start)}–{hhmm(main.end)}
          <span className="text-fg3"> · {l.current ? `mai are ${duration(main.end - now)}` : `pauză, începe ${inTime(main.start, now)}`}</span>
        </p>
      </button>
      {l.current && <div className="mt-1.5 h-1 overflow-hidden rounded-full bg-sunk"><div className="h-full rounded-full" style={{ width: `${l.progress * 100}%`, background: color }} /></div>}
      <p className="mt-1.5 truncate text-[11.5px] text-fg3">
        {next.length ? <>Urmează: {next.map((s, i) => (
          <span key={s.event.id}>{i > 0 && " · "}<button onClick={() => onOpen(s)} className="font-semibold text-fg2 hover:text-accent">{s.event.artist}</button> {hhmm(s.start)}</span>
        ))}</> : "Ultimul set în seara asta"}
      </p>
    </div>
  );
}

function ArtistDialog({ slot, stage, now, onClose, onPick, onFocus }: {
  slot: StageSlot; stage: StageLineup | null; now: number; onClose: () => void; onPick: (s: StageSlot) => void; onFocus?: () => void;
}) {
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => { if (e.key === "Escape") onClose(); };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);
  const e = slot.event;
  const live = slot.start <= now && now < slot.end;
  const done = slot.end <= now;
  const rest = stage ? [stage.current, ...stage.upcoming].filter((s): s is StageSlot => !!s) : [];
  const info = slot.info;
  const color = stageColor(e.venue_poi_id);
  const facts: [string, string][] = [
    ["Scena", stage?.stage.name ?? e.venue_poi_id],
    ["Start", hhmm(slot.start)],
    ["Final", hhmm(slot.end)],
    ["Durată", duration(slot.end - slot.start)],
    ["Gen", info?.gen_muzical ?? e.genre ?? "—"],
    ...(info?.tip ? [["Tip", ARTIST_TYPE[info.tip] ?? info.tip] as [string, string]] : []),
    ...(info?.tara ? [["Țara", info.tara] as [string, string]] : []),
    ...(info?.artist_popularitate != null ? [["Popularitate", `${info.artist_popularitate} / 100`] as [string, string]] : []),
    ...(info?.varsta_medie_public != null ? [["Vârsta medie public", `${info.varsta_medie_public} ani`] as [string, string]] : []),
  ];
  return (
    <div className="fixed inset-0 z-[3000] grid place-items-end bg-black/40 sm:place-items-center" onClick={onClose}>
      <div role="dialog" aria-modal="true" aria-label={e.artist} onClick={(ev) => ev.stopPropagation()}
        className="rise max-h-[85vh] w-full overflow-y-auto rounded-t-[26px] border border-t-4 border-line bg-surface p-5 sm:w-[420px] sm:rounded-[26px]" style={{ borderTopColor: color }}>
        <div className="flex items-start gap-3">
          <div className="min-w-0 flex-1">
            <div className="mb-1 flex flex-wrap gap-1.5">
              {live ? <Tag tone="critical" solid>Live acum</Tag> : done ? <Tag>Terminat</Tag> : <Tag tone="accent">Începe {inTime(slot.start, now)}</Tag>}
              <StageTag name={stage?.stage.name ?? e.venue_poi_id} color={color} />
              <Tag tone="warn" title="Date fictive pentru demo">Date demo</Tag>
            </div>
            <h3 className="t-display truncate">{e.artist}</h3>
            {e.title !== e.artist && <p className="text-[13px] text-fg2">{e.title}</p>}
          </div>
          <IconButton name="close" label="Închide" onClick={onClose} />
        </div>
        {live && <div className="mt-3 h-1.5 overflow-hidden rounded-full bg-sunk"><div className="h-full rounded-full" style={{ width: `${((now - slot.start) / (slot.end - slot.start)) * 100}%`, background: color }} /></div>}
        <dl className="mt-4 grid grid-cols-2 gap-x-4 gap-y-2.5">
          {facts.map(([k, v]) => <div key={k}><dt className="t-eyebrow text-fg3">{k}</dt><dd className="text-[14px] font-semibold">{v}</dd></div>)}
        </dl>
        {e.description && <p className="mt-4 text-[12.5px] text-fg3">{e.description}{info?.fictiv ? " Artist fictiv." : info ? " Cifre estimate." : ""}</p>}
        {rest.length > 1 && (
          <>
            <p className="t-eyebrow mt-5 text-fg3">În seara asta pe {stage!.stage.name}</p>
            <ul className="mt-2 divide-y divide-line">
              {rest.map((s) => (
                <li key={s.event.id}>
                  <button onClick={() => onPick(s)} className={`flex w-full items-center gap-3 py-2 text-left hover:text-accent ${s.event.id === e.id ? "text-accent" : ""}`}>
                    <span className="w-[92px] shrink-0 text-xs tabular-nums text-fg3">{hhmm(s.start)}–{hhmm(s.end)}</span>
                    <span className="min-w-0 flex-1 truncate font-semibold">{s.event.artist}</span>
                    {s.start <= now && now < s.end && <span className="h-2 w-2 rounded-full" style={{ background: color }} />}
                  </button>
                </li>
              ))}
            </ul>
          </>
        )}
        {onFocus && <Button variant="soft" icon="pin" className="mt-5 w-full justify-center" onClick={onFocus}>Arată scena pe hartă</Button>}
      </div>
    </div>
  );
}

/** Stage name on the stage's colour (tinted pill + solid dot, readable in light and dark). */
export function StageTag({ name, color }: { name: string; color: string }) {
  return (
    <span className="inline-flex min-w-0 items-center gap-1.5 rounded-full px-2 py-0.5 text-[11px] font-bold text-fg" style={{ background: `${color}2e` }}>
      <span className="h-2 w-2 shrink-0 rounded-full" style={{ background: color }} />
      <span className="truncate">{name}</span>
    </span>
  );
}

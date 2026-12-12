// Always-visible lineup strip (same as the web dashboard): one card per stage, act on now + next acts.
// Tap a card for the artist details. MOCK schedule (data/events.json) + artist pool (artists/artisti_pool.json).
import { useEffect, useMemo, useState } from "react";
import { Modal, Pressable, ScrollView, View } from "react-native";
import { useSafeAreaInsets } from "react-native-safe-area-context";
import type { EventItem, Poi } from "../../../../packages/shared/types.ts";
import { ARTIST_TYPE, buildLineup, duration, hhmm, inTime, stageColor, type ArtistInfo, type StageLineup, type StageSlot } from "../../../../packages/shared/lineup.ts";
import { api } from "../lib/api.ts";
import { C } from "../theme.ts";
import { Btn, Pill, T } from "./ui.tsx";

function useLineupData() {
  const [data, setData] = useState<{ events: EventItem[]; pois: Poi[]; artists: ArtistInfo[] } | null>(null);
  useEffect(() => {
    let alive = true;
    let timer: ReturnType<typeof setTimeout> | undefined;
    const load = () => Promise.all([api<EventItem[]>("/api/events"), api<Poi[]>("/api/pois"), api<ArtistInfo[]>("/api/artists").catch(() => [])])
      .then(([events, pois, artists]) => { if (alive) setData({ events, pois, artists }); })
      .catch(() => { if (alive) timer = setTimeout(load, 5000); });
    load();
    return () => { alive = false; clearTimeout(timer); };
  }, []);
  return data;
}

export function LineupStrip({ now, onFocus, select }: {
  now: number; onFocus: (p: { x: number; y: number }) => void;
  /** Open a stage's sheet from outside (a tap on the stage on the map). */
  select?: { stageId: string; at: number } | null;
}) {
  const data = useLineupData();
  const step = Math.floor(now / 15_000);
  const lineup = useMemo(() => (data ? buildLineup(data.events, data.pois, data.artists, now) : []), [data, step]); // eslint-disable-line react-hooks/exhaustive-deps
  const [open, setOpen] = useState<{ stageId: string; slot: StageSlot } | null>(null);
  const openStage = open ? lineup.find((l) => l.stage.id === open.stageId) ?? null : null;
  useEffect(() => {
    if (!select) return;
    const l = lineup.find((x) => x.stage.id === select.stageId);
    const slot = l?.current ?? l?.upcoming[0];
    if (slot) setOpen({ stageId: select.stageId, slot });
  }, [select]); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <View style={{ backgroundColor: C.night2, borderBottomWidth: 1, borderColor: C.line, paddingVertical: 8 }}>
      <ScrollView horizontal showsHorizontalScrollIndicator={false} snapToInterval={218} decelerationRate="fast" contentContainerStyle={{ gap: 8, paddingHorizontal: 12 }}>
        {!data && <T dim size={12} style={{ paddingVertical: 20 }}>Se încarcă programul…</T>}
        {data && lineup.length === 0 && <T dim size={12} style={{ paddingVertical: 20 }}>Niciun concert în următoarele 24 de ore.</T>}
        {lineup.map((l) => <StageCard key={l.stage.id} l={l} now={now} onOpen={(slot) => setOpen({ stageId: l.stage.id, slot })} />)}
      </ScrollView>
      {open && (
        <ArtistSheet slot={open.slot} stage={openStage} now={now} onClose={() => setOpen(null)} onPick={(slot) => setOpen({ stageId: open.stageId, slot })}
          onFocus={openStage?.stage.x != null && openStage.stage.y != null ? () => { onFocus({ x: openStage.stage.x!, y: openStage.stage.y! }); setOpen(null); } : undefined} />
      )}
    </View>
  );
}

function StageCard({ l, now, onOpen }: { l: StageLineup; now: number; onOpen: (s: StageSlot) => void }) {
  const main = l.current ?? l.upcoming[0];
  if (!main) return null;
  const next = l.current ? l.upcoming[0] : l.upcoming[1];
  const color = stageColor(l.stage.id);
  return (
    <Pressable onPress={() => onOpen(main)} style={{ width: 210, backgroundColor: C.night3, borderRadius: 14, borderLeftWidth: 4, borderLeftColor: color, paddingHorizontal: 10, paddingVertical: 7 }}>
      <View style={{ flexDirection: "row", alignItems: "center", gap: 5 }}>
        <StageTag name={l.stage.name} color={color} />
        {l.current ? <T bold size={9} color={C.red}>● LIVE</T> : <T dim size={9}>PAUZĂ</T>}
      </View>
      <T bold size={14} numberOfLines={1}>{main.event.artist}</T>
      <T dim size={11} numberOfLines={1}>{hhmm(main.start)}–{hhmm(main.end)} · {l.current ? `mai are ${duration(main.end - now)}` : `începe ${inTime(main.start, now)}`}</T>
      {l.current && (
        <View style={{ height: 3, borderRadius: 2, backgroundColor: C.line, marginTop: 4, overflow: "hidden" }}>
          <View style={{ height: 3, width: `${l.progress * 100}%` as `${number}%`, backgroundColor: color }} />
        </View>
      )}
      <T size={10.5} color={C.faint} numberOfLines={1} style={{ marginTop: 3 }}>{next ? `Urmează: ${next.event.artist} ${hhmm(next.start)}` : "Ultimul set în seara asta"}</T>
    </Pressable>
  );
}

function ArtistSheet({ slot, stage, now, onClose, onPick, onFocus }: {
  slot: StageSlot; stage: StageLineup | null; now: number; onClose: () => void; onPick: (s: StageSlot) => void; onFocus?: () => void;
}) {
  const insets = useSafeAreaInsets();
  const e = slot.event;
  const info = slot.info;
  const color = stageColor(e.venue_poi_id);
  const live = slot.start <= now && now < slot.end;
  const done = slot.end <= now;
  const rest = stage ? [stage.current, ...stage.upcoming].filter((s): s is StageSlot => !!s) : [];
  const facts: [string, string][] = [
    ["Scena", stage?.stage.name ?? e.venue_poi_id],
    ["Start", hhmm(slot.start)],
    ["Final", hhmm(slot.end)],
    ["Durată", duration(slot.end - slot.start)],
    ["Gen", info?.gen_muzical ?? e.genre ?? "—"],
  ];
  if (info?.tip) facts.push(["Tip", ARTIST_TYPE[info.tip] ?? info.tip]);
  if (info?.tara) facts.push(["Țara", info.tara]);
  if (info?.artist_popularitate != null) facts.push(["Popularitate", `${info.artist_popularitate} / 100`]);
  if (info?.varsta_medie_public != null) facts.push(["Vârsta medie public", `${info.varsta_medie_public} ani`]);

  return (
    <Modal transparent animationType="slide" onRequestClose={onClose}>
      <Pressable onPress={onClose} style={{ flex: 1, justifyContent: "flex-end", backgroundColor: "rgba(0,0,0,0.5)" }}>
        <Pressable onPress={() => {}} style={{ maxHeight: "85%", backgroundColor: C.night2, borderTopLeftRadius: 20, borderTopRightRadius: 20, borderTopWidth: 4, borderColor: color }}>
          <ScrollView contentContainerStyle={{ padding: 16, gap: 10, paddingBottom: insets.bottom + 16 }}>
            <View style={{ flexDirection: "row", flexWrap: "wrap", gap: 6, alignItems: "center" }}>
              <StageTag name={stage?.stage.name ?? e.venue_poi_id} color={color} />
              <Pill text={live ? "LIVE ACUM" : done ? "TERMINAT" : `ÎNCEPE ${inTime(slot.start, now).toUpperCase()}`} color={live ? C.red : C.night3} />
              <Pill text="DATE DEMO" color="rgba(250,204,21,0.18)" fg={C.yellow} />
            </View>
            <T bold size={22}>{e.artist}</T>
            {e.title !== e.artist && <T dim>{e.title}</T>}
            {live && (
              <View style={{ height: 5, borderRadius: 3, backgroundColor: C.line, overflow: "hidden" }}>
                <View style={{ height: 5, width: `${((now - slot.start) / (slot.end - slot.start)) * 100}%` as `${number}%`, backgroundColor: color }} />
              </View>
            )}
            <View style={{ flexDirection: "row", flexWrap: "wrap", rowGap: 10 }}>
              {facts.map(([k, v]) => (
                <View key={k} style={{ width: "50%" }}>
                  <T dim size={10} style={{ letterSpacing: 1 }}>{k.toUpperCase()}</T>
                  <T bold size={14}>{v}</T>
                </View>
              ))}
            </View>
            {!!e.description && <T dim size={12}>{e.description}{info?.fictiv ? " Artist fictiv." : info ? " Cifre estimate." : ""}</T>}
            {rest.length > 1 && (
              <View style={{ gap: 2, marginTop: 4 }}>
                <T dim size={10} style={{ letterSpacing: 1 }}>ÎN SEARA ASTA PE {stage!.stage.name.toUpperCase()}</T>
                {rest.map((s) => (
                  <Pressable key={s.event.id} onPress={() => onPick(s)} style={{ flexDirection: "row", alignItems: "center", gap: 10, paddingVertical: 7, borderBottomWidth: 1, borderColor: C.line }}>
                    <T dim size={12} style={{ width: 84 }}>{hhmm(s.start)}–{hhmm(s.end)}</T>
                    <T bold numberOfLines={1} color={s.event.id === e.id ? C.pinkSoft : C.text} style={{ flex: 1 }}>{s.event.artist}</T>
                    {s.start <= now && now < s.end && <View style={{ width: 7, height: 7, borderRadius: 4, backgroundColor: color }} />}
                  </Pressable>
                ))}
              </View>
            )}
            {onFocus && <Btn kind="ghost" title="Arată scena pe hartă" onPress={onFocus} />}
            <Btn title="Închide" onPress={onClose} />
          </ScrollView>
        </Pressable>
      </Pressable>
    </Modal>
  );
}

/** Stage name on the stage's colour (same colours as the web strip and the ops map). */
function StageTag({ name, color }: { name: string; color: string }) {
  return (
    <View style={{ flexShrink: 1, flexDirection: "row", alignItems: "center", gap: 4, backgroundColor: `${color}40`, borderRadius: 999, paddingHorizontal: 6, paddingVertical: 1 }}>
      <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: color }} />
      <T bold size={10} numberOfLines={1} style={{ flexShrink: 1 }}>{name}</T>
    </View>
  );
}

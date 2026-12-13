// Staff ops map for the Expo app's WebView. Tap = position for a new incident (the app shows the form).
// Includes the CCTV layer (simulated plan): layer chips on top, the cameras panel in a drawer at the bottom.
import { useMemo, useState } from "react";
import { zonePressure } from "../../../../packages/shared/pressure.ts";
import { OpsMap } from "../components/OpsMap.tsx";
import { WINDOW_MIN } from "../lib/opsLabels.ts";
import { CamerasLayers2D, CamerasPanel, CamerasTime, CamerasViews, LayersMenu } from "../components/CamerasLayer.tsx";
import { useCameras } from "../lib/useCameras.ts";
import { Chip } from "../components/ui.tsx";
import { useOpsData } from "../lib/useOpsData.ts";
import { useLineupData } from "../lib/useLineup.ts";
import { StagesLayer } from "../components/StagesLayer.tsx";
import { useStaffOps } from "../lib/staffChat.ts";
import { useTheme } from "../lib/theme.ts";
import { postToApp, query, useAppCommands } from "../lib/bridge.ts";

export function EmbedOps() {
  const { scheme } = useTheme("dark"); // the phone app around it is dark
  const ops = useOpsData();
  const staff = useStaffOps();
  const [showStaff, setShowStaff] = useState(() => query().get("staff") !== "0");
  const [draft, setDraft] = useState<{ x: number; y: number } | null>(null);
  const [focusZone, setFocusZone] = useState<string | null>(null);
  const [focusPoint, setFocusPoint] = useState<{ x: number; y: number } | null>(null);
  const [focusAt, setFocusAt] = useState(0);
  const [camsOn, setCamsOn] = useState(() => query().get("cams") === "1");
  const [panel, setPanel] = useState(false);
  const cams = useCameras(camsOn);
  const lineup = useLineupData();
  const [showStages, setShowStages] = useState(() => query().get("stages") !== "0");

  useAppCommands((cmd) => {
    if (cmd.type === "focusPoint") { setFocusZone(null); setFocusPoint({ x: Number(cmd.x), y: Number(cmd.y) }); setFocusAt(Date.now()); }
    else if (cmd.type === "focusZone") { setFocusPoint(null); setFocusZone(String(cmd.id)); setFocusAt(Date.now()); }
    else if (cmd.type === "clearDraft") setDraft(null);
    else if (cmd.type === "showStaff") setShowStaff(Boolean(cmd.value));
    else if (cmd.type === "showStages") setShowStages(Boolean(cmd.value));
    else if (cmd.type === "cameras") { setCamsOn(Boolean(cmd.value)); if (!cmd.value) setPanel(false); }
    else if (cmd.type === "reload") { ops.reload(); staff.reload(); }
  });

  const recent = useMemo(() => ops.messages.filter((m) => Date.now() - Date.parse(m.created_at) < WINDOW_MIN * 60_000), [ops.messages]);
  const pressure = useMemo(() => Object.fromEntries(ops.zones.map((z) => [z.id, zonePressure(z.id, recent, ops.incidents)])), [ops.zones, recent, ops.incidents]);
  const camFocus = camsOn && cams.focus && cams.focusPts && cams.focus.key > focusAt ? cams.focusPts : null;

  return (
    <div className="relative flex h-[100dvh] w-full flex-col bg-sunk">
      <div className="relative min-h-0 flex-1">
        <OpsMap scheme={scheme} zones={ops.zones} pressure={pressure} isNew={ops.isNew} staffOps={staff.ops} showStaff={showStaff} draft={draft}
          activeAlerts={ops.alerts.filter((a) => a.status !== "resolved")} openIncidents={ops.incidents.filter((i) => i.status !== "resolved")}
          focusZone={focusZone} focusPoint={focusPoint} focusOverride={camFocus}
          onMapClick={(p) => {
            if (camsOn && cams.cellClick(p)) { setPanel(true); return; }
            setDraft(p);
            postToApp({ type: "mapclick", x: Math.round(p.x), y: Math.round(p.y) });
          }}>
          {camsOn && <CamerasLayers2D cams={cams} />}
          {showStages && <StagesLayer data={lineup} now={ops.serverNow ? ops.serverNow.demo + (Date.now() - ops.serverNow.real) : Date.now()}
            onSelect={(id) => postToApp({ type: "stage", id })} />}
        </OpsMap>
        <div className="pointer-events-none absolute inset-x-0 top-0 z-[1000] flex items-start gap-2 p-2">
          <div className="flex min-w-0 flex-1 flex-col items-start gap-2">
            <div className="glass pointer-events-auto flex flex-wrap items-center gap-0.5 rounded-[20px] p-1">
              <Chip on={camsOn} icon="camera" onClick={() => { setCamsOn(!camsOn); if (camsOn) setPanel(false); }}>Camere</Chip>
              {camsOn && <Chip on={panel} onClick={() => setPanel(!panel)}>Panou</Chip>}
              {camsOn && <CamerasViews view={cams.view} onChange={(v) => v && cams.setView(v)} />}
            </div>
            {camsOn && <CamerasTime cams={cams} />}
          </div>
          {camsOn && <LayersMenu cams={cams} mode="2d" camsOn own={[]} />}
        </div>
        {!panel && (
          <div className="pointer-events-none absolute bottom-3 left-3 z-[1000] rounded-full glass px-3 py-1.5 text-xs text-fg2">
            Atinge harta = incident nou · culoare = presiune ({WINDOW_MIN} min)
          </div>
        )}
      </div>
      {camsOn && panel && (
        <div className="flex h-[48%] min-h-0 flex-col bg-bg pt-3 text-fg">
          <CamerasPanel cams={cams} mode="2d" />
        </div>
      )}
    </div>
  );
}

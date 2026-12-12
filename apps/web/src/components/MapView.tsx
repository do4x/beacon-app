import { useEffect, useRef, type ReactNode } from "react";
import L from "leaflet";
import { ImageOverlay, MapContainer, ZoomControl, useMap, useMapEvents } from "react-leaflet";
import { IMAGE_BOUNDS, MAP_IMAGE, MAP_SATELLITE, SATELLITE_BOUNDS, fromLatLng, inFrame, toLatLng, useMapStyle, type MapStyle } from "../lib/map.ts";
import { useLang } from "../lib/i18n.ts";
import { IconButton } from "./ui.tsx";

interface Props {
  children?: ReactNode;
  className?: string;
  /** Called with image-pixel coords when the map is clicked. */
  onMapClick?: (p: { x: number; y: number }) => void;
  /** Fit the view to these image-pixel points (with padding). Defaults to the whole image. */
  focus?: { x: number; y: number }[];
  /** Max zoom when focusing on points. */
  focusMaxZoom?: number;
  interactive?: boolean;
  zoomControl?: boolean;
  /** Dark = the night version of the illustration (same pixels, from crowd-ops-mobile/assets/map) or a dimmed satellite view. */
  scheme?: "light" | "dark";
  /** First view, and where the map returns without a focus. Defaults to the whole image. */
  home?: L.LatLngBoundsExpression;
}

/**
 * 2D map in Leaflet CRS.Simple. Coordinates are image pixels (see lib/map.ts). The picture is the satellite view
 * rendered from the 3D scene (default, reaches further north and west) or the official illustration; the choice is
 * shared by all maps and remembered. Both use the same pixel grid, so pins, zones and the heatmap stay in place.
 */
export function MapView({ children, className, onMapClick, focus, focusMaxZoom = 0.5, interactive = true, zoomControl = true, scheme = "light", home = IMAGE_BOUNDS }: Props) {
  const [style] = useMapStyle();
  return (
    <div className={`relative ${className ?? "h-full w-full"}`}>
    <MapContainer
      crs={L.CRS.Simple}
      bounds={home}
      minZoom={-3}
      maxZoom={2}
      zoomSnap={0.25}
      zoomDelta={0.5}
      attributionControl={false}
      zoomControl={false}
      dragging={interactive}
      scrollWheelZoom={interactive}
      doubleClickZoom={interactive}
      touchZoom={interactive}
      keyboard={interactive}
      className="h-full w-full"
    >
      {style === "satelit"
        ? <ImageOverlay key={`satelit-${scheme}`} url={MAP_SATELLITE.url} bounds={SATELLITE_BOUNDS} className={scheme === "dark" ? "map-dim" : ""} />
        : <ImageOverlay key="ilustratie" url={scheme === "dark" ? MAP_IMAGE.url.replace(".webp", "-night.webp") : MAP_IMAGE.url} bounds={IMAGE_BOUNDS} />}
      <StyleFrame style={style} />
      <FitView focus={focus} maxZoom={focusMaxZoom} home={home} />
      {zoomControl && interactive && <ZoomControl position="bottomright" />}
      <AutoResize />
      {onMapClick && <ClickHandler onMapClick={onMapClick} />}
      {children}
    </MapContainer>
      {/* Beside the map, not inside it: its clicks must not open a new incident. */}
      {interactive && <StyleSwitch raised={zoomControl} />}
    </div>
  );
}

/** How far the view may pan (MapContainer reads maxBounds only once) and the colour behind the picture. */
function StyleFrame({ style }: { style: MapStyle }) {
  const map = useMap();
  useEffect(() => {
    const sat = style === "satelit";
    map.setMaxBounds(L.latLngBounds((sat ? SATELLITE_BOUNDS : IMAGE_BOUNDS) as L.LatLngBoundsLiteral).pad(sat ? 0.02 : 0.15));
    map.getContainer().style.background = sat ? "#1d1c12" : ""; // the illustration keeps the colour from globals.css
  }, [map, style]);
  return null;
}

/** Satellite <-> illustration, above the zoom buttons. */
function StyleSwitch({ raised }: { raised: boolean }) {
  const [style, setStyle] = useMapStyle();
  const { t } = useLang();
  const next: MapStyle = style === "satelit" ? "ilustratie" : "satelit";
  return (
    <div className={`absolute right-3.5 z-[1000] ${raised ? "bottom-24" : "bottom-4"}`}>
      <IconButton name="map" label={`${t.explore.mapStyle}: ${next === "satelit" ? t.explore.mapSatellite : t.explore.mapIllustration}`} onClick={() => setStyle(next)} />
    </div>
  );
}

/** Keeps Leaflet in step with its container (a panel opening below the map, a phone rotating). */
function AutoResize() {
  const map = useMap();
  useEffect(() => {
    const el = map.getContainer();
    const ro = new ResizeObserver(() => map.invalidateSize({ pan: false }));
    ro.observe(el);
    return () => ro.disconnect();
  }, [map]);
  return null;
}

function ClickHandler({ onMapClick }: { onMapClick: (p: { x: number; y: number }) => void }) {
  useMapEvents({ click: (e) => { const p = fromLatLng(e.latlng); if (inFrame(p.x, p.y)) onMapClick(p); } });
  return null;
}

function FitView({ focus, maxZoom, home }: { focus?: { x: number; y: number }[]; maxZoom: number; home: L.LatLngBoundsExpression }) {
  const map = useMap();
  const first = useRef(true);
  const key = focus?.map((p) => `${p.x},${p.y}`).join("|") ?? "";
  useEffect(() => {
    // Leaflet needs the real container size (cards animate in), so wait a frame.
    const id = requestAnimationFrame(() => {
      map.invalidateSize();
      // Later changes (a new route) fly there like the official map; the first view just appears.
      if (!first.current && focus && focus.length > 1) {
        map.flyToBounds(L.latLngBounds(focus.map((p) => toLatLng(p.x, p.y))).pad(0.35), { maxZoom, padding: [24, 24], duration: 1.4 });
        return;
      }
      first.current = false;
      if (focus && focus.length > 0) {
        const b = L.latLngBounds(focus.map((p) => toLatLng(p.x, p.y)));
        map.fitBounds(b.pad(focus.length === 1 ? 0.5 : 0.35), { maxZoom, animate: false, padding: [24, 24] });
        if (focus.length === 1) map.setView(toLatLng(focus[0].x, focus[0].y), Math.min(maxZoom, 0), { animate: false });
      } else {
        map.fitBounds(home, { animate: false });
      }
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key, maxZoom, home]);
  return null;
}

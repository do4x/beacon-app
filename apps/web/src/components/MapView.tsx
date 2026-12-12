import { useEffect, useRef, type ReactNode } from "react";
import L from "leaflet";
import { ImageOverlay, MapContainer, useMap, useMapEvents } from "react-leaflet";
import { IMAGE_BOUNDS, MAP_IMAGE, MAP_SATELLITE, SATELLITE_BOUNDS, fromLatLng, toLatLng, useMapStyle, type MapStyle } from "../lib/map.ts";
import { useLang } from "../lib/i18n.ts";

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
}

/**
 * 2D map in Leaflet CRS.Simple. Coordinates are image pixels (see lib/map.ts). The picture under the pins is the
 * satellite view rendered from the 3D scene (default, covers the extended frame) or the official illustration;
 * the choice is shared by all maps and kept in localStorage. Both share the same pixel grid, so nothing else moves.
 */
export function MapView({ children, className, onMapClick, focus, focusMaxZoom = 0.5, interactive = true, zoomControl = true }: Props) {
  const [style] = useMapStyle();
  return (
    <div className={`relative ${className ?? "h-full w-full"}`}>
      <MapContainer
        crs={L.CRS.Simple}
        bounds={IMAGE_BOUNDS}
        minZoom={-3}
        maxZoom={2}
        zoomSnap={0.25}
        zoomDelta={0.5}
        attributionControl={false}
        zoomControl={zoomControl && interactive}
        dragging={interactive}
        scrollWheelZoom={interactive}
        doubleClickZoom={interactive}
        touchZoom={interactive}
        keyboard={interactive}
        className="h-full w-full"
      >
        {style === "satelit"
          ? <ImageOverlay key="satelit" url={MAP_SATELLITE.url} bounds={SATELLITE_BOUNDS} />
          : <ImageOverlay key="ilustratie" url={MAP_IMAGE.url} bounds={IMAGE_BOUNDS} />}
        <StyleFrame style={style} />
        <FitView focus={focus} maxZoom={focusMaxZoom} />
        <AutoResize />
        {onMapClick && <ClickHandler onMapClick={onMapClick} />}
        {children}
      </MapContainer>
      {/* A sibling of the map, not a child: its clicks never reach the map (on the staff page a map click opens an incident). */}
      {interactive && <StyleSwitch />}
    </div>
  );
}

/** How far the view may pan: the image of the chosen style plus a margin; also the background behind the image. (MapContainer reads these props only at creation.) */
function StyleFrame({ style }: { style: MapStyle }) {
  const map = useMap();
  useEffect(() => {
    const sat = style === "satelit";
    map.setMaxBounds(L.latLngBounds((sat ? SATELLITE_BOUNDS : IMAGE_BOUNDS) as L.LatLngBoundsLiteral).pad(sat ? 0.08 : 0.15));
    const el = map.getContainer();
    el.style.background = sat ? "#14051f" : ""; // the illustration keeps the green from globals.css
    return () => { el.style.background = ""; };
  }, [map, style]);
  return null;
}

function StyleSwitch() {
  const [style, setStyle] = useMapStyle();
  const { t } = useLang();
  const opts: [MapStyle, string][] = [["satelit", t.explore.mapSatellite], ["ilustratie", t.explore.mapIllustration]];
  return (
    <div role="group" aria-label={t.explore.mapStyle} className="absolute left-3 top-1/2 z-[1000] flex -translate-y-1/2 flex-col rounded-full bg-night-3/95 p-1 text-xs font-semibold shadow-xl">
      {opts.map(([id, label]) => (
        <button key={id} type="button" onClick={() => setStyle(id)} aria-pressed={style === id}
          className={`rounded-full px-3 py-1 transition ${style === id ? "bg-pink-soft text-night" : "text-white/70"}`}>{label}</button>
      ))}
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
  useMapEvents({ click: (e) => onMapClick(fromLatLng(e.latlng)) });
  return null;
}

function FitView({ focus, maxZoom }: { focus?: { x: number; y: number }[]; maxZoom: number }) {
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
        map.fitBounds(IMAGE_BOUNDS, { animate: false });
      }
    });
    return () => cancelAnimationFrame(id);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [map, key, maxZoom]);
  return null;
}

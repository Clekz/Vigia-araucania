"use client";

import { useEffect, useMemo, useState } from "react";
import {
  CircleMarker,
  MapContainer,
  Polygon,
  TileLayer,
  Tooltip,
  useMap,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { ARAUCANIA_CENTER } from "@/lib/communes";
import {
  bearingToCardinal,
  computeSmokeConePolygon,
  describeIntensity,
  formatNumberCL,
} from "@/lib/geo";
import type { Hotspot, ReferenceLocation, WeatherData } from "@/lib/types";

type BaseLayerId = "topo" | "osm";

const BASE_LAYERS: Record<
  BaseLayerId,
  { label: string; url: string; attribution: string }
> = {
  topo: {
    label: "Relieve",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
    attribution:
      'Tiles &copy; <a href="https://www.esri.com/">Esri</a> — Source: Esri, HERE, Garmin, Intermap, USGS, OpenStreetMap',
  },
  osm: {
    label: "Calles",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  },
};

export interface WildfireMapProps {
  hotspots: Hotspot[];
  selectedHotspotId: string | null;
  onSelectHotspot: (hotspot: Hotspot | null) => void;
  location: ReferenceLocation;
  weather: WeatherData | null;
  showCones: boolean;
}

function MapViewportController({
  location,
  selectedHotspot,
}: {
  location: ReferenceLocation;
  selectedHotspot: Hotspot | null;
}) {
  const map = useMap();

  useEffect(() => {
    if (selectedHotspot) {
      map.flyTo([selectedHotspot.lat, selectedHotspot.lon], Math.max(map.getZoom(), 11), {
        duration: 0.65,
      });
    }
  }, [map, selectedHotspot]);

  useEffect(() => {
    map.flyTo([location.lat, location.lon], 10, {
      duration: 0.75,
    });
  }, [map, location.lat, location.lon]);

  return null;
}

function getMarkerRadius(frp: number): number {
  if (frp >= 90) return 12;
  if (frp >= 45) return 9.5;
  if (frp >= 18) return 7.5;
  return 5.5;
}

function getMarkerColors(hotspot: Hotspot): { fill: string; stroke: string } {
  if (hotspot.frp >= 85) return { fill: "#b91c1c", stroke: "#7f1d1d" };
  if (hotspot.frp >= 35 || hotspot.confidence === "high") {
    return { fill: "#dc2626", stroke: "#991b1b" };
  }
  if (hotspot.confidence === "nominal" || hotspot.frp >= 12) {
    return { fill: "#ea580c", stroke: "#9a3412" };
  }
  return { fill: "#d97706", stroke: "#92400e" };
}

export default function WildfireMap({
  hotspots,
  selectedHotspotId,
  onSelectHotspot,
  location,
  weather,
  showCones,
}: WildfireMapProps) {
  const [baseLayer, setBaseLayer] = useState<BaseLayerId>("topo");
  const activeLayer = BASE_LAYERS[baseLayer];
  const windDirection = weather?.windDirection ?? 315;
  const windSpeed = weather?.windSpeed ?? 18;
  const downwindDeg = weather?.downwindDirection ?? (windDirection + 180) % 360;

  const selectedHotspot = useMemo(
    () => hotspots.find((h) => h.id === selectedHotspotId) ?? null,
    [hotspots, selectedHotspotId]
  );

  const cones = useMemo(() => {
    if (!showCones) return [];
    return hotspots.map((h) => ({
      hotspot: h,
      ...computeSmokeConePolygon(h.lat, h.lon, windDirection, windSpeed, h.frp),
    }));
  }, [hotspots, showCones, windDirection, windSpeed]);

  return (
    <div className="relative h-full w-full">
      <MapContainer
        center={ARAUCANIA_CENTER}
        zoom={9}
        minZoom={7}
        maxZoom={16}
        zoomControl={true}
        className="h-full w-full z-0"
      >
        <TileLayer
          key={baseLayer}
          attribution={activeLayer.attribution}
          url={activeLayer.url}
        />

        <MapViewportController
          location={location}
          selectedHotspot={selectedHotspot}
        />

        {/* Downwind Smoke & Fire Spread Cones */}
        {cones.map(({ hotspot, positions, lengthKm }) => {
          const isSelected = hotspot.id === selectedHotspotId;
          const colors = getMarkerColors(hotspot);

          return (
            <Polygon
              key={`cone-${hotspot.id}`}
              positions={positions}
              pathOptions={{
                color: colors.fill,
                weight: isSelected ? 1.8 : 1,
                opacity: isSelected ? 0.75 : 0.35,
                fillColor: colors.fill,
                fillOpacity: isSelected ? 0.28 : 0.14,
                dashArray: isSelected ? undefined : "4 4",
              }}
              eventHandlers={{
                click: () => onSelectHotspot(hotspot),
              }}
            >
              <Tooltip sticky direction="top" opacity={0.95}>
                <div className="text-[11px]">
                  Proyección de humo: {formatNumberCL(lengthKm, 1)} km hacia{" "}
                  {bearingToCardinal(downwindDeg)}
                </div>
              </Tooltip>
            </Polygon>
          );
        })}

        {/* User / Reference Commune Marker */}
        <CircleMarker
          center={[location.lat, location.lon]}
          radius={8}
          pathOptions={{
            color: "#ffffff",
            weight: 3,
            fillColor: "#0f172a",
            fillOpacity: 1,
          }}
        >
          <Tooltip direction="top" offset={[0, -8]}>
            <span>{location.label} (Referencia)</span>
          </Tooltip>
        </CircleMarker>

        {/* Hotspot Markers */}
        {hotspots.map((hotspot) => {
          const isSelected = hotspot.id === selectedHotspotId;
          const radius = getMarkerRadius(hotspot.frp);
          const colors = getMarkerColors(hotspot);
          const intensity = describeIntensity(hotspot.frp, hotspot.confidence);

          return (
            <CircleMarker
              key={hotspot.id}
              center={[hotspot.lat, hotspot.lon]}
              radius={isSelected ? radius + 3 : radius}
              pathOptions={{
                color: isSelected ? "#0f172a" : "#ffffff",
                weight: isSelected ? 2.5 : 1.5,
                fillColor: colors.fill,
                fillOpacity: isSelected ? 0.96 : 0.85,
              }}
              eventHandlers={{
                click: () => onSelectHotspot(hotspot),
              }}
            >
              <Tooltip direction="top" offset={[0, -radius]}>
                <div className="space-y-0.5 text-xs">
                  <div className="font-semibold">
                    Intensidad {intensity.label} · {formatNumberCL(hotspot.frp, 1)} MW
                  </div>
                  {hotspot.zoneHint && (
                    <div className="text-[11px] text-slate-300">{hotspot.zoneHint}</div>
                  )}
                </div>
              </Tooltip>
            </CircleMarker>
          );
        })}
      </MapContainer>

      {/* Subtle Floating Map Legend + Base Layer Switcher (Top-Right) */}
      <div className="pointer-events-none absolute top-3 right-3 z-[400] flex flex-col items-end gap-2">
        <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-slate-200/90 bg-white/95 px-2.5 py-1.5 text-[11px] text-slate-600 shadow-sm backdrop-blur-md">
          <div className="hidden items-center gap-3 pr-1 sm:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-700" />
              Alta / Extrema
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-orange-600" />
              Moderada
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-amber-500" />
              Baja
            </span>
            <span className="inline-flex items-center gap-1.5 border-l border-slate-200 pl-3">
              <span className="inline-block h-2.5 w-4 rounded-xs border border-orange-500/60 bg-orange-500/20" />
              Cono humo ({bearingToCardinal(downwindDeg)})
            </span>
          </div>

          <div
            role="group"
            aria-label="Tipo de mapa base"
            className="inline-flex items-center rounded-lg border border-slate-200 bg-slate-100/90 p-0.5 text-[11px] font-medium sm:border-l"
          >
            {(["topo", "osm"] as BaseLayerId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setBaseLayer(id)}
                className={`rounded-md px-2 py-0.5 transition-colors ${
                  baseLayer === id
                    ? "bg-white text-slate-900 shadow-2xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {BASE_LAYERS[id].label}
              </button>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
}

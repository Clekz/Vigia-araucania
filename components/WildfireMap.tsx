"use client";

import { Fragment, useEffect, useMemo, useState } from "react";
import L from "leaflet";
import {
  Circle,
  CircleMarker,
  MapContainer,
  Marker,
  Polygon,
  Polyline,
  TileLayer,
  Tooltip,
  useMap,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { ARAUCANIA_CENTER, COMMUNES } from "@/lib/communes";
import {
  aggregateCityImpacts,
  bearingToCardinal,
  bearingToShortCardinal,
  computeDetailedSpreadModel,
  describeIntensity,
  formatEtaEs,
  formatNumberCL,
} from "@/lib/geo";
import type {
  CityImpact,
  DetailedSpreadModel,
  Hotspot,
  ReferenceLocation,
  WeatherData,
} from "@/lib/types";

export interface WildfireMapProps {
  hotspots: Hotspot[];
  selectedHotspotId: string | null;
  onSelectHotspot: (hotspot: Hotspot | null) => void;
  location: ReferenceLocation;
  weather: WeatherData | null;
  showCones: boolean;
}

type BaseLayerId = "topo" | "satellite" | "osm";

const BASE_LAYERS: Record<
  BaseLayerId,
  {
    label: string;
    url: string;
    overlayUrl?: string;
    attribution: string;
  }
> = {
  topo: {
    label: "Relieve",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
    attribution:
      'Tiles &copy; <a href="https://www.esri.com/">Esri</a> — Esri, USGS, OpenStreetMap',
  },
  satellite: {
    label: "Satélite",
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    overlayUrl:
      "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
    attribution:
      'Imagery &copy; <a href="https://www.esri.com/">Esri</a> — Maxar, Earthstar Geographics',
  },
  osm: {
    label: "Calles",
    url: "https://tile.openstreetmap.org/{z}/{x}/{y}.png",
    attribution:
      '&copy; <a href="https://www.openstreetmap.org/copyright">OpenStreetMap</a> contributors',
  },
};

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
  if (frp >= 90) return 11;
  if (frp >= 45) return 8.5;
  if (frp >= 18) return 7;
  return 5.5;
}

function getMarkerColors(hotspot: Hotspot): {
  core: string;
  ember: string;
  smoke: string;
  pulseRgba: string;
} {
  if (hotspot.frp >= 85) {
    return {
      core: "#b91c1c",
      ember: "#dc2626",
      smoke: "#ea580c",
      pulseRgba: "rgba(220, 38, 38, 0.55)",
    };
  }
  if (hotspot.frp >= 35 || hotspot.confidence === "high") {
    return {
      core: "#dc2626",
      ember: "#ea580c",
      smoke: "#f97316",
      pulseRgba: "rgba(234, 88, 12, 0.5)",
    };
  }
  if (hotspot.confidence === "nominal" || hotspot.frp >= 12) {
    return {
      core: "#ea580c",
      ember: "#f97316",
      smoke: "#fb923c",
      pulseRgba: "rgba(249, 115, 22, 0.45)",
    };
  }
  return {
    core: "#d97706",
    ember: "#f59e0b",
    smoke: "#fbbf24",
    pulseRgba: "rgba(245, 158, 11, 0.4)",
  };
}

function createRadarPulseIcon(sizePx: number, rgba: string, fast: boolean): L.DivIcon {
  return L.divIcon({
    className: "vigia-city-icon",
    iconSize: [sizePx, sizePx],
    iconAnchor: [sizePx / 2, sizePx / 2],
    html: `<div class="vigia-radar-marker" style="width:${sizePx}px;height:${sizePx}px;">
      <span class="vigia-radar-ring ${fast ? "vigia-radar-ring-fast" : ""}" style="background:${rgba};border:2px solid ${rgba};"></span>
    </div>`,
  });
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function createCityImpactIcon(impact: CityImpact): L.DivIcon {
  const pillClass =
    impact.exposure === "direct"
      ? "vigia-city-pill-direct"
      : impact.exposure === "smoke"
      ? "vigia-city-pill-smoke"
      : "vigia-city-pill-nearby";

  const dotColor =
    impact.exposure === "direct"
      ? "#fecaca"
      : impact.exposure === "smoke"
      ? "#ea580c"
      : "#64748b";

  const tag =
    impact.exposure === "direct"
      ? `Pavesas ${formatEtaEs(impact.frontEtaMinutes)}`
      : impact.exposure === "smoke"
      ? `Humo ${formatEtaEs(impact.smokeEtaMinutes)}`
      : `${formatNumberCL(impact.distanceKm, 1)} km`;

  return L.divIcon({
    className: "vigia-city-icon",
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    html: `<div class="vigia-city-pill ${pillClass}">
      <span style="width:6px;height:6px;border-radius:9999px;background:${dotColor};display:inline-block;flex-shrink:0;"></span>
      <span>${escapeHtml(impact.locality.name)}</span>
      <span style="opacity:0.85;font-weight:500;">· ${escapeHtml(tag)}</span>
    </div>`,
  });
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
  const isDarkBasemap = baseLayer === "satellite";

  const windDirection = weather?.windDirection ?? 315;
  const windSpeed = weather?.windSpeed ?? 18;
  const downwindDeg = weather?.downwindDirection ?? (windDirection + 180) % 360;

  const selectedHotspot = useMemo(
    () => hotspots.find((h) => h.id === selectedHotspotId) ?? null,
    [hotspots, selectedHotspotId]
  );

  // Compute full 3-tier propagation & spatial city impact models
  const spreadItems = useMemo<Array<{ hotspot: Hotspot; model: DetailedSpreadModel }>>(
    () =>
      hotspots.map((hotspot) => ({
        hotspot,
        model: computeDetailedSpreadModel(hotspot, weather),
      })),
    [hotspots, weather]
  );

  const hotspotById = useMemo(() => {
    const map = new Map<string, Hotspot>();
    for (const h of hotspots) map.set(h.id, h);
    return map;
  }, [hotspots]);

  const impactedCities = useMemo(
    () => aggregateCityImpacts(spreadItems),
    [spreadItems]
  );

  const impactedCityIds = useMemo(
    () => new Set(impactedCities.map((c) => c.locality.id)),
    [impactedCities]
  );

  // Non-impacted primary communes rendered as clean geographic anchors
  const ambientCommunes = useMemo(
    () => COMMUNES.filter((c) => !impactedCityIds.has(c.id) && c.id !== location.id),
    [impactedCityIds, location.id]
  );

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
          key={`base-${baseLayer}`}
          attribution={activeLayer.attribution}
          url={activeLayer.url}
        />
        {activeLayer.overlayUrl && (
          <TileLayer
            key={`overlay-${baseLayer}`}
            url={activeLayer.overlayUrl}
            opacity={0.82}
          />
        )}

        <MapViewportController
          location={location}
          selectedHotspot={selectedHotspot}
        />

        {/* Ambient Araucanía Cities (subtle territorial context) */}
        {ambientCommunes.map((commune) => (
          <CircleMarker
            key={`city-ambient-${commune.id}`}
            center={[commune.lat, commune.lon]}
            radius={3.5}
            pathOptions={{
              color: isDarkBasemap ? "#ffffff" : "#475569",
              weight: 1.5,
              fillColor: isDarkBasemap ? "#0f172a" : "#ffffff",
              fillOpacity: 0.9,
            }}
          >
            <Tooltip direction="top" offset={[0, -5]}>
              <span className="text-[11px] font-medium">
                {commune.name} ({commune.province}) · Sin amenaza directa
              </span>
            </Tooltip>
          </CircleMarker>
        ))}

        {/* LAYER 1: Outer Gaussian-Shaped Smoke Plumes (2 - 14 km) */}
        {showCones &&
          spreadItems.map(({ hotspot, model }) => {
            const isSelected = hotspot.id === selectedHotspotId;
            const colors = getMarkerColors(hotspot);

            return (
              <Polygon
                key={`smoke-${hotspot.id}`}
                positions={model.smokePlumePolygon}
                pathOptions={{
                  color: colors.smoke,
                  weight: isSelected ? 1.6 : 0.9,
                  opacity: isSelected ? 0.8 : 0.4,
                  fillColor: colors.smoke,
                  fillOpacity: isSelected ? 0.22 : isDarkBasemap ? 0.16 : 0.11,
                  dashArray: "5 5",
                }}
                eventHandlers={{
                  click: () => onSelectHotspot(hotspot),
                }}
              >
                <Tooltip sticky direction="top" opacity={0.96}>
                  <div className="space-y-0.5 text-[11px]">
                    <div className="font-semibold">
                      Pluma de humo · {formatNumberCL(model.smokeReachKm, 1)} km hacia{" "}
                      {bearingToCardinal(model.downwindDeg)}
                    </div>
                    <div className="text-slate-300">
                      Velocidad est. avance frente: {formatNumberCL(model.estimatedSpreadKmh, 1)} km/h (
                      {model.estimatedSpreadMMin} m/min)
                    </div>
                  </div>
                </Tooltip>
              </Polygon>
            );
          })}

        {/* LAYER 2: Mid Ember Spotting & Dense Smoke Corridors */}
        {showCones &&
          spreadItems.map(({ hotspot, model }) => {
            const isSelected = hotspot.id === selectedHotspotId;
            const colors = getMarkerColors(hotspot);

            return (
              <Polygon
                key={`ember-${hotspot.id}`}
                positions={model.emberZonePolygon}
                pathOptions={{
                  color: colors.ember,
                  weight: isSelected ? 1.8 : 1.1,
                  opacity: isSelected ? 0.85 : 0.48,
                  fillColor: colors.ember,
                  fillOpacity: isSelected ? 0.34 : isDarkBasemap ? 0.24 : 0.19,
                }}
                eventHandlers={{
                  click: () => onSelectHotspot(hotspot),
                }}
              />
            );
          })}

        {/* LAYER 3: Inner Asymmetric Elliptical Active Fire Fronts */}
        {showCones &&
          spreadItems.map(({ hotspot, model }) => {
            const isSelected = hotspot.id === selectedHotspotId;
            const colors = getMarkerColors(hotspot);

            return (
              <Polygon
                key={`front-${hotspot.id}`}
                positions={model.fireFrontPolygon}
                pathOptions={{
                  color: colors.core,
                  weight: isSelected ? 2.2 : 1.3,
                  opacity: isSelected ? 0.95 : 0.72,
                  fillColor: colors.core,
                  fillOpacity: isSelected ? 0.52 : 0.34,
                }}
                eventHandlers={{
                  click: () => onSelectHotspot(hotspot),
                }}
              />
            );
          })}

        {/* LAYER 4: Animated Downwind Trajectory Centerline Vectors */}
        {showCones &&
          spreadItems.map(({ hotspot, model }) => {
            const isSelected = hotspot.id === selectedHotspotId;
            if (!isSelected && hotspot.frp < 30) return null;

            return (
              <Polyline
                key={`axis-${hotspot.id}`}
                positions={model.centerline}
                pathOptions={{
                  color: isSelected
                    ? isDarkBasemap
                      ? "#fef08a"
                      : "#7f1d1d"
                    : isDarkBasemap
                    ? "#fed7aa"
                    : "#9a3412",
                  weight: isSelected ? 2.6 : 1.6,
                  opacity: isSelected ? 0.92 : 0.58,
                  className: isSelected
                    ? "vigia-flow-line-selected"
                    : "vigia-flow-line",
                }}
              />
            );
          })}

        {/* CITY-ADAPTED URBAN EXPOSURE RINGS & FLOATING IMPACT BADGES */}
        {impactedCities.map((impact) => {
          const strokeColor =
            impact.exposure === "direct"
              ? "#dc2626"
              : impact.exposure === "smoke"
              ? "#ea580c"
              : "#64748b";
          const fillColor =
            impact.exposure === "direct"
              ? "#ef4444"
              : impact.exposure === "smoke"
              ? "#fb923c"
              : "#94a3b8";

          const sourceHotspot = hotspotById.get(impact.sourceHotspotId) ?? null;

          return (
            <Fragment key={`impact-city-${impact.locality.id}`}>
              <Circle
                center={[impact.locality.lat, impact.locality.lon]}
                radius={impact.locality.urbanRadiusKm * 1000}
                pathOptions={{
                  color: strokeColor,
                  weight: impact.exposure === "direct" ? 2.2 : 1.5,
                  opacity: impact.exposure === "direct" ? 0.9 : 0.7,
                  fillColor,
                  fillOpacity: impact.exposure === "direct" ? 0.2 : 0.12,
                  dashArray: impact.exposure === "direct" ? undefined : "4 4",
                }}
                eventHandlers={{
                  click: () => {
                    if (sourceHotspot) onSelectHotspot(sourceHotspot);
                  },
                }}
              />
              <Marker
                position={[impact.locality.lat, impact.locality.lon]}
                icon={createCityImpactIcon(impact)}
                eventHandlers={{
                  click: () => {
                    if (sourceHotspot) onSelectHotspot(sourceHotspot);
                  },
                }}
              />
            </Fragment>
          );
        })}

        {/* User / Reference Commune Anchor Marker */}
        <CircleMarker
          center={[location.lat, location.lon]}
          radius={8.5}
          pathOptions={{
            color: "#ffffff",
            weight: 3,
            fillColor: "#0f172a",
            fillOpacity: 1,
          }}
        >
          <Tooltip direction="top" offset={[0, -9]}>
            <span>{location.label} (Tu referencia)</span>
          </Tooltip>
        </CircleMarker>

        {/* Animated Radar Pulses on Intense Hotspots (FRP >= 35 MW or selected) */}
        {spreadItems.map(({ hotspot }) => {
          const isSelected = hotspot.id === selectedHotspotId;
          if (!isSelected && hotspot.frp < 35) return null;
          const colors = getMarkerColors(hotspot);
          const size = hotspot.frp >= 85 || isSelected ? 34 : 26;

          return (
            <Marker
              key={`pulse-${hotspot.id}`}
              position={[hotspot.lat, hotspot.lon]}
              interactive={false}
              icon={createRadarPulseIcon(size, colors.pulseRgba, hotspot.frp >= 85)}
            />
          );
        })}

        {/* Hotspot Thermal Cores */}
        {spreadItems.map(({ hotspot, model }) => {
          const isSelected = hotspot.id === selectedHotspotId;
          const radius = getMarkerRadius(hotspot.frp);
          const colors = getMarkerColors(hotspot);
          const intensity = describeIntensity(hotspot.frp, hotspot.confidence);
          const topCity = model.impactedCities[0];

          return (
            <CircleMarker
              key={hotspot.id}
              center={[hotspot.lat, hotspot.lon]}
              radius={isSelected ? radius + 3 : radius}
              pathOptions={{
                color: isSelected ? "#0f172a" : "#ffffff",
                weight: isSelected ? 2.8 : 1.7,
                fillColor: colors.core,
                fillOpacity: isSelected ? 1 : 0.92,
              }}
              eventHandlers={{
                click: () => onSelectHotspot(hotspot),
              }}
            >
              <Tooltip direction="top" offset={[0, -radius - 2]}>
                <div className="space-y-0.5 text-xs">
                  <div className="font-semibold">
                    Foco {intensity.label} · {formatNumberCL(hotspot.frp, 1)} MW
                  </div>
                  {hotspot.zoneHint && (
                    <div className="text-[11px] text-slate-300">{hotspot.zoneHint}</div>
                  )}
                  <div className="text-[11px] text-orange-300">
                    Avance est. {formatNumberCL(model.estimatedSpreadKmh, 1)} km/h →{" "}
                    {bearingToShortCardinal(model.downwindDeg)}
                    {topCity ? ` · Afecta ${topCity.locality.name}` : ""}
                  </div>
                </div>
              </Tooltip>
            </CircleMarker>
          );
        })}
      </MapContainer>

      {/* Top-Right: Propagation 3-Layer Legend + Base Map Switcher (Relieve / Satélite / Calles) */}
      <div className="pointer-events-none absolute top-3 right-3 z-[400] flex flex-col items-end gap-2">
        <div className="pointer-events-auto flex items-center gap-2 rounded-2xl border border-slate-200/90 bg-white/95 px-2.5 py-1.5 text-[11px] text-slate-600 shadow-md backdrop-blur-md">
          <div className="hidden items-center gap-2.5 pr-1 md:flex">
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-2.5 rounded-full bg-red-700 ring-2 ring-red-200" />
              Frente activo
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-3.5 rounded-full bg-orange-600/45 border border-orange-600" />
              Pavesas
            </span>
            <span className="inline-flex items-center gap-1.5">
              <span className="h-2.5 w-4 rounded-full bg-orange-400/25 border border-dashed border-orange-500" />
              Pluma humo
            </span>
          </div>

          <div
            role="group"
            aria-label="Tipo de mapa base"
            className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100/90 p-0.5 text-[11px] font-medium"
          >
            {(["topo", "satellite", "osm"] as BaseLayerId[]).map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => setBaseLayer(id)}
                className={`rounded-lg px-2 py-1 transition-all ${
                  baseLayer === id
                    ? "bg-slate-900 text-white shadow-xs"
                    : "text-slate-600 hover:text-slate-900"
                }`}
              >
                {BASE_LAYERS[id].label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {/* Bottom-Left (Desktop): Live Glassmorphic Wind & Smoke Compass Dial */}
      <div className="pointer-events-none absolute bottom-5 left-3.5 z-[400] hidden xl:block">
        <div className="pointer-events-auto flex items-center gap-3 rounded-2xl border border-slate-200/90 bg-white/95 px-3 py-2.5 shadow-md backdrop-blur-md">
          {/* Rotating SVG Compass */}
          <div className="relative flex h-12 w-12 shrink-0 items-center justify-center rounded-full border border-slate-200 bg-slate-50">
            <span className="absolute top-0.5 text-[8px] font-bold text-slate-400">N</span>
            <span className="absolute right-1 text-[8px] font-bold text-slate-400">E</span>
            <span className="absolute bottom-0.5 text-[8px] font-bold text-slate-400">S</span>
            <span className="absolute left-1 text-[8px] font-bold text-slate-400">O</span>
            <svg
              viewBox="0 0 36 36"
              className="h-8 w-8 transition-transform duration-500"
              style={{ transform: `rotate(${downwindDeg}deg)` }}
              aria-hidden="true"
            >
              <path
                d="M18 4 L23 18 L18 15 L13 18 Z"
                fill="#ea580c"
              />
              <path
                d="M18 32 L21 19 L18 21 L15 19 Z"
                fill="#cbd5e1"
              />
              <circle cx="18" cy="18" r="2.2" fill="#0f172a" />
            </svg>
          </div>
          <div className="min-w-0">
            <div className="text-[10px] font-semibold tracking-wider text-slate-400 uppercase">
              Vector de Humo
            </div>
            <div className="text-xs font-bold text-slate-900 tabular-nums">
              Hacia {bearingToCardinal(downwindDeg)} ({downwindDeg}°)
            </div>
            <div className="text-[11px] text-slate-500 tabular-nums">
              Viento {formatNumberCL(windSpeed, 0)} km/h desde{" "}
              {bearingToShortCardinal(windDirection)}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}

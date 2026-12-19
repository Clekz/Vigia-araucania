"use client";

import { useState } from "react";
import { HelpCircle, Loader2, Navigation, Pause, Play } from "lucide-react";
import { COMMUNES } from "@/lib/communes";
import {
  bearingToShortCardinal,
  calculateBearingDeg,
  calculateDistanceKm,
  describeIntensity,
  findNearestCommune,
  formatNumberCL,
  formatRelativeTimeEs,
} from "@/lib/geo";
import type {
  FilterState,
  Hotspot,
  ReferenceLocation,
  WeatherData,
} from "@/lib/types";
import { FilterDrawer } from "./FilterDrawer";
import { HotspotDetailPanel } from "./HotspotDetailPanel";
import { TIMELAPSE_ALL_STEP, getTimelapseShortLabel } from "./TimelapseBar";

interface MobileBottomSheetProps {
  location: ReferenceLocation;
  onSelectCommune: (communeId: string) => void;
  onRequestGps: () => void;
  gpsLoading: boolean;
  gpsError: string | null;
  weather: WeatherData | null;
  hotspots: Hotspot[];
  selectedHotspot: Hotspot | null;
  onSelectHotspot: (hotspot: Hotspot | null) => void;
  timelapseStep: number;
  onChangeTimelapseStep: (step: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  filters: FilterState;
  onChangeFilters: (next: FilterState) => void;
  showSmoke: boolean;
  onToggleSmoke: (v: boolean) => void;
  showWindFlow: boolean;
  onToggleWindFlow: (v: boolean) => void;
  showUrbanZones: boolean;
  onToggleUrbanZones: (v: boolean) => void;
}

/**
 * Unified mobile bottom sheet modeled directly on Image 3 (left iPhone):
 * Collapsed: Risk pill + single mono weather line + nearest/selected hotspot + integrated 48h slider.
 * Expanded: Commune/GPS selector + telemetry or hotspot list + filters.
 */
export function MobileBottomSheet({
  location,
  onSelectCommune,
  onRequestGps,
  gpsLoading,
  gpsError,
  weather,
  hotspots,
  selectedHotspot,
  onSelectHotspot,
  timelapseStep,
  onChangeTimelapseStep,
  isPlaying,
  onTogglePlay,
  filters,
  onChangeFilters,
  showSmoke,
  onToggleSmoke,
  showWindFlow,
  onToggleWindFlow,
  showUrbanZones,
  onToggleUrbanZones,
}: MobileBottomSheetProps) {
  const [expanded, setExpanded] = useState(false);
  const [show30Info, setShow30Info] = useState(false);

  const sorted = [...hotspots]
    .map((h) => ({
      hotspot: h,
      distanceKm: calculateDistanceKm(location.lat, location.lon, h.lat, h.lon),
      bearingShort: bearingToShortCardinal(
        calculateBearingDeg(location.lat, location.lon, h.lat, h.lon)
      ),
    }))
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const highlightHotspot = selectedHotspot ?? sorted[0]?.hotspot ?? null;
  const highlightNearest = highlightHotspot
    ? findNearestCommune(highlightHotspot.lat, highlightHotspot.lon)
    : null;

  const riskLevel = weather?.factor30.riskLevel ?? "Bajo";
  const badgeClass =
    riskLevel === "Crítico 30-30-30"
      ? "bg-[#C93B2B] text-white"
      : riskLevel === "Alto"
      ? "bg-[#B45309] text-white"
      : riskLevel === "Moderado"
      ? "bg-[#F4E8D1] text-[#92400E]"
      : "bg-[#F1F1EC] text-[#3F3F46]";

  return (
    <div className="fixed inset-x-0 bottom-0 z-20 lg:hidden">
      <div className="mx-auto max-w-xl rounded-t-xl border-t border-[#D6D5CE] bg-[#FFFFFF] shadow-[0_-6px_24px_rgba(24,24,27,0.1)]">
        {/* Pull Handle & Compact Summary (Exact Image 3 Left Layout) */}
        <div className="px-4 pt-2 pb-2.5">
          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            aria-expanded={expanded}
            aria-label={expanded ? "Contraer panel" : "Expandir panel"}
            className="mx-auto flex w-full flex-col items-center pb-2"
          >
            <span className="h-1 w-9 rounded-full bg-[#D6D5CE]" />
          </button>

          <div className="flex items-center justify-between gap-2">
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setExpanded((v) => !v)}
                className={`font-display inline-block rounded-xs px-2 py-0.5 text-[10px] font-semibold tracking-[0.04em] uppercase ${badgeClass}`}
              >
                {riskLevel}
              </button>
              <button
                type="button"
                onClick={() => setShow30Info((v) => !v)}
                aria-label="Regla 30-30-30"
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[#71717A] hover:text-[#18181B]"
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </div>
            <button
              type="button"
              onClick={() => setExpanded((v) => !v)}
              className="font-mono text-[10.5px] text-[#6B6B68]"
            >
              {location.label}
            </button>
          </div>

          {show30Info && (
            <div className="mt-1.5 rounded-sm border border-[#E4E3DD] bg-[#FAFAF7] px-2.5 py-1.5 font-mono text-[10px] text-[#52525B] tabular-nums">
              Umbrales 30-30-30: Temp ≥ 30°C · HR ≤ 30% · Viento ≥ 30 km/h
            </div>
          )}

          <button
            type="button"
            onClick={() => setExpanded((v) => !v)}
            className="w-full text-left"
          >
            {weather && (
              <div className="mt-1.5 font-mono text-[16px] font-bold tracking-tight text-[#18181B] tabular-nums">
                {formatNumberCL(weather.temperature, 0)}°{" "}
                <span className="text-[#C4C3BC]">·</span> {weather.humidity}%{" "}
                <span className="text-[#C4C3BC]">·</span>{" "}
                {formatNumberCL(weather.windSpeed, 0)} km/h{" "}
                {bearingToShortCardinal(weather.windDirection)}
              </div>
            )}

            <div className="mt-0.5 truncate font-mono text-[11px] text-[#6B6B68] tabular-nums">
              {highlightHotspot && highlightNearest
                ? `${highlightNearest.commune.name} · ${formatNumberCL(
                    highlightHotspot.frp,
                    0
                  )} MW · ${
                    describeIntensity(highlightHotspot.frp, highlightHotspot.confidence).label
                  } · ${formatRelativeTimeEs(highlightHotspot.timestamp)}`
                : "Sin focos activos en las últimas 48 horas"}
            </div>
          </button>

          {/* Integrated Compact 48h Time-Lapse Bar (Matches Image 3 Bottom Row) */}
          <div className="mt-2.5 flex items-center gap-2.5 border-t border-[#ECEBE6] pt-2">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? "Pausar" : "Reproducir"}
              className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-full border border-[#D6D5CE] bg-[#FAFAF7] text-[#18181B]"
            >
              {isPlaying ? (
                <Pause className="h-2.5 w-2.5 fill-current" />
              ) : (
                <Play className="h-2.5 w-2.5 translate-x-0.5 fill-current" />
              )}
            </button>
            <span className="shrink-0 font-mono text-[10.5px] font-medium text-[#52525B]">
              {timelapseStep >= TIMELAPSE_ALL_STEP
                ? "Últimas 48h"
                : getTimelapseShortLabel(timelapseStep)}
            </span>
            <input
              type="range"
              min={0}
              max={TIMELAPSE_ALL_STEP}
              step={1}
              value={timelapseStep}
              aria-label="Ventana temporal 48 horas"
              onChange={(e) => onChangeTimelapseStep(Number(e.target.value))}
              className="vigia-timeline-range flex-1 cursor-pointer"
            />
          </div>
        </div>

        {/* Expanded Body */}
        {expanded && (
          <div className="max-h-[62vh] overflow-y-auto border-t border-[#E4E3DD] bg-[#FFFFFF]">
            {/* Commune + GPS Selector */}
            <div className="flex items-center gap-2 border-b border-[#E4E3DD] bg-[#FAFAF7] px-4 py-2.5">
              <select
                value={location.isGps ? "gps" : location.id}
                onChange={(e) => {
                  if (e.target.value !== "gps") onSelectCommune(e.target.value);
                }}
                className="flex-1 rounded-md border border-[#D6D5CE] bg-white px-2.5 py-1.5 text-xs font-semibold text-[#18181B] outline-none"
              >
                {location.isGps && <option value="gps">{location.label}</option>}
                {COMMUNES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name} ({c.province})
                  </option>
                ))}
              </select>
              <button
                type="button"
                onClick={onRequestGps}
                disabled={gpsLoading}
                className="inline-flex items-center gap-1 rounded-md border border-[#D6D5CE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18181B]"
              >
                {gpsLoading ? (
                  <Loader2 className="h-3.5 w-3.5 animate-spin" />
                ) : (
                  <Navigation className="h-3.5 w-3.5" />
                )}
                GPS
              </button>
            </div>

            {gpsError && (
              <p className="px-4 pt-2 text-[11px] text-[#C93B2B]">{gpsError}</p>
            )}

            {selectedHotspot ? (
              <HotspotDetailPanel
                hotspot={selectedHotspot}
                location={location}
                weather={weather}
                onClose={() => onSelectHotspot(null)}
              />
            ) : (
              <div className="px-4 py-3">
                <div className="font-mono text-[10px] font-medium tracking-[0.09em] text-[#6B6B68] uppercase">
                  Focos activos ({sorted.length})
                </div>
                {sorted.length === 0 ? (
                  <p className="mt-2 text-xs text-[#6B6B68]">
                    No hay focos en la ventana seleccionada.
                  </p>
                ) : (
                  <ul className="mt-2 divide-y divide-[#ECEBE6]">
                    {sorted.slice(0, 6).map(({ hotspot, distanceKm, bearingShort }) => {
                      const intensity = describeIntensity(
                        hotspot.frp,
                        hotspot.confidence
                      );
                      const near = findNearestCommune(hotspot.lat, hotspot.lon);
                      return (
                        <li key={hotspot.id}>
                          <button
                            type="button"
                            onClick={() => onSelectHotspot(hotspot)}
                            className="flex w-full items-baseline justify-between gap-2 py-2 text-left"
                          >
                            <div className="min-w-0">
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-[#18181B]">
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: intensity.dotColor }}
                                />
                                <span className="truncate">
                                  {hotspot.zoneHint ?? near.commune.name}
                                </span>
                              </div>
                              <div className="mt-0.5 pl-3.5 font-mono text-[10.5px] text-[#6B6B68] tabular-nums">
                                a {formatNumberCL(distanceKm, 1)} km {bearingShort} ·{" "}
                                {formatNumberCL(hotspot.frp, 0)} MW ·{" "}
                                <span className={intensity.textColor}>{intensity.label}</span>
                              </div>
                            </div>
                          </button>
                        </li>
                      );
                    })}
                  </ul>
                )}
              </div>
            )}

            <FilterDrawer
              filters={filters}
              onChange={onChangeFilters}
              showSmoke={showSmoke}
              onToggleSmoke={onToggleSmoke}
              showWindFlow={showWindFlow}
              onToggleWindFlow={onToggleWindFlow}
              showUrbanZones={showUrbanZones}
              onToggleUrbanZones={onToggleUrbanZones}
            />
          </div>
        )}
      </div>
    </div>
  );
}

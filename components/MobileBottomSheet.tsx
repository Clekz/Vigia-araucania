"use client";

import { useRef, useState } from "react";
import { HelpCircle, Loader2, Navigation, Pause, Play } from "lucide-react";
import { CAUTIN_COMMUNES, MALLECO_COMMUNES } from "@/lib/communes";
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
 * Swipeable Mobile Bottom Sheet with real finger/pointer drag physics:
 * - Drag up smoothly from collapsed state to expand (snap threshold: 36px or fast flick)
 * - Drag down from expanded state to collapse cleanly
 * - Tap on grip/summary still toggles cleanly
 * - Interactive controls (range slider, Play/Pause, ?) never interfere with sheet dragging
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
  const [dragOffsetY, setDragOffsetY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const gestureRef = useRef<{
    startY: number;
    startTime: number;
    active: boolean;
    moved: boolean;
  }>({ startY: 0, startTime: 0, active: false, moved: false });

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
      ? "bg-[var(--badge-mod-bg)] text-[var(--badge-mod-text)]"
      : "bg-[var(--badge-low-bg)] text-[var(--badge-low-text)]";

  const handleDragStart = (e: React.PointerEvent<HTMLDivElement>) => {
    // Allow range slider & inner buttons to work natively without triggering drag
    if ((e.target as HTMLElement).closest("input, button, select")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    gestureRef.current = {
      startY: e.clientY,
      startTime: performance.now(),
      active: true,
      moved: false,
    };
    setIsDragging(true);
    setDragOffsetY(0);
  };

  const handleDragMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!gestureRef.current.active) return;
    const rawDelta = e.clientY - gestureRef.current.startY;
    if (Math.abs(rawDelta) > 6) {
      gestureRef.current.moved = true;
    }

    // Visual elastic follow: pull up smoothly when collapsed, pull down smoothly when expanded
    if (expanded) {
      const clamped = rawDelta < 0 ? rawDelta * 0.18 : Math.min(240, rawDelta);
      setDragOffsetY(clamped);
    } else {
      const clamped = rawDelta > 0 ? rawDelta * 0.18 : Math.max(-140, rawDelta);
      setDragOffsetY(clamped);
    }
  };

  const handleDragEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!gestureRef.current.active) return;
    const deltaY = e.clientY - gestureRef.current.startY;
    const elapsed = Math.max(1, performance.now() - gestureRef.current.startTime);
    const velocity = deltaY / elapsed; // px/ms
    const moved = gestureRef.current.moved;

    gestureRef.current.active = false;
    setIsDragging(false);
    setDragOffsetY(0);

    if (!moved) {
      // Crisp tap toggles open/close
      setExpanded((prev) => !prev);
      return;
    }

    if (!expanded) {
      // Swipe up past 36px or quick upward flick opens the sheet
      if (deltaY < -36 || velocity < -0.28) {
        setExpanded(true);
      }
    } else {
      // Swipe down past 44px or quick downward flick collapses the sheet
      if (deltaY > 44 || velocity > 0.28) {
        setExpanded(false);
      }
    }
  };

  // Visual preview height/translate while dragging upward from collapsed state
  const liveTranslateY = expanded
    ? Math.max(0, dragOffsetY)
    : Math.min(0, dragOffsetY * 0.45);

  return (
    <div className="fixed inset-x-0 bottom-0 z-20 lg:hidden">
      <div
        style={{
          transform: `translateY(${liveTranslateY}px)`,
        }}
        className={`mx-auto max-w-xl rounded-t-xl border-t border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-[0_-6px_28px_rgba(0,0,0,0.16)] ${
          isDragging ? "" : "transition-transform duration-200 ease-out"
        }`}
      >
        {/* Swipeable Header Zone (touch-none ensures smooth vertical drag without page bounce) */}
        <div
          onPointerDown={handleDragStart}
          onPointerMove={handleDragMove}
          onPointerUp={handleDragEnd}
          onPointerCancel={handleDragEnd}
          className="touch-none select-none px-4 pt-2 pb-2.5"
        >
          {/* Visual Grip Bar */}
          <div className="mx-auto flex w-full cursor-grab flex-col items-center pb-2 active:cursor-grabbing">
            <span className="h-1 w-10 rounded-full bg-[var(--border-strong)]" />
          </div>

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
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </button>
            </div>
            <span className="font-mono text-[10.5px] text-[var(--text-muted)]">
              {location.label}
            </span>
          </div>

          {show30Info && (
            <div className="mt-1.5 rounded-sm border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-1.5 font-mono text-[10px] text-[var(--text-secondary)] tabular-nums">
              Umbrales 30-30-30: Temp ≥ 30°C · HR ≤ 30% · Viento ≥ 30 km/h
            </div>
          )}

          {weather && (
            <div className="mt-1.5 font-mono text-[16px] font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
              {formatNumberCL(weather.temperature, 0)}°{" "}
              <span className="text-[var(--text-faint)]">·</span> {weather.humidity}%{" "}
              <span className="text-[var(--text-faint)]">·</span>{" "}
              {formatNumberCL(weather.windSpeed, 0)} km/h{" "}
              {bearingToShortCardinal(weather.windDirection)}
            </div>
          )}

          <div className="mt-0.5 truncate font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
            {highlightHotspot && highlightNearest
              ? `${highlightNearest.commune.name} · ${formatNumberCL(
                  highlightHotspot.frp,
                  0
                )} MW · ${
                  describeIntensity(highlightHotspot.frp, highlightHotspot.confidence).label
                } · ${formatRelativeTimeEs(highlightHotspot.timestamp)}`
              : "Sin focos activos en las últimas 48 horas"}
          </div>

          {/* Integrated Compact 48h Time-Lapse Bar (slide thumb directly to scrub) */}
          <div className="mt-2.5 flex items-center gap-2.5 border-t border-[var(--border-hairline)] pt-2">
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? "Pausar" : "Reproducir"}
              className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border transition-colors ${
                isPlaying
                  ? "border-[var(--ink-solid)] bg-[var(--ink-solid)] text-[var(--ink-solid-fg)]"
                  : "border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-primary)]"
              }`}
            >
              {isPlaying ? (
                <Pause className="h-2.5 w-2.5 fill-current" />
              ) : (
                <Play className="h-2.5 w-2.5 translate-x-0.5 fill-current" />
              )}
            </button>
            <span className="shrink-0 font-mono text-[10.5px] font-medium text-[var(--text-secondary)]">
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
          <div className="max-h-[62vh] overflow-y-auto border-t border-[var(--border-subtle)] bg-[var(--bg-surface)]">
            {/* Commune + GPS Selector */}
            <div className="flex items-center gap-2 border-b border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-2.5">
              <select
                value={location.isGps ? "gps" : location.id}
                onChange={(e) => {
                  if (e.target.value !== "gps") onSelectCommune(e.target.value);
                }}
                className="flex-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-semibold text-[var(--text-primary)] outline-none"
              >
                {location.isGps && <option value="gps">{location.label}</option>}
                <optgroup label={`Provincia de Cautín (${CAUTIN_COMMUNES.length})`}>
                  {CAUTIN_COMMUNES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
                <optgroup label={`Provincia de Malleco (${MALLECO_COMMUNES.length})`}>
                  {MALLECO_COMMUNES.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </optgroup>
              </select>
              <button
                type="button"
                onClick={onRequestGps}
                disabled={gpsLoading}
                className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)]"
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
              <p className="px-4 pt-2 text-[11px] text-[var(--fire-text)]">{gpsError}</p>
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
                <div className="font-display text-[10px] font-semibold tracking-[0.06em] text-[var(--text-muted)] uppercase">
                  Focos cercanos ({sorted.length})
                </div>
                {sorted.length === 0 ? (
                  <p className="mt-2 text-xs text-[var(--text-muted)]">
                    No hay focos en la ventana seleccionada.
                  </p>
                ) : (
                  <ul className="mt-2 divide-y divide-[var(--border-hairline)]">
                    {sorted.slice(0, 8).map(({ hotspot, distanceKm, bearingShort }) => {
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
                              <div className="flex items-center gap-1.5 text-xs font-semibold text-[var(--text-primary)]">
                                <span
                                  className="h-2 w-2 shrink-0 rounded-full"
                                  style={{ backgroundColor: intensity.dotColor }}
                                />
                                <span className="truncate">
                                  {hotspot.zoneHint ?? near.commune.name}
                                </span>
                              </div>
                              <div className="mt-0.5 pl-3.5 font-mono text-[10.5px] text-[var(--text-muted)] tabular-nums">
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

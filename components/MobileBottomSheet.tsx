"use client";

import { useState } from "react";
import { ChevronDown, ChevronUp, Flame, MapPin } from "lucide-react";
import {
  bearingToCardinal,
  calculateBearingDeg,
  calculateDistanceKm,
  describeIntensity,
  formatNumberCL,
} from "@/lib/geo";
import type { Hotspot, ReferenceLocation, WeatherData } from "@/lib/types";
import { Factor30Card } from "./Factor30Card";

interface MobileBottomSheetProps {
  location: ReferenceLocation;
  onSelectCommune: (communeId: string) => void;
  onRequestGps: () => void;
  gpsLoading: boolean;
  gpsError: string | null;
  weather: WeatherData | null;
  weatherLoading: boolean;
  nearestHotspot: Hotspot | null;
  onSelectHotspot: (hotspot: Hotspot) => void;
}

export function MobileBottomSheet({
  location,
  onSelectCommune,
  onRequestGps,
  gpsLoading,
  gpsError,
  weather,
  weatherLoading,
  nearestHotspot,
  onSelectHotspot,
}: MobileBottomSheetProps) {
  const [expanded, setExpanded] = useState(false);

  const nearestSummary = nearestHotspot
    ? (() => {
        const km = calculateDistanceKm(
          location.lat,
          location.lon,
          nearestHotspot.lat,
          nearestHotspot.lon
        );
        const card = bearingToCardinal(
          calculateBearingDeg(
            location.lat,
            location.lon,
            nearestHotspot.lat,
            nearestHotspot.lon
          )
        );
        const intensity = describeIntensity(
          nearestHotspot.frp,
          nearestHotspot.confidence
        );
        return { km, card, intensity };
      })()
    : null;

  const riskLevel = weather?.factor30.riskLevel ?? "Cargando...";
  const riskBadgeClass =
    riskLevel === "Crítico 30-30-30"
      ? "bg-red-600 text-white"
      : riskLevel === "Alto"
      ? "bg-orange-600 text-white"
      : riskLevel === "Moderado"
      ? "bg-amber-500 text-white"
      : "bg-emerald-600 text-white";

  return (
    <div className="fixed inset-x-0 bottom-0 z-20 lg:hidden">
      <div className="mx-auto max-w-xl rounded-t-2xl border-t border-slate-200 bg-white/98 shadow-[0_-8px_30px_rgba(15,23,42,0.12)] backdrop-blur-md">
        {/* Pull Handle + Summary Bar */}
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="flex w-full flex-col items-center px-4 pt-2 pb-3 text-left"
        >
          <span className="h-1 w-10 rounded-full bg-slate-300" />
          <div className="mt-2.5 flex w-full items-center justify-between gap-2">
            <div className="min-w-0">
              <div className="flex items-center gap-2">
                <span className="truncate text-xs font-semibold text-slate-900">
                  {location.label}
                </span>
                <span
                  className={`rounded-full px-2 py-0.5 text-[10px] font-semibold ${riskBadgeClass}`}
                >
                  {riskLevel}
                </span>
              </div>
              <p className="mt-0.5 truncate text-[11px] text-slate-600 tabular-nums">
                {nearestSummary
                  ? `Foco más cercano a ${formatNumberCL(nearestSummary.km, 1)} km al ${nearestSummary.card} (${nearestSummary.intensity.label})`
                  : "Sin focos activos cercanos en la ventana actual"}
              </p>
            </div>
            <span className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg bg-slate-100 text-slate-600">
              {expanded ? (
                <ChevronDown className="h-4 w-4" />
              ) : (
                <ChevronUp className="h-4 w-4" />
              )}
            </span>
          </div>
        </button>

        {/* Expandable Body */}
        {expanded && (
          <div className="max-h-[68vh] overflow-y-auto border-t border-slate-100 px-3 pt-3 pb-4">
            <Factor30Card
              location={location}
              onSelectCommune={onSelectCommune}
              onRequestGps={onRequestGps}
              gpsLoading={gpsLoading}
              gpsError={gpsError}
              weather={weather}
              weatherLoading={weatherLoading}
            />

            {nearestHotspot && nearestSummary && (
              <button
                type="button"
                onClick={() => {
                  onSelectHotspot(nearestHotspot);
                  setExpanded(false);
                }}
                className="mt-3 flex w-full items-center justify-between rounded-xl border border-orange-200 bg-orange-50/70 p-3 text-left transition-colors hover:bg-orange-50"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-orange-950">
                    <Flame className="h-3.5 w-3.5 text-orange-600" />
                    Alerta más cercana
                  </div>
                  <p className="mt-0.5 text-xs text-orange-900 tabular-nums">
                    A {formatNumberCL(nearestSummary.km, 1)} km al {nearestSummary.card} ·
                    Intensidad {nearestSummary.intensity.label}
                  </p>
                </div>
                <span className="inline-flex shrink-0 items-center gap-1 rounded-lg bg-white px-2.5 py-1 text-[11px] font-semibold text-orange-700 shadow-2xs">
                  <MapPin className="h-3 w-3" />
                  Ver
                </span>
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

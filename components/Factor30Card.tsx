"use client";

import {
  AlertTriangle,
  CheckCircle2,
  Droplets,
  Flame,
  Loader2,
  MapPin,
  Navigation,
  Thermometer,
  Wind,
} from "lucide-react";
import { COMMUNES } from "@/lib/communes";
import { bearingToCardinal, bearingToShortCardinal, formatNumberCL } from "@/lib/geo";
import type { ReferenceLocation, RiskLevel, WeatherData } from "@/lib/types";

interface Factor30CardProps {
  location: ReferenceLocation;
  onSelectCommune: (communeId: string) => void;
  onRequestGps: () => void;
  gpsLoading: boolean;
  gpsError: string | null;
  weather: WeatherData | null;
  weatherLoading: boolean;
  compact?: boolean;
}

function getRiskPalette(risk: RiskLevel) {
  switch (risk) {
    case "Crítico 30-30-30":
      return {
        badge: "bg-red-600 text-white shadow-sm shadow-red-600/25",
        surface: "border-red-200/90 bg-gradient-to-br from-red-50 via-red-50/70 to-orange-50/60",
        barColor: "bg-gradient-to-r from-red-600 to-orange-500",
        text: "text-red-950",
        ring: "ring-red-200/70",
      };
    case "Alto":
      return {
        badge: "bg-orange-600 text-white shadow-sm shadow-orange-600/20",
        surface: "border-orange-200/90 bg-gradient-to-br from-orange-50 via-amber-50/60 to-white",
        barColor: "bg-gradient-to-r from-orange-500 to-amber-500",
        text: "text-orange-950",
        ring: "ring-orange-200/70",
      };
    case "Moderado":
      return {
        badge: "bg-amber-500 text-white",
        surface: "border-amber-200/90 bg-gradient-to-br from-amber-50/80 to-white",
        barColor: "bg-amber-500",
        text: "text-amber-950",
        ring: "ring-amber-200/60",
      };
    default:
      return {
        badge: "bg-emerald-600 text-white",
        surface: "border-emerald-200/90 bg-gradient-to-br from-emerald-50/80 via-teal-50/30 to-white",
        barColor: "bg-emerald-500",
        text: "text-emerald-950",
        ring: "ring-emerald-200/60",
      };
  }
}

export function Factor30Card({
  location,
  onSelectCommune,
  onRequestGps,
  gpsLoading,
  gpsError,
  weather,
  weatherLoading,
  compact = false,
}: Factor30CardProps) {
  const palette = weather ? getRiskPalette(weather.factor30.riskLevel) : null;

  const tempPct = weather
    ? Math.min(100, Math.max(8, Math.round((weather.temperature / 40) * 100)))
    : 0;
  // For humidity, LOWER is more dangerous -> bar fills as dryness increases
  const drynessPct = weather
    ? Math.min(100, Math.max(8, Math.round(((100 - weather.humidity) / 85) * 100)))
    : 0;
  const windPct = weather
    ? Math.min(100, Math.max(8, Math.round((weather.windSpeed / 50) * 100)))
    : 0;

  return (
    <section className="rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-sm sm:p-4">
      {/* Location Selector Row */}
      <div className="flex flex-col gap-2">
        <div className="flex items-center justify-between gap-2">
          <label
            htmlFor="commune-select"
            className="flex items-center gap-1.5 text-[11px] font-bold tracking-wider text-slate-500 uppercase"
          >
            <MapPin className="h-3.5 w-3.5 text-orange-600" />
            Comuna de referencia
          </label>
          <button
            type="button"
            onClick={onRequestGps}
            disabled={gpsLoading}
            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-slate-50 px-2.5 py-1 text-[11px] font-semibold text-slate-700 transition-colors hover:border-orange-300 hover:bg-orange-50/60 hover:text-orange-900 disabled:opacity-60"
          >
            {gpsLoading ? (
              <Loader2 className="h-3 w-3 animate-spin text-orange-600" />
            ) : (
              <Navigation className="h-3 w-3 text-orange-600" />
            )}
            <span>Usar mi ubicación</span>
          </button>
        </div>

        <select
          id="commune-select"
          value={location.isGps ? "gps" : location.id}
          onChange={(e) => {
            if (e.target.value !== "gps") {
              onSelectCommune(e.target.value);
            }
          }}
          className="w-full rounded-xl border border-slate-200 bg-slate-50/80 px-3 py-2 text-sm font-semibold text-slate-900 outline-none transition-all focus:border-orange-400 focus:bg-white focus:ring-2 focus:ring-orange-100"
        >
          {location.isGps && (
            <option value="gps">
              {location.label} ({location.lat.toFixed(3)}, {location.lon.toFixed(3)})
            </option>
          )}
          <optgroup label="Provincia de Cautín">
            {COMMUNES.filter((c) => c.province === "Cautín").map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </optgroup>
          <optgroup label="Provincia de Malleco">
            {COMMUNES.filter((c) => c.province === "Malleco").map((c) => (
              <option key={c.id} value={c.id}>
                {c.name}
              </option>
            ))}
          </optgroup>
        </select>

        {gpsError && (
          <p className="text-[11px] text-red-600" role="alert">
            {gpsError}
          </p>
        )}
      </div>

      {/* Factor 30-30-30 Traffic Light */}
      <div className="mt-3.5 border-t border-slate-100 pt-3.5">
        {weatherLoading && !weather ? (
          <div className="space-y-2.5 animate-pulse">
            <div className="h-6 w-40 rounded-lg bg-slate-100" />
            <div className="grid grid-cols-3 gap-2">
              <div className="h-20 rounded-xl bg-slate-100" />
              <div className="h-20 rounded-xl bg-slate-100" />
              <div className="h-20 rounded-xl bg-slate-100" />
            </div>
          </div>
        ) : weather && palette ? (
          <>
            {/* Status Header */}
            <div className={`rounded-xl border p-3 ${palette.surface}`}>
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-2">
                  {weather.factor30.metCount >= 2 ? (
                    <AlertTriangle className={`h-4 w-4 shrink-0 ${palette.text}`} />
                  ) : (
                    <CheckCircle2 className={`h-4 w-4 shrink-0 ${palette.text}`} />
                  )}
                  <span className="text-xs font-bold tracking-tight text-slate-900">
                    Factor 30-30-30
                  </span>
                </div>
                <span
                  className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-bold tracking-tight ${palette.badge}`}
                >
                  {weather.factor30.metCount === 3 && (
                    <Flame className="h-3 w-3" />
                  )}
                  {weather.factor30.riskLevel}
                </span>
              </div>

              {/* 3-segment meter */}
              <div className="mt-2.5 flex gap-1.5" aria-hidden="true">
                {[0, 1, 2].map((idx) => (
                  <div
                    key={idx}
                    className={`h-1.5 flex-1 rounded-full transition-all ${
                      idx < weather.factor30.metCount
                        ? palette.barColor
                        : "bg-slate-200/80"
                    }`}
                  />
                ))}
              </div>

              <p className={`mt-2 text-xs leading-snug font-semibold ${palette.text}`}>
                {weather.factor30.summary}
              </p>
              {!compact && (
                <p className="mt-1 text-[11px] leading-relaxed text-slate-700">
                  {weather.factor30.advice}
                </p>
              )}
            </div>

            {/* 3 Metrics with Live Threshold Gauges */}
            <div className="mt-2.5 grid grid-cols-3 gap-2">
              {/* Temperature */}
              <div
                className={`rounded-xl border p-2.5 transition-colors ${
                  weather.factor30.tempExceeded
                    ? "border-red-200 bg-red-50/70"
                    : "border-slate-200/80 bg-slate-50/70"
                }`}
              >
                <div className="flex items-center justify-between">
                  <Thermometer
                    className={`h-3.5 w-3.5 ${
                      weather.factor30.tempExceeded ? "text-red-600" : "text-slate-400"
                    }`}
                  />
                  <span
                    className={`text-[10px] font-bold tabular-nums ${
                      weather.factor30.tempExceeded ? "text-red-700" : "text-slate-400"
                    }`}
                  >
                    ≥30°
                  </span>
                </div>
                <div className="mt-1 text-base font-extrabold tracking-tight text-slate-900 tabular-nums">
                  {formatNumberCL(weather.temperature, 1)}°C
                </div>
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-200/80">
                  <div
                    className={`h-full rounded-full transition-all ${
                      weather.factor30.tempExceeded ? "bg-red-600" : "bg-slate-400"
                    }`}
                    style={{ width: `${tempPct}%` }}
                  />
                </div>
                <div className="mt-1 text-[10px] font-medium text-slate-500">
                  {weather.factor30.tempExceeded ? "Crítica" : "Temp."}
                </div>
              </div>

              {/* Humidity */}
              <div
                className={`rounded-xl border p-2.5 transition-colors ${
                  weather.factor30.humidityExceeded
                    ? "border-red-200 bg-red-50/70"
                    : "border-slate-200/80 bg-slate-50/70"
                }`}
              >
                <div className="flex items-center justify-between">
                  <Droplets
                    className={`h-3.5 w-3.5 ${
                      weather.factor30.humidityExceeded ? "text-red-600" : "text-slate-400"
                    }`}
                  />
                  <span
                    className={`text-[10px] font-bold tabular-nums ${
                      weather.factor30.humidityExceeded ? "text-red-700" : "text-slate-400"
                    }`}
                  >
                    ≤30%
                  </span>
                </div>
                <div className="mt-1 text-base font-extrabold tracking-tight text-slate-900 tabular-nums">
                  {weather.humidity}%
                </div>
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-200/80">
                  <div
                    className={`h-full rounded-full transition-all ${
                      weather.factor30.humidityExceeded ? "bg-red-600" : "bg-sky-500"
                    }`}
                    style={{ width: `${drynessPct}%` }}
                  />
                </div>
                <div className="mt-1 text-[10px] font-medium text-slate-500">
                  {weather.factor30.humidityExceeded ? "Muy seca" : "Humedad"}
                </div>
              </div>

              {/* Wind */}
              <div
                className={`rounded-xl border p-2.5 transition-colors ${
                  weather.factor30.windExceeded
                    ? "border-red-200 bg-red-50/70"
                    : "border-slate-200/80 bg-slate-50/70"
                }`}
              >
                <div className="flex items-center justify-between">
                  <Wind
                    className={`h-3.5 w-3.5 ${
                      weather.factor30.windExceeded ? "text-red-600" : "text-slate-400"
                    }`}
                  />
                  <span
                    className={`text-[10px] font-bold tabular-nums ${
                      weather.factor30.windExceeded ? "text-red-700" : "text-slate-400"
                    }`}
                  >
                    ≥30
                  </span>
                </div>
                <div className="mt-1 text-base font-extrabold tracking-tight text-slate-900 tabular-nums">
                  {formatNumberCL(weather.windSpeed, 0)}
                  <span className="ml-0.5 text-[10px] font-medium text-slate-500">
                    km/h
                  </span>
                </div>
                <div className="mt-1.5 h-1 w-full overflow-hidden rounded-full bg-slate-200/80">
                  <div
                    className={`h-full rounded-full transition-all ${
                      weather.factor30.windExceeded ? "bg-red-600" : "bg-orange-400"
                    }`}
                    style={{ width: `${windPct}%` }}
                  />
                </div>
                <div className="mt-1 text-[10px] font-medium text-slate-500">
                  {weather.factor30.windExceeded ? "Ráfagas" : "Viento"}
                </div>
              </div>
            </div>

            {/* Wind Direction & Live Rotating Downwind Vector */}
            <div className="mt-2.5 flex items-center justify-between rounded-xl border border-slate-200/80 bg-slate-900 px-3 py-2 text-[11px] text-slate-200">
              <div className="flex items-center gap-2">
                <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-white/10">
                  <svg
                    viewBox="0 0 24 24"
                    className="h-4 w-4 transition-transform duration-500"
                    style={{ transform: `rotate(${weather.downwindDirection}deg)` }}
                    aria-hidden="true"
                  >
                    <path d="M12 3 L16 14 L12 11.5 L8 14 Z" fill="#fb923c" />
                  </svg>
                </span>
                <span>
                  Desde{" "}
                  <strong className="font-semibold text-white">
                    {bearingToShortCardinal(weather.windDirection)} ({weather.windDirection}°)
                  </strong>
                </span>
              </div>
              <span className="font-semibold text-orange-300">
                Humo → {bearingToCardinal(weather.downwindDirection)}
              </span>
            </div>
          </>
        ) : (
          <div className="rounded-xl border border-slate-200 bg-slate-50 p-3 text-xs text-slate-500">
            No se pudo obtener la meteorología actual. Reintenta o activa Modo Simulación.
          </div>
        )}
      </div>
    </section>
  );
}

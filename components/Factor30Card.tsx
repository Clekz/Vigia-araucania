"use client";

import { AlertTriangle } from "lucide-react";
import { bearingToShortCardinal, formatNumberCL } from "@/lib/geo";
import type { RiskLevel, WeatherData } from "@/lib/types";

interface Factor30CardProps {
  weather: WeatherData | null;
  weatherLoading: boolean;
  gpsError?: string | null;
}

function getRiskStyle(risk: RiskLevel): { badge: string; showIcon: boolean } {
  switch (risk) {
    case "Crítico 30-30-30":
      return {
        badge: "bg-[#C93B2B] text-white",
        showIcon: true,
      };
    case "Alto":
      return {
        badge: "bg-[#B45309] text-white",
        showIcon: true,
      };
    case "Moderado":
      return {
        badge: "bg-[#F4E8D1] text-[#92400E] border border-[#E5CFA3]",
        showIcon: false,
      };
    default:
      return {
        badge: "bg-[#F1F1EC] text-[#3F3F46] border border-[#DFDED7]",
        showIcon: false,
      };
  }
}

/**
 * Flat Swiss-editorial meteorological block (matching Image 1 & 2):
 * One crisp monospaced line for Temp · HR · Wind + single status badge. Zero redundancy.
 */
export function Factor30Card({
  weather,
  weatherLoading,
  gpsError,
}: Factor30CardProps) {
  return (
    <section className="border-b border-[#E4E3DD] px-4 py-3.5">
      <div className="font-display text-[10.5px] font-semibold tracking-[0.06em] text-[#6B6B68] uppercase">
        Factor Meteorológico 30-30-30
      </div>

      {weatherLoading && !weather ? (
        <div className="mt-2.5 space-y-2 animate-pulse">
          <div className="h-9 w-full rounded-md bg-[#F0EFEA]" />
          <div className="h-4 w-32 rounded-sm bg-[#F0EFEA]" />
        </div>
      ) : weather ? (
        <>
          {/* Single crisp boxed telemetry strip (Image 2 exact typography) */}
          <div className="mt-2.5 flex items-center justify-between rounded-md border border-[#D6D5CE] bg-[#FAFAF7] px-3 py-2">
            <div className="flex items-baseline gap-2 font-display text-[15px] font-semibold tracking-[-0.015em] text-[#18181B] tabular-nums">
              <span className={weather.factor30.tempExceeded ? "text-[#C93B2B]" : ""}>
                {formatNumberCL(weather.temperature, 0)}°C
              </span>
              <span className="text-[#C4C3BC]">·</span>
              <span className={weather.factor30.humidityExceeded ? "text-[#C93B2B]" : ""}>
                {weather.humidity}% HR
              </span>
              <span className="text-[#C4C3BC]">·</span>
              <span className={weather.factor30.windExceeded ? "text-[#C93B2B]" : ""}>
                {formatNumberCL(weather.windSpeed, 0)} km/h{" "}
                {bearingToShortCardinal(weather.windDirection)}
              </span>
            </div>

            {/* Rotated arrow showing downwind advance vector */}
            <span
              title={`Propagación hacia ${weather.downwindDirection}° ${bearingToShortCardinal(
                weather.downwindDirection
              )}`}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center text-[#18181B]"
            >
              <svg
                viewBox="0 0 16 16"
                className="h-3.5 w-3.5 transition-transform duration-500"
                style={{ transform: `rotate(${weather.downwindDirection}deg)` }}
                fill="none"
                aria-hidden="true"
              >
                <path
                  d="M8 2.5V13.5M8 2.5L4.5 6M8 2.5L11.5 6"
                  stroke="currentColor"
                  strokeWidth="1.5"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                />
              </svg>
            </span>
          </div>

          {/* Status Pill + Threshold Spec */}
          <div className="mt-2.5 flex flex-wrap items-center gap-2">
            {(() => {
              const st = getRiskStyle(weather.factor30.riskLevel);
              return (
                <span
                  className={`font-display inline-flex items-center gap-1 rounded-xs px-2 py-0.5 text-[10.5px] font-semibold tracking-[0.04em] uppercase ${st.badge}`}
                >
                  {st.showIcon && <AlertTriangle className="h-3 w-3" />}
                  {weather.factor30.riskLevel}
                </span>
              );
            })()}

            <span className="text-[11px] text-[#6B6B68] tabular-nums">
              <span className={weather.factor30.tempExceeded ? "font-semibold text-[#C93B2B]" : ""}>
                Temp ≥ 30°C
              </span>{" "}
              |{" "}
              <span
                className={weather.factor30.humidityExceeded ? "font-semibold text-[#C93B2B]" : ""}
              >
                Humedad ≤ 30%
              </span>{" "}
              |{" "}
              <span className={weather.factor30.windExceeded ? "font-semibold text-[#C93B2B]" : ""}>
                Viento ≥ 30 km/h
              </span>
            </span>
          </div>
        </>
      ) : (
        <p className="mt-2 text-xs text-[#6B6B68]">
          Sin lectura meteorológica disponible.
        </p>
      )}

      {gpsError && (
        <p className="mt-2 text-[11px] text-[#C93B2B]" role="alert">
          {gpsError}
        </p>
      )}
    </section>
  );
}

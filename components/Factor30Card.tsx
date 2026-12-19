"use client";

import { useEffect, useRef, useState } from "react";
import { AlertTriangle, HelpCircle } from "lucide-react";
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
        badge:
          "bg-[var(--badge-mod-bg)] text-[var(--badge-mod-text)] border border-[var(--badge-mod-border)]",
        showIcon: false,
      };
    default:
      return {
        badge:
          "bg-[var(--badge-low-bg)] text-[var(--badge-low-text)] border border-[var(--badge-low-border)]",
        showIcon: false,
      };
  }
}

export function Factor30Card({
  weather,
  weatherLoading,
  gpsError,
}: Factor30CardProps) {
  const [infoOpen, setInfoOpen] = useState(false);
  const popoverRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (!infoOpen) return;
    const handleOutside = (e: MouseEvent) => {
      if (popoverRef.current && !popoverRef.current.contains(e.target as Node)) {
        setInfoOpen(false);
      }
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") setInfoOpen(false);
    };
    document.addEventListener("mousedown", handleOutside);
    window.addEventListener("keydown", handleKey);
    return () => {
      document.removeEventListener("mousedown", handleOutside);
      window.removeEventListener("keydown", handleKey);
    };
  }, [infoOpen]);

  return (
    <section className="border-b border-[var(--border-subtle)] px-4 py-3.5">
      <div className="font-display text-[10.5px] font-semibold tracking-[0.06em] text-[var(--text-muted)] uppercase">
        Factor Meteorológico 30-30-30
      </div>

      {weatherLoading && !weather ? (
        <div className="mt-2.5 space-y-2 animate-pulse">
          <div className="h-9 w-full rounded-md bg-[var(--bg-track)]" />
          <div className="h-4 w-32 rounded-sm bg-[var(--bg-track)]" />
        </div>
      ) : weather ? (
        <>
          <div className="mt-2.5 flex items-center justify-between rounded-md border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-3 py-2">
            <div className="flex items-baseline gap-2 font-mono text-[13.5px] font-semibold tracking-tight text-[var(--text-primary)] tabular-nums">
              <span
                className={
                  weather.factor30.tempExceeded ? "text-[var(--fire-text)]" : ""
                }
              >
                {formatNumberCL(weather.temperature, 0)}°C
              </span>
              <span className="text-[var(--text-faint)]">·</span>
              <span
                className={
                  weather.factor30.humidityExceeded ? "text-[var(--fire-text)]" : ""
                }
              >
                {weather.humidity}% HR
              </span>
              <span className="text-[var(--text-faint)]">·</span>
              <span
                className={
                  weather.factor30.windExceeded ? "text-[var(--fire-text)]" : ""
                }
              >
                {formatNumberCL(weather.windSpeed, 0)} km/h{" "}
                {bearingToShortCardinal(weather.windDirection)}
              </span>
            </div>

            <span
              title={`Propagación hacia ${weather.downwindDirection}° ${bearingToShortCardinal(
                weather.downwindDirection
              )}`}
              className="inline-flex h-5 w-5 shrink-0 items-center justify-center text-[var(--text-primary)]"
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

          <div className="mt-2.5 flex items-center gap-1.5">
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

            <div
              ref={popoverRef}
              className="relative inline-flex items-center"
              onMouseEnter={() => setInfoOpen(true)}
              onMouseLeave={() => setInfoOpen(false)}
            >
              <button
                type="button"
                onClick={() => setInfoOpen((v) => !v)}
                aria-expanded={infoOpen}
                aria-label="Explicación de los umbrales 30-30-30"
                className="inline-flex h-5 w-5 items-center justify-center rounded-full text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
              >
                <HelpCircle className="h-3.5 w-3.5" />
              </button>

              {infoOpen && (
                <div
                  role="tooltip"
                  className="absolute top-full left-0 z-40 mt-1.5 w-60 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] p-2.5 text-[11px] text-[var(--text-secondary)] shadow-lg"
                >
                  <div className="font-display text-[10px] font-semibold tracking-[0.05em] text-[var(--text-primary)] uppercase">
                    Regla operacional 30-30-30
                  </div>
                  <p className="mt-1 leading-snug text-[var(--text-secondary)]">
                    El riesgo extremo de propagación se activa al coincidir tres umbrales:
                  </p>
                  <ul className="mt-1.5 space-y-1 font-mono text-[10.5px] tabular-nums">
                    <li className="flex items-center justify-between">
                      <span>Temperatura ≥ 30 °C</span>
                      <span
                        className={
                          weather.factor30.tempExceeded
                            ? "font-semibold text-[var(--fire-text)]"
                            : "text-[var(--text-muted)]"
                        }
                      >
                        {formatNumberCL(weather.temperature, 0)}°C
                      </span>
                    </li>
                    <li className="flex items-center justify-between">
                      <span>Humedad ≤ 30%</span>
                      <span
                        className={
                          weather.factor30.humidityExceeded
                            ? "font-semibold text-[var(--fire-text)]"
                            : "text-[var(--text-muted)]"
                        }
                      >
                        {weather.humidity}%
                      </span>
                    </li>
                    <li className="flex items-center justify-between">
                      <span>Viento ≥ 30 km/h</span>
                      <span
                        className={
                          weather.factor30.windExceeded
                            ? "font-semibold text-[var(--fire-text)]"
                            : "text-[var(--text-muted)]"
                        }
                      >
                        {formatNumberCL(weather.windSpeed, 0)} km/h
                      </span>
                    </li>
                  </ul>
                </div>
              )}
            </div>
          </div>
        </>
      ) : (
        <p className="mt-2 text-xs text-[var(--text-muted)]">
          Sin lectura meteorológica disponible.
        </p>
      )}

      {gpsError && (
        <p className="mt-2 text-[11px] text-[var(--fire-text)]" role="alert">
          {gpsError}
        </p>
      )}
    </section>
  );
}

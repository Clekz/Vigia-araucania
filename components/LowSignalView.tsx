"use client";

import { useState } from "react";
import { Check, Download, Loader2, Navigation, Share2 } from "lucide-react";
import { COMMUNES } from "@/lib/communes";
import {
  bearingToCardinal,
  bearingToShortCardinal,
  calculateBearingDeg,
  calculateDistanceKm,
  describeIntensity,
  findNearestCommune,
  formatChileTime,
  formatNumberCL,
  formatRelativeTimeEs,
} from "@/lib/geo";
import { saveCachedReport } from "@/lib/storage";
import type { Hotspot, ReferenceLocation, WeatherData } from "@/lib/types";

interface LowSignalViewProps {
  hotspots: Hotspot[];
  location: ReferenceLocation;
  onSelectCommune: (communeId: string) => void;
  onRequestGps: () => void;
  gpsLoading: boolean;
  gpsError: string | null;
  weather: WeatherData | null;
  lastUpdatedAt: string | null;
  isFromCache: boolean;
  isSimulation: boolean;
  onEnableSimulation: () => void;
  onExitLowSignal: () => void;
}

/**
 * Ultra-lightweight high-contrast text view modeled directly on Image 3 (right iPhone):
 * Unmounts the map completely (zero tile downloads), adds Save Offline + Share SMS actions.
 */
export function LowSignalView({
  hotspots,
  location,
  onSelectCommune,
  onRequestGps,
  gpsLoading,
  gpsError,
  weather,
  lastUpdatedAt,
  isFromCache,
  isSimulation,
  onEnableSimulation,
  onExitLowSignal,
}: LowSignalViewProps) {
  const [savedNotice, setSavedNotice] = useState(false);
  const [copiedNotice, setCopiedNotice] = useState(false);

  const downwindDeg = weather?.downwindDirection ?? 135;
  const smokeShort = bearingToShortCardinal(downwindDeg);
  const smokeFull = bearingToCardinal(downwindDeg);

  const sortedHotspots = hotspots
    .map((h) => {
      const distanceKm = calculateDistanceKm(location.lat, location.lon, h.lat, h.lon);
      const bearingDeg = calculateBearingDeg(location.lat, location.lon, h.lat, h.lon);
      const cardinalShort = bearingToShortCardinal(bearingDeg);
      const cardinalFull = bearingToCardinal(bearingDeg);
      const nearest = findNearestCommune(h.lat, h.lon);
      const intensity = describeIntensity(h.frp, h.confidence);
      return { hotspot: h, distanceKm, cardinalShort, cardinalFull, nearest, intensity };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);

  const riskLabel = weather
    ? weather.factor30.riskLevel === "Crítico 30-30-30"
      ? "FACTOR 30-30-30: RIESGO EXTREMO"
      : `FACTOR 30-30-30: RIESGO ${weather.factor30.riskLevel.toUpperCase()}`
    : "FACTOR 30-30-30";

  const riskPillClass =
    weather?.factor30.riskLevel === "Crítico 30-30-30"
      ? "border-[#E8B4AE] bg-[#FCECEB] text-[#991B1B]"
      : weather?.factor30.riskLevel === "Alto"
      ? "border-[#E5CFA3] bg-[#FBF2E1] text-[#92400E]"
      : "border-[#D6D5CE] bg-[#F1F1EC] text-[#3F3F46]";

  const handleSaveOffline = () => {
    saveCachedReport({
      hotspots,
      weather,
      savedAt: lastUpdatedAt ?? new Date().toISOString(),
      locationId: location.id,
    });
    setSavedNotice(true);
    window.setTimeout(() => setSavedNotice(false), 2600);
  };

  const buildSmsSummary = (): string => {
    const weatherPart = weather
      ? `${formatNumberCL(weather.temperature, 0)}°C, ${weather.humidity}% HR, viento ${formatNumberCL(
          weather.windSpeed,
          0
        )} km/h ${bearingToShortCardinal(weather.windDirection)} (${weather.factor30.riskLevel})`
      : "sin lectura clima";

    const top = sortedHotspots[0];
    const firePart = top
      ? `Foco más cercano a ${formatNumberCL(top.distanceKm, 1)} km al ${top.cardinalFull} (${
          top.nearest.commune.name
        }, ${formatNumberCL(top.hotspot.frp, 0)} MW), humo hacia el ${smokeFull}.`
      : "Sin focos activos detectados en las últimas 48h.";

    return `Vigía Araucanía (${location.label}): ${weatherPart}. ${firePart}`;
  };

  const handleShareSms = () => {
    const body = buildSmsSummary();
    const isMobile =
      typeof navigator !== "undefined" &&
      /Android|iPhone|iPad|iPod/i.test(navigator.userAgent);

    if (isMobile) {
      window.location.href = `sms:?body=${encodeURIComponent(body)}`;
      return;
    }

    if (typeof navigator !== "undefined" && navigator.clipboard) {
      void navigator.clipboard.writeText(body).then(() => {
        setCopiedNotice(true);
        window.setTimeout(() => setCopiedNotice(false), 2600);
      });
    }
  };

  return (
    <div className="min-h-[calc(100dvh-3rem)] bg-[#FAFAF7]">
      {/* Warm Sand Top Status Bar (Exact Image 3 Right Layout) */}
      <div className="border-b border-[#E5D7BC] bg-[#F5EAD5] px-4 py-2">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-2">
          <span className="font-mono text-[10.5px] font-semibold tracking-[0.08em] text-[#6E4D1B] uppercase">
            Modo Baja Señal ·{" "}
            {isSimulation ? "Simulación" : isFromCache ? "Caché Offline" : "En Línea / Caché"}
          </span>
          <button
            type="button"
            onClick={onExitLowSignal}
            className="font-mono text-[10.5px] font-semibold text-[#18181B] underline underline-offset-2"
          >
            Volver al mapa
          </button>
        </div>
      </div>

      <main className="mx-auto max-w-xl px-4 py-4">
        {/* Compact Commune & GPS Selector */}
        <div className="flex items-center gap-2">
          <select
            aria-label="Comuna de referencia"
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
            className="inline-flex items-center gap-1 rounded-md border border-[#D6D5CE] bg-white px-2.5 py-1.5 text-xs font-medium text-[#18181B] hover:bg-[#F4F3EE]"
          >
            {gpsLoading ? (
              <Loader2 className="h-3.5 w-3.5 animate-spin" />
            ) : (
              <Navigation className="h-3.5 w-3.5" />
            )}
            <span>GPS</span>
          </button>
        </div>

        {gpsError && (
          <p className="mt-1.5 text-xs text-[#C93B2B]" role="alert">
            {gpsError}
          </p>
        )}

        {/* Factor 30-30-30 Single Clean Card (Exact Image 3 Right Phone) */}
        <section className="mt-3.5 rounded-lg border border-[#D6D5CE] bg-white px-4 py-3.5">
          <div
            className={`inline-block rounded-xs border px-2 py-0.5 font-mono text-[10.5px] font-semibold tracking-[0.05em] uppercase ${riskPillClass}`}
          >
            {riskLabel}
          </div>

          {weather ? (
            <div className="mt-2 font-mono text-[18px] font-bold tracking-tight text-[#18181B] tabular-nums">
              {formatNumberCL(weather.temperature, 0)}°C{" "}
              <span className="text-[#C4C3BC]">·</span> {weather.humidity}% HR{" "}
              <span className="text-[#C4C3BC]">·</span>{" "}
              {formatNumberCL(weather.windSpeed, 0)} km/h{" "}
              {bearingToShortCardinal(weather.windDirection)}
            </div>
          ) : (
            <div className="mt-2 font-mono text-xs text-[#6B6B68]">
              Sin conexión meteorológica.
            </div>
          )}
        </section>

        {/* Sorted Hotspots List */}
        <section className="mt-5">
          <div className="flex items-baseline justify-between">
            <h2 className="font-mono text-[10.5px] font-semibold tracking-[0.09em] text-[#6B6B68] uppercase">
              Focos de Calor Cercanos
            </h2>
            <span className="font-mono text-[10.5px] text-[#6B6B68] tabular-nums">
              {sortedHotspots.length} activos
            </span>
          </div>

          {sortedHotspots.length === 0 ? (
            <div className="mt-3 rounded-lg border border-[#D6D5CE] bg-white p-4 text-center">
              <p className="text-xs font-semibold text-[#18181B]">
                No hay focos activos detectados en las últimas 48h.
              </p>
              {!isSimulation && (
                <button
                  type="button"
                  onClick={onEnableSimulation}
                  className="mt-2.5 rounded-md border border-[#18181B] bg-[#18181B] px-3 py-1.5 font-mono text-[11px] font-medium text-white"
                >
                  Probar Modo Simulación
                </button>
              )}
            </div>
          ) : (
            <ol className="mt-2 divide-y divide-[#E4E3DD] border-y border-[#E4E3DD]">
              {sortedHotspots.map(
                ({
                  hotspot,
                  distanceKm,
                  cardinalShort,
                  cardinalFull,
                  nearest,
                  intensity,
                }) => (
                  <li key={hotspot.id} className="py-3">
                    <div className="flex items-start gap-2.5">
                      <span
                        className="mt-1.5 h-2.5 w-2.5 shrink-0 rounded-full"
                        style={{ backgroundColor: intensity.dotColor }}
                      />
                      <div className="min-w-0 flex-1">
                        <p className="text-[14px] font-bold tracking-tight text-[#18181B] tabular-nums">
                          A {formatNumberCL(distanceKm, 1)} km {cardinalShort} —{" "}
                          {nearest.commune.name}
                        </p>
                        <p className="mt-0.5 font-mono text-[11.5px] text-[#52525B] tabular-nums">
                          Intensidad {intensity.label} ({formatNumberCL(hotspot.frp, 0)} MW) ·
                          Humo hacia {smokeFull} ({smokeShort}) ·{" "}
                          {formatRelativeTimeEs(hotspot.timestamp)}
                        </p>
                        {hotspot.zoneHint && (
                          <p className="mt-0.5 text-[11px] text-[#6B6B68]">
                            Sector: {hotspot.zoneHint} · {cardinalFull} de {location.label}
                          </p>
                        )}
                      </div>
                    </div>
                  </li>
                )
              )}
            </ol>
          )}
        </section>

        {/* Bottom Action Buttons (Guardar Offline + Compartir SMS — Exact Image 3 Right Phone) */}
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleSaveOffline}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#D6D5CE] bg-white px-3 py-2.5 text-xs font-semibold text-[#18181B] transition-colors hover:bg-[#F4F3EE]"
          >
            {savedNotice ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#15803D]" />
                <span>Guardado</span>
              </>
            ) : (
              <>
                <Download className="h-3.5 w-3.5" />
                <span>Guardar Offline</span>
              </>
            )}
          </button>

          <button
            type="button"
            onClick={handleShareSms}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[#D6D5CE] bg-white px-3 py-2.5 text-xs font-semibold text-[#18181B] transition-colors hover:bg-[#F4F3EE]"
          >
            {copiedNotice ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#15803D]" />
                <span>Resumen copiado</span>
              </>
            ) : (
              <>
                <Share2 className="h-3.5 w-3.5" />
                <span>Compartir SMS</span>
              </>
            )}
          </button>
        </div>

        {/* Minimal Footer */}
        <footer className="mt-5 border-t border-[#E4E3DD] pt-3 text-center font-mono text-[10.5px] text-[#6B6B68] tabular-nums">
          <div>
            {lastUpdatedAt
              ? `Actualizado ${formatRelativeTimeEs(lastUpdatedAt)} · ${formatChileTime(
                  lastUpdatedAt
                )} CL`
              : "Sin sincronización reciente"}{" "}
            · Datos locales guardados
          </div>
          <div className="mt-1.5 text-[#52525B]">
            Emergencias: <a href="tel:130" className="font-semibold underline">CONAF 130</a> ·{" "}
            <a href="tel:132" className="font-semibold underline">Bomberos 132</a> ·{" "}
            <a href="tel:133" className="font-semibold underline">Carabineros 133</a>
          </div>
        </footer>
      </main>
    </div>
  );
}

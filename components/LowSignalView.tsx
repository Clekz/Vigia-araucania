"use client";

import { useState } from "react";
import { Check, Download, Loader2, Navigation, Share2 } from "lucide-react";
import { CAUTIN_COMMUNES, MALLECO_COMMUNES } from "@/lib/communes";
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
      ? "border-[var(--risk-pill-ext-border)] bg-[var(--risk-pill-ext-bg)] text-[var(--risk-pill-ext-text)]"
      : weather?.factor30.riskLevel === "Alto"
      ? "border-[var(--badge-mod-border)] bg-[var(--badge-mod-bg)] text-[var(--badge-mod-text)]"
      : "border-[var(--badge-low-border)] bg-[var(--badge-low-bg)] text-[var(--badge-low-text)]";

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
        }, Intensidad ${top.intensity.label}), humo hacia el ${smokeFull}.`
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
    <div className="min-h-[calc(100dvh-3rem)] bg-[var(--bg-app)]">
      {/* Status Bar */}
      <div className="border-b border-[var(--sand-border)] bg-[var(--sand-bg)] px-4 py-2">
        <div className="mx-auto flex max-w-xl items-center justify-between gap-2">
          <span className="font-mono text-[10.5px] font-semibold tracking-[0.06em] text-[var(--sand-text)] uppercase">
            Modo Baja Señal ·{" "}
            {isSimulation ? "Simulación" : isFromCache ? "Caché Offline" : "En Línea / Caché"}
          </span>
          <button
            type="button"
            onClick={onExitLowSignal}
            className="font-mono text-[10.5px] font-semibold text-[var(--text-primary)] underline underline-offset-2"
          >
            Volver al mapa
          </button>
        </div>
      </div>

      <main className="mx-auto max-w-xl px-4 py-4">
        {/* Commune & GPS Selector */}
        <div className="flex items-center gap-2">
          <select
            aria-label="Comuna de referencia"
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
            className="inline-flex items-center gap-1 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2.5 py-1.5 text-xs font-medium text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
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
          <p className="mt-1.5 text-xs text-[var(--fire-text)]" role="alert">
            {gpsError}
          </p>
        )}

        {/* Factor 30-30-30 Clean Card */}
        <section className="mt-3.5 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] px-4 py-3.5">
          <div
            className={`inline-block rounded-xs border px-2 py-0.5 font-mono text-[10.5px] font-semibold tracking-[0.04em] uppercase ${riskPillClass}`}
          >
            {riskLabel}
          </div>

          {weather ? (
            <div className="mt-2 font-mono text-[18px] font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
              {formatNumberCL(weather.temperature, 0)}°C{" "}
              <span className="text-[var(--text-faint)]">·</span> {weather.humidity}% HR{" "}
              <span className="text-[var(--text-faint)]">·</span>{" "}
              {formatNumberCL(weather.windSpeed, 0)} km/h{" "}
              {bearingToShortCardinal(weather.windDirection)}
            </div>
          ) : (
            <div className="mt-2 font-mono text-xs text-[var(--text-muted)]">
              Sin conexión meteorológica.
            </div>
          )}
        </section>

        {/* Sorted Hotspots List */}
        <section className="mt-5">
          <div className="flex items-baseline justify-between">
            <h2 className="font-display text-[10.5px] font-semibold tracking-[0.06em] text-[var(--text-muted)] uppercase">
              Focos de Calor Cercanos
            </h2>
            <span className="font-mono text-[10.5px] text-[var(--text-muted)] tabular-nums">
              {sortedHotspots.length} activos
            </span>
          </div>

          {sortedHotspots.length === 0 ? (
            <div className="mt-3 rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-4 text-center">
              <p className="text-xs font-semibold text-[var(--text-primary)]">
                No hay focos activos detectados en las últimas 48h.
              </p>
              {!isSimulation && (
                <button
                  type="button"
                  onClick={onEnableSimulation}
                  className="mt-2.5 rounded-md border border-[var(--ink-solid)] bg-[var(--ink-solid)] px-3 py-1.5 text-[11px] font-medium text-[var(--ink-solid-fg)]"
                >
                  Probar Modo Simulación
                </button>
              )}
            </div>
          ) : (
            <ol className="mt-2 divide-y divide-[var(--border-subtle)] border-y border-[var(--border-subtle)]">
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
                        <p className="text-[14px] font-bold tracking-tight text-[var(--text-primary)] tabular-nums">
                          A {formatNumberCL(distanceKm, 1)} km {cardinalShort} —{" "}
                          {nearest.commune.name}
                        </p>
                        <p className="mt-0.5 text-[12px] text-[var(--text-secondary)] tabular-nums">
                          Intensidad {intensity.label} — Humo hacia el {smokeFull} ·{" "}
                          {formatRelativeTimeEs(hotspot.timestamp)}
                        </p>
                        {hotspot.zoneHint && (
                          <p className="mt-0.5 text-[11px] text-[var(--text-muted)]">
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

        {/* Bottom Actions */}
        <div className="mt-5 grid grid-cols-2 gap-2.5">
          <button
            type="button"
            onClick={handleSaveOffline}
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            {savedNotice ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#16A34A]" />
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
            className="inline-flex items-center justify-center gap-1.5 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] px-3 py-2.5 text-xs font-semibold text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
          >
            {copiedNotice ? (
              <>
                <Check className="h-3.5 w-3.5 text-[#16A34A]" />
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

        {/* Footer */}
        <footer className="mt-5 border-t border-[var(--border-subtle)] pt-3 text-center font-mono text-[10.5px] text-[var(--text-muted)] tabular-nums">
          <div>
            {lastUpdatedAt
              ? `Actualizado ${formatRelativeTimeEs(lastUpdatedAt)} · ${formatChileTime(
                  lastUpdatedAt
                )} CL`
              : "Sin sincronización reciente"}{" "}
            · Datos locales guardados
          </div>
          <div className="mt-1.5 text-[var(--text-secondary)]">
            Emergencias:{" "}
            <a href="tel:130" className="font-semibold underline">
              CONAF 130
            </a>{" "}
            ·{" "}
            <a href="tel:132" className="font-semibold underline">
              Bomberos 132
            </a>{" "}
            ·{" "}
            <a href="tel:133" className="font-semibold underline">
              Carabineros 133
            </a>
          </div>
        </footer>
      </main>
    </div>
  );
}

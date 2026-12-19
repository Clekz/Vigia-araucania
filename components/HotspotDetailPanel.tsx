"use client";

import { useMemo, useState } from "react";
import { ArrowLeft, ChevronDown, ChevronUp } from "lucide-react";
import {
  bearingToCardinal,
  bearingToShortCardinal,
  calculateBearingDeg,
  calculateDistanceKm,
  computeDetailedSpreadModel,
  confidenceLabelEs,
  describeIntensity,
  findNearestCommune,
  formatChileTime,
  formatEtaEs,
  formatNumberCL,
  formatRelativeTimeEs,
} from "@/lib/geo";
import type { Hotspot, ReferenceLocation, WeatherData } from "@/lib/types";

interface HotspotDetailPanelProps {
  hotspot: Hotspot;
  location: ReferenceLocation;
  weather: WeatherData | null;
  onClose: () => void;
}

export function HotspotDetailPanel({
  hotspot,
  location,
  weather,
  onClose,
}: HotspotDetailPanelProps) {
  const [showTech, setShowTech] = useState(false);

  const spread = useMemo(
    () => computeDetailedSpreadModel(hotspot, weather),
    [hotspot, weather]
  );

  const intensity = describeIntensity(hotspot.frp, hotspot.confidence);
  const nearest = findNearestCommune(hotspot.lat, hotspot.lon);
  const distUserKm = calculateDistanceKm(
    location.lat,
    location.lon,
    hotspot.lat,
    hotspot.lon
  );
  const dirFromUser = bearingToCardinal(
    calculateBearingDeg(location.lat, location.lon, hotspot.lat, hotspot.lon)
  );

  const primaryImpact = spread.impactedCities[0] ?? null;
  const urbanRiskLabel =
    primaryImpact?.exposure === "direct"
      ? "Alto"
      : primaryImpact?.exposure === "smoke"
      ? "Moderado"
      : "Bajo";
  const urbanRiskColor =
    primaryImpact?.exposure === "direct"
      ? "text-[var(--fire-text)] font-semibold"
      : primaryImpact?.exposure === "smoke"
      ? "text-[#D97706] font-semibold"
      : "text-[var(--text-secondary)] font-medium";

  const title = (hotspot.zoneHint ?? `Foco ${nearest.commune.name}`).toUpperCase();

  return (
    <section className="flex-1 overflow-y-auto px-4 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-[10.5px] font-semibold tracking-[0.06em] text-[var(--text-muted)] uppercase">
          Detalle del Foco
        </span>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-[var(--text-secondary)] transition-colors hover:text-[var(--text-primary)]"
        >
          <ArrowLeft className="h-3 w-3" />
          Lista
        </button>
      </div>

      <h2 className="font-display mt-2 text-[15px] font-bold tracking-[-0.01em] text-[var(--text-primary)]">
        {title}
      </h2>
      <p className="mt-0.5 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
        {formatRelativeTimeEs(hotspot.timestamp)} ({formatChileTime(hotspot.timestamp)} hrs)
      </p>

      <dl className="mt-3.5 space-y-2 text-[12px]">
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[var(--text-secondary)]">Intensidad</dt>
          <dd className={`font-semibold ${intensity.textColor}`}>{intensity.label}</dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[var(--text-secondary)]">Humo hacia</dt>
          <dd className="font-semibold text-[var(--text-primary)]">
            {bearingToCardinal(spread.downwindDeg)}
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[var(--text-secondary)]">Avance estimado</dt>
          <dd className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
            ~{formatNumberCL(spread.estimatedSpreadKmh, 1)} km/h
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[var(--text-secondary)]">Alcance del humo</dt>
          <dd className="font-mono font-medium text-[var(--text-primary)] tabular-nums">
            Hasta {formatNumberCL(spread.smokeReachKm, 1)} km
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[var(--text-secondary)]">Distancia a {location.label}</dt>
          <dd className="font-mono font-medium text-[var(--text-primary)] tabular-nums">
            {formatNumberCL(distUserKm, 1)} km al {dirFromUser}
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[var(--text-secondary)]">Riesgo urbano</dt>
          <dd className={urbanRiskColor}>{urbanRiskLabel}</dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[var(--text-secondary)]">Rutas cercanas</dt>
          <dd className="font-medium text-[var(--text-primary)]">
            {nearest.commune.criticalRoad}
          </dd>
        </div>
      </dl>

      {spread.impactedCities.length > 0 && (
        <div className="mt-4 border-t border-[var(--border-subtle)] pt-3">
          <div className="font-display text-[10.5px] font-semibold tracking-[0.06em] text-[var(--text-muted)] uppercase">
            Localidades en trayectoria
          </div>
          <ul className="mt-2 space-y-1.5">
            {spread.impactedCities.slice(0, 4).map((impact) => (
              <li
                key={impact.locality.id}
                className="flex items-baseline justify-between gap-2 text-[12px]"
              >
                <span className="flex items-center gap-1.5 font-medium text-[var(--text-primary)]">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      impact.exposure === "direct"
                        ? "bg-[#DC2626]"
                        : impact.exposure === "smoke"
                        ? "bg-[#64748B]"
                        : "bg-[#71717A]"
                    }`}
                  />
                  {impact.locality.name}
                </span>
                <span className="font-mono text-[11px] text-[var(--text-secondary)] tabular-nums">
                  {impact.exposure === "direct"
                    ? `Avance ${formatEtaEs(impact.frontEtaMinutes)}`
                    : impact.exposure === "smoke"
                    ? `Humo ${formatEtaEs(impact.smokeEtaMinutes)}`
                    : `A ${formatNumberCL(impact.distanceKm, 1)} km`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}

      <div className="mt-4 border-t border-[var(--border-subtle)] pt-3">
        <button
          type="button"
          onClick={() => setShowTech((v) => !v)}
          className="flex w-full items-center justify-between text-[11px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
        >
          <span>Datos técnicos avanzados</span>
          {showTech ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>

        {showTech && (
          <dl className="mt-2.5 space-y-1.5 text-[11.5px] text-[var(--text-secondary)]">
            <div className="flex items-baseline justify-between gap-2">
              <dt>Potencia radiativa (FRP)</dt>
              <dd className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
                {formatNumberCL(hotspot.frp, 1)} MW
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt>Dirección exacta (sotavento)</dt>
              <dd className="font-mono font-medium text-[var(--text-primary)] tabular-nums">
                {spread.downwindDeg}° {bearingToShortCardinal(spread.downwindDeg)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt>Confianza satelital</dt>
              <dd className="font-medium text-[var(--text-primary)]">
                {confidenceLabelEs(hotspot.confidence)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt>Satélite / Sensor</dt>
              <dd className="font-mono font-medium text-[var(--text-primary)]">
                {hotspot.satellite}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt>Tipo de vegetación</dt>
              <dd className="text-right font-medium text-[var(--text-primary)]">
                {spread.fuelDrynessLabel} · {nearest.commune.fuelContext}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt>Coordenadas</dt>
              <dd className="font-mono font-medium text-[var(--text-primary)] tabular-nums">
                {hotspot.lat.toFixed(4)}, {hotspot.lon.toFixed(4)}
              </dd>
            </div>
          </dl>
        )}
      </div>
    </section>
  );
}

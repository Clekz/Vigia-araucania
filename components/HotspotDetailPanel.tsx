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

/**
 * Clean citizen-first hotspot summary by default;
 * technical telemetry (FRP MW, azimuth degrees, satellite sensor, coordinates) tucked inside "Avanzado".
 */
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
      ? "text-[#C93B2B] font-semibold"
      : primaryImpact?.exposure === "smoke"
      ? "text-[#B45309] font-semibold"
      : "text-[#3F3F46] font-medium";

  const title = (hotspot.zoneHint ?? `Foco ${nearest.commune.name}`).toUpperCase();

  return (
    <section className="flex-1 overflow-y-auto px-4 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-[10.5px] font-semibold tracking-[0.06em] text-[#6B6B68] uppercase">
          Detalle del Foco
        </span>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1 text-[11px] font-medium text-[#52525B] transition-colors hover:text-[#18181B]"
        >
          <ArrowLeft className="h-3 w-3" />
          Lista
        </button>
      </div>

      <h2 className="font-display mt-2 text-[15px] font-bold tracking-[-0.01em] text-[#18181B]">
        {title}
      </h2>
      <p className="mt-0.5 text-[11.5px] text-[#6B6B68] tabular-nums">
        {formatRelativeTimeEs(hotspot.timestamp)} ({formatChileTime(hotspot.timestamp)} hrs)
      </p>

      {/* Everyday Citizen Summary Table */}
      <dl className="mt-3.5 space-y-2 text-[12px]">
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[#52525B]">Intensidad</dt>
          <dd className={`font-semibold ${intensity.textColor}`}>{intensity.label}</dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[#52525B]">Humo hacia</dt>
          <dd className="font-semibold text-[#18181B]">
            {bearingToCardinal(spread.downwindDeg)}
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[#52525B]">Avance estimado</dt>
          <dd className="font-semibold text-[#18181B] tabular-nums">
            ~{formatNumberCL(spread.estimatedSpreadKmh, 1)} km/h
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[#52525B]">Alcance del humo</dt>
          <dd className="font-medium text-[#18181B] tabular-nums">
            Hasta {formatNumberCL(spread.smokeReachKm, 1)} km
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[#52525B]">Distancia a {location.label}</dt>
          <dd className="font-medium text-[#18181B] tabular-nums">
            {formatNumberCL(distUserKm, 1)} km al {dirFromUser}
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[#52525B]">Riesgo urbano</dt>
          <dd className={urbanRiskColor}>{urbanRiskLabel}</dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[#52525B]">Rutas cercanas</dt>
          <dd className="font-medium text-[#18181B]">{nearest.commune.criticalRoad}</dd>
        </div>
      </dl>

      {/* Affected Localities in Trajectory */}
      {spread.impactedCities.length > 0 && (
        <div className="mt-4 border-t border-[#E4E3DD] pt-3">
          <div className="font-display text-[10.5px] font-semibold tracking-[0.06em] text-[#6B6B68] uppercase">
            Localidades en trayectoria
          </div>
          <ul className="mt-2 space-y-1.5">
            {spread.impactedCities.slice(0, 4).map((impact) => (
              <li
                key={impact.locality.id}
                className="flex items-baseline justify-between gap-2 text-[12px]"
              >
                <span className="flex items-center gap-1.5 font-medium text-[#18181B]">
                  <span
                    className={`h-1.5 w-1.5 rounded-full ${
                      impact.exposure === "direct"
                        ? "bg-[#C93B2B]"
                        : impact.exposure === "smoke"
                        ? "bg-[#64748B]"
                        : "bg-[#A1A1AA]"
                    }`}
                  />
                  {impact.locality.name}
                </span>
                <span className="text-[11px] text-[#52525B] tabular-nums">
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

      {/* Collapsible Technical Telemetry (FRP, Satellite, Confidence, Coordinates) */}
      <div className="mt-4 border-t border-[#E4E3DD] pt-3">
        <button
          type="button"
          onClick={() => setShowTech((v) => !v)}
          className="flex w-full items-center justify-between text-[11px] font-medium text-[#6B6B68] transition-colors hover:text-[#18181B]"
        >
          <span>Datos técnicos avanzados</span>
          {showTech ? (
            <ChevronUp className="h-3.5 w-3.5" />
          ) : (
            <ChevronDown className="h-3.5 w-3.5" />
          )}
        </button>

        {showTech && (
          <dl className="mt-2.5 space-y-1.5 text-[11.5px] text-[#52525B]">
            <div className="flex items-baseline justify-between gap-2">
              <dt>Potencia radiativa (FRP)</dt>
              <dd className="font-semibold text-[#18181B] tabular-nums">
                {formatNumberCL(hotspot.frp, 1)} MW
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt>Dirección exacta (sotavento)</dt>
              <dd className="font-medium text-[#18181B] tabular-nums">
                {spread.downwindDeg}° {bearingToShortCardinal(spread.downwindDeg)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt>Confianza satelital</dt>
              <dd className="font-medium text-[#18181B]">
                {confidenceLabelEs(hotspot.confidence)}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt>Satélite / Sensor</dt>
              <dd className="font-medium text-[#18181B]">{hotspot.satellite}</dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt>Tipo de vegetación</dt>
              <dd className="text-right font-medium text-[#18181B]">
                {spread.fuelDrynessLabel} · {nearest.commune.fuelContext}
              </dd>
            </div>
            <div className="flex items-baseline justify-between gap-2">
              <dt>Coordenadas</dt>
              <dd className="font-medium text-[#18181B] tabular-nums">
                {hotspot.lat.toFixed(4)}, {hotspot.lon.toFixed(4)}
              </dd>
            </div>
          </dl>
        )}
      </div>
    </section>
  );
}

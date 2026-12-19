"use client";

import { useMemo } from "react";
import { ArrowLeft } from "lucide-react";
import {
  bearingToShortCardinal,
  calculateBearingDeg,
  calculateDistanceKm,
  computeDetailedSpreadModel,
  confidenceLabelEs,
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
 * Swiss key-value telemetry sheet matching Image 1's left rail:
 * Clean tabular alignment, zero decorative boxes, focused solely on actionable data.
 */
export function HotspotDetailPanel({
  hotspot,
  location,
  weather,
  onClose,
}: HotspotDetailPanelProps) {
  const spread = useMemo(
    () => computeDetailedSpreadModel(hotspot, weather),
    [hotspot, weather]
  );

  const nearest = findNearestCommune(hotspot.lat, hotspot.lon);
  const distUserKm = calculateDistanceKm(
    location.lat,
    location.lon,
    hotspot.lat,
    hotspot.lon
  );
  const bearingFromUser = bearingToShortCardinal(
    calculateBearingDeg(location.lat, location.lon, hotspot.lat, hotspot.lon)
  );

  const primaryImpact = spread.impactedCities[0] ?? null;
  const urbanRiskLabel =
    primaryImpact?.exposure === "direct"
      ? "CRÍTICO"
      : primaryImpact?.exposure === "smoke"
      ? "MODERADO"
      : "BAJO";
  const urbanRiskColor =
    primaryImpact?.exposure === "direct"
      ? "text-[#C93B2B] font-semibold"
      : primaryImpact?.exposure === "smoke"
      ? "text-[#B45309] font-semibold"
      : "text-[#3F3F46] font-medium";

  const title = (hotspot.zoneHint ?? `FOCO ${nearest.commune.name}`).toUpperCase();
  const shortRef = hotspot.id.slice(-4).toUpperCase();

  return (
    <section className="flex-1 overflow-y-auto px-4 py-3.5">
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-[10.5px] font-semibold tracking-[0.06em] text-[#6B6B68] uppercase">
          Telemetría de Foco Activo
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

      <h2 className="font-display mt-2 text-[15.5px] font-bold tracking-[-0.01em] text-[#18181B]">
        {title}
      </h2>
      <p className="font-mono text-[11px] text-[#6B6B68]">
        Ref. VIIRS-NRT #{shortRef} · {hotspot.lat.toFixed(4)}, {hotspot.lon.toFixed(4)}
      </p>

      {/* Primary Fire & Spread Telemetry Table */}
      <dl className="mt-3.5 space-y-2 text-[12px]">
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[#52525B]">Potencia térmica (FRP)</dt>
          <dd className="font-mono font-semibold text-[#18181B] tabular-nums">
            {formatNumberCL(hotspot.frp, 1)} MW
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[#52525B]">Propagación viento</dt>
          <dd className="font-mono font-semibold text-[#18181B] tabular-nums">
            {spread.downwindDeg}° {bearingToShortCardinal(spread.downwindDeg)}
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[#52525B]">Velocidad de avance</dt>
          <dd className="font-mono font-semibold text-[#18181B] tabular-nums">
            ~{formatNumberCL(spread.estimatedSpreadKmh, 1)} km/h
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[#52525B]">Alcance frente / humo</dt>
          <dd className="font-mono font-medium text-[#18181B] tabular-nums">
            {formatNumberCL(spread.fireHeadKm, 1)} km / {formatNumberCL(spread.smokeReachKm, 1)} km
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[#52525B]">Confianza del dato</dt>
          <dd className="font-mono font-medium text-[#18181B]">
            {confidenceLabelEs(hotspot.confidence)}
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[#52525B]">Satélite / Sensor</dt>
          <dd className="font-mono font-medium text-[#18181B]">{hotspot.satellite}</dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[#52525B]">Última detección</dt>
          <dd className="font-mono font-medium text-[#18181B] tabular-nums">
            {formatRelativeTimeEs(hotspot.timestamp)} ({formatChileTime(hotspot.timestamp)} CL)
          </dd>
        </div>
      </dl>

      {/* Urban Interface & Road Exposure Table */}
      <dl className="mt-4 space-y-2 border-t border-[#E4E3DD] pt-3.5 text-[12px]">
        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[#52525B]">Riesgo urbano</dt>
          <dd className={`font-mono ${urbanRiskColor}`}>{urbanRiskLabel}</dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[#52525B]">Distancia a {location.label}</dt>
          <dd className="font-mono font-medium text-[#18181B] tabular-nums">
            {formatNumberCL(distUserKm, 1)} km {bearingFromUser}
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[#52525B]">Combustible</dt>
          <dd className="text-right font-mono text-[11px] font-medium text-[#18181B]">
            {spread.fuelDrynessLabel} · {nearest.commune.fuelContext}
          </dd>
        </div>

        <div className="flex items-baseline justify-between gap-2">
          <dt className="text-[#52525B]">Vías críticas</dt>
          <dd className="font-mono font-medium text-[#18181B]">
            {nearest.commune.criticalRoad}
          </dd>
        </div>
      </dl>

      {/* Affected Localities in Trajectory */}
      {spread.impactedCities.length > 0 && (
        <div className="mt-4 border-t border-[#E4E3DD] pt-3">
          <div className="font-mono text-[10px] font-medium tracking-[0.09em] text-[#6B6B68] uppercase">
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
                <span className="font-mono text-[11px] text-[#52525B] tabular-nums">
                  {impact.exposure === "direct"
                    ? `Pavesas ${formatEtaEs(impact.frontEtaMinutes)}`
                    : impact.exposure === "smoke"
                    ? `Humo ${formatEtaEs(impact.smokeEtaMinutes)}`
                    : `${formatNumberCL(impact.distanceKm, 1)} km`}
                </span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </section>
  );
}

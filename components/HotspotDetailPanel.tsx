"use client";

import { useMemo } from "react";
import {
  Activity,
  AlertTriangle,
  Building2,
  Clock,
  Compass,
  Flame,
  Gauge,
  MapPin,
  Satellite,
  ShieldCheck,
  Wind,
  X,
} from "lucide-react";
import {
  bearingToCardinal,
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
  const distanceKm = calculateDistanceKm(
    location.lat,
    location.lon,
    hotspot.lat,
    hotspot.lon
  );
  const bearingDeg = calculateBearingDeg(
    location.lat,
    location.lon,
    hotspot.lat,
    hotspot.lon
  );
  const cardinalFromUser = bearingToCardinal(bearingDeg);
  const nearest = findNearestCommune(hotspot.lat, hotspot.lon);
  const intensity = describeIntensity(hotspot.frp, hotspot.confidence);

  const spread = useMemo(
    () => computeDetailedSpreadModel(hotspot, weather),
    [hotspot, weather]
  );

  const smokeHeading = bearingToCardinal(spread.downwindDeg);

  const topAccentClass =
    intensity.label === "Extrema"
      ? "from-red-700 via-red-600 to-orange-600"
      : intensity.label === "Alta"
      ? "from-red-600 via-orange-600 to-amber-500"
      : intensity.label === "Moderada"
      ? "from-orange-500 to-amber-500"
      : "from-amber-400 to-yellow-500";

  return (
    <aside
      aria-label="Análisis detallado de propagación del foco"
      className="max-h-[76vh] w-full overflow-y-auto rounded-2xl border border-slate-200/95 bg-white/98 shadow-2xl backdrop-blur-md"
    >
      {/* Top Gradient Accent Bar */}
      <div className={`h-1.5 w-full bg-gradient-to-r ${topAccentClass}`} />

      <div className="p-4">
        {/* Header */}
        <div className="flex items-start justify-between gap-2">
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <span
                className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${intensity.badgeClass}`}
              >
                <Flame className="h-3 w-3" />
                Intensidad {intensity.label}
              </span>
              <span className="text-[11px] font-medium text-slate-500 tabular-nums">
                {formatRelativeTimeEs(hotspot.timestamp)}
              </span>
            </div>
            <h3 className="mt-1.5 text-sm font-bold tracking-tight text-slate-900">
              {hotspot.zoneHint ??
                `Sector a ${formatNumberCL(nearest.distanceKm, 1)} km al ${nearest.cardinal} de ${nearest.commune.name}`}
            </h3>
            <p className="mt-0.5 flex items-center gap-1 text-xs font-medium text-slate-600 tabular-nums">
              <MapPin className="h-3.5 w-3.5 shrink-0 text-orange-600" />
              A {formatNumberCL(distanceKm, 1)} km al {cardinalFromUser} de{" "}
              {location.label}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar detalle"
            className="inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-lg text-slate-400 transition-colors hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {/* Plain-Language Interpretation */}
        <p className="mt-2.5 rounded-xl border border-slate-200/80 bg-slate-50/90 px-3 py-2 text-xs leading-relaxed text-slate-700">
          {intensity.plainText}
        </p>

        {/* Detailed 3-Zone Propagation Telemetry */}
        <div className="mt-3 rounded-xl border border-orange-200/80 bg-gradient-to-br from-orange-50/80 via-white to-red-50/40 p-3">
          <div className="flex items-center justify-between gap-2">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-slate-900 uppercase">
              <Activity className="h-3.5 w-3.5 text-orange-600" />
              Modelo de Propagación
            </span>
            <span className="inline-flex items-center gap-1 rounded-full bg-orange-100 px-2 py-0.5 text-[10px] font-semibold text-orange-900">
              <Wind className="h-3 w-3" />
              Hacia {smokeHeading} ({spread.downwindDeg}°)
            </span>
          </div>

          {/* 3 Zone Alcances */}
          <div className="mt-2.5 grid grid-cols-3 gap-1.5 text-center">
            <div className="rounded-lg border border-red-200 bg-red-50/80 px-2 py-1.5">
              <div className="text-[10px] font-semibold text-red-800">Frente activo</div>
              <div className="mt-0.5 text-xs font-bold text-red-950 tabular-nums">
                {formatNumberCL(spread.fireHeadKm, 1)} km
              </div>
            </div>
            <div className="rounded-lg border border-orange-200 bg-orange-50/90 px-2 py-1.5">
              <div className="text-[10px] font-semibold text-orange-800">Pavesas</div>
              <div className="mt-0.5 text-xs font-bold text-orange-950 tabular-nums">
                {formatNumberCL(spread.emberReachKm, 1)} km
              </div>
            </div>
            <div className="rounded-lg border border-amber-200 bg-amber-50/90 px-2 py-1.5">
              <div className="text-[10px] font-semibold text-amber-800">Pluma humo</div>
              <div className="mt-0.5 text-xs font-bold text-amber-950 tabular-nums">
                {formatNumberCL(spread.smokeReachKm, 1)} km
              </div>
            </div>
          </div>

          {/* Rate of Spread & Fuel Dryness */}
          <div className="mt-2.5 flex flex-wrap items-center justify-between gap-2 border-t border-orange-200/60 pt-2 text-[11px] text-slate-700">
            <span className="inline-flex items-center gap-1 font-medium tabular-nums">
              <Gauge className="h-3.5 w-3.5 text-orange-600" />
              Avance est.:{" "}
              <strong className="text-slate-900">
                {formatNumberCL(spread.estimatedSpreadKmh, 1)} km/h
              </strong>{" "}
              ({spread.estimatedSpreadMMin} m/min)
            </span>
            <span className="rounded-md bg-white/90 px-1.5 py-0.5 text-[10px] font-semibold text-slate-700 ring-1 ring-slate-200">
              Combustible: {spread.fuelDrynessLabel}
            </span>
          </div>
        </div>

        {/* Cities & Localities in Trajectory */}
        <div className="mt-3">
          <div className="flex items-center justify-between">
            <span className="inline-flex items-center gap-1.5 text-[11px] font-bold tracking-wide text-slate-700 uppercase">
              <Building2 className="h-3.5 w-3.5 text-slate-500" />
              Localidades en trayectoria
            </span>
            <span className="text-[11px] text-slate-400 tabular-nums">
              {spread.impactedCities.length}{" "}
              {spread.impactedCities.length === 1 ? "detectada" : "detectadas"}
            </span>
          </div>

          {spread.impactedCities.length === 0 ? (
            <p className="mt-1.5 rounded-xl border border-slate-100 bg-slate-50 px-3 py-2 text-[11px] text-slate-500">
              Ningún centro urbano principal queda dentro de la pluma proyectada actual. Monitorear cambios de viento.
            </p>
          ) : (
            <ul className="mt-1.5 space-y-1.5">
              {spread.impactedCities.slice(0, 4).map((impact) => {
                const isDirect = impact.exposure === "direct";
                const isSmoke = impact.exposure === "smoke";

                return (
                  <li
                    key={impact.locality.id}
                    className={`flex items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-xs ${
                      isDirect
                        ? "border-red-200 bg-red-50/80 text-red-950"
                        : isSmoke
                        ? "border-orange-200 bg-orange-50/70 text-orange-950"
                        : "border-slate-200 bg-slate-50/80 text-slate-800"
                    }`}
                  >
                    <div className="min-w-0">
                      <div className="flex items-center gap-1.5 font-semibold">
                        {isDirect && (
                          <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600" />
                        )}
                        <span className="truncate">{impact.locality.name}</span>
                        <span className="text-[10px] font-normal opacity-75">
                          ({impact.locality.province})
                        </span>
                      </div>
                      <div className="mt-0.5 text-[11px] opacity-85 tabular-nums">
                        A {formatNumberCL(impact.distanceKm, 1)} km al{" "}
                        {impact.bearingFromHotspot} ·{" "}
                        {isDirect
                          ? `Riesgo pavesas / frente`
                          : isSmoke
                          ? `Columna de humo probable`
                          : `Cercanía preventiva`}
                      </div>
                    </div>

                    <div className="shrink-0 text-right">
                      <span
                        className={`inline-block rounded-lg px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                          isDirect
                            ? "bg-red-600 text-white"
                            : isSmoke
                            ? "bg-orange-600 text-white"
                            : "bg-slate-200 text-slate-700"
                        }`}
                      >
                        {isDirect
                          ? `ETA ${formatEtaEs(impact.frontEtaMinutes)}`
                          : isSmoke
                          ? `Humo ${formatEtaEs(impact.smokeEtaMinutes)}`
                          : "Preventivo"}
                      </span>
                    </div>
                  </li>
                );
              })}
            </ul>
          )}
        </div>

        {/* Technical Satellite Telemetry */}
        <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
          <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-2.5 py-2">
            <div className="text-[10px] font-medium tracking-wide text-slate-400 uppercase">
              Potencia Radiativa (FRP)
            </div>
            <div className="mt-0.5 font-semibold text-slate-900 tabular-nums">
              {formatNumberCL(hotspot.frp, 1)} MW
            </div>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-2.5 py-2">
            <div className="flex items-center gap-1 text-[10px] font-medium tracking-wide text-slate-400 uppercase">
              <ShieldCheck className="h-3 w-3" />
              Confianza
            </div>
            <div className="mt-0.5 font-semibold text-slate-900">
              {confidenceLabelEs(hotspot.confidence)}
            </div>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-2.5 py-2">
            <div className="flex items-center gap-1 text-[10px] font-medium tracking-wide text-slate-400 uppercase">
              <Satellite className="h-3 w-3" />
              Satélite
            </div>
            <div className="mt-0.5 font-semibold text-slate-900">
              {hotspot.satellite}
            </div>
          </div>

          <div className="rounded-xl border border-slate-100 bg-slate-50/70 px-2.5 py-2">
            <div className="flex items-center gap-1 text-[10px] font-medium tracking-wide text-slate-400 uppercase">
              <Clock className="h-3 w-3" />
              Hora local (CL)
            </div>
            <div className="mt-0.5 font-semibold text-slate-900 tabular-nums">
              {formatChileTime(hotspot.timestamp)}
            </div>
          </div>
        </div>

        {/* Coordinates Footer */}
        <div className="mt-2.5 flex items-center justify-between border-t border-slate-100 pt-2 text-[11px] text-slate-500">
          <span className="inline-flex items-center gap-1 tabular-nums">
            <Compass className="h-3 w-3 text-slate-400" />
            {hotspot.lat.toFixed(4)}, {hotspot.lon.toFixed(4)}
          </span>
          <span className="tabular-nums">Relación L:A {spread.lengthToBreadthRatio}:1</span>
        </div>
      </div>
    </aside>
  );
}

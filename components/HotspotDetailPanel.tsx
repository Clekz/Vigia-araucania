"use client";

import {
  Clock,
  Compass,
  Flame,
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
  computeSmokeConePolygon,
  confidenceLabelEs,
  describeIntensity,
  findNearestCommune,
  formatChileTime,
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

  const windDir = weather?.windDirection ?? 315;
  const windSpd = weather?.windSpeed ?? 18;
  const cone = computeSmokeConePolygon(
    hotspot.lat,
    hotspot.lon,
    windDir,
    windSpd,
    hotspot.frp
  );
  const smokeHeading = bearingToCardinal(cone.downwindDeg);

  return (
    <aside
      aria-label="Detalle del foco de calor"
      className="w-full rounded-2xl border border-slate-200/95 bg-white/98 p-4 shadow-lg backdrop-blur-md"
    >
      {/* Header */}
      <div className="flex items-start justify-between gap-2">
        <div className="min-w-0">
          <div className="flex items-center gap-2">
            <span
              className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-semibold ${intensity.badgeClass}`}
            >
              <Flame className="h-3 w-3" />
              Intensidad {intensity.label}
            </span>
            <span className="text-[11px] text-slate-500 tabular-nums">
              {formatRelativeTimeEs(hotspot.timestamp)}
            </span>
          </div>
          <h3 className="mt-1.5 truncate text-sm font-semibold text-slate-900">
            {hotspot.zoneHint ??
              `A ${formatNumberCL(nearest.distanceKm, 1)} km al ${nearest.cardinal} de ${nearest.commune.name}`}
          </h3>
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

      {/* Plain-language citizen summary */}
      <div className="mt-3 rounded-xl border border-slate-200/80 bg-slate-50/80 p-3">
        <div className="flex items-center gap-2 text-xs font-semibold text-slate-900">
          <MapPin className="h-3.5 w-3.5 shrink-0 text-orange-600" />
          <span className="tabular-nums">
            A {formatNumberCL(distanceKm, 1)} km al {cardinalFromUser} de{" "}
            {location.label}
          </span>
        </div>
        <p className="mt-1.5 text-xs leading-relaxed text-slate-600">
          {intensity.plainText}
        </p>
        <div className="mt-2 flex items-center gap-1.5 text-xs font-medium text-orange-800">
          <Wind className="h-3.5 w-3.5 shrink-0 text-orange-600" />
          <span>
            Humo proyectado hacia el <strong>{smokeHeading}</strong> (alcance est.{" "}
            <span className="tabular-nums">{formatNumberCL(cone.lengthKm, 1)} km</span>)
          </span>
        </div>
      </div>

      {/* Technical Metrics */}
      <div className="mt-3 grid grid-cols-2 gap-2 text-xs">
        <div className="rounded-xl border border-slate-100 bg-slate-50/60 px-2.5 py-2">
          <div className="text-[10px] font-medium tracking-wide text-slate-400 uppercase">
            Potencia Radiativa (FRP)
          </div>
          <div className="mt-0.5 font-semibold text-slate-900 tabular-nums">
            {formatNumberCL(hotspot.frp, 1)} MW
          </div>
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50/60 px-2.5 py-2">
          <div className="flex items-center gap-1 text-[10px] font-medium tracking-wide text-slate-400 uppercase">
            <ShieldCheck className="h-3 w-3" />
            Confianza
          </div>
          <div className="mt-0.5 font-semibold text-slate-900">
            {confidenceLabelEs(hotspot.confidence)}
          </div>
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50/60 px-2.5 py-2">
          <div className="flex items-center gap-1 text-[10px] font-medium tracking-wide text-slate-400 uppercase">
            <Satellite className="h-3 w-3" />
            Satélite
          </div>
          <div className="mt-0.5 font-semibold text-slate-900">{hotspot.satellite}</div>
        </div>

        <div className="rounded-xl border border-slate-100 bg-slate-50/60 px-2.5 py-2">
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
        <span>
          Más cercano: {nearest.commune.name} ({formatNumberCL(nearest.distanceKm, 1)} km)
        </span>
      </div>
    </aside>
  );
}

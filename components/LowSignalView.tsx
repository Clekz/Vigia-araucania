"use client";

import {
  AlertTriangle,
  Building2,
  Clock,
  Flame,
  PhoneCall,
  SignalLow,
  Sparkles,
  WifiOff,
  Wind,
} from "lucide-react";
import {
  bearingToCardinal,
  calculateBearingDeg,
  calculateDistanceKm,
  confidenceLabelEs,
  describeIntensity,
  findNearestCommune,
  formatChileTime,
  formatEtaEs,
  formatNumberCL,
  formatRelativeTimeEs,
} from "@/lib/geo";
import type { CityImpact, Hotspot, ReferenceLocation, WeatherData } from "@/lib/types";
import { Factor30Card } from "./Factor30Card";

interface LowSignalViewProps {
  hotspots: Hotspot[];
  impactedCities: CityImpact[];
  location: ReferenceLocation;
  onSelectCommune: (communeId: string) => void;
  onRequestGps: () => void;
  gpsLoading: boolean;
  gpsError: string | null;
  weather: WeatherData | null;
  weatherLoading: boolean;
  lastUpdatedAt: string | null;
  isFromCache: boolean;
  isSimulation: boolean;
  onEnableSimulation: () => void;
  onExitLowSignal: () => void;
}

export function LowSignalView({
  hotspots,
  impactedCities,
  location,
  onSelectCommune,
  onRequestGps,
  gpsLoading,
  gpsError,
  weather,
  weatherLoading,
  lastUpdatedAt,
  isFromCache,
  isSimulation,
  onEnableSimulation,
  onExitLowSignal,
}: LowSignalViewProps) {
  const downwindDeg = weather?.downwindDirection ?? 135;
  const smokeDirectionLabel = bearingToCardinal(downwindDeg);

  const sortedHotspots = hotspots
    .map((h) => {
      const distanceKm = calculateDistanceKm(location.lat, location.lon, h.lat, h.lon);
      const bearingDeg = calculateBearingDeg(location.lat, location.lon, h.lat, h.lon);
      const cardinal = bearingToCardinal(bearingDeg);
      const nearest = findNearestCommune(h.lat, h.lon);
      const intensity = describeIntensity(h.frp, h.confidence);
      return { hotspot: h, distanceKm, cardinal, nearest, intensity };
    })
    .sort((a, b) => a.distanceKm - b.distanceKm);

  return (
    <main className="mx-auto max-w-3xl px-3 py-4 sm:px-4 sm:py-6">
      {/* Low Signal High-Contrast Header Banner */}
      <div className="rounded-2xl border-2 border-slate-900 bg-slate-900 p-4 text-white">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <SignalLow className="h-5 w-5 text-amber-400" />
            <div>
              <h2 className="text-sm font-bold tracking-tight sm:text-base">
                Modo Baja Señal activo (Mapa desmontado)
              </h2>
              <p className="text-xs text-slate-300">
                Cero descarga de mapas · Alto contraste para emergencias y zonas rurales.
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onExitLowSignal}
            className="rounded-lg border border-slate-600 bg-slate-800 px-3 py-1.5 text-xs font-semibold text-white transition-colors hover:bg-slate-700"
          >
            Volver al mapa
          </button>
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-3 border-t border-slate-700 pt-2.5 text-xs text-slate-300">
          <span className="inline-flex items-center gap-1.5 tabular-nums">
            <Clock className="h-3.5 w-3.5 text-slate-400" />
            Última actualización:{" "}
            <strong className="text-white">
              {lastUpdatedAt ? formatRelativeTimeEs(lastUpdatedAt) : "Sin registro"}
            </strong>
          </span>
          {isFromCache && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/20 px-2.5 py-0.5 font-medium text-amber-300">
              <WifiOff className="h-3 w-3" />
              Mostrando último reporte guardado en dispositivo
            </span>
          )}
          {isSimulation && (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-400/20 px-2.5 py-0.5 font-medium text-amber-200">
              Escenario de Simulación
            </span>
          )}
        </div>
      </div>

      {/* Factor 30-30-30 Card */}
      <div className="mt-4">
        <Factor30Card
          location={location}
          onSelectCommune={onSelectCommune}
          onRequestGps={onRequestGps}
          gpsLoading={gpsLoading}
          gpsError={gpsError}
          weather={weather}
          weatherLoading={weatherLoading}
        />
      </div>

      {/* High-Contrast City Impact Alerts */}
      {impactedCities.length > 0 && (
        <section className="mt-4 rounded-2xl border-2 border-red-700 bg-red-50 p-4">
          <div className="flex items-center gap-2 text-sm font-bold text-red-950">
            <Building2 className="h-4 w-4 text-red-700" />
            Localidades bajo trayectoria de humo o pavesas ({impactedCities.length})
          </div>
          <ul className="mt-2.5 space-y-1.5 text-xs text-red-950">
            {impactedCities.map((impact) => (
              <li
                key={impact.locality.id}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border border-red-200 bg-white px-3 py-2"
              >
                <span className="font-bold">
                  {impact.locality.name} ({impact.locality.province}) —{" "}
                  {impact.exposure === "direct"
                    ? "Riesgo directo de pavesas / frente"
                    : impact.exposure === "smoke"
                    ? "Columna de humo probable"
                    : "Cercanía preventiva"}
                </span>
                <span className="font-semibold text-red-800 tabular-nums">
                  Foco a {formatNumberCL(impact.distanceKm, 1)} km ·{" "}
                  {impact.exposure === "direct"
                    ? `ETA ${formatEtaEs(impact.frontEtaMinutes)}`
                    : impact.exposure === "smoke"
                    ? `Humo ${formatEtaEs(impact.smokeEtaMinutes)}`
                    : "Monitoreo"}
                </span>
              </li>
            ))}
          </ul>
        </section>
      )}

      {/* Sorted Hotspots List */}
      <section className="mt-5">
        <div className="flex items-baseline justify-between gap-2">
          <h3 className="text-sm font-bold tracking-tight text-slate-900">
            Focos ordenados por cercanía a {location.label}
          </h3>
          <span className="text-xs font-semibold text-slate-600 tabular-nums">
            {sortedHotspots.length}{" "}
            {sortedHotspots.length === 1 ? "foco activo" : "focos activos"}
          </span>
        </div>

        {sortedHotspots.length === 0 ? (
          <div className="mt-3 rounded-2xl border border-slate-300 bg-white p-5 text-center">
            <p className="text-sm font-semibold text-slate-900">
              No hay focos de calor en la lista actual.
            </p>
            <p className="mt-1 text-xs text-slate-600">
              Si estás en modo En Vivo y no hay anomalías térmicas detectadas en las últimas 48 h, puedes revisar un escenario simulado.
            </p>
            {!isSimulation && (
              <button
                type="button"
                onClick={onEnableSimulation}
                className="mt-3 inline-flex items-center gap-1.5 rounded-xl bg-slate-900 px-3.5 py-2 text-xs font-semibold text-white hover:bg-slate-800"
              >
                <Sparkles className="h-3.5 w-3.5 text-amber-400" />
                Probar Modo Simulación
              </button>
            )}
          </div>
        ) : (
          <ol className="mt-3 space-y-2.5">
            {sortedHotspots.map(({ hotspot, distanceKm, cardinal, nearest, intensity }) => (
              <li
                key={hotspot.id}
                className="rounded-xl border-2 border-slate-200 bg-white p-3.5 transition-colors hover:border-slate-400"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="text-sm font-bold text-slate-950 tabular-nums">
                    A {formatNumberCL(distanceKm, 1)} km al {cardinal} — Intensidad{" "}
                    {intensity.label} — Humo hacia el {smokeDirectionLabel}
                  </p>
                  <span
                    className={`inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold ${intensity.badgeClass}`}
                  >
                    <Flame className="h-3 w-3" />
                    {formatNumberCL(hotspot.frp, 1)} MW
                  </span>
                </div>

                <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs text-slate-700">
                  <span>
                    <strong>Sector:</strong>{" "}
                    {hotspot.zoneHint ??
                      `${formatNumberCL(nearest.distanceKm, 1)} km al ${nearest.cardinal} de ${nearest.commune.name}`}
                  </span>
                  <span>
                    <strong>Confianza:</strong> {confidenceLabelEs(hotspot.confidence)}
                  </span>
                  <span className="tabular-nums">
                    <strong>Hora (CL):</strong> {formatChileTime(hotspot.timestamp)}
                  </span>
                  <span className="inline-flex items-center gap-1 text-orange-800">
                    <Wind className="h-3 w-3" />
                    Humo → {smokeDirectionLabel}
                  </span>
                </div>
              </li>
            ))}
          </ol>
        )}
      </section>

      {/* Emergency Contacts Bar */}
      <footer className="mt-6 rounded-2xl border border-slate-300 bg-slate-100 p-4 text-xs text-slate-800">
        <div className="flex items-center gap-2 font-bold text-slate-900">
          <PhoneCall className="h-4 w-4 text-red-600" />
          Teléfonos de Emergencia en Chile
        </div>
        <div className="mt-2 grid grid-cols-2 gap-2 sm:grid-cols-4">
          <a
            href="tel:130"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-center font-semibold hover:bg-slate-50"
          >
            CONAF <span className="block text-base font-bold text-red-700">130</span>
          </a>
          <a
            href="tel:132"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-center font-semibold hover:bg-slate-50"
          >
            Bomberos <span className="block text-base font-bold text-red-700">132</span>
          </a>
          <a
            href="tel:133"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-center font-semibold hover:bg-slate-50"
          >
            Carabineros <span className="block text-base font-bold text-slate-900">133</span>
          </a>
          <a
            href="tel:131"
            className="rounded-lg border border-slate-300 bg-white px-2.5 py-2 text-center font-semibold hover:bg-slate-50"
          >
            SAMU <span className="block text-base font-bold text-slate-900">131</span>
          </a>
        </div>
        <p className="mt-2.5 flex items-start gap-1.5 text-[11px] text-slate-600">
          <AlertTriangle className="mt-0.5 h-3.5 w-3.5 shrink-0 text-amber-600" />
          Herramienta informativa complementaria. Ante peligro inminente, obedece siempre las órdenes de evacuación oficial SAE de SENAPRED.
        </p>
      </footer>
    </main>
  );
}

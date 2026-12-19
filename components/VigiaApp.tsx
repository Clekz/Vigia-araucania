"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  AlertCircle,
  AlertTriangle,
  Building2,
  CheckCircle2,
  Flame,
  MapPin,
  Sparkles,
  WifiOff,
} from "lucide-react";
import { DEFAULT_COMMUNE, getCommuneById } from "@/lib/communes";
import {
  aggregateCityImpacts,
  bearingToCardinal,
  calculateBearingDeg,
  calculateDistanceKm,
  computeDetailedSpreadModel,
  describeIntensity,
  findNearestCommune,
  formatEtaEs,
  formatNumberCL,
  formatRelativeTimeEs,
} from "@/lib/geo";
import { generateSimulatedHotspots, generateSimulatedWeather } from "@/lib/simulation";
import {
  loadCachedReport,
  loadLastLocation,
  saveCachedReport,
  saveLastLocation,
} from "@/lib/storage";
import type {
  FilterState,
  Hotspot,
  HotspotsApiResponse,
  ReferenceLocation,
  WeatherData,
} from "@/lib/types";
import { DynamicMap } from "./DynamicMap";
import { Factor30Card } from "./Factor30Card";
import { FilterDrawer } from "./FilterDrawer";
import { Header } from "./Header";
import { HotspotDetailPanel } from "./HotspotDetailPanel";
import { LowSignalView } from "./LowSignalView";
import { MethodologyModal } from "./MethodologyModal";
import { MobileBottomSheet } from "./MobileBottomSheet";
import { TIMELAPSE_ALL_STEP, TimelapseBar } from "./TimelapseBar";

const DEFAULT_LOCATION: ReferenceLocation = {
  id: DEFAULT_COMMUNE.id,
  label: DEFAULT_COMMUNE.name,
  province: DEFAULT_COMMUNE.province,
  lat: DEFAULT_COMMUNE.lat,
  lon: DEFAULT_COMMUNE.lon,
  isGps: false,
};

const DEFAULT_FILTERS: FilterState = {
  confidences: { high: true, nominal: true, low: true },
  minFrp: 0,
  hideFalsePositives: false,
};

export function VigiaApp() {
  // Core modes
  const [isSimulation, setIsSimulation] = useState(false);
  const [isLowSignal, setIsLowSignal] = useState(false);
  const [showFilters, setShowFilters] = useState(false);
  const [showMethodology, setShowMethodology] = useState(false);
  const [showCones, setShowCones] = useState(true);

  // Location state
  const [location, setLocation] = useState<ReferenceLocation>(DEFAULT_LOCATION);
  const [gpsLoading, setGpsLoading] = useState(false);
  const [gpsError, setGpsError] = useState<string | null>(null);

  // Live API data state
  const [liveHotspots, setLiveHotspots] = useState<Hotspot[]>([]);
  const [liveHotspotsStatus, setLiveHotspotsStatus] = useState<
    "idle" | "ok" | "missing_key" | "error"
  >("idle");
  const [liveStatusMessage, setLiveStatusMessage] = useState<string | null>(null);
  const [liveWeather, setLiveWeather] = useState<WeatherData | null>(null);
  const [liveFetchedAt, setLiveFetchedAt] = useState<string | null>(null);
  const [isFromCache, setIsFromCache] = useState(false);

  const [hotspotsLoading, setHotspotsLoading] = useState(true);
  const [weatherLoading, setWeatherLoading] = useState(true);

  // Simulation anchor timestamp (client-generated on mount/toggle so no SSR mismatch)
  const [simReferenceMs, setSimReferenceMs] = useState<number>(0);

  // Selection, Filters & Time-Lapse
  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(null);
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [timelapseStep, setTimelapseStep] = useState<number>(TIMELAPSE_ALL_STEP);
  const [isPlaying, setIsPlaying] = useState(false);

  // Restore saved commune & initialize client clock safely post-hydration
  useEffect(() => {
    setSimReferenceMs(Date.now());
    const saved = loadLastLocation();
    if (saved) {
      setLocation(saved);
    }
  }, []);

  // Fetch Live Hotspots from secure Next.js Route Handler
  const fetchLiveHotspots = useCallback(async () => {
    setHotspotsLoading(true);
    try {
      const res = await fetch("/api/hotspots");
      if (!res.ok) throw new Error("Error de red al consultar focos");
      const data = (await res.json()) as HotspotsApiResponse;

      setLiveHotspotsStatus(data.status);
      setLiveStatusMessage(data.message ?? null);

      if (data.status === "ok") {
        setLiveHotspots(data.hotspots);
        setLiveFetchedAt(data.fetchedAt);
        setIsFromCache(false);
      } else {
        const cached = loadCachedReport();
        if (cached && cached.hotspots.length > 0) {
          setLiveHotspots(cached.hotspots);
          setLiveFetchedAt(cached.savedAt);
          setIsFromCache(true);
        } else {
          setLiveHotspots([]);
          setLiveFetchedAt(data.fetchedAt);
          setIsFromCache(false);
        }
      }
    } catch {
      const cached = loadCachedReport();
      if (cached) {
        setLiveHotspots(cached.hotspots);
        setLiveFetchedAt(cached.savedAt);
        setIsFromCache(true);
        setLiveHotspotsStatus("error");
        setLiveStatusMessage(
          "Sin conexión con el servidor. Mostrando el último reporte guardado en este dispositivo."
        );
      } else {
        setLiveHotspotsStatus("error");
        setLiveStatusMessage(
          "No se pudo conectar con NASA FIRMS. Revisa tu señal o activa el Modo Simulación."
        );
      }
    } finally {
      setHotspotsLoading(false);
    }
  }, []);

  // Fetch Live Weather for selected location
  const fetchLiveWeather = useCallback(async (lat: number, lon: number) => {
    setWeatherLoading(true);
    try {
      const res = await fetch(`/api/weather?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error("Error al consultar meteorología");
      const data = (await res.json()) as WeatherData;
      setLiveWeather(data);
    } catch {
      const cached = loadCachedReport();
      if (cached?.weather) {
        setLiveWeather({ ...cached.weather, source: "cache" });
        setIsFromCache(true);
      } else {
        setLiveWeather(null);
      }
    } finally {
      setWeatherLoading(false);
    }
  }, []);

  // Initial + location-driven fetches when in Live Mode
  useEffect(() => {
    if (!isSimulation) {
      void fetchLiveHotspots();
    }
  }, [isSimulation, fetchLiveHotspots]);

  useEffect(() => {
    if (!isSimulation) {
      void fetchLiveWeather(location.lat, location.lon);
    }
  }, [isSimulation, location.lat, location.lon, fetchLiveWeather]);

  // Persist successful Live reports to localStorage for Low-Signal offline mode
  useEffect(() => {
    if (!isSimulation && liveHotspotsStatus === "ok" && liveFetchedAt) {
      saveCachedReport({
        hotspots: liveHotspots,
        weather: liveWeather,
        savedAt: liveFetchedAt,
        locationId: location.id,
      });
    }
  }, [
    isSimulation,
    liveHotspotsStatus,
    liveHotspots,
    liveWeather,
    liveFetchedAt,
    location.id,
  ]);

  // Active dataset (Live vs Simulation)
  const simulatedHotspots = useMemo(() => {
    if (!isSimulation || simReferenceMs === 0) return [];
    return generateSimulatedHotspots(simReferenceMs);
  }, [isSimulation, simReferenceMs]);

  const simulatedWeather = useMemo(() => {
    if (!isSimulation) return null;
    return generateSimulatedWeather(location.lat, location.lon);
  }, [isSimulation, location.lat, location.lon]);

  const rawHotspots = isSimulation ? simulatedHotspots : liveHotspots;
  const activeWeather = isSimulation ? simulatedWeather : liveWeather;

  // Apply smart filters (confidence, minFRP, hide possible false positives)
  const filteredHotspots = useMemo(() => {
    return rawHotspots.filter((h) => {
      if (!filters.confidences[h.confidence]) return false;
      if (h.frp < filters.minFrp) return false;
      if (filters.hideFalsePositives && (h.confidence === "low" || h.frp < 8)) {
        return false;
      }
      return true;
    });
  }, [rawHotspots, filters]);

  // Reference clock for 48h Time-Lapse slicing
  const timelineAnchorMs = useMemo(() => {
    if (isSimulation && simReferenceMs > 0) return simReferenceMs;
    if (liveFetchedAt) {
      const parsed = new Date(liveFetchedAt).getTime();
      if (!Number.isNaN(parsed)) return parsed;
    }
    return simReferenceMs;
  }, [isSimulation, simReferenceMs, liveFetchedAt]);

  // 12-block 4-hour activity counts for Time-Lapse sparkline
  const timelapseBlockCounts = useMemo(() => {
    const counts = new Array<number>(12).fill(0);
    if (timelineAnchorMs === 0) return counts;
    for (const h of filteredHotspots) {
      const ts = new Date(h.timestamp).getTime();
      const hoursAgo = (timelineAnchorMs - ts) / (3600 * 1000);
      if (hoursAgo >= 0 && hoursAgo <= 48) {
        const idx = Math.min(11, Math.max(0, Math.floor((48 - hoursAgo) / 4)));
        counts[idx] = (counts[idx] ?? 0) + 1;
      }
    }
    return counts;
  }, [filteredHotspots, timelineAnchorMs]);

  // Apply 48h Time-Lapse 4-hour block filter
  const visibleHotspots = useMemo(() => {
    if (timelapseStep >= TIMELAPSE_ALL_STEP) {
      return filteredHotspots;
    }
    const startHoursAgo = 48 - timelapseStep * 4;
    const endHoursAgo = startHoursAgo - 4;
    const windowStartMs = timelineAnchorMs - startHoursAgo * 3600 * 1000;
    const windowEndMs = timelineAnchorMs - endHoursAgo * 3600 * 1000;

    return filteredHotspots.filter((h) => {
      const ts = new Date(h.timestamp).getTime();
      return ts >= windowStartMs && ts <= windowEndMs;
    });
  }, [filteredHotspots, timelapseStep, timelineAnchorMs]);

  // Spatial City Impact Aggregation across all visible hotspots
  const impactedCities = useMemo(() => {
    if (visibleHotspots.length === 0) return [];
    const models = visibleHotspots.map((hotspot) => ({
      hotspot,
      model: computeDetailedSpreadModel(hotspot, activeWeather),
    }));
    return aggregateCityImpacts(models);
  }, [visibleHotspots, activeWeather]);

  // Time-Lapse playback timer
  useEffect(() => {
    if (!isPlaying) return;
    const timer = window.setInterval(() => {
      setTimelapseStep((prev) => {
        if (prev >= TIMELAPSE_ALL_STEP - 1) {
          setIsPlaying(false);
          return TIMELAPSE_ALL_STEP;
        }
        return prev + 1;
      });
    }, 1200);
    return () => window.clearInterval(timer);
  }, [isPlaying]);

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
    } else {
      if (timelapseStep >= TIMELAPSE_ALL_STEP - 1) {
        setTimelapseStep(0);
      }
      setIsPlaying(true);
    }
  };

  // Clear selection if selected hotspot disappears due to filter/time-lapse
  const selectedHotspot = useMemo(
    () => visibleHotspots.find((h) => h.id === selectedHotspotId) ?? null,
    [visibleHotspots, selectedHotspotId]
  );

  // Nearest hotspots sorted for desktop sidebar & mobile bottom sheet
  const nearestHotspots = useMemo(() => {
    return [...visibleHotspots]
      .map((h) => ({
        hotspot: h,
        distanceKm: calculateDistanceKm(location.lat, location.lon, h.lat, h.lon),
        cardinal: bearingToCardinal(
          calculateBearingDeg(location.lat, location.lon, h.lat, h.lon)
        ),
      }))
      .sort((a, b) => a.distanceKm - b.distanceKm);
  }, [visibleHotspots, location.lat, location.lon]);

  // Count active non-default filters for header badge
  const activeFilterCount = useMemo(() => {
    let count = 0;
    if (filters.hideFalsePositives) count++;
    if (filters.minFrp > 0) count++;
    if (!filters.confidences.high || !filters.confidences.nominal || !filters.confidences.low) {
      count++;
    }
    return count;
  }, [filters]);

  // Handlers
  const handleSelectCommune = (communeId: string) => {
    const found = getCommuneById(communeId);
    if (!found) return;
    const nextLoc: ReferenceLocation = {
      id: found.id,
      label: found.name,
      province: found.province,
      lat: found.lat,
      lon: found.lon,
      isGps: false,
    };
    setLocation(nextLoc);
    setGpsError(null);
    saveLastLocation(nextLoc);
  };

  const handleRequestGps = () => {
    if (typeof navigator === "undefined" || !("geolocation" in navigator)) {
      setGpsError("Tu navegador no soporta geolocalización.");
      return;
    }
    setGpsLoading(true);
    setGpsError(null);
    navigator.geolocation.getCurrentPosition(
      (pos) => {
        const lat = Math.round(pos.coords.latitude * 10000) / 10000;
        const lon = Math.round(pos.coords.longitude * 10000) / 10000;
        const nearest = findNearestCommune(lat, lon);
        const nextLoc: ReferenceLocation = {
          id: "gps",
          label: `Mi ubicación (cerca de ${nearest.commune.name})`,
          province: nearest.commune.province,
          lat,
          lon,
          isGps: true,
        };
        setLocation(nextLoc);
        saveLastLocation(nextLoc);
        setGpsLoading(false);
      },
      (err) => {
        setGpsLoading(false);
        if (err.code === err.PERMISSION_DENIED) {
          setGpsError("Permiso de ubicación denegado. Selecciona tu comuna manualmente.");
        } else {
          setGpsError("No pudimos obtener tu ubicación GPS. Intenta nuevamente.");
        }
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  };

  const handleToggleSimulation = (sim: boolean) => {
    setIsSimulation(sim);
    setSelectedHotspotId(null);
    setIsPlaying(false);
    setTimelapseStep(TIMELAPSE_ALL_STEP);
    if (sim) {
      setSimReferenceMs(Date.now());
    }
  };

  const handleRefresh = () => {
    if (isSimulation) return;
    void fetchLiveHotspots();
    void fetchLiveWeather(location.lat, location.lon);
  };

  const showZeroLiveBanner =
    !isSimulation && !hotspotsLoading && liveHotspots.length === 0;

  return (
    <div className="flex min-h-dvh flex-col bg-slate-50 text-slate-900">
      <Header
        isSimulation={isSimulation}
        onToggleSimulation={handleToggleSimulation}
        isLowSignal={isLowSignal}
        onToggleLowSignal={() => setIsLowSignal((v) => !v)}
        onOpenMethodology={() => setShowMethodology(true)}
        onRefresh={handleRefresh}
        isLoading={hotspotsLoading || weatherLoading}
        showFilters={showFilters}
        onToggleFilters={() => setShowFilters((v) => !v)}
        activeFilterCount={activeFilterCount}
        riskLevel={activeWeather?.factor30.riskLevel}
        impactedCityCount={impactedCities.length}
      />

      {/* LOW SIGNAL MODE (Unmounts Map completely — zero tile downloads) */}
      {isLowSignal ? (
        <div className="flex-1">
          {showFilters && (
            <div className="mx-auto max-w-3xl px-3 pt-4 sm:px-4">
              <FilterDrawer
                filters={filters}
                onChange={setFilters}
                showCones={showCones}
                onToggleCones={setShowCones}
                totalBeforeFilter={rawHotspots.length}
                totalAfterFilter={filteredHotspots.length}
                onClose={() => setShowFilters(false)}
              />
            </div>
          )}
          <LowSignalView
            hotspots={visibleHotspots}
            impactedCities={impactedCities}
            location={location}
            onSelectCommune={handleSelectCommune}
            onRequestGps={handleRequestGps}
            gpsLoading={gpsLoading}
            gpsError={gpsError}
            weather={activeWeather}
            weatherLoading={!isSimulation && weatherLoading}
            lastUpdatedAt={isSimulation ? activeWeather?.fetchedAt ?? null : liveFetchedAt}
            isFromCache={!isSimulation && isFromCache}
            isSimulation={isSimulation}
            onEnableSimulation={() => handleToggleSimulation(true)}
            onExitLowSignal={() => setIsLowSignal(false)}
          />
        </div>
      ) : (
        /* STANDARD MAP MODE (Desktop Split + Mobile Map-First with Bottom Sheet) */
        <div className="relative flex flex-1 overflow-hidden">
          {/* Desktop Left Rail */}
          <aside className="hidden w-[375px] shrink-0 flex-col gap-3 overflow-y-auto border-r border-slate-200/90 bg-slate-100/70 p-3.5 lg:flex xl:w-[400px]">
            <Factor30Card
              location={location}
              onSelectCommune={handleSelectCommune}
              onRequestGps={handleRequestGps}
              gpsLoading={gpsLoading}
              gpsError={gpsError}
              weather={activeWeather}
              weatherLoading={!isSimulation && weatherLoading}
            />

            {showFilters && (
              <FilterDrawer
                filters={filters}
                onChange={setFilters}
                showCones={showCones}
                onToggleCones={setShowCones}
                totalBeforeFilter={rawHotspots.length}
                totalAfterFilter={filteredHotspots.length}
                onClose={() => setShowFilters(false)}
              />
            )}

            {/* City & Locality Trajectory Alert Panel */}
            {impactedCities.length > 0 && (
              <section className="rounded-2xl border border-red-200/80 bg-gradient-to-br from-white via-white to-orange-50/60 p-3.5 shadow-sm">
                <div className="flex items-center justify-between gap-2">
                  <h2 className="inline-flex items-center gap-1.5 text-xs font-bold tracking-wider text-slate-800 uppercase">
                    <Building2 className="h-3.5 w-3.5 text-red-600" />
                    Localidades en trayectoria
                  </h2>
                  <span className="rounded-full bg-red-100 px-2 py-0.5 text-[11px] font-bold text-red-800 tabular-nums">
                    {impactedCities.length}
                  </span>
                </div>
                <ul className="mt-2.5 space-y-1.5">
                  {impactedCities.slice(0, 5).map((impact) => {
                    const isDirect = impact.exposure === "direct";
                    const isSmoke = impact.exposure === "smoke";
                    return (
                      <li key={impact.locality.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedHotspotId(impact.sourceHotspotId)}
                          className={`flex w-full items-center justify-between gap-2 rounded-xl border px-2.5 py-2 text-left transition-all ${
                            isDirect
                              ? "border-red-200 bg-red-50/75 hover:border-red-300 hover:bg-red-50"
                              : isSmoke
                              ? "border-orange-200 bg-orange-50/60 hover:border-orange-300 hover:bg-orange-50"
                              : "border-slate-200 bg-slate-50/70 hover:bg-slate-100/70"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
                              {isDirect && (
                                <AlertTriangle className="h-3.5 w-3.5 shrink-0 text-red-600" />
                              )}
                              <span className="truncate">{impact.locality.name}</span>
                            </div>
                            <p className="mt-0.5 text-[11px] text-slate-600 tabular-nums">
                              Foco a {formatNumberCL(impact.distanceKm, 1)} km ·{" "}
                              {isDirect
                                ? "Riesgo pavesas / frente"
                                : isSmoke
                                ? "Columna de humo"
                                : "Cercanía preventiva"}
                            </p>
                          </div>
                          <span
                            className={`shrink-0 rounded-lg px-2 py-0.5 text-[10px] font-bold tabular-nums ${
                              isDirect
                                ? "bg-red-600 text-white"
                                : isSmoke
                                ? "bg-orange-600 text-white"
                                : "bg-slate-200 text-slate-700"
                            }`}
                          >
                            {isDirect
                              ? formatEtaEs(impact.frontEtaMinutes)
                              : isSmoke
                              ? formatEtaEs(impact.smokeEtaMinutes)
                              : "Alerta"}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              </section>
            )}

            {/* Nearest Active Hotspots List */}
            <section className="flex-1 rounded-2xl border border-slate-200/90 bg-white p-3.5 shadow-sm">
              <div className="flex items-center justify-between gap-2">
                <h2 className="text-xs font-bold tracking-wider text-slate-500 uppercase">
                  Focos más cercanos
                </h2>
                <span className="rounded-full bg-slate-100 px-2 py-0.5 text-[11px] font-bold text-slate-700 tabular-nums">
                  {visibleHotspots.length} activos
                </span>
              </div>

              {nearestHotspots.length === 0 ? (
                <div className="mt-3 rounded-xl border border-slate-100 bg-slate-50/80 p-3 text-center text-xs text-slate-500">
                  {hotspotsLoading && !isSimulation
                    ? "Consultando satélite NASA FIRMS..."
                    : "No hay focos visibles con los filtros y ventana actual."}
                </div>
              ) : (
                <ul className="mt-2.5 space-y-1.5">
                  {nearestHotspots.slice(0, 8).map(({ hotspot, distanceKm, cardinal }) => {
                    const intensity = describeIntensity(hotspot.frp, hotspot.confidence);
                    const isSelected = hotspot.id === selectedHotspotId;
                    return (
                      <li key={hotspot.id}>
                        <button
                          type="button"
                          onClick={() => setSelectedHotspotId(hotspot.id)}
                          className={`flex w-full items-center justify-between gap-2 rounded-xl border px-3 py-2 text-left transition-all ${
                            isSelected
                              ? "border-orange-400 bg-orange-50/80 shadow-2xs"
                              : "border-slate-100 bg-slate-50/50 hover:border-slate-200 hover:bg-slate-50"
                          }`}
                        >
                          <div className="min-w-0">
                            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 tabular-nums">
                              <MapPin className="h-3 w-3 shrink-0 text-orange-600" />
                              <span className="truncate">
                                {formatNumberCL(distanceKm, 1)} km al {cardinal}
                              </span>
                            </div>
                            <p className="mt-0.5 truncate text-[11px] text-slate-500">
                              {hotspot.zoneHint ?? `FRP ${formatNumberCL(hotspot.frp, 1)} MW`} ·{" "}
                              {formatRelativeTimeEs(hotspot.timestamp)}
                            </p>
                          </div>
                          <span
                            className={`inline-flex shrink-0 items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-semibold ${intensity.badgeClass}`}
                          >
                            <Flame className="h-2.5 w-2.5" />
                            {intensity.label}
                          </span>
                        </button>
                      </li>
                    );
                  })}
                </ul>
              )}

              {/* Subtle status footer */}
              <div className="mt-3 flex items-center justify-between border-t border-slate-100 pt-2.5 text-[11px] text-slate-400">
                <span>
                  {isSimulation
                    ? "Escenario simulado 48 h"
                    : isFromCache
                    ? "Caché local (sin conexión)"
                    : liveFetchedAt
                    ? `Actualizado ${formatRelativeTimeEs(liveFetchedAt)}`
                    : "Conectando..."}
                </span>
                <button
                  type="button"
                  onClick={() => setShowMethodology(true)}
                  className="font-medium text-slate-500 underline-offset-2 hover:text-slate-800 hover:underline"
                >
                  Fuentes
                </button>
              </div>
            </section>
          </aside>

          {/* Main Interactive Map Canvas */}
          <main className="relative h-[calc(100dvh-3.65rem)] flex-1">
            <DynamicMap
              hotspots={visibleHotspots}
              selectedHotspotId={selectedHotspotId}
              onSelectHotspot={(h) => setSelectedHotspotId(h?.id ?? null)}
              location={location}
              weather={activeWeather}
              showCones={showCones}
            />

            {/* Floating Top Banners (Zero Live Hotspots / Missing Key / Cache / Simulation) */}
            <div className="pointer-events-none absolute top-3 right-3 left-14 z-[420] flex flex-col gap-2 sm:left-14 lg:right-auto lg:max-w-lg">
              {isSimulation && (
                <div className="pointer-events-auto flex items-center justify-between gap-2 rounded-2xl border border-amber-300/90 bg-amber-50/95 px-3.5 py-2 text-xs text-amber-950 shadow-md backdrop-blur-md">
                  <div className="flex items-center gap-2">
                    <Sparkles className="h-4 w-4 shrink-0 text-amber-600" />
                    <span>
                      <strong>Simulación crítica:</strong> 24 focos en Malleco y Cautín con
                      proyección urbana y Regla 30-30-30.
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleToggleSimulation(false)}
                    className="shrink-0 rounded-lg bg-amber-900/10 px-2.5 py-1 text-[11px] font-bold text-amber-950 hover:bg-amber-900/20"
                  >
                    Ver En Vivo
                  </button>
                </div>
              )}

              {showZeroLiveBanner && (
                <div className="pointer-events-auto flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200/95 bg-white/95 px-3.5 py-2.5 text-xs text-slate-700 shadow-lg backdrop-blur-md">
                  <div className="flex items-start gap-2">
                    {liveHotspotsStatus === "ok" ? (
                      <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-emerald-600" />
                    ) : (
                      <AlertCircle className="mt-0.5 h-4 w-4 shrink-0 text-amber-600" />
                    )}
                    <div>
                      <p className="font-bold text-slate-900">
                        {liveHotspotsStatus === "ok"
                          ? "Sin focos activos detectados en las últimas 48 horas"
                          : liveHotspotsStatus === "missing_key"
                          ? "API de NASA FIRMS sin clave configurada"
                          : "No fue posible obtener focos en vivo"}
                      </p>
                      <p className="mt-0.5 text-[11px] text-slate-500">
                        {liveHotspotsStatus === "ok"
                          ? "El satélite VIIRS no registra anomalías térmicas en La Araucanía. Prueba el simulador para ver las plumas de propagación y alertas urbanas."
                          : liveStatusMessage}
                      </p>
                    </div>
                  </div>

                  <button
                    type="button"
                    onClick={() => handleToggleSimulation(true)}
                    className="inline-flex shrink-0 items-center gap-1.5 rounded-xl bg-gradient-to-r from-slate-900 to-slate-800 px-3 py-1.5 text-[11px] font-bold text-white shadow-xs transition-transform hover:scale-[1.02]"
                  >
                    <Sparkles className="h-3 w-3 text-amber-400" />
                    Probar Modo Simulación
                  </button>
                </div>
              )}

              {!isSimulation && isFromCache && liveHotspots.length > 0 && (
                <div className="pointer-events-auto flex items-center gap-2 rounded-xl border border-amber-200 bg-amber-50/95 px-3 py-2 text-xs text-amber-900 shadow-sm backdrop-blur-md">
                  <WifiOff className="h-3.5 w-3.5 shrink-0 text-amber-700" />
                  <span>
                    Mostrando caché local ({liveFetchedAt ? formatRelativeTimeEs(liveFetchedAt) : ""}).
                  </span>
                </div>
              )}
            </div>

            {/* Mobile Floating Filters Drawer */}
            {showFilters && (
              <div className="absolute top-3 right-3 left-3 z-[450] max-w-md lg:hidden">
                <FilterDrawer
                  filters={filters}
                  onChange={setFilters}
                  showCones={showCones}
                  onToggleCones={setShowCones}
                  totalBeforeFilter={rawHotspots.length}
                  totalAfterFilter={filteredHotspots.length}
                  onClose={() => setShowFilters(false)}
                />
              </div>
            )}

            {/* Floating Hotspot Detail Inspector */}
            {selectedHotspot && (
              <div className="absolute right-3 bottom-[196px] left-3 z-[440] mx-auto max-w-md sm:right-4 sm:left-auto sm:w-[385px] lg:top-16 lg:bottom-auto">
                <HotspotDetailPanel
                  hotspot={selectedHotspot}
                  location={location}
                  weather={activeWeather}
                  onClose={() => setSelectedHotspotId(null)}
                />
              </div>
            )}

            {/* Compact 48h Time-Lapse Bar with Sparkline */}
            <div className="pointer-events-none absolute right-3 bottom-[84px] left-3 z-[410] mx-auto max-w-xl lg:bottom-5">
              <div className="pointer-events-auto">
                <TimelapseBar
                  step={timelapseStep}
                  onChangeStep={(s) => {
                    setIsPlaying(false);
                    setTimelapseStep(s);
                  }}
                  isPlaying={isPlaying}
                  onTogglePlay={handleTogglePlay}
                  activeCount={visibleHotspots.length}
                  totalCount={filteredHotspots.length}
                  blockCounts={timelapseBlockCounts}
                />
              </div>
            </div>
          </main>

          {/* Mobile Collapsible Bottom Sheet */}
          <MobileBottomSheet
            location={location}
            onSelectCommune={handleSelectCommune}
            onRequestGps={handleRequestGps}
            gpsLoading={gpsLoading}
            gpsError={gpsError}
            weather={activeWeather}
            weatherLoading={!isSimulation && weatherLoading}
            nearestHotspot={nearestHotspots[0]?.hotspot ?? null}
            onSelectHotspot={(h) => setSelectedHotspotId(h.id)}
          />
        </div>
      )}

      {/* Methodology & Legal Modal */}
      <MethodologyModal
        open={showMethodology}
        onClose={() => setShowMethodology(false)}
      />
    </div>
  );
}

"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { ARAUCANIA_CENTER, DEFAULT_COMMUNE, getCommuneById } from "@/lib/communes";
import {
  bearingToShortCardinal,
  calculateBearingDeg,
  calculateDistanceKm,
  computeDetailedSpreadModel,
  describeIntensity,
  findNearestCommune,
  formatEtaEs,
  formatNumberCL,
} from "@/lib/geo";
import { generateSimulatedHotspots, generateSimulatedWeather } from "@/lib/simulation";
import {
  loadCachedReport,
  loadLastLocation,
  loadTheme,
  saveCachedReport,
  saveLastLocation,
  saveTheme,
  type ThemeMode,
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
import type { BaseLayerId } from "./WildfireMap";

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
  // Core modes & theme
  const [theme, setTheme] = useState<ThemeMode>("light");
  const [isSimulation, setIsSimulation] = useState(false);
  const [isLowSignal, setIsLowSignal] = useState(false);
  const [showMethodology, setShowMethodology] = useState(false);
  const [baseLayer, setBaseLayer] = useState<BaseLayerId>("satellite");

  // Map atmosphere layers
  const [showSmoke, setShowSmoke] = useState(true);
  const [showWindFlow, setShowWindFlow] = useState(true);
  const [showUrbanZones, setShowUrbanZones] = useState(true);

  // Location & live map center coords
  const [location, setLocation] = useState<ReferenceLocation>(DEFAULT_LOCATION);
  const [viewportCenter, setViewportCenter] =
    useState<[number, number]>(ARAUCANIA_CENTER);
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

  // Client clock anchor (initialized in useEffect for zero SSR hydration mismatch)
  const [simReferenceMs, setSimReferenceMs] = useState<number>(0);

  // Selection, Sort, Filters & Time-Lapse
  const [selectedHotspotId, setSelectedHotspotId] = useState<string | null>(null);
  const [sortMode, setSortMode] = useState<"nearest" | "intense">("nearest");
  const [filters, setFilters] = useState<FilterState>(DEFAULT_FILTERS);
  const [timelapseStep, setTimelapseStep] = useState<number>(TIMELAPSE_ALL_STEP);
  const [isPlaying, setIsPlaying] = useState(false);
  const [playbackSpeed, setPlaybackSpeed] = useState<1 | 2>(1);

  // Restore saved commune & theme safely post-hydration
  useEffect(() => {
    setSimReferenceMs(Date.now());
    const saved = loadLastLocation();
    if (saved) {
      setLocation(saved);
    }

    const savedTheme = loadTheme();
    if (savedTheme) {
      setTheme(savedTheme);
    } else if (
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-color-scheme: dark)").matches
    ) {
      setTheme("dark");
    }
  }, []);

  // Apply theme class to <html> cleanly
  useEffect(() => {
    document.documentElement.classList.toggle("dark", theme === "dark");
  }, [theme]);

  const handleToggleTheme = () => {
    setTheme((prev) => {
      const next: ThemeMode = prev === "dark" ? "light" : "dark";
      saveTheme(next);
      return next;
    });
  };

  const fetchLiveHotspots = useCallback(async () => {
    setHotspotsLoading(true);
    try {
      const res = await fetch("/api/hotspots");
      if (!res.ok) throw new Error("Error de red");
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
        setLiveStatusMessage("Sin señal: mostrando último reporte guardado en dispositivo.");
      } else {
        setLiveHotspotsStatus("error");
        setLiveStatusMessage("No se pudo conectar con NASA FIRMS.");
      }
    } finally {
      setHotspotsLoading(false);
    }
  }, []);

  const fetchLiveWeather = useCallback(async (lat: number, lon: number) => {
    setWeatherLoading(true);
    try {
      const res = await fetch(`/api/weather?lat=${lat}&lon=${lon}`);
      if (!res.ok) throw new Error("Error clima");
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

  useEffect(() => {
    if (!isSimulation) void fetchLiveHotspots();
  }, [isSimulation, fetchLiveHotspots]);

  useEffect(() => {
    if (!isSimulation) void fetchLiveWeather(location.lat, location.lon);
  }, [isSimulation, location.lat, location.lon, fetchLiveWeather]);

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

  const timelineAnchorMs = useMemo(() => {
    if (isSimulation && simReferenceMs > 0) return simReferenceMs;
    if (liveFetchedAt) {
      const parsed = new Date(liveFetchedAt).getTime();
      if (!Number.isNaN(parsed)) return parsed;
    }
    return simReferenceMs;
  }, [isSimulation, simReferenceMs, liveFetchedAt]);

  const visibleHotspots = useMemo(() => {
    if (timelapseStep >= TIMELAPSE_ALL_STEP) return filteredHotspots;
    const startHoursAgo = 48 - timelapseStep * 4;
    const endHoursAgo = startHoursAgo - 4;
    const windowStartMs = timelineAnchorMs - startHoursAgo * 3600 * 1000;
    const windowEndMs = timelineAnchorMs - endHoursAgo * 3600 * 1000;
    return filteredHotspots.filter((h) => {
      const ts = new Date(h.timestamp).getTime();
      return ts >= windowStartMs && ts <= windowEndMs;
    });
  }, [filteredHotspots, timelapseStep, timelineAnchorMs]);

  useEffect(() => {
    if (!isPlaying) return;
    const intervalMs = playbackSpeed === 2 ? 600 : 1200;
    const timer = window.setInterval(() => {
      setTimelapseStep((prev) => {
        if (prev >= TIMELAPSE_ALL_STEP - 1) {
          setIsPlaying(false);
          return TIMELAPSE_ALL_STEP;
        }
        return prev + 1;
      });
    }, intervalMs);
    return () => window.clearInterval(timer);
  }, [isPlaying, playbackSpeed]);

  const handleTogglePlay = () => {
    if (isPlaying) {
      setIsPlaying(false);
    } else {
      if (timelapseStep >= TIMELAPSE_ALL_STEP - 1) setTimelapseStep(0);
      setIsPlaying(true);
    }
  };

  const selectedHotspot = useMemo(
    () => visibleHotspots.find((h) => h.id === selectedHotspotId) ?? null,
    [visibleHotspots, selectedHotspotId]
  );

  // Propagation & Localities list sorted by proximity (default: Cercanos) or intensity (Intensos)
  const propagationRows = useMemo(() => {
    const rows = visibleHotspots.map((hotspot) => {
      const model = computeDetailedSpreadModel(hotspot, activeWeather);
      const nearest = findNearestCommune(hotspot.lat, hotspot.lon);
      const distFromUser = calculateDistanceKm(
        location.lat,
        location.lon,
        hotspot.lat,
        hotspot.lon
      );
      const bearingShort = bearingToShortCardinal(
        calculateBearingDeg(location.lat, location.lon, hotspot.lat, hotspot.lon)
      );
      const topImpact =
        model.impactedCities.find(
          (c) => c.exposure === "direct" || c.exposure === "smoke"
        ) ?? null;
      return { hotspot, model, nearest, distFromUser, bearingShort, topImpact };
    });

    rows.sort((a, b) =>
      sortMode === "nearest"
        ? a.distFromUser - b.distFromUser || b.hotspot.frp - a.hotspot.frp
        : b.hotspot.frp - a.hotspot.frp || a.distFromUser - b.distFromUser
    );
    return rows;
  }, [visibleHotspots, activeWeather, location.lat, location.lon, sortMode]);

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
          label: `GPS (${nearest.commune.name})`,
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
        setGpsError(
          err.code === err.PERMISSION_DENIED
            ? "Permiso GPS denegado."
            : "No se pudo obtener ubicación GPS."
        );
      },
      { enableHighAccuracy: false, timeout: 8000, maximumAge: 300000 }
    );
  };

  const handleToggleSimulation = (sim: boolean) => {
    setIsSimulation(sim);
    setSelectedHotspotId(null);
    setIsPlaying(false);
    setTimelapseStep(TIMELAPSE_ALL_STEP);
    if (sim) setSimReferenceMs(Date.now());
  };

  const handleRefresh = () => {
    if (isSimulation) return;
    void fetchLiveHotspots();
    void fetchLiveWeather(location.lat, location.lon);
  };

  const handleViewportChange = useCallback((lat: number, lon: number) => {
    setViewportCenter([lat, lon]);
  }, []);

  const showZeroLiveNotice =
    !isSimulation && !hotspotsLoading && liveHotspots.length === 0;

  return (
    <div className="flex min-h-dvh flex-col bg-[var(--bg-app)] text-[var(--text-primary)]">
      <Header
        location={location}
        onSelectCommune={handleSelectCommune}
        onRequestGps={handleRequestGps}
        gpsLoading={gpsLoading}
        isSimulation={isSimulation}
        onToggleSimulation={handleToggleSimulation}
        isLowSignal={isLowSignal}
        onToggleLowSignal={() => setIsLowSignal((v) => !v)}
        theme={theme}
        onToggleTheme={handleToggleTheme}
        onOpenMethodology={() => setShowMethodology(true)}
        onRefresh={handleRefresh}
        isLoading={hotspotsLoading || weatherLoading}
        viewportCenter={viewportCenter}
      />

      {isLowSignal ? (
        <LowSignalView
          hotspots={visibleHotspots}
          location={location}
          onSelectCommune={handleSelectCommune}
          onRequestGps={handleRequestGps}
          gpsLoading={gpsLoading}
          gpsError={gpsError}
          weather={activeWeather}
          lastUpdatedAt={isSimulation ? activeWeather?.fetchedAt ?? null : liveFetchedAt}
          isFromCache={!isSimulation && isFromCache}
          isSimulation={isSimulation}
          onEnableSimulation={() => handleToggleSimulation(true)}
          onExitLowSignal={() => setIsLowSignal(false)}
        />
      ) : (
        <div className="relative flex flex-1 overflow-hidden">
          {/* DESKTOP ARCHITECTURAL LEFT RAIL */}
          <aside className="hidden h-[calc(100dvh-3rem)] w-[324px] shrink-0 flex-col border-r border-[var(--border-subtle)] bg-[var(--bg-surface)] lg:flex xl:w-[342px]">
            <Factor30Card
              weather={activeWeather}
              weatherLoading={!isSimulation && weatherLoading}
              gpsError={gpsError}
            />

            {/* Dynamic Middle Slot: Hotspot Telemetry OR Propagation List with clean scroll fade */}
            {selectedHotspot ? (
              <HotspotDetailPanel
                hotspot={selectedHotspot}
                location={location}
                weather={activeWeather}
                onClose={() => setSelectedHotspotId(null)}
              />
            ) : (
              <div className="relative flex min-h-0 flex-1 flex-col">
                <section className="flex-1 overflow-y-auto px-4 pt-3.5 pb-7">
                  <div className="flex items-center justify-between gap-1.5">
                    <div className="flex min-w-0 items-center gap-1">
                      <h2 className="font-display truncate text-[10px] font-semibold tracking-[0.04em] text-[var(--text-muted)] uppercase">
                        Propagación y localidades
                      </h2>
                      <span className="shrink-0 font-mono text-[10px] font-medium text-[var(--text-muted)] tabular-nums">
                        ({visibleHotspots.length})
                      </span>
                    </div>

                    {/* Compact Sort Selector: Cercanos | Intensos */}
                    <div
                      role="group"
                      aria-label="Ordenar focos"
                      className="inline-flex shrink-0 items-center rounded-sm border border-[var(--border-strong)] bg-[var(--bg-track)] p-0.5 text-[9.5px] font-medium"
                    >
                      <button
                        type="button"
                        onClick={() => setSortMode("nearest")}
                        className={`rounded-xs px-1.5 py-0.5 transition-colors ${
                          sortMode === "nearest"
                            ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs"
                            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        Cercanos
                      </button>
                      <button
                        type="button"
                        onClick={() => setSortMode("intense")}
                        className={`rounded-xs px-1.5 py-0.5 transition-colors ${
                          sortMode === "intense"
                            ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs"
                            : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
                        }`}
                      >
                        Intensos
                      </button>
                    </div>
                  </div>

                  {propagationRows.length === 0 ? (
                    <div className="mt-3 border-t border-[var(--border-hairline)] pt-3">
                      <p className="text-xs text-[var(--text-secondary)]">
                        {hotspotsLoading && !isSimulation
                          ? "Consultando satélite VIIRS..."
                          : liveHotspotsStatus === "ok"
                          ? "Sin focos activos detectados en La Araucanía (48h)."
                          : liveStatusMessage ?? "Sin focos visibles."}
                      </p>
                      {!isSimulation && !hotspotsLoading && (
                        <button
                          type="button"
                          onClick={() => handleToggleSimulation(true)}
                          className="mt-2.5 rounded-md border border-[var(--ink-solid)] bg-[var(--ink-solid)] px-3 py-1.5 text-[11px] font-medium text-[var(--ink-solid-fg)] transition-opacity hover:opacity-90"
                        >
                          Activar Simulación (24 focos)
                        </button>
                      )}
                    </div>
                  ) : (
                    <ul className="mt-2.5 divide-y divide-[var(--border-hairline)]">
                      {propagationRows.map(
                        ({
                          hotspot,
                          nearest,
                          distFromUser,
                          bearingShort,
                          topImpact,
                        }) => {
                          const intensity = describeIntensity(
                            hotspot.frp,
                            hotspot.confidence
                          );

                          return (
                            <li key={hotspot.id}>
                              <button
                                type="button"
                                onClick={() => setSelectedHotspotId(hotspot.id)}
                                className="group w-full py-2.5 text-left transition-colors hover:bg-[var(--bg-subtle)]"
                              >
                                <div className="flex items-baseline justify-between gap-2">
                                  <span className="flex min-w-0 items-center gap-2 text-[12.5px] font-semibold text-[var(--text-primary)]">
                                    <span
                                      className="h-2 w-2 shrink-0 rounded-full"
                                      style={{ backgroundColor: intensity.dotColor }}
                                    />
                                    <span className="truncate group-hover:underline">
                                      {hotspot.zoneHint ?? nearest.commune.name}
                                    </span>
                                  </span>
                                </div>

                                <div className="mt-0.5 pl-4 font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
                                  a {formatNumberCL(distFromUser, 1)} km {bearingShort} ·{" "}
                                  {formatNumberCL(hotspot.frp, 0)} MW ·{" "}
                                  <span className={`font-medium ${intensity.textColor}`}>
                                    {intensity.label}
                                  </span>
                                </div>

                                {topImpact && (
                                  <div
                                    className={`mt-1 pl-4 font-mono text-[10px] font-medium tabular-nums ${
                                      topImpact.exposure === "direct"
                                        ? "text-[var(--fire-text)]"
                                        : "text-[var(--text-secondary)]"
                                    }`}
                                  >
                                    {topImpact.exposure === "direct"
                                      ? `Interfaz urbana (${topImpact.locality.name}) · ${formatEtaEs(
                                          topImpact.frontEtaMinutes
                                        )}`
                                      : `Humo en ${formatEtaEs(topImpact.smokeEtaMinutes)} (${
                                          topImpact.locality.name
                                        })`}
                                  </div>
                                )}
                              </button>
                            </li>
                          );
                        }
                      )}
                    </ul>
                  )}
                </section>

                {/* Adaptive bottom scroll fade */}
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-x-0 bottom-0 h-8"
                  style={{
                    background:
                      "linear-gradient(to top, var(--bg-surface) 0%, color-mix(in srgb, var(--bg-surface) 78%, transparent) 55%, transparent 100%)",
                  }}
                />
              </div>
            )}

            <FilterDrawer
              filters={filters}
              onChange={setFilters}
              showSmoke={showSmoke}
              onToggleSmoke={setShowSmoke}
              showWindFlow={showWindFlow}
              onToggleWindFlow={setShowWindFlow}
              showUrbanZones={showUrbanZones}
              onToggleUrbanZones={setShowUrbanZones}
            />
          </aside>

          {/* FULL-BLEED MAP CANVAS */}
          <main className="relative h-[calc(100dvh-3rem)] flex-1">
            <DynamicMap
              hotspots={visibleHotspots}
              selectedHotspotId={selectedHotspotId}
              onSelectHotspot={(h) => setSelectedHotspotId(h?.id ?? null)}
              location={location}
              weather={activeWeather}
              showSmoke={showSmoke}
              showWindFlow={showWindFlow}
              showUrbanZones={showUrbanZones}
              baseLayer={baseLayer}
              onChangeBaseLayer={setBaseLayer}
              onRequestGps={handleRequestGps}
              onViewportCenterChange={handleViewportChange}
              isDark={theme === "dark"}
            />

            {showZeroLiveNotice && (
              <div className="pointer-events-none absolute top-3 left-3 z-[430] max-w-sm">
                <div className="pointer-events-auto flex items-center justify-between gap-3 rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)]/95 px-3 py-2 text-xs shadow-xs backdrop-blur-xs">
                  <span className="text-[var(--text-primary)]">
                    {liveHotspotsStatus === "ok"
                      ? "0 focos activos en La Araucanía (48h)."
                      : liveStatusMessage ?? "Sin focos en vivo."}
                  </span>
                  <button
                    type="button"
                    onClick={() => handleToggleSimulation(true)}
                    className="shrink-0 rounded-sm bg-[var(--ink-solid)] px-2.5 py-1 font-mono text-[10.5px] font-medium text-[var(--ink-solid-fg)] hover:opacity-90"
                  >
                    Simulación
                  </button>
                </div>
              </div>
            )}

            {/* Desktop Draggable Bottom Time-Lapse Plate */}
            <div className="pointer-events-none absolute right-6 bottom-4 left-40 z-[430] mx-auto hidden max-w-[460px] lg:block">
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
                  playbackSpeed={playbackSpeed}
                  onToggleSpeed={() =>
                    setPlaybackSpeed((prev) => (prev === 1 ? 2 : 1))
                  }
                />
              </div>
            </div>
          </main>

          {/* Mobile Swipeable Bottom Sheet */}
          <MobileBottomSheet
            location={location}
            onSelectCommune={handleSelectCommune}
            onRequestGps={handleRequestGps}
            gpsLoading={gpsLoading}
            gpsError={gpsError}
            weather={activeWeather}
            hotspots={visibleHotspots}
            selectedHotspot={selectedHotspot}
            onSelectHotspot={(h) => setSelectedHotspotId(h?.id ?? null)}
            timelapseStep={timelapseStep}
            onChangeTimelapseStep={(s) => {
              setIsPlaying(false);
              setTimelapseStep(s);
            }}
            isPlaying={isPlaying}
            onTogglePlay={handleTogglePlay}
            filters={filters}
            onChangeFilters={setFilters}
            showSmoke={showSmoke}
            onToggleSmoke={setShowSmoke}
            showWindFlow={showWindFlow}
            onToggleWindFlow={setShowWindFlow}
            showUrbanZones={showUrbanZones}
            onToggleUrbanZones={setShowUrbanZones}
          />
        </div>
      )}

      <MethodologyModal
        open={showMethodology}
        onClose={() => setShowMethodology(false)}
      />
    </div>
  );
}

"use client";

import {
  Building2,
  Flame,
  Info,
  Radio,
  RefreshCw,
  SignalLow,
  SlidersHorizontal,
  Sparkles,
} from "lucide-react";
import type { RiskLevel } from "@/lib/types";

interface HeaderProps {
  isSimulation: boolean;
  onToggleSimulation: (sim: boolean) => void;
  isLowSignal: boolean;
  onToggleLowSignal: () => void;
  onOpenMethodology: () => void;
  onRefresh: () => void;
  isLoading: boolean;
  showFilters: boolean;
  onToggleFilters: () => void;
  activeFilterCount: number;
  riskLevel?: RiskLevel;
  impactedCityCount?: number;
}

function getRibbonGradient(riskLevel?: RiskLevel): string {
  switch (riskLevel) {
    case "Crítico 30-30-30":
      return "from-red-600 via-orange-500 to-red-600";
    case "Alto":
      return "from-orange-500 via-amber-500 to-orange-600";
    case "Moderado":
      return "from-amber-400 via-amber-500 to-yellow-500";
    default:
      return "from-emerald-500 via-teal-500 to-emerald-600";
  }
}

export function Header({
  isSimulation,
  onToggleSimulation,
  isLowSignal,
  onToggleLowSignal,
  onOpenMethodology,
  onRefresh,
  isLoading,
  showFilters,
  onToggleFilters,
  activeFilterCount,
  riskLevel,
  impactedCityCount = 0,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-slate-200/90 bg-white/95 shadow-2xs backdrop-blur-md">
      {/* Dynamic Severity Accent Line */}
      <div className={`h-0.5 w-full bg-gradient-to-r ${getRibbonGradient(riskLevel)}`} />

      <div className="mx-auto flex h-14 max-w-[1600px] items-center justify-between gap-2 px-3 sm:px-4">
        {/* Brand */}
        <div className="flex min-w-0 items-center gap-2.5">
          <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-950 to-slate-800 text-orange-400 shadow-sm ring-1 ring-orange-500/30">
            <Flame className="h-4 w-4 fill-orange-500/30" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-2">
              <h1 className="truncate text-sm font-bold tracking-tight text-slate-900 sm:text-base">
                Vigía Araucanía
              </h1>
              <span
                className={`hidden items-center gap-1 rounded-full px-2 py-0.5 text-[11px] font-semibold sm:inline-flex ${
                  isSimulation
                    ? "bg-amber-100 text-amber-900"
                    : "bg-emerald-50 text-emerald-700"
                }`}
              >
                <span
                  className={`h-1.5 w-1.5 rounded-full ${
                    isSimulation ? "bg-amber-500" : "animate-pulse bg-emerald-500"
                  }`}
                />
                {isSimulation ? "Simulación" : "En Vivo"}
              </span>

              {impactedCityCount > 0 && (
                <span className="hidden items-center gap-1 rounded-full border border-red-200 bg-red-50 px-2 py-0.5 text-[11px] font-semibold text-red-800 lg:inline-flex tabular-nums">
                  <Building2 className="h-3 w-3 text-red-600" />
                  {impactedCityCount}{" "}
                  {impactedCityCount === 1
                    ? "localidad en trayectoria"
                    : "localidades en trayectoria"}
                </span>
              )}
            </div>
            <p className="hidden text-[11px] text-slate-500 md:block">
              Radar satelital VIIRS · Modelo de propagación urbana · Factor 30-30-30
            </p>
          </div>
        </div>

        {/* Controls */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Live / Simulation Segmented Control */}
          <div
            role="group"
            aria-label="Modo de datos"
            className="inline-flex items-center rounded-xl border border-slate-200 bg-slate-100/90 p-0.5 text-xs font-medium"
          >
            <button
              type="button"
              onClick={() => onToggleSimulation(false)}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 transition-all sm:px-2.5 ${
                !isSimulation
                  ? "bg-white text-slate-900 shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Radio className="h-3.5 w-3.5 text-emerald-600" />
              <span>En Vivo</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleSimulation(true)}
              className={`inline-flex items-center gap-1 rounded-lg px-2 py-1 transition-all sm:px-2.5 ${
                isSimulation
                  ? "bg-gradient-to-r from-amber-500 to-orange-500 text-white shadow-xs"
                  : "text-slate-600 hover:text-slate-900"
              }`}
            >
              <Sparkles
                className={`h-3.5 w-3.5 ${isSimulation ? "text-amber-100" : "text-amber-500"}`}
              />
              <span>Simulación</span>
            </button>
          </div>

          {/* Low Signal Emergency Mode Toggle */}
          <button
            type="button"
            onClick={onToggleLowSignal}
            aria-pressed={isLowSignal}
            title="Desmonta el mapa para ahorrar datos y mejorar lectura en zonas rurales con baja señal"
            className={`inline-flex items-center gap-1.5 rounded-xl border px-2.5 py-1.5 text-xs font-semibold transition-all ${
              isLowSignal
                ? "border-slate-900 bg-slate-900 text-white shadow-xs"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
            }`}
          >
            <SignalLow className="h-3.5 w-3.5" />
            <span className="hidden sm:inline">Baja Señal</span>
          </button>

          {/* Filters Button */}
          <button
            type="button"
            onClick={onToggleFilters}
            aria-expanded={showFilters}
            title="Filtros y vista técnica"
            className={`relative inline-flex items-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs font-semibold transition-colors sm:px-2.5 ${
              showFilters
                ? "border-orange-300 bg-orange-50 text-orange-800"
                : "border-slate-200 bg-white text-slate-700 hover:border-slate-300 hover:bg-slate-50"
            }`}
          >
            <SlidersHorizontal className="h-3.5 w-3.5" />
            <span className="hidden lg:inline">Filtros</span>
            {activeFilterCount > 0 && (
              <span className="inline-flex h-4 min-w-4 items-center justify-center rounded-full bg-orange-600 px-1 text-[10px] font-bold text-white tabular-nums">
                {activeFilterCount}
              </span>
            )}
          </button>

          {/* Refresh */}
          {!isSimulation && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              title="Actualizar datos ahora"
              aria-label="Actualizar datos"
              className="inline-flex h-8 w-8 items-center justify-center rounded-xl border border-slate-200 bg-white text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900 disabled:opacity-50"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
            </button>
          )}

          {/* Methodology & Disclaimer */}
          <button
            type="button"
            onClick={onOpenMethodology}
            title="Metodología, fuentes y aviso legal"
            aria-label="Metodología y Datos"
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 bg-white px-2 py-1.5 text-xs font-semibold text-slate-600 transition-colors hover:border-slate-300 hover:bg-slate-50 hover:text-slate-900 sm:px-2.5"
          >
            <Info className="h-3.5 w-3.5" />
            <span className="hidden xl:inline">Metodología</span>
          </button>
        </div>
      </div>
    </header>
  );
}

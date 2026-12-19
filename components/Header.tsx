"use client";

import { Info, Loader2, Moon, Navigation, Radio, RefreshCw, Sun } from "lucide-react";
import { CAUTIN_COMMUNES, MALLECO_COMMUNES } from "@/lib/communes";
import { formatCoordsDMS } from "@/lib/geo";
import type { ThemeMode } from "@/lib/storage";
import type { ReferenceLocation } from "@/lib/types";
import { VigiaLogo } from "./VigiaLogo";

interface HeaderProps {
  location: ReferenceLocation;
  onSelectCommune: (communeId: string) => void;
  onRequestGps: () => void;
  gpsLoading: boolean;
  isSimulation: boolean;
  onToggleSimulation: (sim: boolean) => void;
  isLowSignal: boolean;
  onToggleLowSignal: () => void;
  theme: ThemeMode;
  onToggleTheme: () => void;
  onOpenMethodology: () => void;
  onRefresh: () => void;
  isLoading: boolean;
  viewportCenter: [number, number];
}

export function Header({
  location,
  onSelectCommune,
  onRequestGps,
  gpsLoading,
  isSimulation,
  onToggleSimulation,
  isLowSignal,
  onToggleLowSignal,
  theme,
  onToggleTheme,
  onOpenMethodology,
  onRefresh,
  isLoading,
  viewportCenter,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[var(--border-subtle)] bg-[var(--bg-surface)]">
      <div className="flex h-12 items-center justify-between gap-2 px-3 sm:px-4">
        {/* Left: Bespoke Topographic Logo + Commune Selector (Desktop) */}
        <div className="flex min-w-0 items-center gap-3">
          <span className="sm:hidden">
            <VigiaLogo compact />
          </span>
          <span className="hidden sm:inline-flex">
            <VigiaLogo compact={false} />
          </span>

          <div className="hidden h-5 w-px bg-[var(--border-subtle)] lg:block" />

          <div className="hidden items-center gap-1.5 lg:flex">
            <label
              htmlFor="header-commune-select"
              className="text-[11px] text-[var(--text-muted)]"
            >
              Comuna:
            </label>
            <select
              id="header-commune-select"
              value={location.isGps ? "gps" : location.id}
              onChange={(e) => {
                if (e.target.value !== "gps") onSelectCommune(e.target.value);
              }}
              className="rounded-md border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-2 py-1 text-xs font-semibold text-[var(--text-primary)] outline-none transition-colors hover:border-[var(--text-secondary)] focus:border-[var(--text-primary)]"
            >
              {location.isGps && <option value="gps">{location.label}</option>}
              <optgroup label={`Cautín (${CAUTIN_COMMUNES.length})`}>
                {CAUTIN_COMMUNES.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label={`Malleco (${MALLECO_COMMUNES.length})`}>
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
              title="Usar mi ubicación GPS"
              aria-label="Usar mi ubicación GPS"
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] transition-colors hover:border-[var(--text-primary)] hover:text-[var(--text-primary)] disabled:opacity-50"
            >
              {gpsLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Navigation className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Right Controls — Flat Architectural Chrome */}
        <div className="flex items-center gap-1.5 sm:gap-2">
          {/* Live / Simulation Segmented Switch */}
          <div
            role="group"
            aria-label="Origen de datos"
            className="inline-flex items-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-track)] p-0.5 text-[11px] font-medium"
          >
            <button
              type="button"
              onClick={() => onToggleSimulation(false)}
              className={`inline-flex items-center gap-1 rounded-xs px-2 py-1 transition-colors sm:gap-1.5 sm:px-2.5 ${
                !isSimulation
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  !isSimulation ? "bg-[#DC2626]" : "bg-[var(--text-faint)]"
                }`}
              />
              <span>Vivo</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleSimulation(true)}
              className={`inline-flex items-center gap-1 rounded-xs px-2 py-1 transition-colors sm:gap-1.5 sm:px-2.5 ${
                isSimulation
                  ? "bg-[var(--bg-surface)] text-[var(--text-primary)] shadow-2xs"
                  : "text-[var(--text-muted)] hover:text-[var(--text-primary)]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isSimulation ? "bg-[#D97706]" : "bg-[var(--text-faint)]"
                }`}
              />
              <span className="sm:hidden">Sim.</span>
              <span className="hidden sm:inline">Simulación</span>
            </button>
          </div>

          {/* Low Signal Emergency Button */}
          <button
            type="button"
            onClick={onToggleLowSignal}
            aria-pressed={isLowSignal}
            className={`inline-flex items-center gap-1.5 rounded-md border px-2 py-1.5 text-[11px] font-medium transition-colors sm:px-2.5 ${
              isLowSignal
                ? "border-[var(--ink-solid)] bg-[var(--ink-solid)] text-[var(--ink-solid-fg)]"
                : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:bg-[var(--bg-hover)]"
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            <span className="hidden xs:inline sm:inline">Baja Señal</span>
          </button>

          {/* Desktop Live DMS Coordinates */}
          <div className="hidden items-center gap-2 border-l border-[var(--border-subtle)] pl-3 xl:flex">
            <span className="font-mono text-[11px] text-[var(--text-muted)] tabular-nums">
              {formatCoordsDMS(viewportCenter[0], viewportCenter[1])}
            </span>
          </div>

          {/* Dark / Light Mode Toggle */}
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={theme === "dark" ? "Cambiar a modo claro" : "Cambiar a modo oscuro"}
            title={theme === "dark" ? "Modo claro" : "Modo oscuro"}
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            {theme === "dark" ? (
              <Sun className="h-3.5 w-3.5" />
            ) : (
              <Moon className="h-3.5 w-3.5" />
            )}
          </button>

          {!isSimulation && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              title="Actualizar datos satelitales y clima"
              aria-label="Actualizar datos"
              className="hidden h-7 w-7 items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)] disabled:opacity-50 sm:inline-flex"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenMethodology}
            title="Metodología, fuentes y aviso legal"
            aria-label="Metodología y datos"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-secondary)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            <Info className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
}

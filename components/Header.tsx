"use client";

import { Info, Loader2, Navigation, Radio, RefreshCw } from "lucide-react";
import { COMMUNES } from "@/lib/communes";
import { formatCoordsDMS } from "@/lib/geo";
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
  onOpenMethodology,
  onRefresh,
  isLoading,
  viewportCenter,
}: HeaderProps) {
  return (
    <header className="sticky top-0 z-30 border-b border-[#E4E3DD] bg-[#FFFFFF]">
      <div className="flex h-12 items-center justify-between gap-2 px-3 sm:px-4">
        {/* Left: Bespoke Topographic Logo + Commune Selector (Desktop) */}
        <div className="flex min-w-0 items-center gap-3">
          <span className="sm:hidden">
            <VigiaLogo compact />
          </span>
          <span className="hidden sm:inline-flex">
            <VigiaLogo compact={false} />
          </span>

          {/* Vertical Hairline Divider + Commune Selector (Desktop) */}
          <div className="hidden h-5 w-px bg-[#E4E3DD] lg:block" />

          <div className="hidden items-center gap-1.5 lg:flex">
            <label htmlFor="header-commune-select" className="text-[11px] text-[#6B6B68]">
              Comuna:
            </label>
            <select
              id="header-commune-select"
              value={location.isGps ? "gps" : location.id}
              onChange={(e) => {
                if (e.target.value !== "gps") onSelectCommune(e.target.value);
              }}
              className="rounded-md border border-[#D6D5CE] bg-[#FAFAF7] px-2 py-1 text-xs font-semibold text-[#18181B] outline-none transition-colors hover:border-[#A1A1AA] focus:border-[#18181B]"
            >
              {location.isGps && <option value="gps">{location.label}</option>}
              <optgroup label="Cautín">
                {COMMUNES.filter((c) => c.province === "Cautín").map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </optgroup>
              <optgroup label="Malleco">
                {COMMUNES.filter((c) => c.province === "Malleco").map((c) => (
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
              className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#D6D5CE] bg-[#FAFAF7] text-[#52525B] transition-colors hover:border-[#18181B] hover:text-[#18181B] disabled:opacity-50"
            >
              {gpsLoading ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin" />
              ) : (
                <Navigation className="h-3.5 w-3.5" />
              )}
            </button>
          </div>
        </div>

        {/* Center/Right Controls — Flat Architectural Chrome */}
        <div className="flex items-center gap-2">
          {/* Live / Simulation Segmented Switch */}
          <div
            role="group"
            aria-label="Origen de datos"
            className="inline-flex items-center rounded-md border border-[#D6D5CE] bg-[#F4F3EE] p-0.5 text-[11px] font-medium"
          >
            <button
              type="button"
              onClick={() => onToggleSimulation(false)}
              className={`inline-flex items-center gap-1 rounded-xs px-2 py-1 transition-colors sm:gap-1.5 sm:px-2.5 ${
                !isSimulation
                  ? "bg-white text-[#18181B] shadow-2xs"
                  : "text-[#6B6B68] hover:text-[#18181B]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  !isSimulation ? "bg-[#C93B2B]" : "bg-[#A1A1AA]"
                }`}
              />
              <span>Vivo</span>
            </button>
            <button
              type="button"
              onClick={() => onToggleSimulation(true)}
              className={`inline-flex items-center gap-1 rounded-xs px-2 py-1 transition-colors sm:gap-1.5 sm:px-2.5 ${
                isSimulation
                  ? "bg-white text-[#18181B] shadow-2xs"
                  : "text-[#6B6B68] hover:text-[#18181B]"
              }`}
            >
              <span
                className={`h-1.5 w-1.5 rounded-full ${
                  isSimulation ? "bg-[#B45309]" : "bg-[#A1A1AA]"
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
                ? "border-[#18181B] bg-[#18181B] text-white"
                : "border-[#D6D5CE] bg-white text-[#18181B] hover:bg-[#F4F3EE]"
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            <span>Baja Señal</span>
          </button>

          {/* Desktop Live DMS Coordinates + Refresh + Methodology */}
          <div className="hidden items-center gap-2 border-l border-[#E4E3DD] pl-3 xl:flex">
            <span className="font-mono text-[11px] text-[#6B6B68] tabular-nums">
              {formatCoordsDMS(viewportCenter[0], viewportCenter[1])}
            </span>
          </div>

          {!isSimulation && (
            <button
              type="button"
              onClick={onRefresh}
              disabled={isLoading}
              title="Actualizar datos satelitales y clima"
              aria-label="Actualizar datos"
              className="hidden h-7 w-7 items-center justify-center rounded-md border border-[#D6D5CE] bg-white text-[#52525B] transition-colors hover:bg-[#F4F3EE] hover:text-[#18181B] disabled:opacity-50 sm:inline-flex"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`} />
            </button>
          )}

          <button
            type="button"
            onClick={onOpenMethodology}
            title="Metodología, fuentes y aviso legal"
            aria-label="Metodología y datos"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#D6D5CE] bg-white text-[#52525B] transition-colors hover:bg-[#F4F3EE] hover:text-[#18181B]"
          >
            <Info className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
    </header>
  );
}

"use client";

import { useState } from "react";
import { Check, ChevronDown, ChevronUp } from "lucide-react";
import type { ConfidenceLevel, FilterState } from "@/lib/types";

interface FilterDrawerProps {
  filters: FilterState;
  onChange: (next: FilterState) => void;
  showSmoke: boolean;
  onToggleSmoke: (v: boolean) => void;
  showWindFlow: boolean;
  onToggleWindFlow: (v: boolean) => void;
  showUrbanZones: boolean;
  onToggleUrbanZones: (v: boolean) => void;
}

/**
 * Plain-language everyday filters visible by default;
 * technical satellite parameters (FRP MW, confidence levels, false-positive threshold) tucked cleanly inside "Avanzado".
 */
export function FilterDrawer({
  filters,
  onChange,
  showSmoke,
  onToggleSmoke,
  showWindFlow,
  onToggleWindFlow,
  showUrbanZones,
  onToggleUrbanZones,
}: FilterDrawerProps) {
  const [showAdvanced, setShowAdvanced] = useState(false);

  const onlyIntense = filters.minFrp >= 25;

  const toggleConfidence = (level: ConfidenceLevel) => {
    onChange({
      ...filters,
      confidences: {
        ...filters.confidences,
        [level]: !filters.confidences[level],
      },
    });
  };

  return (
    <div className="border-t border-[#E4E3DD] bg-[#FAFAF7] px-4 py-3">
      <div className="flex items-center justify-between">
        <span className="font-display text-[10.5px] font-semibold tracking-[0.06em] text-[#6B6B68] uppercase">
          Filtros y Mapa
        </span>
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="inline-flex items-center gap-0.5 text-[10.5px] font-medium text-[#6B6B68] transition-colors hover:text-[#18181B]"
        >
          <span>Avanzado</span>
          {showAdvanced ? (
            <ChevronUp className="h-3 w-3" />
          ) : (
            <ChevronDown className="h-3 w-3" />
          )}
        </button>
      </div>

      {/* 4 Everyday Plain-Spanish Controls */}
      <div className="mt-2 grid grid-cols-2 gap-1.5">
        <button
          type="button"
          aria-pressed={filters.hideFalsePositives}
          onClick={() =>
            onChange({
              ...filters,
              hideFalsePositives: !filters.hideFalsePositives,
            })
          }
          className={`flex items-center gap-1.5 rounded-sm border px-2 py-1 text-left text-[11px] font-medium transition-colors ${
            filters.hideFalsePositives
              ? "border-[#18181B] bg-white text-[#18181B]"
              : "border-[#D6D5CE] bg-[#FAFAF7] text-[#6B6B68] hover:text-[#18181B]"
          }`}
        >
          <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-xs border border-current">
            {filters.hideFalsePositives && <Check className="h-2.5 w-2.5" />}
          </span>
          <span className="truncate">Solo confirmados</span>
        </button>

        <button
          type="button"
          aria-pressed={onlyIntense}
          onClick={() =>
            onChange({
              ...filters,
              minFrp: onlyIntense ? 0 : 25,
            })
          }
          className={`flex items-center gap-1.5 rounded-sm border px-2 py-1 text-left text-[11px] font-medium transition-colors ${
            onlyIntense
              ? "border-[#18181B] bg-white text-[#18181B]"
              : "border-[#D6D5CE] bg-[#FAFAF7] text-[#6B6B68] hover:text-[#18181B]"
          }`}
        >
          <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-xs border border-current">
            {onlyIntense && <Check className="h-2.5 w-2.5" />}
          </span>
          <span className="truncate">Solo intensos</span>
        </button>

        <button
          type="button"
          aria-pressed={showSmoke}
          onClick={() => onToggleSmoke(!showSmoke)}
          className={`flex items-center gap-1.5 rounded-sm border px-2 py-1 text-left text-[11px] font-medium transition-colors ${
            showSmoke
              ? "border-[#18181B] bg-white text-[#18181B]"
              : "border-[#D6D5CE] bg-[#FAFAF7] text-[#6B6B68] hover:text-[#18181B]"
          }`}
        >
          <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-xs border border-current">
            {showSmoke && <Check className="h-2.5 w-2.5" />}
          </span>
          <span className="truncate">Mostrar humo</span>
        </button>

        <button
          type="button"
          aria-pressed={showWindFlow}
          onClick={() => onToggleWindFlow(!showWindFlow)}
          className={`flex items-center gap-1.5 rounded-sm border px-2 py-1 text-left text-[11px] font-medium transition-colors ${
            showWindFlow
              ? "border-[#18181B] bg-white text-[#18181B]"
              : "border-[#D6D5CE] bg-[#FAFAF7] text-[#6B6B68] hover:text-[#18181B]"
          }`}
        >
          <span className="flex h-3.5 w-3.5 shrink-0 items-center justify-center rounded-xs border border-current">
            {showWindFlow && <Check className="h-2.5 w-2.5" />}
          </span>
          <span className="truncate">Mostrar viento</span>
        </button>
      </div>

      {/* Technical Controls — Strictly inside "Avanzado" */}
      {showAdvanced && (
        <div className="mt-2.5 space-y-2.5 border-t border-[#E4E3DD] pt-2.5">
          <div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[#52525B]">Potencia mínima (FRP)</span>
              <span className="font-semibold text-[#18181B] tabular-nums">
                ≥ {filters.minFrp} MW
              </span>
            </div>
            <input
              type="range"
              min={0}
              max={100}
              step={5}
              value={filters.minFrp}
              onChange={(e) =>
                onChange({ ...filters, minFrp: Number(e.target.value) })
              }
              className="vigia-timeline-range mt-1.5 cursor-pointer"
            />
          </div>

          <div className="flex items-center justify-between gap-1">
            <span className="text-[11px] text-[#52525B]">Confianza satelital</span>
            <div className="inline-flex gap-1">
              {(
                [
                  { k: "high", l: "Alta" },
                  { k: "nominal", l: "Nominal" },
                  { k: "low", l: "Baja" },
                ] as const
              ).map(({ k, l }) => (
                <button
                  key={k}
                  type="button"
                  onClick={() => toggleConfidence(k)}
                  className={`rounded-xs border px-2 py-0.5 text-[10px] font-medium transition-colors ${
                    filters.confidences[k]
                      ? "border-[#18181B] bg-[#18181B] text-white"
                      : "border-[#D6D5CE] bg-white text-[#6B6B68]"
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between text-[11px] text-[#52525B]">
            <span>Ocultar falsos positivos (conf. baja / &lt;8 MW)</span>
            <input
              type="checkbox"
              checked={filters.hideFalsePositives}
              onChange={(e) =>
                onChange({ ...filters, hideFalsePositives: e.target.checked })
              }
              className="h-3.5 w-3.5 accent-[#18181B]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between text-[11px] text-[#52525B]">
            <span>Perímetros urbanos</span>
            <input
              type="checkbox"
              checked={showUrbanZones}
              onChange={(e) => onToggleUrbanZones(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#18181B]"
            />
          </label>
        </div>
      )}

      {/* Simple Everyday Legend */}
      <div className="mt-3 grid grid-cols-2 gap-x-2 gap-y-1 border-t border-[#E4E3DD] pt-2.5 text-[10.5px] text-[#52525B]">
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-2.5 rounded-xs bg-[#DC2626]" />
          Frente de fuego
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2 w-2 rounded-full bg-[#F59E0B]" />
          Puntos de calor
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-3 rounded-xs bg-[#64748B]/45" />
          Humo
        </span>
        <span className="inline-flex items-center gap-1.5">
          <span className="h-2.5 w-3 rounded-xs border border-dashed border-[#52525B]" />
          Zona urbana
        </span>
      </div>
    </div>
  );
}

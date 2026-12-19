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
    <div className="border-t border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-4 py-3">
      <div className="flex items-center justify-between">
        <span className="font-display text-[10.5px] font-semibold tracking-[0.06em] text-[var(--text-muted)] uppercase">
          Filtros y Mapa
        </span>
        <button
          type="button"
          onClick={() => setShowAdvanced((v) => !v)}
          className="inline-flex items-center gap-0.5 text-[10.5px] font-medium text-[var(--text-muted)] transition-colors hover:text-[var(--text-primary)]"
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
              ? "border-[var(--ink-solid)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
              : "border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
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
              ? "border-[var(--ink-solid)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
              : "border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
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
              ? "border-[var(--ink-solid)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
              : "border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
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
              ? "border-[var(--ink-solid)] bg-[var(--bg-surface)] text-[var(--text-primary)]"
              : "border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-muted)] hover:text-[var(--text-primary)]"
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
        <div className="mt-2.5 space-y-2.5 border-t border-[var(--border-subtle)] pt-2.5">
          <div>
            <div className="flex items-center justify-between text-[11px]">
              <span className="text-[var(--text-secondary)]">Potencia mínima (FRP)</span>
              <span className="font-mono font-semibold text-[var(--text-primary)] tabular-nums">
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
            <span className="text-[11px] text-[var(--text-secondary)]">
              Confianza satelital
            </span>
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
                      ? "border-[var(--ink-solid)] bg-[var(--ink-solid)] text-[var(--ink-solid-fg)]"
                      : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-muted)]"
                  }`}
                >
                  {l}
                </button>
              ))}
            </div>
          </div>

          <label className="flex cursor-pointer items-center justify-between text-[11px] text-[var(--text-secondary)]">
            <span>Ocultar falsos positivos (conf. baja / &lt;8 MW)</span>
            <input
              type="checkbox"
              checked={filters.hideFalsePositives}
              onChange={(e) =>
                onChange({ ...filters, hideFalsePositives: e.target.checked })
              }
              className="h-3.5 w-3.5 accent-[#DC2626]"
            />
          </label>

          <label className="flex cursor-pointer items-center justify-between text-[11px] text-[var(--text-secondary)]">
            <span>Perímetros urbanos</span>
            <input
              type="checkbox"
              checked={showUrbanZones}
              onChange={(e) => onToggleUrbanZones(e.target.checked)}
              className="h-3.5 w-3.5 accent-[#DC2626]"
            />
          </label>
        </div>
      )}

      {/* Simple Everyday Legend */}
      <div className="mt-3 grid grid-cols-2 gap-x-2 gap-y-1 border-t border-[var(--border-subtle)] pt-2.5 text-[10.5px] text-[var(--text-secondary)]">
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
          <span className="h-2.5 w-3 rounded-xs border border-dashed border-[var(--text-secondary)]" />
          Zona urbana
        </span>
      </div>
    </div>
  );
}

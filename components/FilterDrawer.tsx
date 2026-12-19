"use client";

import { Eye, EyeOff, RotateCcw, ShieldAlert, SlidersHorizontal, X } from "lucide-react";
import type { ConfidenceLevel, FilterState } from "@/lib/types";

interface FilterDrawerProps {
  filters: FilterState;
  onChange: (next: FilterState) => void;
  showCones: boolean;
  onToggleCones: (show: boolean) => void;
  totalBeforeFilter: number;
  totalAfterFilter: number;
  onClose: () => void;
}

const CONFIDENCE_OPTIONS: { key: ConfidenceLevel; label: string; dot: string }[] = [
  { key: "high", label: "Alta", dot: "bg-red-600" },
  { key: "nominal", label: "Nominal", dot: "bg-orange-500" },
  { key: "low", label: "Baja", dot: "bg-amber-400" },
];

export function FilterDrawer({
  filters,
  onChange,
  showCones,
  onToggleCones,
  totalBeforeFilter,
  totalAfterFilter,
  onClose,
}: FilterDrawerProps) {
  const toggleConfidence = (level: ConfidenceLevel) => {
    onChange({
      ...filters,
      confidences: {
        ...filters.confidences,
        [level]: !filters.confidences[level],
      },
    });
  };

  const resetFilters = () => {
    onChange({
      confidences: { high: true, nominal: true, low: true },
      minFrp: 0,
      hideFalsePositives: false,
    });
    onToggleCones(true);
  };

  return (
    <section
      aria-label="Filtros y vista técnica"
      className="rounded-2xl border border-slate-200/95 bg-white p-4 shadow-sm"
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <SlidersHorizontal className="h-4 w-4 text-orange-600" />
          <h2 className="text-xs font-semibold tracking-wide text-slate-900 uppercase">
            Filtros y Vista Técnica
          </h2>
        </div>
        <div className="flex items-center gap-1">
          <button
            type="button"
            onClick={resetFilters}
            title="Restablecer filtros"
            className="inline-flex items-center gap-1 rounded-lg px-2 py-1 text-[11px] font-medium text-slate-500 transition-colors hover:bg-slate-100 hover:text-slate-800"
          >
            <RotateCcw className="h-3 w-3" />
            Limpiar
          </button>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar filtros"
            className="inline-flex h-6 w-6 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>

      {/* Quick False Positive Filter */}
      <div className="mt-3 flex items-start justify-between gap-3 rounded-xl border border-amber-200/80 bg-amber-50/60 p-3">
        <div className="min-w-0">
          <div className="flex items-center gap-1.5 text-xs font-semibold text-amber-950">
            <ShieldAlert className="h-3.5 w-3.5 shrink-0 text-amber-600" />
            Ocultar posibles falsos positivos
          </div>
          <p className="mt-0.5 text-[11px] leading-snug text-amber-900/80">
            Filtra focos de confianza baja y FRP &lt; 8 MW (aserraderos, techos calientes o quemas menores).
          </p>
        </div>
        <button
          type="button"
          role="switch"
          aria-checked={filters.hideFalsePositives}
          onClick={() =>
            onChange({
              ...filters,
              hideFalsePositives: !filters.hideFalsePositives,
            })
          }
          className={`relative mt-0.5 inline-flex h-5 w-9 shrink-0 cursor-pointer items-center rounded-full transition-colors ${
            filters.hideFalsePositives ? "bg-orange-600" : "bg-slate-300"
          }`}
        >
          <span
            className={`inline-block h-4 w-4 transform rounded-full bg-white shadow-xs transition-transform ${
              filters.hideFalsePositives ? "translate-x-4.5" : "translate-x-0.5"
            }`}
          />
        </button>
      </div>

      {/* Confidence Level Checkboxes */}
      <div className="mt-3.5">
        <span className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase">
          Nivel de confianza satelital
        </span>
        <div className="mt-2 grid grid-cols-3 gap-1.5">
          {CONFIDENCE_OPTIONS.map((opt) => {
            const active = filters.confidences[opt.key];
            return (
              <button
                key={opt.key}
                type="button"
                aria-pressed={active}
                onClick={() => toggleConfidence(opt.key)}
                className={`inline-flex items-center justify-center gap-1.5 rounded-xl border px-2 py-1.5 text-xs font-medium transition-colors ${
                  active
                    ? "border-slate-900 bg-slate-900 text-white"
                    : "border-slate-200 bg-slate-50 text-slate-600 hover:bg-slate-100"
                }`}
              >
                <span className={`h-2 w-2 rounded-full ${opt.dot}`} />
                {opt.label}
              </button>
            );
          })}
        </div>
      </div>

      {/* Min FRP Slider */}
      <div className="mt-3.5">
        <div className="flex items-center justify-between text-xs">
          <label
            htmlFor="min-frp-slider"
            className="text-[11px] font-semibold tracking-wide text-slate-500 uppercase"
          >
            FRP mínimo (intensidad)
          </label>
          <span className="font-semibold text-slate-900 tabular-nums">
            ≥ {filters.minFrp} MW
          </span>
        </div>
        <input
          id="min-frp-slider"
          type="range"
          min={0}
          max={100}
          step={5}
          value={filters.minFrp}
          onChange={(e) =>
            onChange({
              ...filters,
              minFrp: Number(e.target.value),
            })
          }
          className="vigia-range mt-1.5 w-full cursor-pointer"
        />
        <div className="flex justify-between text-[10px] text-slate-400 tabular-nums">
          <span>0 MW</span>
          <span>50 MW</span>
          <span>100+ MW</span>
        </div>
      </div>

      {/* Smoke Cones Visibility Toggle */}
      <div className="mt-3.5 flex items-center justify-between border-t border-slate-100 pt-3">
        <button
          type="button"
          onClick={() => onToggleCones(!showCones)}
          className="inline-flex items-center gap-1.5 text-xs font-medium text-slate-700 hover:text-slate-900"
        >
          {showCones ? (
            <Eye className="h-3.5 w-3.5 text-orange-600" />
          ) : (
            <EyeOff className="h-3.5 w-3.5 text-slate-400" />
          )}
          <span>Conos de humo y viento</span>
        </button>
        <span className="text-[11px] text-slate-500 tabular-nums">
          Mostrando <strong className="text-slate-800">{totalAfterFilter}</strong> de{" "}
          {totalBeforeFilter}
        </span>
      </div>
    </section>
  );
}

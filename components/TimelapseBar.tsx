"use client";

import { Clock, Pause, Play, RotateCcw } from "lucide-react";

export const TIMELAPSE_ALL_STEP = 12; // 0..11 = twelve 4h blocks covering 48h, 12 = All 48h

interface TimelapseBarProps {
  step: number;
  onChangeStep: (step: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  activeCount: number;
  totalCount: number;
}

export function getTimelapseWindowLabel(step: number): string {
  if (step >= TIMELAPSE_ALL_STEP) {
    return "Últimas 48 h (acumulado)";
  }
  const startHoursAgo = 48 - step * 4;
  const endHoursAgo = startHoursAgo - 4;
  if (endHoursAgo === 0) {
    return "Últimas 4 h (más reciente)";
  }
  return `Hace ${startHoursAgo} h a ${endHoursAgo} h`;
}

export function TimelapseBar({
  step,
  onChangeStep,
  isPlaying,
  onTogglePlay,
  activeCount,
  totalCount,
}: TimelapseBarProps) {
  const isAll = step >= TIMELAPSE_ALL_STEP;

  return (
    <div className="rounded-2xl border border-slate-200/95 bg-white/95 px-3 py-2.5 shadow-md backdrop-blur-md sm:px-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Play/Pause + Label */}
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? "Pausar time-lapse" : "Reproducir time-lapse"}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-slate-900 text-white transition-colors hover:bg-slate-800"
          >
            {isPlaying ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5 translate-x-0.5" />
            )}
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900">
              <Clock className="h-3.5 w-3.5 text-orange-600" />
              <span>Time-Lapse 48h</span>
              <span className="hidden text-slate-300 sm:inline">·</span>
              <span className="hidden text-orange-700 sm:inline">
                {getTimelapseWindowLabel(step)}
              </span>
            </div>
            <div className="text-[11px] font-medium text-orange-700 sm:hidden">
              {getTimelapseWindowLabel(step)}
            </div>
          </div>
        </div>

        {/* Active Count + Quick Reset to 48h */}
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-semibold text-slate-800 tabular-nums">
            <span
              className={`h-2 w-2 rounded-full ${
                activeCount > 0 ? "bg-orange-600" : "bg-slate-300"
              }`}
            />
            {activeCount} {activeCount === 1 ? "foco" : "focos"}
            {!isAll && totalCount > 0 && (
              <span className="font-normal text-slate-400">/ {totalCount}</span>
            )}
          </span>

          {!isAll && (
            <button
              type="button"
              onClick={() => onChangeStep(TIMELAPSE_ALL_STEP)}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-medium text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <RotateCcw className="h-3 w-3" />
              <span className="hidden sm:inline">Ver 48h</span>
            </button>
          )}
        </div>
      </div>

      {/* Slider */}
      <div className="mt-2">
        <input
          type="range"
          min={0}
          max={TIMELAPSE_ALL_STEP}
          step={1}
          value={step}
          aria-label="Ventana temporal en bloques de 4 horas"
          onChange={(e) => onChangeStep(Number(e.target.value))}
          className="vigia-range w-full cursor-pointer"
        />
        <div className="mt-0.5 flex justify-between text-[10px] font-medium text-slate-400 tabular-nums">
          <span>-48 h</span>
          <span>-36 h</span>
          <span>-24 h</span>
          <span>-12 h</span>
          <span>-4 h</span>
          <span className={isAll ? "font-semibold text-orange-700" : ""}>Todas</span>
        </div>
      </div>
    </div>
  );
}

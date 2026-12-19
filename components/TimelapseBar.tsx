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
  blockCounts: number[]; // 12 counts corresponding to steps 0..11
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
  blockCounts,
}: TimelapseBarProps) {
  const isAll = step >= TIMELAPSE_ALL_STEP;
  const maxBlock = Math.max(1, ...blockCounts);

  return (
    <div className="rounded-2xl border border-slate-200/95 bg-white/95 px-3 py-2.5 shadow-lg backdrop-blur-md sm:px-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        {/* Play/Pause + Label */}
        <div className="flex items-center gap-2.5">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? "Pausar time-lapse" : "Reproducir time-lapse"}
            className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-slate-900 to-slate-800 text-white shadow-sm transition-transform hover:scale-105"
          >
            {isPlaying ? (
              <Pause className="h-3.5 w-3.5" />
            ) : (
              <Play className="h-3.5 w-3.5 translate-x-0.5" />
            )}
          </button>

          <div className="min-w-0">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-900">
              <Clock className="h-3.5 w-3.5 text-orange-600" />
              <span>Evolución 48 h</span>
              <span className="hidden text-slate-300 sm:inline">·</span>
              <span className="hidden font-semibold text-orange-700 sm:inline">
                {getTimelapseWindowLabel(step)}
              </span>
            </div>
            <div className="text-[11px] font-semibold text-orange-700 sm:hidden">
              {getTimelapseWindowLabel(step)}
            </div>
          </div>
        </div>

        {/* Active Count + Quick Reset to 48h */}
        <div className="flex items-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full border border-slate-200 bg-slate-50 px-2.5 py-0.5 text-xs font-bold text-slate-900 tabular-nums">
            <span
              className={`h-2 w-2 rounded-full ${
                activeCount > 0 ? "animate-pulse bg-orange-600" : "bg-slate-300"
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
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 bg-white px-2 py-1 text-[11px] font-semibold text-slate-600 transition-colors hover:bg-slate-50 hover:text-slate-900"
            >
              <RotateCcw className="h-3 w-3" />
              <span className="hidden sm:inline">Ver 48h</span>
            </button>
          )}
        </div>
      </div>

      {/* 12-block Interactive Activity Sparkline */}
      <div className="mt-2 flex h-7 items-end gap-1 px-0.5" aria-label="Actividad por bloques de 4 horas">
        {blockCounts.map((count, idx) => {
          const heightPct = count > 0 ? Math.max(22, Math.round((count / maxBlock) * 100)) : 12;
          const isCurrent = step === idx;
          const isIncluded = isAll || isCurrent;
          return (
            <button
              key={idx}
              type="button"
              onClick={() => onChangeStep(idx)}
              title={`${getTimelapseWindowLabel(idx)}: ${count} ${count === 1 ? "foco" : "focos"}`}
              className="group flex h-full flex-1 items-end rounded-xs focus:outline-none"
            >
              <span
                className={`block w-full rounded-t-sm transition-all ${
                  isCurrent
                    ? "bg-gradient-to-t from-red-600 to-orange-500 shadow-xs"
                    : isIncluded && count > 0
                    ? "bg-orange-400/75 group-hover:bg-orange-500"
                    : count > 0
                    ? "bg-slate-300/80 group-hover:bg-orange-300"
                    : "bg-slate-200/70 group-hover:bg-slate-300"
                }`}
                style={{ height: `${heightPct}%` }}
              />
            </button>
          );
        })}
      </div>

      {/* Slider */}
      <div className="mt-1">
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
          <span className={isAll ? "font-bold text-orange-700" : ""}>Todas</span>
        </div>
      </div>
    </div>
  );
}

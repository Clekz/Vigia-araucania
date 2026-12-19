"use client";

import { Pause, Play, RotateCcw } from "lucide-react";

export const TIMELAPSE_ALL_STEP = 12; // 0..11 = twelve 4h blocks covering 48h, 12 = All 48h

interface TimelapseBarProps {
  step: number;
  onChangeStep: (step: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  activeCount: number;
  playbackSpeed?: 1 | 2;
  onToggleSpeed?: () => void;
}

export function getTimelapseShortLabel(step: number): string {
  if (step >= TIMELAPSE_ALL_STEP) return "Actual (48h)";
  const startHoursAgo = 48 - step * 4;
  const endHoursAgo = startHoursAgo - 4;
  return endHoursAgo === 0 ? "Últimas 4h" : `Hace ${startHoursAgo}h a ${endHoursAgo}h`;
}

/**
 * Architectural Time-Lapse plate aligned to the left sidebar design system:
 * #FFFFFF surface, 1px #E4E3DD hairlines, recessed #FAFAF7 track strip,
 * flat square Play/Pause control and calibrated 4h scale.
 */
export function TimelapseBar({
  step,
  onChangeStep,
  isPlaying,
  onTogglePlay,
  activeCount,
  playbackSpeed = 1,
  onToggleSpeed,
}: TimelapseBarProps) {
  const isAll = step >= TIMELAPSE_ALL_STEP;

  return (
    <div className="rounded-md border border-[#E4E3DD] bg-[#FFFFFF] px-3.5 py-2.5 shadow-xs">
      {/* Header Row matching left rail micro-headers */}
      <div className="flex items-center justify-between gap-2">
        <span className="font-display text-[10.5px] font-semibold tracking-[0.06em] text-[#6B6B68] uppercase">
          Evolución · Últimas 48h
        </span>

        <div className="flex items-center gap-2">
          <span className="text-[11px] font-semibold text-[#18181B] tabular-nums">
            {getTimelapseShortLabel(step)}
          </span>
          <span className="text-[#D6D5CE]">·</span>
          <span className="text-[11px] font-medium text-[#52525B] tabular-nums">
            {activeCount} {activeCount === 1 ? "foco" : "focos"}
          </span>
          {!isAll && (
            <button
              type="button"
              onClick={() => onChangeStep(TIMELAPSE_ALL_STEP)}
              title="Mostrar acumulado de las últimas 48 horas"
              className="inline-flex items-center gap-1 rounded-xs border border-[#D6D5CE] bg-[#FAFAF7] px-1.5 py-0.5 text-[10px] font-medium text-[#52525B] transition-colors hover:border-[#18181B] hover:text-[#18181B]"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              48h
            </button>
          )}
        </div>
      </div>

      {/* Recessed Control Strip (matches Factor 30 boxed strip on the left) */}
      <div className="mt-2 flex items-center gap-2.5 rounded-md border border-[#E4E3DD] bg-[#FAFAF7] px-2.5 py-2">
        <button
          type="button"
          onClick={onTogglePlay}
          aria-label={isPlaying ? "Pausar evolución" : "Reproducir evolución"}
          className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-sm border transition-colors ${
            isPlaying
              ? "border-[#18181B] bg-[#18181B] text-white"
              : "border-[#D6D5CE] bg-white text-[#18181B] hover:border-[#18181B]"
          }`}
        >
          {isPlaying ? (
            <Pause className="h-3 w-3 fill-current" />
          ) : (
            <Play className="h-3 w-3 translate-x-0.5 fill-current" />
          )}
        </button>

        <div className="min-w-0 flex-1">
          <div className="relative flex items-center">
            {/* Calibrated 12-tick scale */}
            <div
              className="pointer-events-none absolute inset-x-1 top-1/2 flex -translate-y-1/2 justify-between"
              aria-hidden="true"
            >
              {Array.from({ length: 13 }).map((_, idx) => (
                <span
                  key={idx}
                  className={`block w-px ${
                    idx % 3 === 0 ? "h-2.5 bg-[#A1A1AA]" : "h-1.5 bg-[#D6D5CE]"
                  }`}
                />
              ))}
            </div>

            <input
              type="range"
              min={0}
              max={TIMELAPSE_ALL_STEP}
              step={1}
              value={step}
              aria-label="Ventana temporal de 48 horas en bloques de 4 horas"
              onChange={(e) => onChangeStep(Number(e.target.value))}
              className="vigia-timeline-range relative z-10 cursor-pointer"
            />
          </div>

          <div className="mt-1 flex justify-between text-[9.5px] font-medium text-[#6B6B68] tabular-nums">
            <span>-48h</span>
            <span>-36h</span>
            <span>-24h</span>
            <span>-12h</span>
            <span className={isAll ? "font-semibold text-[#18181B]" : ""}>
              Actual
            </span>
          </div>
        </div>

        {onToggleSpeed && (
          <button
            type="button"
            onClick={onToggleSpeed}
            title="Cambiar velocidad de reproducción"
            className="h-7 shrink-0 rounded-sm border border-[#D6D5CE] bg-white px-2 text-[11px] font-semibold text-[#52525B] tabular-nums transition-colors hover:border-[#18181B] hover:text-[#18181B]"
          >
            {playbackSpeed}x
          </button>
        )}
      </div>
    </div>
  );
}

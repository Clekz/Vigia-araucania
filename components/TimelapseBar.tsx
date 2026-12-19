"use client";

import { Pause, Play } from "lucide-react";

export const TIMELAPSE_ALL_STEP = 12; // 0..11 = twelve 4h blocks covering 48h, 12 = All 48h

interface TimelapseBarProps {
  step: number;
  onChangeStep: (step: number) => void;
  isPlaying: boolean;
  onTogglePlay: () => void;
  activeCount: number;
}

export function getTimelapseShortLabel(step: number): string {
  if (step >= TIMELAPSE_ALL_STEP) return "Actual (48h)";
  const startHoursAgo = 48 - step * 4;
  const endHoursAgo = startHoursAgo - 4;
  return endHoursAgo === 0 ? "-4h → Ahora" : `-${startHoursAgo}h a -${endHoursAgo}h`;
}

/**
 * Architectural hairline Time-Lapse strip matching Image 1 & Image 2:
 * Flat alabaster plate, crisp play button, calibrated 4h tick marks, tabular readout.
 */
export function TimelapseBar({
  step,
  onChangeStep,
  isPlaying,
  onTogglePlay,
  activeCount,
}: TimelapseBarProps) {
  return (
    <div className="flex items-center gap-3.5 rounded-md border border-[#D6D5CE] bg-[#FAFAF7]/96 px-3.5 py-2 shadow-xs backdrop-blur-xs">
      <button
        type="button"
        onClick={onTogglePlay}
        aria-label={isPlaying ? "Pausar time-lapse" : "Reproducir time-lapse"}
        className="inline-flex h-8 w-8 shrink-0 items-center justify-center rounded-full border border-[#D6D5CE] bg-white text-[#18181B] transition-colors hover:border-[#18181B] hover:bg-[#F4F3EE]"
      >
        {isPlaying ? (
          <Pause className="h-3.5 w-3.5 fill-current" />
        ) : (
          <Play className="h-3.5 w-3.5 translate-x-0.5 fill-current" />
        )}
      </button>

      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono text-[10px] font-semibold tracking-[0.08em] text-[#52525B] uppercase">
            Time-Lapse · Últimas 48h
          </span>
          <span className="font-mono text-[10.5px] font-semibold text-[#18181B] tabular-nums">
            {getTimelapseShortLabel(step)} · {activeCount}{" "}
            {activeCount === 1 ? "foco" : "focos"}
          </span>
        </div>

        <div className="relative mt-1.5">
          {/* Calibrated 12-tick background scale */}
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

        <div className="mt-1 flex justify-between font-mono text-[9.5px] text-[#6B6B68] tabular-nums">
          <span>-48h</span>
          <span>-36h</span>
          <span>-24h</span>
          <span>-12h</span>
          <span className={step >= TIMELAPSE_ALL_STEP ? "font-semibold text-[#18181B]" : ""}>
            Actual
          </span>
        </div>
      </div>

      <span className="hidden border-l border-[#E4E3DD] pl-3 font-mono text-[11px] font-medium text-[#52525B] sm:inline">
        1x
      </span>
    </div>
  );
}

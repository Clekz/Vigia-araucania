"use client";

import { useRef, useState } from "react";
import { ChevronDown, ChevronUp, Pause, Play, RotateCcw } from "lucide-react";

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
 * Architectural Time-Lapse plate aligned to the left sidebar design system,
 * supporting both dark/light themes and smooth drag/swipe up-down docking.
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
  const [minimized, setMinimized] = useState(false);
  const [dragY, setDragY] = useState(0);
  const [isDragging, setIsDragging] = useState(false);

  const dragRef = useRef<{ startY: number; startTime: number; active: boolean }>({
    startY: 0,
    startTime: 0,
    active: false,
  });

  const handlePointerDown = (e: React.PointerEvent<HTMLDivElement>) => {
    // Do not intercept clicks/drags on interactive controls inside the bar
    if ((e.target as HTMLElement).closest("button, input")) return;
    e.currentTarget.setPointerCapture(e.pointerId);
    dragRef.current = { startY: e.clientY, startTime: performance.now(), active: true };
    setIsDragging(true);
    setDragY(0);
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const rawDelta = e.clientY - dragRef.current.startY;
    // Clamp live visual follow
    const clamped = minimized
      ? Math.max(-56, Math.min(12, rawDelta))
      : Math.max(-16, Math.min(64, rawDelta));
    setDragY(clamped);
  };

  const handlePointerEnd = (e: React.PointerEvent<HTMLDivElement>) => {
    if (!dragRef.current.active) return;
    const deltaY = e.clientY - dragRef.current.startY;
    const elapsed = Math.max(1, performance.now() - dragRef.current.startTime);
    const velocity = deltaY / elapsed; // px/ms

    dragRef.current.active = false;
    setIsDragging(false);
    setDragY(0);

    if (minimized) {
      if (deltaY < -24 || velocity < -0.25) {
        setMinimized(false);
      }
    } else {
      if (deltaY > 28 || velocity > 0.25) {
        setMinimized(true);
      }
    }
  };

  return (
    <div
      onPointerDown={handlePointerDown}
      onPointerMove={handlePointerMove}
      onPointerUp={handlePointerEnd}
      onPointerCancel={handlePointerEnd}
      style={{
        transform: `translateY(${dragY}px)`,
      }}
      className={`rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)] px-3.5 pt-1.5 pb-2.5 shadow-sm touch-none select-none ${
        isDragging ? "cursor-grabbing" : "transition-transform duration-200 ease-out"
      }`}
    >
      {/* Drag Handle Strip (swipe up to expand, swipe down to dock) */}
      <div className="mb-1 flex cursor-grab items-center justify-center py-0.5 active:cursor-grabbing">
        <span className="h-1 w-8 rounded-full bg-[var(--border-strong)]" />
      </div>

      {/* Header Row matching left rail micro-headers */}
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          {minimized && (
            <button
              type="button"
              onClick={onTogglePlay}
              aria-label={isPlaying ? "Pausar evolución" : "Reproducir evolución"}
              className={`inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-sm border transition-colors ${
                isPlaying
                  ? "border-[var(--ink-solid)] bg-[var(--ink-solid)] text-[var(--ink-solid-fg)]"
                  : "border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-primary)] hover:border-[var(--text-primary)]"
              }`}
            >
              {isPlaying ? (
                <Pause className="h-2.5 w-2.5 fill-current" />
              ) : (
                <Play className="h-2.5 w-2.5 translate-x-0.5 fill-current" />
              )}
            </button>
          )}
          <span className="font-display text-[10.5px] font-semibold tracking-[0.06em] text-[var(--text-muted)] uppercase">
            Evolución · Últimas 48h
          </span>
        </div>

        <div className="flex items-center gap-2">
          <span className="font-mono text-[11px] font-semibold text-[var(--text-primary)] tabular-nums">
            {getTimelapseShortLabel(step)}
          </span>
          <span className="text-[var(--text-faint)]">·</span>
          <span className="font-mono text-[11px] font-medium text-[var(--text-secondary)] tabular-nums">
            {activeCount} {activeCount === 1 ? "foco" : "focos"}
          </span>
          {!isAll && !minimized && (
            <button
              type="button"
              onClick={() => onChangeStep(TIMELAPSE_ALL_STEP)}
              title="Mostrar acumulado de las últimas 48 horas"
              className="inline-flex items-center gap-1 rounded-xs border border-[var(--border-strong)] bg-[var(--bg-subtle)] px-1.5 py-0.5 text-[10px] font-medium text-[var(--text-secondary)] transition-colors hover:border-[var(--text-primary)] hover:text-[var(--text-primary)]"
            >
              <RotateCcw className="h-2.5 w-2.5" />
              48h
            </button>
          )}
          <button
            type="button"
            onClick={() => setMinimized((v) => !v)}
            aria-label={minimized ? "Subir barra de evolución" : "Plegar barra de evolución"}
            className="inline-flex h-5 w-5 items-center justify-center rounded-xs text-[var(--text-muted)] transition-colors hover:bg-[var(--bg-hover)] hover:text-[var(--text-primary)]"
          >
            {minimized ? (
              <ChevronUp className="h-3.5 w-3.5" />
            ) : (
              <ChevronDown className="h-3.5 w-3.5" />
            )}
          </button>
        </div>
      </div>

      {/* Recessed Control Strip */}
      {!minimized && (
        <div className="mt-2 flex items-center gap-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-subtle)] px-2.5 py-2">
          <button
            type="button"
            onClick={onTogglePlay}
            aria-label={isPlaying ? "Pausar evolución" : "Reproducir evolución"}
            className={`inline-flex h-7 w-7 shrink-0 items-center justify-center rounded-sm border transition-colors ${
              isPlaying
                ? "border-[var(--ink-solid)] bg-[var(--ink-solid)] text-[var(--ink-solid-fg)]"
                : "border-[var(--border-strong)] bg-[var(--bg-surface)] text-[var(--text-primary)] hover:border-[var(--text-primary)]"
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
              <div
                className="pointer-events-none absolute inset-x-1 top-1/2 flex -translate-y-1/2 justify-between"
                aria-hidden="true"
              >
                {Array.from({ length: 13 }).map((_, idx) => (
                  <span
                    key={idx}
                    className={`block w-px ${
                      idx % 3 === 0
                        ? "h-2.5 bg-[var(--text-muted)]"
                        : "h-1.5 bg-[var(--border-strong)]"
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

            <div className="mt-1 flex justify-between font-mono text-[9.5px] font-medium text-[var(--text-muted)] tabular-nums">
              <span>-48h</span>
              <span>-36h</span>
              <span>-24h</span>
              <span>-12h</span>
              <span
                className={isAll ? "font-semibold text-[var(--text-primary)]" : ""}
              >
                Actual
              </span>
            </div>
          </div>

          {onToggleSpeed && (
            <button
              type="button"
              onClick={onToggleSpeed}
              title="Cambiar velocidad de reproducción"
              className="h-7 shrink-0 rounded-sm border border-[var(--border-strong)] bg-[var(--bg-surface)] px-2 font-mono text-[11px] font-semibold text-[var(--text-secondary)] tabular-nums transition-colors hover:border-[var(--text-primary)] hover:text-[var(--text-primary)]"
            >
              {playbackSpeed}x
            </button>
          )}
        </div>
      )}
    </div>
  );
}

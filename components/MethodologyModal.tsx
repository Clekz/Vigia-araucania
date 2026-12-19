"use client";

import { useEffect } from "react";
import { X } from "lucide-react";

interface MethodologyModalProps {
  open: boolean;
  onClose: () => void;
}

export function MethodologyModal({ open, onClose }: MethodologyModalProps) {
  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKey);
    return () => window.removeEventListener("keydown", handleKey);
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="methodology-title"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/55 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="max-h-[86vh] w-full max-w-lg overflow-y-auto rounded-lg border border-[var(--border-strong)] bg-[var(--bg-surface)] p-5 shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[var(--border-subtle)] pb-3">
          <div>
            <div className="font-mono text-[10px] font-medium tracking-[0.09em] text-[var(--text-muted)] uppercase">
              Documentación Técnica
            </div>
            <h2
              id="methodology-title"
              className="mt-0.5 text-base font-bold tracking-tight text-[var(--text-primary)]"
            >
              Metodología y Fuentes de Datos
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[var(--border-strong)] bg-[var(--bg-subtle)] text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs leading-relaxed text-[var(--text-secondary)]">
          <div>
            <h3 className="font-display text-[11px] font-semibold tracking-wide text-[var(--text-primary)] uppercase">
              1. Detección Satelital (NASA FIRMS — VIIRS SNPP NRT)
            </h3>
            <p className="mt-1">
              Consulta focos de calor infrarrojos (375 m de resolución) sobre el cuadrante de
              La Araucanía (<code className="font-mono">-73.6,-39.6,-70.8,-37.5</code>) en
              las últimas 48 horas con caché de servidor de 10 minutos. El parámetro{" "}
              <strong className="text-[var(--text-primary)]">FRP (MW)</strong> cuantifica la
              energía térmica radiada; las anomalías de baja confianza y FRP reducido pueden
              corresponder a aserraderos o quemas menores.
            </p>
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-3">
            <h3 className="font-display text-[11px] font-semibold tracking-wide text-[var(--text-primary)] uppercase">
              2. Factor Meteorológico 30-30-30 (Open-Meteo)
            </h3>
            <p className="mt-1">
              Evalúa en tiempo real temperatura (≥ 30 °C), humedad relativa (≤ 30%) y viento
              (≥ 30 km/h) para clasificar el riesgo en{" "}
              <strong className="text-[var(--text-primary)]">Bajo</strong> (0),{" "}
              <strong className="text-[var(--text-primary)]">Moderado</strong> (1),{" "}
              <strong className="text-[var(--text-primary)]">Alto</strong> (2) y{" "}
              <strong className="text-[var(--text-primary)]">Crítico 30-30-30</strong> (3).
            </p>
          </div>

          <div className="border-t border-[var(--border-subtle)] pt-3">
            <h3 className="font-display text-[11px] font-semibold tracking-wide text-[var(--text-primary)] uppercase">
              3. Propagación, Humo y Perímetros Urbanos
            </h3>
            <p className="mt-1">
              El frente activo y la pluma de humo se proyectan a{" "}
              <strong className="text-[var(--text-primary)]">sotavento</strong> (
              <code className="font-mono">(dirección + 180) % 360</code>), acotados entre 2 y
              14 km según viento, sequedad y FRP, cruzándose contra los perímetros urbanos de
              las 32 comunas de La Araucanía y localidades rurales clave. Es una referencia
              orientativa y no reemplaza modelos topográficos de combustible.
            </p>
          </div>

          <div className="rounded-md border border-[var(--sand-border)] bg-[var(--sand-bg)] p-3 text-[var(--sand-text)]">
            <strong>Aviso legal:</strong> Vigía Araucanía es una herramienta ciudadana
            complementaria. No reemplaza los canales oficiales de <strong>SENAPRED</strong>,{" "}
            <strong>CONAF (130)</strong> ni las alertas <strong>SAE</strong>.
          </div>
        </div>
      </div>
    </div>
  );
}

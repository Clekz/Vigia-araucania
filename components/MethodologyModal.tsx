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
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#18181B]/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="max-h-[86vh] w-full max-w-lg overflow-y-auto rounded-lg border border-[#D6D5CE] bg-[#FAFAF7] p-5 shadow-xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3 border-b border-[#E4E3DD] pb-3">
          <div>
            <div className="font-mono text-[10px] font-medium tracking-[0.09em] text-[#6B6B68] uppercase">
              Documentación Técnica
            </div>
            <h2
              id="methodology-title"
              className="mt-0.5 text-base font-bold tracking-tight text-[#18181B]"
            >
              Metodología y Fuentes de Datos
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar"
            className="inline-flex h-7 w-7 items-center justify-center rounded-md border border-[#D6D5CE] bg-white text-[#52525B] hover:text-[#18181B]"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs leading-relaxed text-[#3F3F46]">
          <div>
            <h3 className="font-mono text-[11px] font-semibold tracking-wide text-[#18181B] uppercase">
              1. Detección Satelital (NASA FIRMS — VIIRS SNPP NRT)
            </h3>
            <p className="mt-1">
              Consulta focos de calor infrarrojos (375 m de resolución) sobre el cuadrante de
              La Araucanía (<code className="font-mono">-73.6,-39.6,-70.8,-37.5</code>) en
              las últimas 48 horas con caché de servidor de 10 minutos. El parámetro{" "}
              <strong>FRP (MW)</strong> cuantifica la energía térmica radiada; las anomalías
              de baja confianza y FRP reducido pueden corresponder a aserraderos o quemas
              menores.
            </p>
          </div>

          <div className="border-t border-[#E4E3DD] pt-3">
            <h3 className="font-mono text-[11px] font-semibold tracking-wide text-[#18181B] uppercase">
              2. Factor Meteorológico 30-30-30 (Open-Meteo)
            </h3>
            <p className="mt-1">
              Evalúa en tiempo real temperatura (≥ 30 °C), humedad relativa (≤ 30%) y viento
              (≥ 30 km/h) para clasificar el riesgo en <strong>Bajo</strong> (0),{" "}
              <strong>Moderado</strong> (1), <strong>Alto</strong> (2) y{" "}
              <strong>Crítico 30-30-30</strong> (3).
            </p>
          </div>

          <div className="border-t border-[#E4E3DD] pt-3">
            <h3 className="font-mono text-[11px] font-semibold tracking-wide text-[#18181B] uppercase">
              3. Propagación, Humo y Perímetros Urbanos
            </h3>
            <p className="mt-1">
              El frente activo y la pluma de humo se proyectan a <strong>sotavento</strong> (
              <code className="font-mono">(dirección + 180) % 360</code>), acotados entre 2 y
              14 km según viento, sequedad y FRP, cruzándose contra los perímetros urbanos de
              26 localidades de Malleco y Cautín. Es una referencia orientativa y no reemplaza
              modelos topográficos de combustible.
            </p>
          </div>

          <div className="rounded-md border border-[#E5CFA3] bg-[#FBF2E1] p-3 text-[#6E4D1B]">
            <strong>Aviso legal:</strong> Vigía Araucanía es una herramienta ciudadana
            complementaria. No reemplaza los canales oficiales de <strong>SENAPRED</strong>,{" "}
            <strong>CONAF (130)</strong> ni las alertas <strong>SAE</strong>.
          </div>
        </div>
      </div>
    </div>
  );
}

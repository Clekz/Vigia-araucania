"use client";

import { useEffect } from "react";
import { AlertTriangle, Compass, Flame, Satellite, Wind, X } from "lucide-react";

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
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/45 p-4 backdrop-blur-xs"
      onClick={onClose}
    >
      <div
        className="max-h-[88vh] w-full max-w-xl overflow-y-auto rounded-2xl border border-slate-200 bg-white p-5 shadow-2xl sm:p-6"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <span className="inline-flex items-center gap-1 rounded-full bg-orange-50 px-2.5 py-0.5 text-[11px] font-semibold text-orange-700">
              Transparencia Técnica
            </span>
            <h2
              id="methodology-title"
              className="mt-1.5 text-lg font-bold tracking-tight text-slate-900"
            >
              Metodología y Fuentes de Datos
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Cerrar ventana"
            className="inline-flex h-8 w-8 items-center justify-center rounded-lg text-slate-400 hover:bg-slate-100 hover:text-slate-700"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        <div className="mt-4 space-y-4 text-xs leading-relaxed text-slate-600 sm:text-sm">
          {/* NASA FIRMS */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Satellite className="h-4 w-4 text-orange-600" />
              1. Detección Satelital (NASA FIRMS — VIIRS SNPP NRT)
            </div>
            <p className="mt-1.5">
              Consultamos los focos de calor detectados por el sensor{" "}
              <strong>VIIRS (375 m de resolución)</strong> en el cuadrante geográfico de La
              Araucanía (<code>-73.6, -39.6, -70.8, -37.5</code>) durante las últimas 48
              horas. Los datos se almacenan en caché de servidor por 10 minutos para
              garantizar velocidad y cuidar la cuota de API.
            </p>
            <p className="mt-1.5">
              El parámetro <strong>FRP (Fire Radiative Power)</strong> mide en megavatios
              (MW) la energía térmica radiada. Un foco satelital no siempre equivale a un
              incendio forestal confirmado: techos metálicos calientes, aserraderos o quemas
              menores pueden generar falsos positivos de baja confianza y FRP reducido.
            </p>
          </div>

          {/* 30-30-30 Rule */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Flame className="h-4 w-4 text-red-600" />
              2. Meteorología y Regla 30-30-30 (Open-Meteo)
            </div>
            <p className="mt-1.5">
              Obtenemos temperatura, humedad relativa y viento en tiempo real desde{" "}
              <strong>Open-Meteo</strong> para la comuna seleccionada o tu ubicación GPS.
              La regla operacional <strong>30-30-30</strong> evalúa tres umbrales críticos:
            </p>
            <ul className="mt-1.5 list-disc space-y-0.5 pl-5">
              <li>Temperatura del aire ≥ 30 °C</li>
              <li>Humedad relativa ≤ 30 %</li>
              <li>Velocidad del viento ≥ 30 km/h</li>
            </ul>
            <p className="mt-1.5">
              Clasificación: <strong>Bajo</strong> (0 factores), <strong>Moderado</strong>{" "}
              (1), <strong>Alto</strong> (2) y <strong>Crítico 30-30-30</strong> (3).
            </p>
          </div>

          {/* Smoke Cone & Urban Impact */}
          <div className="rounded-xl border border-slate-200/80 bg-slate-50/70 p-3.5">
            <div className="flex items-center gap-2 font-semibold text-slate-900">
              <Wind className="h-4 w-4 text-sky-600" />
              3. Modelo de Propagación en 3 Capas e Impacto en Localidades
            </div>
            <p className="mt-1.5">
              En meteorología, la dirección del viento indica desde dónde <em>viene</em>.
              Vigía Araucanía proyecta cada foco a <strong>sotavento</strong> (
              <code>(dirección + 180) % 360</code>) usando tres envolventes aerodinámicas:
              <strong> frente activo elíptico</strong> (cabeza, flancos y cola según relación
              largo-ancho por viento), <strong>corredor de pavesas y humo denso</strong>, y{" "}
              <strong>pluma extendida de humo</strong> (2 km a 14 km).
            </p>
            <p className="mt-1.5">
              Cada pluma se cruza geométricamente contra el perímetro urbano de{" "}
              <strong>26 ciudades y localidades</strong> de Malleco y Cautín para alertar
              exposición directa o por humo con tiempo estimado de llegada (ETA). Es una
              estimación orientativa y no reemplaza simuladores topográficos de combustible.
            </p>
          </div>

          {/* Disclaimer */}
          <div className="rounded-xl border border-amber-300 bg-amber-50 p-3.5 text-amber-950">
            <div className="flex items-center gap-2 font-semibold">
              <AlertTriangle className="h-4 w-4 shrink-0 text-amber-700" />
              Aviso Legal y Uso Responsable
            </div>
            <p className="mt-1.5 text-xs leading-relaxed">
              Vigía Araucanía es una herramienta ciudadana informativa y{" "}
              <strong>complementaria</strong>. No constituye un sistema oficial de alerta ni
              sustituye los reportes o instrucciones de <strong>SENAPRED</strong> ni de{" "}
              <strong>CONAF</strong>. Ante humo o fuego cercano, llama de inmediato al{" "}
              <strong>130 (CONAF)</strong> o <strong>132 (Bomberos)</strong> y sigue siempre
              las alertas oficiales SAE.
            </p>
          </div>
        </div>

        <div className="mt-5 flex items-center justify-between border-t border-slate-100 pt-3">
          <span className="inline-flex items-center gap-1.5 text-[11px] text-slate-400">
            <Compass className="h-3.5 w-3.5" />
            Geometría geodésica vía @turf/turf · Sin tracking ni login
          </span>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl bg-slate-900 px-4 py-2 text-xs font-semibold text-white transition-colors hover:bg-slate-800"
          >
            Entendido
          </button>
        </div>
      </div>
    </div>
  );
}

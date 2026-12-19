"use client";

import { Fragment, useEffect, useMemo, useRef, useState } from "react";
import L from "leaflet";
import {
  CircleMarker,
  MapContainer,
  Marker,
  Polygon,
  TileLayer,
  Tooltip,
  useMap,
  useMapEvents,
} from "react-leaflet";
import "leaflet/dist/leaflet.css";
import { ARAUCANIA_CENTER, ARAUCANIA_LOCALITIES, COMMUNES } from "@/lib/communes";
import {
  aggregateCityImpacts,
  bearingToShortCardinal,
  buildUrbanPerimeterPolygon,
  computeDetailedSpreadModel,
  describeIntensity,
  formatEtaEs,
  formatNumberCL,
} from "@/lib/geo";
import type {
  CityImpact,
  Commune,
  DetailedSpreadModel,
  Hotspot,
  ReferenceLocation,
  WeatherData,
} from "@/lib/types";
import { Crosshair, Minus, Plus } from "lucide-react";

export type BaseLayerId = "satellite" | "map";

export interface WildfireMapProps {
  hotspots: Hotspot[];
  selectedHotspotId: string | null;
  onSelectHotspot: (hotspot: Hotspot | null) => void;
  location: ReferenceLocation;
  weather: WeatherData | null;
  showSmoke: boolean;
  showWindFlow: boolean;
  showUrbanZones: boolean;
  baseLayer: BaseLayerId;
  onChangeBaseLayer: (layer: BaseLayerId) => void;
  onRequestGps: () => void;
  onViewportCenterChange?: (lat: number, lon: number) => void;
}

const BASE_LAYERS: Record<
  BaseLayerId,
  { url: string; overlayUrl?: string; attribution: string }
> = {
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
    overlayUrl:
      "https://server.arcgisonline.com/ArcGIS/rest/services/Reference/World_Boundaries_and_Places/MapServer/tile/{z}/{y}/{x}",
    attribution:
      '&copy; <a href="https://www.esri.com/">Esri</a> · Maxar, Earthstar Geographics',
  },
  map: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Topo_Map/MapServer/tile/{z}/{y}/{x}",
    attribution: '&copy; <a href="https://www.esri.com/">Esri</a> · OpenStreetMap',
  },
};

interface SpreadEntry {
  hotspot: Hotspot;
  model: DetailedSpreadModel;
}

function escapeHtml(text: string): string {
  return text
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
}

function createUrbanLabelIcon(
  locality: Commune,
  subLabel: string | null,
  isSatellite: boolean
): L.DivIcon {
  const modeClass = isSatellite ? "vigia-urban-sat" : "vigia-urban-light";
  return L.divIcon({
    className: "vigia-clean-icon",
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    html: `<div class="vigia-urban-label ${modeClass}">
      <span class="vigia-urban-label-name">${escapeHtml(locality.name)}</span>
      ${
        subLabel
          ? `<span class="vigia-urban-label-sub">${escapeHtml(subLabel)}</span>`
          : ""
      }
    </div>`,
  });
}

/**
 * Custom Canvas 2D renderer overlaid on Leaflet:
 * - Organic charred burn interiors
 * - Multi-pass glowing incandescent active fire front edges (Image 1 style)
 * - Scattered bright sub-pixel thermal embers
 * - Soft radial-gradient billowing ash-gray/white smoke plumes
 * - Curved wind-flow streamlines with arrowheads
 */
function FireAtmosphereCanvas({
  spreadItems,
  selectedHotspotId,
  weather,
  showSmoke,
  showWindFlow,
  isSatellite,
}: {
  spreadItems: SpreadEntry[];
  selectedHotspotId: string | null;
  weather: WeatherData | null;
  showSmoke: boolean;
  showWindFlow: boolean;
  isSatellite: boolean;
}) {
  const map = useMap();
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  useEffect(() => {
    const container = map.getContainer();
    const canvas = document.createElement("canvas");
    canvas.style.position = "absolute";
    canvas.style.top = "0";
    canvas.style.left = "0";
    canvas.style.width = "100%";
    canvas.style.height = "100%";
    canvas.style.pointerEvents = "none";
    canvas.style.zIndex = "415";
    canvas.style.transition = "opacity 120ms ease-out";
    container.appendChild(canvas);
    canvasRef.current = canvas;

    const onZoomAnim = () => {
      canvas.style.opacity = "0";
    };
    const onZoomEnd = () => {
      canvas.style.opacity = "1";
    };
    map.on("zoomanim", onZoomAnim);
    map.on("zoomend", onZoomEnd);

    return () => {
      map.off("zoomanim", onZoomAnim);
      map.off("zoomend", onZoomEnd);
      canvas.remove();
      canvasRef.current = null;
    };
  }, [map]);

  useEffect(() => {
    let rafId = 0;
    let isDisposed = false;

    const windDirFrom = weather?.windDirection ?? 315;
    const downwindDeg = weather?.downwindDirection ?? (windDirFrom + 180) % 360;
    const windSpeed = weather?.windSpeed ?? 18;
    // Canvas screen angle: 0° North is (0, -1), 90° East is (1, 0)
    const downwindRad = ((downwindDeg - 90) * Math.PI) / 180;
    const dxWind = Math.cos(downwindRad);
    const dyWind = Math.sin(downwindRad);
    const pxPerp = -dyWind;
    const pyPerp = dxWind;

    const draw = (timeMs: number) => {
      if (isDisposed) return;
      const canvas = canvasRef.current;
      if (!canvas) return;

      const size = map.getSize();
      const dpr = Math.min(window.devicePixelRatio || 1, 2);
      const targetW = Math.max(1, Math.round(size.x * dpr));
      const targetH = Math.max(1, Math.round(size.y * dpr));

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
      }

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.x, size.y);

      const t = timeMs * 0.001;
      const zoom = map.getZoom();

      // 1. CURVED WIND FLOW STREAMLINES (ambient airflow arrows like Image 1 & 3)
      if (showWindFlow && windSpeed >= 2) {
        const spacing = zoom >= 11 ? 92 : 108;
        const speedNorm = Math.min(1.6, Math.max(0.45, windSpeed / 26));
        const streamLen = 36 + speedNorm * 22;

        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.strokeStyle = isSatellite
          ? "rgba(255, 255, 255, 0.36)"
          : "rgba(82, 82, 91, 0.28)";
        ctx.fillStyle = isSatellite
          ? "rgba(255, 255, 255, 0.44)"
          : "rgba(82, 82, 91, 0.35)";
        ctx.lineWidth = isSatellite ? 1.15 : 1.0;

        // Anchor streamlines softly to map pixel origin so they stick geographically when panning
        const topLeft = map.containerPointToLayerPoint([0, 0]);
        const offsetX = ((-topLeft.x % spacing) + spacing) % spacing;
        const offsetY = ((-topLeft.y % spacing) + spacing) % spacing;

        for (let gx = offsetX - spacing; gx < size.x + spacing; gx += spacing) {
          for (let gy = offsetY - spacing; gy < size.y + spacing; gy += spacing) {
            const worldSeed =
              Math.floor((gx + topLeft.x) / spacing) * 31 +
              Math.floor((gy + topLeft.y) / spacing) * 17;
            const phase = ((t * 0.45 * speedNorm + (Math.abs(worldSeed) % 100) / 100) % 1);
            const drift = (phase - 0.5) * 26;
            const jitterX = Math.sin(worldSeed * 1.3) * 18;
            const jitterY = Math.cos(worldSeed * 0.9) * 18;

            const sx = gx + jitterX + dxWind * drift;
            const sy = gy + jitterY + dyWind * drift;
            const curveAmp = Math.sin(worldSeed * 0.7) * 7.5;
            const midX = sx + dxWind * (streamLen * 0.52) + pxPerp * curveAmp;
            const midY = sy + dyWind * (streamLen * 0.52) + pyPerp * curveAmp;
            const ex = sx + dxWind * streamLen;
            const ey = sy + dyWind * streamLen;

            // Fade smoothly in & out during drift lifecycle
            const fade = Math.sin(phase * Math.PI);
            ctx.globalAlpha = 0.25 + fade * 0.75;

            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.quadraticCurveTo(midX, midY, ex, ey);
            ctx.stroke();

            // Crisp small arrowhead at downwind tip
            const tipAngle = Math.atan2(ey - midY, ex - midX);
            const headLen = 5.2;
            ctx.beginPath();
            ctx.moveTo(ex, ey);
            ctx.lineTo(
              ex - headLen * Math.cos(tipAngle - 0.48),
              ey - headLen * Math.sin(tipAngle - 0.48)
            );
            ctx.lineTo(
              ex - headLen * Math.cos(tipAngle + 0.48),
              ey - headLen * Math.sin(tipAngle + 0.48)
            );
            ctx.closePath();
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // Project visible hotspots and draw in layers:
      // Layer A: Organic Smoke Plumes (behind fire front glow for realistic depth)
      // Layer B: Charred Burn Scars + Glowing Fire Front Edges + Embers
      const projected = spreadItems.map(({ hotspot, model }) => {
        const centerPt = map.latLngToContainerPoint([hotspot.lat, hotspot.lon]);
        const tipCoord = model.centerline[model.centerline.length - 1] ?? [
          hotspot.lat,
          hotspot.lon,
        ];
        const tipPt = map.latLngToContainerPoint(tipCoord);
        const plumePx = Math.hypot(tipPt.x - centerPt.x, tipPt.y - centerPt.y);

        return {
          hotspot,
          model,
          centerPt,
          tipPt,
          plumePx,
          perimeterPts: model.fireFrontPolygon.map((c) => map.latLngToContainerPoint(c)),
          frontArcPts: model.activeFrontEdges.map((arc) =>
            arc.map((c) => map.latLngToContainerPoint(c))
          ),
          emberPts: model.interiorEmbers.map((c) => map.latLngToContainerPoint(c)),
        };
      });

      // LAYER A: BILLOWING ORGANIC SMOKE PLUMES (Ash-gray on light map, pearl-white smoke on satellite)
      if (showSmoke) {
        ctx.save();
        for (const item of projected) {
          const { hotspot, centerPt, tipPt, plumePx } = item;
          if (
            centerPt.x < -plumePx - 120 ||
            centerPt.x > size.x + plumePx + 120 ||
            centerPt.y < -plumePx - 120 ||
            centerPt.y > size.y + plumePx + 120
          ) {
            continue;
          }

          const isSelected = hotspot.id === selectedHotspotId;
          const intensityAlpha = Math.min(1, 0.45 + Math.log10(hotspot.frp + 2) * 0.28);
          const puffCount = 16;

          for (let i = 0; i < puffCount; i++) {
            const u = (i + 0.35) / puffCount;
            // Subtle drifting motion downwind
            const driftShift = ((t * 0.045 + i * 0.13) % 1) * 0.06;
            const progress = Math.min(1.06, u + driftShift);

            // Organic slight crosswind meander
            const meander =
              Math.sin(progress * 5.2 + hotspot.lat * 40 + t * 0.35) *
              Math.min(16, plumePx * 0.09 * progress);

            const px =
              centerPt.x + (tipPt.x - centerPt.x) * progress + pxPerp * meander;
            const py =
              centerPt.y + (tipPt.y - centerPt.y) * progress + pyPerp * meander;

            const radius = Math.max(
              7,
              plumePx * (0.09 + progress * 0.28) * (isSelected ? 1.08 : 1)
            );
            const alpha =
              Math.sin(Math.min(1, progress) * Math.PI * 0.92 + 0.15) *
              (1 - progress * 0.55) *
              intensityAlpha *
              (isSatellite ? 0.24 : 0.17);

            const grad = ctx.createRadialGradient(px, py, radius * 0.08, px, py, radius);
            if (isSatellite) {
              grad.addColorStop(0, `rgba(236, 240, 244, ${alpha.toFixed(3)})`);
              grad.addColorStop(0.55, `rgba(203, 213, 225, ${(alpha * 0.55).toFixed(3)})`);
              grad.addColorStop(1, "rgba(148, 163, 184, 0)");
            } else {
              grad.addColorStop(0, `rgba(71, 85, 105, ${alpha.toFixed(3)})`);
              grad.addColorStop(0.55, `rgba(100, 116, 139, ${(alpha * 0.5).toFixed(3)})`);
              grad.addColorStop(1, "rgba(148, 163, 184, 0)");
            }

            ctx.fillStyle = grad;
            ctx.beginPath();
            ctx.arc(px, py, radius, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }

      // LAYER B: CHARRED BURN SCARS + GLOWING INCANDESCENT FIRE FRONTS + THERMAL EMBERS
      for (const item of projected) {
        const { hotspot, centerPt, perimeterPts, frontArcPts, emberPts } = item;
        if (
          centerPt.x < -160 ||
          centerPt.x > size.x + 160 ||
          centerPt.y < -160 ||
          centerPt.y > size.y + 160
        ) {
          continue;
        }

        const isSelected = hotspot.id === selectedHotspotId;
        const flicker = 0.88 + 0.12 * Math.sin(t * 4.2 + hotspot.lon * 90);

        // Compute visual pixel span of perimeter
        let minX = Infinity;
        let maxX = -Infinity;
        for (const p of perimeterPts) {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
        }
        const pixelSpan = maxX - minX;

        if (pixelSpan >= 6 && perimeterPts.length > 3) {
          // 1) Charred burn interior
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(perimeterPts[0]!.x, perimeterPts[0]!.y);
          for (let i = 1; i < perimeterPts.length; i++) {
            ctx.lineTo(perimeterPts[i]!.x, perimeterPts[i]!.y);
          }
          ctx.closePath();

          if (isSatellite) {
            ctx.fillStyle = isSelected
              ? "rgba(68, 28, 18, 0.64)"
              : "rgba(62, 26, 18, 0.52)";
            ctx.strokeStyle = "rgba(185, 48, 30, 0.55)";
          } else {
            ctx.fillStyle = isSelected
              ? "rgba(185, 28, 28, 0.26)"
              : "rgba(185, 28, 28, 0.17)";
            ctx.strokeStyle = "rgba(185, 28, 28, 0.55)";
          }
          ctx.lineWidth = isSelected ? 1.5 : 1;
          ctx.fill();
          ctx.stroke();
          ctx.restore();

          // 2) Glowing incandescent advancing flame front edges (multi-pass like Image 1)
          for (const arc of frontArcPts) {
            if (arc.length < 2) continue;

            const traceArc = () => {
              ctx.beginPath();
              ctx.moveTo(arc[0]!.x, arc[0]!.y);
              for (let i = 1; i < arc.length; i++) {
                ctx.lineTo(arc[i]!.x, arc[i]!.y);
              }
            };

            // Pass 1: Outer crimson thermal bloom
            ctx.save();
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.strokeStyle = `rgba(220, 38, 38, ${(0.72 * flicker).toFixed(2)})`;
            ctx.lineWidth = isSelected ? 6.5 : 4.8;
            ctx.shadowColor = "rgba(239, 68, 68, 0.95)";
            ctx.shadowBlur = isSatellite ? 13 : 8;
            traceArc();
            ctx.stroke();
            ctx.restore();

            // Pass 2: Bright vermilion-orange flame body
            ctx.save();
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.strokeStyle = `rgba(249, 115, 22, ${(0.94 * flicker).toFixed(2)})`;
            ctx.lineWidth = isSelected ? 3.0 : 2.3;
            ctx.shadowColor = "rgba(251, 146, 60, 0.95)";
            ctx.shadowBlur = 6;
            traceArc();
            ctx.stroke();
            ctx.restore();

            // Pass 3: White-gold incandescent core along hot pockets
            ctx.save();
            ctx.lineCap = "round";
            ctx.lineJoin = "round";
            ctx.strokeStyle = `rgba(254, 240, 138, ${(0.88 * flicker).toFixed(2)})`;
            ctx.lineWidth = isSelected ? 1.35 : 1.05;
            ctx.setLineDash([4, 3, 2, 4]);
            traceArc();
            ctx.stroke();
            ctx.restore();
          }

          // 3) Scattered interior glowing thermal embers (VIIRS sub-pixel points)
          ctx.save();
          for (let i = 0; i < emberPts.length; i++) {
            const ep = emberPts[i]!;
            const emberGlow = 0.7 + 0.3 * Math.sin(t * 3.1 + i * 2.1);
            const r = hotspot.frp >= 60 ? 2.4 : 1.8;

            ctx.shadowColor = "rgba(249, 115, 22, 0.95)";
            ctx.shadowBlur = 6;
            ctx.fillStyle = `rgba(253, 224, 71, ${emberGlow.toFixed(2)})`;
            ctx.beginPath();
            ctx.arc(ep.x, ep.y, r, 0, Math.PI * 2);
            ctx.fill();
          }
          ctx.restore();
        } else {
          // Zoomed-out compact glowing thermal cluster (clean & legible at regional scale)
          const r = hotspot.frp >= 80 ? 7.5 : hotspot.frp >= 35 ? 5.8 : 4.2;
          ctx.save();
          const grad = ctx.createRadialGradient(
            centerPt.x,
            centerPt.y,
            0.5,
            centerPt.x,
            centerPt.y,
            r * 2.2
          );
          grad.addColorStop(0, "rgba(254, 240, 138, 0.95)");
          grad.addColorStop(0.32, "rgba(234, 88, 12, 0.88)");
          grad.addColorStop(0.65, "rgba(201, 59, 43, 0.42)");
          grad.addColorStop(1, "rgba(201, 59, 43, 0)");
          ctx.fillStyle = grad;
          ctx.beginPath();
          ctx.arc(centerPt.x, centerPt.y, r * 2.2, 0, Math.PI * 2);
          ctx.fill();
          ctx.restore();
        }

        // Crisp architectural target reticle when selected (no neon ring)
        if (isSelected) {
          const box = Math.max(16, Math.min(34, pixelSpan * 0.62));
          const corner = 6;
          ctx.save();
          ctx.strokeStyle = isSatellite ? "#FFFFFF" : "#18181B";
          ctx.lineWidth = 1.6;
          const x0 = centerPt.x - box;
          const x1 = centerPt.x + box;
          const y0 = centerPt.y - box;
          const y1 = centerPt.y + box;

          ctx.beginPath();
          // Top-left
          ctx.moveTo(x0, y0 + corner);
          ctx.lineTo(x0, y0);
          ctx.lineTo(x0 + corner, y0);
          // Top-right
          ctx.moveTo(x1 - corner, y0);
          ctx.lineTo(x1, y0);
          ctx.lineTo(x1, y0 + corner);
          // Bottom-right
          ctx.moveTo(x1, y1 - corner);
          ctx.lineTo(x1, y1);
          ctx.lineTo(x1 - corner, y1);
          // Bottom-left
          ctx.moveTo(x0 + corner, y1);
          ctx.lineTo(x0, y1);
          ctx.lineTo(x0, y1 - corner);
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.restore();
      rafId = window.requestAnimationFrame(draw);
    };

    const handleRedraw = () => {
      // Next RAF frame draws with updated map projection immediately
    };

    map.on("move zoom resize viewreset", handleRedraw);
    rafId = window.requestAnimationFrame(draw);

    return () => {
      isDisposed = true;
      window.cancelAnimationFrame(rafId);
      map.off("move zoom resize viewreset", handleRedraw);
    };
  }, [
    map,
    spreadItems,
    selectedHotspotId,
    weather,
    showSmoke,
    showWindFlow,
    isSatellite,
  ]);

  return null;
}

/** Syncs camera flyTo & computes dynamic kilometric scale bar */
function MapControllers({
  location,
  selectedHotspot,
  onScaleChange,
  onViewportCenterChange,
}: {
  location: ReferenceLocation;
  selectedHotspot: Hotspot | null;
  onScaleChange: (km: number, widthPx: number) => void;
  onViewportCenterChange?: (lat: number, lon: number) => void;
}) {
  const map = useMap();

  const updateScale = () => {
    const center = map.getCenter();
    onViewportCenterChange?.(center.lat, center.lng);

    const metersPerPixel =
      (40075016.686 * Math.abs(Math.cos((center.lat * Math.PI) / 180))) /
      Math.pow(2, map.getZoom() + 8);
    const targetMeters = metersPerPixel * 96;
    const niceSteps = [500, 1000, 2000, 5000, 10000, 20000, 50000];
    let chosen = niceSteps[0]!;
    for (const s of niceSteps) {
      if (s <= targetMeters * 1.35) chosen = s;
    }
    const widthPx = Math.round(chosen / metersPerPixel);
    onScaleChange(chosen / 1000, Math.max(46, Math.min(130, widthPx)));
  };

  useMapEvents({
    zoomend: updateScale,
    moveend: updateScale,
  });

  useEffect(() => {
    updateScale();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (selectedHotspot) {
      map.flyTo(
        [selectedHotspot.lat, selectedHotspot.lon],
        Math.max(map.getZoom(), 11),
        { duration: 0.65 }
      );
    }
  }, [map, selectedHotspot]);

  useEffect(() => {
    map.flyTo([location.lat, location.lon], 10, { duration: 0.7 });
  }, [map, location.lat, location.lon]);

  return null;
}

/** Custom flat architectural top-right controls with click propagation cleanly disabled */
function MapTopRightControls({
  baseLayer,
  onChangeBaseLayer,
  onRequestGps,
}: {
  baseLayer: BaseLayerId;
  onChangeBaseLayer: (layer: BaseLayerId) => void;
  onRequestGps: () => void;
}) {
  const map = useMap();
  const wrapperRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    if (wrapperRef.current) {
      L.DomEvent.disableClickPropagation(wrapperRef.current);
      L.DomEvent.disableScrollPropagation(wrapperRef.current);
    }
  }, []);

  return (
    <div
      ref={wrapperRef}
      className="pointer-events-auto absolute top-3 right-3 z-[450] flex items-start gap-2"
    >
      <div
        role="group"
        aria-label="Capa base"
        className="inline-flex items-center overflow-hidden rounded-md border border-[#D6D5CE] bg-white p-0.5 text-[11px] font-medium shadow-xs"
      >
        <button
          type="button"
          onClick={() => onChangeBaseLayer("map")}
          className={`rounded-xs px-2.5 py-1 transition-colors ${
            baseLayer === "map"
              ? "bg-[#18181B] text-white"
              : "text-[#52525B] hover:text-[#18181B]"
          }`}
        >
          Mapa
        </button>
        <button
          type="button"
          onClick={() => onChangeBaseLayer("satellite")}
          className={`rounded-xs px-2.5 py-1 transition-colors ${
            baseLayer === "satellite"
              ? "bg-[#18181B] text-white"
              : "text-[#52525B] hover:text-[#18181B]"
          }`}
        >
          Satélite
        </button>
      </div>

      <div className="flex flex-col overflow-hidden rounded-md border border-[#D6D5CE] bg-white shadow-xs">
        <button
          type="button"
          onClick={() => map.zoomIn()}
          aria-label="Acercar mapa"
          className="flex h-8 w-8 items-center justify-center border-b border-[#E4E3DD] text-[#18181B] transition-colors hover:bg-[#F4F3EE]"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => map.zoomOut()}
          aria-label="Alejar mapa"
          className="flex h-8 w-8 items-center justify-center border-b border-[#E4E3DD] text-[#18181B] transition-colors hover:bg-[#F4F3EE]"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onRequestGps}
          title="Centrar en mi ubicación GPS"
          aria-label="Usar mi ubicación"
          className="flex h-8 w-8 items-center justify-center text-[#18181B] transition-colors hover:bg-[#F4F3EE]"
        >
          <Crosshair className="h-3.5 w-3.5" />
        </button>
      </div>
    </div>
  );
}

export default function WildfireMap({
  hotspots,
  selectedHotspotId,
  onSelectHotspot,
  location,
  weather,
  showSmoke,
  showWindFlow,
  showUrbanZones,
  baseLayer,
  onChangeBaseLayer,
  onRequestGps,
  onViewportCenterChange,
}: WildfireMapProps) {
  const [scaleInfo, setScaleInfo] = useState({ km: 10, widthPx: 86 });
  const isSatellite = baseLayer === "satellite";
  const activeLayer = BASE_LAYERS[baseLayer];

  const selectedHotspot = useMemo(
    () => hotspots.find((h) => h.id === selectedHotspotId) ?? null,
    [hotspots, selectedHotspotId]
  );

  const spreadItems = useMemo<SpreadEntry[]>(
    () =>
      hotspots.map((hotspot) => ({
        hotspot,
        model: computeDetailedSpreadModel(hotspot, weather),
      })),
    [hotspots, weather]
  );

  const hotspotById = useMemo(() => {
    const map = new Map<string, Hotspot>();
    for (const h of hotspots) map.set(h.id, h);
    return map;
  }, [hotspots]);

  const impactedCities = useMemo(
    () => aggregateCityImpacts(spreadItems),
    [spreadItems]
  );

  const impactedById = useMemo(() => {
    const map = new Map<string, CityImpact>();
    for (const c of impactedCities) map.set(c.locality.id, c);
    return map;
  }, [impactedCities]);

  // Cities whose polygonal urban footprint is rendered on the map
  const urbanPolygons = useMemo(() => {
    if (!showUrbanZones) return [];
    const list: Array<{ locality: Commune; impact: CityImpact | null }> = [];
    const seen = new Set<string>();

    for (const impact of impactedCities) {
      seen.add(impact.locality.id);
      list.push({ locality: impact.locality, impact });
    }

    // Always display urban footprint of the currently selected reference commune
    const refCommune = ARAUCANIA_LOCALITIES.find((c) => c.id === location.id);
    if (refCommune && !seen.has(refCommune.id)) {
      seen.add(refCommune.id);
      list.push({ locality: refCommune, impact: null });
    }

    return list.map(({ locality, impact }) => ({
      locality,
      impact,
      coords: buildUrbanPerimeterPolygon(locality),
    }));
  }, [showUrbanZones, impactedCities, location.id]);

  // Clean editorial city anchors for primary communes when in Light Map mode
  const ambientCityLabels = useMemo(() => {
    const shownIds = new Set(urbanPolygons.map((u) => u.locality.id));
    return COMMUNES.filter((c) => !shownIds.has(c.id));
  }, [urbanPolygons]);

  return (
    <div
      className={`relative h-full w-full ${
        !isSatellite ? "vigia-map-editorial" : ""
      }`}
    >
      <MapContainer
        center={ARAUCANIA_CENTER}
        zoom={9}
        minZoom={7}
        maxZoom={16}
        zoomControl={false}
        className="z-0 h-full w-full"
      >
        <TileLayer
          key={`base-${baseLayer}`}
          attribution={activeLayer.attribution}
          url={activeLayer.url}
        />
        {activeLayer.overlayUrl && (
          <TileLayer
            key={`overlay-${baseLayer}`}
            url={activeLayer.overlayUrl}
            opacity={0.78}
          />
        )}

        <MapControllers
          location={location}
          selectedHotspot={selectedHotspot}
          onScaleChange={(km, widthPx) => setScaleInfo({ km, widthPx })}
          onViewportCenterChange={onViewportCenterChange}
        />

        <FireAtmosphereCanvas
          spreadItems={spreadItems}
          selectedHotspotId={selectedHotspotId}
          weather={weather}
          showSmoke={showSmoke}
          showWindFlow={showWindFlow}
          isSatellite={isSatellite}
        />

        {/* REALISTIC MULTI-SIDED URBAN PERIMETERS (Dashed white on Satellite / Interface crimson on Map) */}
        {urbanPolygons.map(({ locality, impact, coords }) => {
          const isDirect = impact?.exposure === "direct";
          const isSmoke = impact?.exposure === "smoke";

          const strokeColor = isSatellite
            ? isDirect
              ? "#FCA5A5"
              : "#FFFFFF"
            : isDirect
            ? "#C93B2B"
            : isSmoke
            ? "#52525B"
            : "#71717A";

          const fillColor = isSatellite
            ? isDirect
              ? "#EF4444"
              : "#FFFFFF"
            : isDirect
            ? "#DC2626"
            : "#71717A";

          const subLabel = isDirect
            ? `INTERFAZ CRÍTICA · ${formatEtaEs(impact.frontEtaMinutes)}`
            : isSmoke
            ? `HUMO · ${formatEtaEs(impact.smokeEtaMinutes)}`
            : "(PERÍMETRO URBANO)";

          const srcHotspot = impact ? hotspotById.get(impact.sourceHotspotId) ?? null : null;

          return (
            <Fragment key={`urban-${locality.id}`}>
              <Polygon
                positions={coords}
                pathOptions={{
                  color: strokeColor,
                  weight: isDirect ? 1.8 : 1.35,
                  opacity: isDirect ? 0.92 : 0.78,
                  dashArray: "4 3",
                  fillColor,
                  fillOpacity: isDirect ? 0.16 : isSatellite ? 0.14 : 0.08,
                }}
                eventHandlers={{
                  click: () => {
                    if (srcHotspot) onSelectHotspot(srcHotspot);
                  },
                }}
              />
              <Marker
                position={[locality.lat, locality.lon]}
                icon={createUrbanLabelIcon(locality, subLabel, isSatellite)}
                eventHandlers={{
                  click: () => {
                    if (srcHotspot) onSelectHotspot(srcHotspot);
                  },
                }}
              />
            </Fragment>
          );
        })}

        {/* Quiet ambient city dots for non-threatened primary communes */}
        {ambientCityLabels.map((c) => (
          <CircleMarker
            key={`ambient-${c.id}`}
            center={[c.lat, c.lon]}
            radius={2.6}
            pathOptions={{
              color: isSatellite ? "#FFFFFF" : "#3F3F46",
              weight: 1,
              fillColor: isSatellite ? "#18181B" : "#FAFAF7",
              fillOpacity: 0.9,
            }}
          >
            <Tooltip direction="top" offset={[0, -4]}>
              <span>
                {c.name} ({c.province})
              </span>
            </Tooltip>
          </CircleMarker>
        ))}

        {/* Reference GPS Pin when using GPS */}
        {location.isGps && (
          <CircleMarker
            center={[location.lat, location.lon]}
            radius={6}
            pathOptions={{
              color: "#FFFFFF",
              weight: 2.5,
              fillColor: "#18181B",
              fillOpacity: 1,
            }}
          >
            <Tooltip direction="top" offset={[0, -7]}>
              <span>Tu ubicación GPS</span>
            </Tooltip>
          </CircleMarker>
        )}

        {/* Transparent Interactive Click Targets aligned to every hotspot burn perimeter */}
        {spreadItems.map(({ hotspot, model }) => {
          const intensity = describeIntensity(hotspot.frp, hotspot.confidence);
          const impacted = model.impactedCities[0];

          return (
            <Fragment key={`hit-${hotspot.id}`}>
              <Polygon
                positions={model.fireFrontPolygon}
                pathOptions={{
                  color: "transparent",
                  weight: 0,
                  fillColor: "transparent",
                  fillOpacity: 0,
                }}
                eventHandlers={{
                  click: () => onSelectHotspot(hotspot),
                }}
              >
                <Tooltip sticky direction="top">
                  <div className="font-sans">
                    <div className="font-semibold">
                      {hotspot.zoneHint ?? `Foco ${intensity.label}`} ·{" "}
                      <span className="font-mono">{formatNumberCL(hotspot.frp, 0)} MW</span>
                    </div>
                    <div className="font-mono text-[10px] text-zinc-300">
                      Avance {bearingToShortCardinal(model.downwindDeg)} · ~
                      {formatNumberCL(model.estimatedSpreadKmh, 1)} km/h
                      {impacted ? ` · ${impacted.locality.name}` : ""}
                    </div>
                  </div>
                </Tooltip>
              </Polygon>
              {/* Small invisible circular fallback hit area when zoomed far out */}
              <CircleMarker
                center={[hotspot.lat, hotspot.lon]}
                radius={11}
                pathOptions={{
                  color: "transparent",
                  weight: 0,
                  fillColor: "transparent",
                  fillOpacity: 0,
                }}
                eventHandlers={{
                  click: () => onSelectHotspot(hotspot),
                }}
              />
            </Fragment>
          );
        })}

        <MapTopRightControls
          baseLayer={baseLayer}
          onChangeBaseLayer={onChangeBaseLayer}
          onRequestGps={onRequestGps}
        />
      </MapContainer>

      {/* Bottom-Left Cartographic Scale Bar + North Arrow (Desktop, matching Image 1 & 2) */}
      <div className="pointer-events-none absolute bottom-4 left-4 z-[430] hidden items-center gap-2.5 rounded-md border border-[#D6D5CE] bg-[#FAFAF7]/95 px-2.5 py-1.5 shadow-xs lg:flex">
        <div className="flex flex-col">
          <div className="flex justify-between font-mono text-[9px] text-[#52525B] tabular-nums">
            <span>0</span>
            <span>{formatNumberCL(scaleInfo.km / 2, scaleInfo.km < 2 ? 1 : 0)}</span>
            <span>{formatNumberCL(scaleInfo.km, scaleInfo.km < 2 ? 1 : 0)} km</span>
          </div>
          <div
            className="mt-0.5 flex h-1.5 border-x border-b border-[#18181B]"
            style={{ width: `${scaleInfo.widthPx}px` }}
          >
            <div className="w-1/2 bg-[#18181B]" />
            <div className="w-1/2 bg-white" />
          </div>
        </div>

        <div className="flex flex-col items-center border-l border-[#E4E3DD] pl-2 leading-none">
          <span className="font-mono text-[8.5px] font-semibold text-[#52525B]">N</span>
          <svg viewBox="0 0 12 14" className="mt-0.5 h-3 w-2.5" aria-hidden="true">
            <path d="M6 1 L10.5 12 L6 9.5 L1.5 12 Z" fill="#18181B" />
          </svg>
        </div>
      </div>

      {/* Hidden usage guard so impactedById stays clean */}
      <span className="sr-only">{impactedById.size}</span>
    </div>
  );
}

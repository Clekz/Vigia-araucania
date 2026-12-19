"use client";

import { Fragment, memo, useEffect, useMemo, useRef, useState } from "react";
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

interface SpriteBank {
  satSmoke: HTMLCanvasElement;
  mapSmoke: HTMLCanvasElement;
  ember: HTMLCanvasElement;
  compactFire: HTMLCanvasElement;
}

let cachedSprites: SpriteBank | null = null;

/**
 * Pre-renders volumetric multi-lobed smoke clouds & incandescent spark bitmaps ONCE
 * into offscreen canvases. Drawing with drawImage() is ~40x faster than allocating
 * thousands of Canvas radial gradients + shadowBlur per frame.
 */
function getSpriteBank(): SpriteBank {
  if (cachedSprites) return cachedSprites;

  const makeVolumetricSmoke = (isSatellite: boolean): HTMLCanvasElement => {
    const size = 128;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    if (!ctx) return c;

    // 5 organic overlapping cloud lobes pre-baked with shadowed underside & lit crest
    const lobes = [
      { dx: -14, dy: -6, r: 34 },
      { dx: 12, dy: -10, r: 32 },
      { dx: 4, dy: 10, r: 36 },
      { dx: -16, dy: 12, r: 28 },
      { dx: 18, dy: 8, r: 26 },
    ];

    const cx = size / 2;
    const cy = size / 2;

    // Shadowed underside pass
    for (const l of lobes) {
      const sx = cx + l.dx + 4;
      const sy = cy + l.dy + 6;
      const g = ctx.createRadialGradient(sx, sy, l.r * 0.08, sx, sy, l.r);
      if (isSatellite) {
        g.addColorStop(0, "rgba(68, 78, 92, 0.20)");
        g.addColorStop(0.55, "rgba(92, 104, 118, 0.09)");
        g.addColorStop(1, "rgba(92, 104, 118, 0)");
      } else {
        g.addColorStop(0, "rgba(51, 65, 85, 0.20)");
        g.addColorStop(0.55, "rgba(71, 85, 105, 0.09)");
        g.addColorStop(1, "rgba(100, 116, 139, 0)");
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(sx, sy, l.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Sunlit volumetric top crest pass
    for (const l of lobes) {
      const hx = cx + l.dx - 3;
      const hy = cy + l.dy - 4;
      const g = ctx.createRadialGradient(hx, hy, l.r * 0.05, hx, hy, l.r * 0.92);
      if (isSatellite) {
        g.addColorStop(0, "rgba(248, 250, 252, 0.28)");
        g.addColorStop(0.5, "rgba(222, 230, 238, 0.14)");
        g.addColorStop(1, "rgba(196, 206, 218, 0)");
      } else {
        g.addColorStop(0, "rgba(108, 122, 138, 0.17)");
        g.addColorStop(0.55, "rgba(148, 163, 184, 0.07)");
        g.addColorStop(1, "rgba(148, 163, 184, 0)");
      }
      ctx.fillStyle = g;
      ctx.beginPath();
      ctx.arc(hx, hy, l.r * 0.92, 0, Math.PI * 2);
      ctx.fill();
    }

    return c;
  };

  const makeEmber = (): HTMLCanvasElement => {
    const size = 24;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    if (!ctx) return c;
    const g = ctx.createRadialGradient(12, 12, 0.5, 12, 12, 11);
    g.addColorStop(0, "rgba(254, 249, 195, 1)");
    g.addColorStop(0.28, "rgba(251, 146, 60, 0.92)");
    g.addColorStop(0.65, "rgba(220, 38, 38, 0.35)");
    g.addColorStop(1, "rgba(220, 38, 38, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(12, 12, 11, 0, Math.PI * 2);
    ctx.fill();
    return c;
  };

  const makeCompactFire = (): HTMLCanvasElement => {
    const size = 48;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    if (!ctx) return c;
    const g = ctx.createRadialGradient(24, 24, 1, 24, 24, 22);
    g.addColorStop(0, "rgba(254, 240, 138, 0.98)");
    g.addColorStop(0.28, "rgba(249, 115, 22, 0.9)");
    g.addColorStop(0.62, "rgba(201, 59, 43, 0.45)");
    g.addColorStop(1, "rgba(201, 59, 43, 0)");
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(24, 24, 22, 0, Math.PI * 2);
    ctx.fill();
    return c;
  };

  cachedSprites = {
    satSmoke: makeVolumetricSmoke(true),
    mapSmoke: makeVolumetricSmoke(false),
    ember: makeEmber(),
    compactFire: makeCompactFire(),
  };
  return cachedSprites;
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
 * High-performance Canvas 2D Fire, Volumetric Smoke & Wind-Flow Overlay:
 * - Zero shadowBlur in hot loop (uses fast multi-width translucent strokes)
 * - Pre-baked volumetric cloud & ember sprites via GPU drawImage()
 * - Throttled ~20 fps gentle atmospheric drift + instant redraw on pan/zoom
 */
const FireAtmosphereCanvas = memo(function FireAtmosphereCanvas({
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
    canvas.style.transition = "opacity 110ms ease-out";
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
    let lastRenderMs = 0;
    let dirtyImmediate = true;

    const sprites = getSpriteBank();
    const smokeSprite = isSatellite ? sprites.satSmoke : sprites.mapSmoke;

    const windDirFrom = weather?.windDirection ?? 315;
    const downwindDeg = weather?.downwindDirection ?? (windDirFrom + 180) % 360;
    const windSpeed = weather?.windSpeed ?? 18;
    const downwindRad = ((downwindDeg - 90) * Math.PI) / 180;
    const dxWind = Math.cos(downwindRad);
    const dyWind = Math.sin(downwindRad);
    const pxPerp = -dyWind;
    const pyPerp = dxWind;

    const renderScene = (timeMs: number) => {
      const canvas = canvasRef.current;
      if (!canvas) return;

      const size = map.getSize();
      // Cap DPR at 1.5 for soft atmospheric layers -> halves GPU fill-rate with identical crispness
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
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

      // 1. CURVED WIND FLOW STREAMLINES (ambient directional flow arrows)
      if (showWindFlow && windSpeed >= 2) {
        const spacing = zoom >= 11 ? 98 : 114;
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
          : "rgba(82, 82, 91, 0.34)";
        ctx.lineWidth = isSatellite ? 1.15 : 1.0;

        const topLeft = map.containerPointToLayerPoint([0, 0]);
        const offsetX = ((-topLeft.x % spacing) + spacing) % spacing;
        const offsetY = ((-topLeft.y % spacing) + spacing) % spacing;

        for (let gx = offsetX - spacing; gx < size.x + spacing; gx += spacing) {
          for (let gy = offsetY - spacing; gy < size.y + spacing; gy += spacing) {
            const worldSeed =
              Math.floor((gx + topLeft.x) / spacing) * 31 +
              Math.floor((gy + topLeft.y) / spacing) * 17;
            const phase =
              (t * 0.42 * speedNorm + (Math.abs(worldSeed) % 100) / 100) % 1;
            const drift = (phase - 0.5) * 24;
            const jitterX = Math.sin(worldSeed * 1.3) * 16;
            const jitterY = Math.cos(worldSeed * 0.9) * 16;

            const sx = gx + jitterX + dxWind * drift;
            const sy = gy + jitterY + dyWind * drift;
            const curveAmp = Math.sin(worldSeed * 0.7) * 7;
            const midX = sx + dxWind * (streamLen * 0.52) + pxPerp * curveAmp;
            const midY = sy + dyWind * (streamLen * 0.52) + pyPerp * curveAmp;
            const ex = sx + dxWind * streamLen;
            const ey = sy + dyWind * streamLen;

            const fade = Math.sin(phase * Math.PI);
            ctx.globalAlpha = 0.24 + fade * 0.72;

            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.quadraticCurveTo(midX, midY, ex, ey);
            ctx.stroke();

            const tipAngle = Math.atan2(ey - midY, ex - midX);
            const headLen = 5;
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

      // Project visible hotspots once
      const projected = [];
      for (const { hotspot, model } of spreadItems) {
        const centerPt = map.latLngToContainerPoint([hotspot.lat, hotspot.lon]);
        const tipCoord = model.centerline[model.centerline.length - 1] ?? [
          hotspot.lat,
          hotspot.lon,
        ];
        const tipPt = map.latLngToContainerPoint(tipCoord);
        const plumePx = Math.hypot(tipPt.x - centerPt.x, tipPt.y - centerPt.y);

        // Frustum cull offscreen hotspots early
        const margin = plumePx + 120;
        if (
          centerPt.x < -margin ||
          centerPt.x > size.x + margin ||
          centerPt.y < -margin ||
          centerPt.y > size.y + margin
        ) {
          continue;
        }

        const perimeterPts = model.fireFrontPolygon.map((c) =>
          map.latLngToContainerPoint(c)
        );
        let minX = Infinity;
        let maxX = -Infinity;
        for (const p of perimeterPts) {
          if (p.x < minX) minX = p.x;
          if (p.x > maxX) maxX = p.x;
        }

        projected.push({
          hotspot,
          centerPt,
          tipPt,
          plumePx,
          pixelSpan: maxX - minX,
          smokePolyPts: model.smokePlumePolygon.map((c) =>
            map.latLngToContainerPoint(c)
          ),
          perimeterPts,
          frontArcPts: model.activeFrontEdges.map((arc) =>
            arc.map((c) => map.latLngToContainerPoint(c))
          ),
          emberPts: model.interiorEmbers.map((c) =>
            map.latLngToContainerPoint(c)
          ),
        });
      }

      // LAYER A: DIRECTIONAL DISPERSION PLUME ENVELOPE
      if (showSmoke) {
        ctx.save();
        for (const item of projected) {
          const { hotspot, centerPt, tipPt, plumePx, smokePolyPts } = item;
          if (plumePx < 8 || smokePolyPts.length <= 3) continue;

          const strength = Math.min(1.1, 0.56 + Math.log10(hotspot.frp + 2) * 0.28);
          ctx.beginPath();
          ctx.moveTo(smokePolyPts[0]!.x, smokePolyPts[0]!.y);
          for (let i = 1; i < smokePolyPts.length; i++) {
            ctx.lineTo(smokePolyPts[i]!.x, smokePolyPts[i]!.y);
          }
          ctx.closePath();

          const grad = ctx.createLinearGradient(
            centerPt.x,
            centerPt.y,
            tipPt.x,
            tipPt.y
          );
          if (isSatellite) {
            grad.addColorStop(0, `rgba(224, 230, 238, ${(0.16 * strength).toFixed(3)})`);
            grad.addColorStop(0.55, `rgba(196, 206, 218, ${(0.08 * strength).toFixed(3)})`);
            grad.addColorStop(1, "rgba(180, 192, 205, 0)");
          } else {
            grad.addColorStop(0, `rgba(71, 85, 105, ${(0.17 * strength).toFixed(3)})`);
            grad.addColorStop(0.55, `rgba(100, 116, 139, ${(0.09 * strength).toFixed(3)})`);
            grad.addColorStop(1, "rgba(148, 163, 184, 0.01)");
          }
          ctx.fillStyle = grad;
          ctx.fill();
        }
        ctx.restore();
      }

      // LAYER B: CHARRED BURN SCARS + ZERO-BLUR MULTI-PASS INCANDESCENT FIRE FRONTS
      for (const item of projected) {
        const { hotspot, centerPt, pixelSpan, perimeterPts, frontArcPts } = item;
        const isSelected = hotspot.id === selectedHotspotId;
        const flicker = 0.9 + 0.1 * Math.sin(t * 3.8 + hotspot.lon * 90);

        if (pixelSpan >= 6 && perimeterPts.length > 3) {
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(perimeterPts[0]!.x, perimeterPts[0]!.y);
          for (let i = 1; i < perimeterPts.length; i++) {
            ctx.lineTo(perimeterPts[i]!.x, perimeterPts[i]!.y);
          }
          ctx.closePath();

          if (isSatellite) {
            ctx.fillStyle = isSelected
              ? "rgba(68, 28, 18, 0.66)"
              : "rgba(62, 26, 18, 0.54)";
            ctx.strokeStyle = "rgba(185, 48, 30, 0.58)";
          } else {
            ctx.fillStyle = isSelected
              ? "rgba(185, 28, 28, 0.28)"
              : "rgba(185, 28, 28, 0.18)";
            ctx.strokeStyle = "rgba(185, 28, 28, 0.58)";
          }
          ctx.lineWidth = isSelected ? 1.5 : 1;
          ctx.fill();
          ctx.stroke();
          ctx.restore();

          // 4-pass glow using translucent widths (ZERO shadowBlur -> 30x faster!)
          ctx.save();
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          for (const arc of frontArcPts) {
            if (arc.length < 2) continue;

            const traceArc = () => {
              ctx.beginPath();
              ctx.moveTo(arc[0]!.x, arc[0]!.y);
              for (let i = 1; i < arc.length; i++) {
                ctx.lineTo(arc[i]!.x, arc[i]!.y);
              }
            };

            traceArc();
            ctx.strokeStyle = `rgba(220, 38, 38, ${(0.24 * flicker).toFixed(2)})`;
            ctx.lineWidth = isSelected ? 11.5 : 9.2;
            ctx.stroke();

            ctx.strokeStyle = `rgba(239, 68, 68, ${(0.58 * flicker).toFixed(2)})`;
            ctx.lineWidth = isSelected ? 6.2 : 4.8;
            ctx.stroke();

            ctx.strokeStyle = `rgba(249, 115, 22, ${(0.95 * flicker).toFixed(2)})`;
            ctx.lineWidth = isSelected ? 3.0 : 2.3;
            ctx.stroke();

            ctx.setLineDash([4, 3, 2, 4]);
            ctx.strokeStyle = `rgba(254, 240, 138, ${(0.92 * flicker).toFixed(2)})`;
            ctx.lineWidth = isSelected ? 1.35 : 1.05;
            ctx.stroke();
            ctx.setLineDash([]);
          }
          ctx.restore();
        } else {
          // Fast pre-baked glowing thermal sprite when zoomed far out
          const drawSize = hotspot.frp >= 80 ? 30 : hotspot.frp >= 35 ? 23 : 17;
          ctx.drawImage(
            sprites.compactFire,
            centerPt.x - drawSize / 2,
            centerPt.y - drawSize / 2,
            drawSize,
            drawSize
          );
        }
      }

      // LAYER C: GPU-ACCELERATED PRE-BAKED VOLUMETRIC SMOKE CLOUDS + SHEAR WISPS
      if (showSmoke) {
        ctx.save();
        for (const item of projected) {
          const { hotspot, centerPt, tipPt, plumePx, frontArcPts } = item;
          if (plumePx < 6) continue;

          const isSelected = hotspot.id === selectedHotspotId;
          const intensityScale = Math.min(
            1.2,
            0.55 + Math.log10(hotspot.frp + 2) * 0.34
          );
          const seed = Math.abs(Math.sin(hotspot.lat * 197.3 + hotspot.lon * 83.7));
          const mainArc = frontArcPts[0];

          const origins: Array<{ x: number; y: number; lateralBias: number; weight: number }> = [
            { x: centerPt.x, y: centerPt.y, lateralBias: 0, weight: 1.0 },
          ];

          if (mainArc && mainArc.length >= 6 && hotspot.frp >= 22) {
            const pLeft = mainArc[Math.floor(mainArc.length * 0.25)]!;
            const pMid = mainArc[Math.floor(mainArc.length * 0.5)]!;
            const pRight = mainArc[Math.floor(mainArc.length * 0.75)]!;
            origins[0] = { x: pMid.x, y: pMid.y, lateralBias: 0, weight: 1.0 };
            origins.push(
              { x: pLeft.x, y: pLeft.y, lateralBias: -0.22, weight: 0.8 },
              { x: pRight.x, y: pRight.y, lateralBias: 0.22, weight: 0.8 }
            );
          }

          const vx = tipPt.x - centerPt.x;
          const vy = tipPt.y - centerPt.y;
          // Pre-baked 5-lobe cloud sprite needs only 7-9 blits per strand for rich volumetric texture!
          const stampsPerStrand = hotspot.frp >= 35 ? 8 : 6;

          for (let sIdx = 0; sIdx < origins.length; sIdx++) {
            const src = origins[sIdx]!;

            for (let i = 0; i < stampsPerStrand; i++) {
              const baseU = (i + 0.18) / stampsPerStrand;
              const drift = ((t * 0.05 + i * 0.19 + sIdx * 0.31 + seed) % 1) * 0.07;
              const u = Math.min(1.03, baseU + drift);

              const turb = Math.sin(u * 6.8 + seed * 14 + sIdx * 2.4 + t * 0.42);
              const spreadOffset =
                src.lateralBias * plumePx * 0.28 * Math.pow(u, 0.75) +
                turb * Math.min(20, plumePx * 0.1 * Math.pow(u, 0.7));

              const px = src.x + vx * u * (0.94 - sIdx * 0.05) + pxPerp * spreadOffset;
              const py = src.y + vy * u * (0.94 - sIdx * 0.05) + pyPerp * spreadOffset;

              const drawRadius = Math.max(
                10,
                plumePx *
                  (0.11 + Math.pow(u, 0.82) * 0.28) *
                  (0.86 + 0.26 * Math.abs(turb)) *
                  (isSelected ? 1.08 : 1)
              );

              const envelope =
                Math.sin(Math.min(1, u) * Math.PI * 0.88 + 0.2) * (1 - u * 0.42);
              ctx.globalAlpha = Math.min(0.62, envelope * intensityScale * src.weight * 0.72);

              ctx.drawImage(
                smokeSprite,
                px - drawRadius,
                py - drawRadius,
                drawRadius * 2,
                drawRadius * 2
              );
            }

            // Delicate wind-sheared wisp filament along each strand
            if (plumePx >= 42) {
              ctx.globalAlpha = isSatellite ? 0.15 : 0.11;
              ctx.strokeStyle = isSatellite ? "#F8FAFC" : "#475569";
              ctx.lineWidth = Math.max(1.4, Math.min(4, plumePx * 0.02));
              ctx.lineCap = "round";
              ctx.beginPath();
              for (let k = 0; k <= 6; k++) {
                const u = k / 6;
                const wispCurve =
                  src.lateralBias * plumePx * 0.24 * Math.pow(u, 0.8) +
                  Math.sin(u * 6 + seed * 12 + sIdx * 2 + t * 0.4) *
                    Math.min(12, plumePx * 0.065 * u);
                const wx = src.x + vx * u * 0.92 + pxPerp * wispCurve;
                const wy = src.y + vy * u * 0.92 + pyPerp * wispCurve;
                if (k === 0) ctx.moveTo(wx, wy);
                else ctx.lineTo(wx, wy);
              }
              ctx.stroke();
            }
          }
        }
        ctx.restore();
      }

      // LAYER D: PRE-BAKED GLOWING EMBERS + ARCHITECTURAL SELECTION RETICLE
      for (const item of projected) {
        const { hotspot, centerPt, pixelSpan, emberPts } = item;
        const isSelected = hotspot.id === selectedHotspotId;

        if (pixelSpan >= 6) {
          const emberSize = hotspot.frp >= 60 ? 11 : 8.5;
          for (let i = 0; i < emberPts.length; i++) {
            const ep = emberPts[i]!;
            ctx.globalAlpha = 0.72 + 0.28 * Math.sin(t * 3 + i * 2.1);
            ctx.drawImage(
              sprites.ember,
              ep.x - emberSize / 2,
              ep.y - emberSize / 2,
              emberSize,
              emberSize
            );
          }
          ctx.globalAlpha = 1;
        }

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
          ctx.moveTo(x0, y0 + corner);
          ctx.lineTo(x0, y0);
          ctx.lineTo(x0 + corner, y0);
          ctx.moveTo(x1 - corner, y0);
          ctx.lineTo(x1, y0);
          ctx.lineTo(x1, y0 + corner);
          ctx.moveTo(x1, y1 - corner);
          ctx.lineTo(x1, y1);
          ctx.lineTo(x1 - corner, y1);
          ctx.moveTo(x0 + corner, y1);
          ctx.lineTo(x0, y1);
          ctx.lineTo(x0, y1 - corner);
          ctx.stroke();
          ctx.restore();
        }
      }

      ctx.restore();
    };

    const tick = (nowMs: number) => {
      if (isDisposed) return;
      // Immediate frame on pan/zoom; throttled to ~20 fps (50 ms) during gentle idle drift
      if (dirtyImmediate || nowMs - lastRenderMs >= 50) {
        dirtyImmediate = false;
        lastRenderMs = nowMs;
        renderScene(nowMs);
      }
      rafId = window.requestAnimationFrame(tick);
    };

    const markDirty = () => {
      dirtyImmediate = true;
    };

    map.on("move zoomend resize viewreset", markDirty);
    rafId = window.requestAnimationFrame(tick);

    return () => {
      isDisposed = true;
      window.cancelAnimationFrame(rafId);
      map.off("move zoomend resize viewreset", markDirty);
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
});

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

  const urbanPolygons = useMemo(() => {
    if (!showUrbanZones) return [];
    const list: Array<{ locality: Commune; impact: CityImpact | null }> = [];
    const seen = new Set<string>();

    for (const impact of impactedCities) {
      seen.add(impact.locality.id);
      list.push({ locality: impact.locality, impact });
    }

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

        {/* REALISTIC MULTI-SIDED URBAN PERIMETERS */}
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

          const srcHotspot = impact
            ? hotspotById.get(impact.sourceHotspotId) ?? null
            : null;

          return (
            <Fragment key={`urban-${locality.id}`}>
              <Polygon
                positions={coords}
                interactive={Boolean(srcHotspot)}
                pathOptions={{
                  color: strokeColor,
                  weight: isDirect ? 1.8 : 1.35,
                  opacity: isDirect ? 0.92 : 0.78,
                  dashArray: "4 3",
                  fillColor,
                  fillOpacity: isDirect ? 0.16 : isSatellite ? 0.14 : 0.08,
                }}
                eventHandlers={
                  srcHotspot
                    ? { click: () => onSelectHotspot(srcHotspot) }
                    : undefined
                }
              />
              <Marker
                position={[locality.lat, locality.lon]}
                icon={createUrbanLabelIcon(locality, subLabel, isSatellite)}
                eventHandlers={
                  srcHotspot
                    ? { click: () => onSelectHotspot(srcHotspot) }
                    : undefined
                }
              />
            </Fragment>
          );
        })}

        {/* Quiet ambient city anchors */}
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

        {/* Reference GPS Pin */}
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

        {/* Lightweight O(1) Click & Hover Targets centered on each hotspot (NO sticky SVG hit lag!) */}
        {spreadItems.map(({ hotspot, model }) => {
          const intensity = describeIntensity(hotspot.frp, hotspot.confidence);
          const impacted = model.impactedCities[0];
          const hitRadius = hotspot.frp >= 80 ? 18 : hotspot.frp >= 35 ? 14 : 11;

          return (
            <CircleMarker
              key={`hit-${hotspot.id}`}
              center={[hotspot.lat, hotspot.lon]}
              radius={hitRadius}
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
              <Tooltip direction="top" offset={[0, -hitRadius]}>
                <div className="font-sans">
                  <div className="font-semibold">
                    {hotspot.zoneHint ?? `Foco ${intensity.label}`} · Intensidad{" "}
                    {intensity.label}
                  </div>
                  <div className="text-[10.5px] text-zinc-300 tabular-nums">
                    Humo hacia {bearingToShortCardinal(model.downwindDeg)} · avance ~
                    {formatNumberCL(model.estimatedSpreadKmh, 1)} km/h
                    {impacted ? ` · ${impacted.locality.name}` : ""}
                  </div>
                </div>
              </Tooltip>
            </CircleMarker>
          );
        })}

        <MapTopRightControls
          baseLayer={baseLayer}
          onChangeBaseLayer={onChangeBaseLayer}
          onRequestGps={onRequestGps}
        />
      </MapContainer>

      {/* Bottom-Left Cartographic Scale Bar + North Arrow */}
      <div className="pointer-events-none absolute bottom-4 left-4 z-[430] hidden items-center gap-2.5 rounded-md border border-[#E4E3DD] bg-[#FFFFFF]/96 px-2.5 py-1.5 shadow-xs lg:flex">
        <div className="flex flex-col">
          <div className="flex justify-between text-[9px] font-medium text-[#52525B] tabular-nums">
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
          <span className="text-[8.5px] font-semibold text-[#52525B]">N</span>
          <svg viewBox="0 0 12 14" className="mt-0.5 h-3 w-2.5" aria-hidden="true">
            <path d="M6 1 L10.5 12 L6 9.5 L1.5 12 Z" fill="#18181B" />
          </svg>
        </div>
      </div>
    </div>
  );
}

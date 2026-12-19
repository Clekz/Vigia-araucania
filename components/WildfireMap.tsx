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
import {
  ARAUCANIA_CENTER,
  ARAUCANIA_LOCALITIES,
  COMMUNES,
  REGIONAL_ANCHOR_IDS,
} from "@/lib/communes";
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
  isDark: boolean;
}

/**
 * Satellite mode uses clean Esri World Imagery ONLY (no Esri text overlay) so provider
 * labels never collide with our high-contrast cartographic city micro-labels.
 */
const BASE_LAYERS: Record<BaseLayerId, { url: string; attribution: string }> = {
  satellite: {
    url: "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}",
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
  coreCrimson: HTMLCanvasElement;
  coreAmber: HTMLCanvasElement;
}

let cachedSprites: SpriteBank | null = null;

/**
 * Pre-renders translucent volumetric smoke puffs and exact satellite FRP thermal nuclei
 * ONCE into offscreen bitmaps for lag-free GPU drawImage() blitting.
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

    const lobes = [
      { dx: -14, dy: -6, r: 34 },
      { dx: 12, dy: -10, r: 32 },
      { dx: 4, dy: 10, r: 36 },
      { dx: -16, dy: 12, r: 28 },
      { dx: 18, dy: 8, r: 26 },
    ];
    const cx = size / 2;
    const cy = size / 2;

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

  const makeThermalCore = (crimson: boolean): HTMLCanvasElement => {
    const size = 32;
    const c = document.createElement("canvas");
    c.width = size;
    c.height = size;
    const ctx = c.getContext("2d");
    if (!ctx) return c;

    const g = ctx.createRadialGradient(16, 16, 1, 16, 16, 15);
    if (crimson) {
      g.addColorStop(0, "rgba(254, 249, 195, 1)");
      g.addColorStop(0.24, "rgba(239, 68, 68, 0.95)");
      g.addColorStop(0.56, "rgba(185, 28, 28, 0.45)");
      g.addColorStop(1, "rgba(185, 28, 28, 0)");
    } else {
      g.addColorStop(0, "rgba(254, 249, 195, 0.98)");
      g.addColorStop(0.26, "rgba(245, 158, 11, 0.92)");
      g.addColorStop(0.58, "rgba(217, 119, 6, 0.40)");
      g.addColorStop(1, "rgba(217, 119, 6, 0)");
    }
    ctx.fillStyle = g;
    ctx.beginPath();
    ctx.arc(16, 16, 15, 0, Math.PI * 2);
    ctx.fill();
    return c;
  };

  cachedSprites = {
    satSmoke: makeVolumetricSmoke(true),
    mapSmoke: makeVolumetricSmoke(false),
    coreCrimson: makeThermalCore(true),
    coreAmber: makeThermalCore(false),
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
  isSatellite: boolean,
  isDirect: boolean
): L.DivIcon {
  const pillClass = isSatellite
    ? `vigia-urban-pill-sat ${isDirect ? "vigia-urban-pill-sat-direct" : ""}`
    : `vigia-urban-pill-light ${isDirect ? "vigia-urban-pill-light-direct" : ""}`;

  const subClass = isSatellite
    ? isDirect
      ? "vigia-urban-sub-sat-direct"
      : "vigia-urban-sub-sat"
    : isDirect
    ? "vigia-urban-sub-light-direct"
    : "vigia-urban-sub-light";

  // Subtle vertical offsets separating adjacent commune pairs so labels never collide
  const offsetY =
    locality.id === "temuco" || locality.id === "freire"
      ? "-14px"
      : locality.id === "padre-las-casas" || locality.id === "pitrufquen"
      ? "16px"
      : "0px";

  return L.divIcon({
    className: "vigia-clean-icon",
    iconSize: [0, 0],
    iconAnchor: [0, 0],
    html: `<div class="vigia-urban-label" style="margin-top:${offsetY};">
      <div class="${pillClass}">
        <span class="vigia-urban-label-name">${escapeHtml(locality.name)}</span>
        ${
          subLabel
            ? `<span class="vigia-urban-label-sub ${subClass}">${escapeHtml(subLabel)}</span>`
            : ""
        }
      </div>
    </div>`,
  });
}

/**
 * Custom Canvas 2D Fire, Smoke & Wind renderer mounted inside its own Leaflet pane
 * at z-index 450 — strictly ABOVE tiles (200) & dashed polygons (400), and strictly
 * BELOW city micro-labels (markerPane: 600) and tooltips (tooltipPane: 650).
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
    const paneName = "vigiaAtmospherePane";
    let pane = map.getPane(paneName);
    if (!pane) {
      pane = map.createPane(paneName);
      pane.style.zIndex = "450";
      pane.style.pointerEvents = "none";
    }

    const canvas = document.createElement("canvas");
    canvas.style.position = "absolute";
    canvas.style.top = "0";
    canvas.style.left = "0";
    canvas.style.pointerEvents = "none";
    canvas.style.transition = "opacity 110ms ease-out";
    pane.appendChild(canvas);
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
      const dpr = Math.min(window.devicePixelRatio || 1, 1.5);
      const targetW = Math.max(1, Math.round(size.x * dpr));
      const targetH = Math.max(1, Math.round(size.y * dpr));

      if (canvas.width !== targetW || canvas.height !== targetH) {
        canvas.width = targetW;
        canvas.height = targetH;
        canvas.style.width = `${size.x}px`;
        canvas.style.height = `${size.y}px`;
      }

      // Lock canvas origin to current viewport top-left inside Leaflet's map pane
      const topLeft = map.containerPointToLayerPoint([0, 0]);
      L.DomUtil.setPosition(canvas, topLeft);

      const ctx = canvas.getContext("2d");
      if (!ctx) return;

      ctx.save();
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.clearRect(0, 0, size.x, size.y);

      const t = timeMs * 0.001;
      const zoom = map.getZoom();

      // 1. HIGH-CONTRAST WIND STREAMLINES (adaptive for Satellite vs Light Map)
      if (showWindFlow && windSpeed >= 2) {
        const spacing = zoom >= 11 ? 98 : 114;
        const speedNorm = Math.min(1.6, Math.max(0.45, windSpeed / 26));
        const streamLen = 38 + speedNorm * 22;

        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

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
            const alpha = 0.35 + fade * 0.65;
            const tipAngle = Math.atan2(ey - midY, ex - midX);
            const headLen = 5.4;

            if (isSatellite) {
              // Subtle dark contrast casing so white streamlines pop over forest & light smoke
              ctx.globalAlpha = alpha * 0.42;
              ctx.strokeStyle = "#09090B";
              ctx.lineWidth = 2.6;
              ctx.beginPath();
              ctx.moveTo(sx, sy);
              ctx.quadraticCurveTo(midX, midY, ex, ey);
              ctx.stroke();

              // Crisp translucent white vector line + arrowhead
              ctx.globalAlpha = alpha;
              ctx.strokeStyle = "rgba(255, 255, 255, 0.72)";
              ctx.fillStyle = "rgba(255, 255, 255, 0.78)";
              ctx.lineWidth = 1.3;
            } else {
              // Crisp slate-gray vector line + arrowhead for Light Map
              ctx.globalAlpha = alpha;
              ctx.strokeStyle = "rgba(51, 65, 85, 0.55)";
              ctx.fillStyle = "rgba(51, 65, 85, 0.62)";
              ctx.lineWidth = 1.25;
            }

            ctx.beginPath();
            ctx.moveTo(sx, sy);
            ctx.quadraticCurveTo(midX, midY, ex, ey);
            ctx.stroke();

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

      // LAYER A: SOFT TRANSLUCENT DIRECTIONAL DISPERSION ENVELOPE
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

      // LAYER B: ORGANIC PERIMETERS WITH DARK CRIMSON FILL + CRISP THIN ACTIVE FRONT BORDER
      for (const item of projected) {
        const { hotspot, pixelSpan, perimeterPts, frontArcPts } = item;
        const isSelected = hotspot.id === selectedHotspotId;

        if (pixelSpan >= 6 && perimeterPts.length > 3) {
          // 1) Semi-transparent dark crimson interior thermal fill (rgba(153, 27, 27, 0.24))
          ctx.save();
          ctx.beginPath();
          ctx.moveTo(perimeterPts[0]!.x, perimeterPts[0]!.y);
          for (let i = 1; i < perimeterPts.length; i++) {
            ctx.lineTo(perimeterPts[i]!.x, perimeterPts[i]!.y);
          }
          ctx.closePath();

          ctx.fillStyle = isSelected
            ? "rgba(153, 27, 27, 0.34)"
            : "rgba(153, 27, 27, 0.24)";
          ctx.fill();

          // Subtle perimeter contour around the back/cooled flanks
          ctx.strokeStyle = isSatellite
            ? "rgba(220, 38, 38, 0.45)"
            : "rgba(153, 27, 27, 0.42)";
          ctx.lineWidth = 1;
          ctx.stroke();
          ctx.restore();

          // 2) Crisp thin active fire-front line (~1.5–2px #DC2626 / #EF4444, no chunky orange)
          ctx.save();
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          for (const arc of frontArcPts) {
            if (arc.length < 2) continue;

            ctx.beginPath();
            ctx.moveTo(arc[0]!.x, arc[0]!.y);
            for (let i = 1; i < arc.length; i++) {
              ctx.lineTo(arc[i]!.x, arc[i]!.y);
            }

            // Soft narrow thermal aura
            ctx.strokeStyle = isSelected
              ? "rgba(239, 68, 68, 0.34)"
              : "rgba(220, 38, 38, 0.22)";
            ctx.lineWidth = isSelected ? 5.0 : 4.0;
            ctx.stroke();

            // Primary crisp active front line
            ctx.strokeStyle = isSelected ? "#EF4444" : "#DC2626";
            ctx.lineWidth = isSelected ? 2.1 : 1.65;
            ctx.stroke();
          }
          ctx.restore();
        }
      }

      // LAYER C: GPU-ACCELERATED TRANSLUCENT VOLUMETRIC SMOKE CLOUDS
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

          const origins: Array<{
            x: number;
            y: number;
            lateralBias: number;
            weight: number;
          }> = [{ x: centerPt.x, y: centerPt.y, lateralBias: 0, weight: 1.0 }];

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
              ctx.globalAlpha = Math.min(
                0.62,
                envelope * intensityScale * src.weight * 0.72
              );

              ctx.drawImage(
                smokeSprite,
                px - drawRadius,
                py - drawRadius,
                drawRadius * 2,
                drawRadius * 2
              );
            }

            if (plumePx >= 42) {
              ctx.globalAlpha = isSatellite ? 0.15 : 0.11;
              ctx.strokeStyle = isSatellite ? "#F8FAFC" : "#475569";
              ctx.lineWidth = Math.max(1.3, Math.min(3.5, plumePx * 0.018));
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

      // LAYER D: EXACT SATELLITE FRP HEAT CORES (glowing inside the organic perimeter)
      for (const item of projected) {
        const { hotspot, centerPt, pixelSpan, emberPts } = item;
        const isSelected = hotspot.id === selectedHotspotId;
        const isHighIntensity = hotspot.frp >= 35 || hotspot.confidence === "high";
        const coreSprite = isHighIntensity ? sprites.coreCrimson : sprites.coreAmber;

        // 1) Exact NASA VIIRS point coordinate nucleus (distinguishes satellite point from polygon)
        const mainCoreSize =
          hotspot.frp >= 85 ? 20 : hotspot.frp >= 35 ? 16 : 13;
        ctx.globalAlpha = 0.96;
        ctx.drawImage(
          coreSprite,
          centerPt.x - mainCoreSize / 2,
          centerPt.y - mainCoreSize / 2,
          mainCoreSize,
          mainCoreSize
        );

        // Crisp center pinpoint marker
        ctx.fillStyle = isHighIntensity ? "#FEF08A" : "#FDE68A";
        ctx.beginPath();
        ctx.arc(centerPt.x, centerPt.y, isSelected ? 2.6 : 2.0, 0, Math.PI * 2);
        ctx.fill();

        // 2) Secondary sub-pixel thermal points glowing softly inside the scar when zoomed in
        if (pixelSpan >= 10) {
          const subSize = hotspot.frp >= 60 ? 11 : 8.5;
          for (let i = 0; i < emberPts.length; i++) {
            const ep = emberPts[i]!;
            ctx.globalAlpha = 0.65 + 0.25 * Math.sin(t * 2.8 + i * 2.1);
            ctx.drawImage(
              coreSprite,
              ep.x - subSize / 2,
              ep.y - subSize / 2,
              subSize,
              subSize
            );
          }
          ctx.globalAlpha = 1;
        }

        // Crisp architectural target reticle when selected
        if (isSelected) {
          const box = Math.max(15, Math.min(34, pixelSpan * 0.58));
          const corner = 6;
          ctx.save();
          ctx.strokeStyle = isSatellite ? "#FFFFFF" : "#18181B";
          ctx.lineWidth = 1.5;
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

function MapControllers({
  location,
  selectedHotspot,
  onScaleChange,
  onZoomChange,
  onViewportCenterChange,
}: {
  location: ReferenceLocation;
  selectedHotspot: Hotspot | null;
  onScaleChange: (km: number, widthPx: number) => void;
  onZoomChange: (zoom: number) => void;
  onViewportCenterChange?: (lat: number, lon: number) => void;
}) {
  const map = useMap();

  const updateScale = () => {
    const center = map.getCenter();
    const zoom = map.getZoom();
    onZoomChange(zoom);
    onViewportCenterChange?.(center.lat, center.lng);

    const metersPerPixel =
      (40075016.686 * Math.abs(Math.cos((center.lat * Math.PI) / 180))) /
      Math.pow(2, zoom + 8);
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
        className="inline-flex items-center overflow-hidden rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] p-0.5 text-[11px] font-medium shadow-xs"
      >
        <button
          type="button"
          onClick={() => onChangeBaseLayer("map")}
          className={`rounded-xs px-2.5 py-1 transition-colors ${
            baseLayer === "map"
              ? "bg-[var(--ink-solid)] text-[var(--ink-solid-fg)]"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          Mapa
        </button>
        <button
          type="button"
          onClick={() => onChangeBaseLayer("satellite")}
          className={`rounded-xs px-2.5 py-1 transition-colors ${
            baseLayer === "satellite"
              ? "bg-[var(--ink-solid)] text-[var(--ink-solid-fg)]"
              : "text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          }`}
        >
          Satélite
        </button>
      </div>

      <div className="flex flex-col overflow-hidden rounded-md border border-[var(--border-strong)] bg-[var(--bg-surface)] shadow-xs">
        <button
          type="button"
          onClick={() => map.zoomIn()}
          aria-label="Acercar mapa"
          className="flex h-8 w-8 items-center justify-center border-b border-[var(--border-subtle)] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
        >
          <Plus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={() => map.zoomOut()}
          aria-label="Alejar mapa"
          className="flex h-8 w-8 items-center justify-center border-b border-[var(--border-subtle)] text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
        >
          <Minus className="h-3.5 w-3.5" />
        </button>
        <button
          type="button"
          onClick={onRequestGps}
          title="Centrar en mi ubicación GPS"
          aria-label="Usar mi ubicación"
          className="flex h-8 w-8 items-center justify-center text-[var(--text-primary)] transition-colors hover:bg-[var(--bg-hover)]"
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
  isDark,
}: WildfireMapProps) {
  const [scaleInfo, setScaleInfo] = useState({ km: 10, widthPx: 86 });
  const [currentZoom, setCurrentZoom] = useState(9);
  const isSatellite = baseLayer === "satellite";
  // Both Satellite and Dark-Mode Mapa use high-contrast light atmospheric overlays & dark city pills
  const isDarkCanvas = isSatellite || isDark;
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

  // Ambient primary communes: clean high-contrast labels on Satellite (no Esri overlay collision)
  const ambientCommunes = useMemo(() => {
    const shownIds = new Set(urbanPolygons.map((u) => u.locality.id));
    return COMMUNES.filter((c) => !shownIds.has(c.id));
  }, [urbanPolygons]);

  return (
    <div
      className={`relative h-full w-full ${
        isSatellite ? "vigia-map-satellite" : "vigia-map-editorial"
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

        <MapControllers
          location={location}
          selectedHotspot={selectedHotspot}
          onScaleChange={(km, widthPx) => setScaleInfo({ km, widthPx })}
          onZoomChange={setCurrentZoom}
          onViewportCenterChange={onViewportCenterChange}
        />

        <FireAtmosphereCanvas
          spreadItems={spreadItems}
          selectedHotspotId={selectedHotspotId}
          weather={weather}
          showSmoke={showSmoke}
          showWindFlow={showWindFlow}
          isSatellite={isDarkCanvas}
        />

        {/* URBAN PERIMETER POLYGONS + HIGH-CONTRAST MICRO-LABELS (rendered in markerPane z-600 ABOVE smoke) */}
        {urbanPolygons.map(({ locality, impact, coords }) => {
          const isDirect = impact?.exposure === "direct";
          const isSmoke = impact?.exposure === "smoke";

          const strokeColor = isDarkCanvas
            ? isDirect
              ? "#F87171"
              : "#E4E4E7"
            : isDirect
            ? "#C93B2B"
            : isSmoke
            ? "#52525B"
            : "#71717A";

          const fillColor = isDarkCanvas
            ? isDirect
              ? "#EF4444"
              : "#FFFFFF"
            : isDirect
            ? "#DC2626"
            : "#71717A";

          const subLabel = isDirect
            ? `INTERFAZ · ${formatEtaEs(impact.frontEtaMinutes)}`
            : isSmoke
            ? `HUMO · ${formatEtaEs(impact.smokeEtaMinutes)}`
            : null;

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
                  weight: isDirect ? 1.6 : 1.2,
                  opacity: isDirect ? 0.9 : 0.72,
                  dashArray: "4 3",
                  fillColor,
                  fillOpacity: isDirect ? 0.14 : isDarkCanvas ? 0.1 : 0.06,
                }}
                eventHandlers={
                  srcHotspot
                    ? { click: () => onSelectHotspot(srcHotspot) }
                    : undefined
                }
              />
              <Marker
                position={[locality.lat, locality.lon]}
                zIndexOffset={isDirect ? 900 : 750}
                icon={createUrbanLabelIcon(locality, subLabel, isDarkCanvas, isDirect)}
                eventHandlers={
                  srcHotspot
                    ? { click: () => onSelectHotspot(srcHotspot) }
                    : undefined
                }
              />
            </Fragment>
          );
        })}

        {/* Progressive cartographic labeling for all 32 communes (anchor cities at regional zoom, all 32 at z >= 10) */}
        {ambientCommunes.map((c) => {
          const showSatLabel =
            isSatellite && (currentZoom >= 10 || REGIONAL_ANCHOR_IDS.has(c.id));

          if (showSatLabel) {
            return (
              <Marker
                key={`ambient-sat-${c.id}`}
                position={[c.lat, c.lon]}
                zIndexOffset={500}
                interactive={false}
                icon={createUrbanLabelIcon(c, null, true, false)}
              />
            );
          }

          return (
            <CircleMarker
              key={`ambient-dot-${c.id}`}
              center={[c.lat, c.lon]}
              radius={2.4}
              pathOptions={{
                color: isDarkCanvas ? "#E4E4E7" : "#3F3F46",
                weight: 1,
                fillColor: isDarkCanvas ? "#141619" : "#FAFAF7",
                fillOpacity: 0.9,
              }}
            >
              <Tooltip direction="top" offset={[0, -4]}>
                <span>
                  {c.name} ({c.province})
                </span>
              </Tooltip>
            </CircleMarker>
          );
        })}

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

        {/* Lightweight O(1) Click & Hover Targets on exact satellite hotspot coords */}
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
                    {hotspot.zoneHint ?? `Foco ${intensity.label}`} ·{" "}
                    <span className="font-mono">
                      {formatNumberCL(hotspot.frp, 0)} MW
                    </span>
                  </div>
                  <div className="font-mono text-[10px] text-zinc-300 tabular-nums">
                    {intensity.label} · avance {bearingToShortCardinal(model.downwindDeg)} ~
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
      <div className="pointer-events-none absolute bottom-4 left-4 z-[430] hidden items-center gap-2.5 rounded-md border border-[var(--border-subtle)] bg-[var(--bg-surface)]/95 px-2.5 py-1.5 shadow-xs lg:flex">
        <div className="flex flex-col">
          <div className="flex justify-between font-mono text-[9px] font-medium text-[var(--text-secondary)] tabular-nums">
            <span>0</span>
            <span>{formatNumberCL(scaleInfo.km / 2, scaleInfo.km < 2 ? 1 : 0)}</span>
            <span>{formatNumberCL(scaleInfo.km, scaleInfo.km < 2 ? 1 : 0)} km</span>
          </div>
          <div
            className="mt-0.5 flex h-1.5 border-x border-b border-[var(--ink-solid)]"
            style={{ width: `${scaleInfo.widthPx}px` }}
          >
            <div className="w-1/2 bg-[var(--ink-solid)]" />
            <div className="w-1/2 bg-[var(--bg-surface)]" />
          </div>
        </div>

        <div className="flex flex-col items-center border-l border-[var(--border-subtle)] pl-2 leading-none">
          <span className="font-mono text-[8.5px] font-semibold text-[var(--text-secondary)]">
            N
          </span>
          <svg
            viewBox="0 0 12 14"
            className="mt-0.5 h-3 w-2.5 text-[var(--text-primary)]"
            aria-hidden="true"
          >
            <path d="M6 1 L10.5 12 L6 9.5 L1.5 12 Z" fill="currentColor" />
          </svg>
        </div>
      </div>
    </div>
  );
}

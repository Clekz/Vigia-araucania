import {
  bearing,
  booleanPointInPolygon,
  destination,
  distance,
  point,
  polygon,
} from "@turf/turf";
import { ARAUCANIA_LOCALITIES, COMMUNES } from "./communes";
import type {
  CityExposureLevel,
  CityImpact,
  Commune,
  ConfidenceLevel,
  DetailedSpreadModel,
  Hotspot,
  WeatherData,
} from "./types";

const CARDINALS_ES = [
  "Norte",
  "Noreste",
  "Este",
  "Sureste",
  "Sur",
  "Suroeste",
  "Oeste",
  "Noroeste",
] as const;

const CARDINALS_SHORT = ["N", "NE", "E", "SE", "S", "SO", "O", "NO"] as const;

export function normalizeDegrees(deg: number): number {
  return ((deg % 360) + 360) % 360;
}

/**
 * Open-Meteo returns wind direction as meteorological azimuth (FROM where the wind blows).
 * Smoke and fire advance downwind: (windDirection + 180) % 360.
 */
export function getDownwindDirection(windFromDeg: number): number {
  return normalizeDegrees(windFromDeg + 180);
}

export function calculateDistanceKm(
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number
): number {
  const km = distance(point([fromLon, fromLat]), point([toLon, toLat]), {
    units: "kilometers",
  });
  return Math.round(km * 10) / 10;
}

export function calculateBearingDeg(
  fromLat: number,
  fromLon: number,
  toLat: number,
  toLon: number
): number {
  const b = bearing(point([fromLon, fromLat]), point([toLon, toLat]));
  return normalizeDegrees(b);
}

export function bearingToCardinal(deg: number): string {
  const idx = Math.round(normalizeDegrees(deg) / 45) % 8;
  return CARDINALS_ES[idx] ?? "Norte";
}

export function bearingToShortCardinal(deg: number): string {
  const idx = Math.round(normalizeDegrees(deg) / 45) % 8;
  return CARDINALS_SHORT[idx] ?? "N";
}

/** Deterministic string hash for reproducible organic burn shapes & urban outlines */
function hashString(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) / 4294967295;
}

function offsetGeodesic(
  originLonLat: [number, number],
  downwindDeg: number,
  forwardKm: number,
  lateralKm: number
): [number, number] {
  const origin = point(originLonLat);
  const along =
    forwardKm === 0
      ? origin
      : destination(
          origin,
          Math.abs(forwardKm),
          forwardKm >= 0 ? downwindDeg : normalizeDegrees(downwindDeg + 180),
          { units: "kilometers" }
        );

  if (lateralKm === 0) {
    const [lon, lat] = along.geometry.coordinates;
    return [lat!, lon!];
  }

  const perpDeg = normalizeDegrees(downwindDeg + (lateralKm >= 0 ? 90 : -90));
  const finalPt = destination(along, Math.abs(lateralKm), perpDeg, {
    units: "kilometers",
  });
  const [lon, lat] = finalPt.geometry.coordinates;
  return [lat!, lon!];
}

/**
 * Generates an organic, natural wildfire perimeter using multi-octave deterministic
 * angular noise seeded by hotspot.id, elongated downwind into irregular advancing tongues
 * (avoiding smooth pill/oval shapes), plus extracts the advancing active flame-front rim
 * and interior satellite/thermal hot points.
 */
function buildOrganicFireGeometry(
  id: string,
  lat: number,
  lon: number,
  downwindDeg: number,
  headKm: number,
  backKm: number,
  flankHalfWidthKm: number,
  frp: number
): {
  perimeter: [number, number][];
  activeFrontEdges: [number, number][][];
  interiorEmbers: [number, number][];
} {
  const s1 = hashString(id) * Math.PI * 2;
  const s2 = hashString(`${id}-b`) * Math.PI * 2;
  const s3 = hashString(`${id}-c`) * Math.PI * 2;
  const s4 = hashString(`${id}-d`) * Math.PI * 2;
  const origin: [number, number] = [lon, lat];

  const a = (headKm + backKm) / 2;
  const centerShift = headKm - a;
  const b = flankHalfWidthKm;
  const steps = 64;

  // Deterministic lobe peak angles on the downwind arc to create realistic advancing fire fingers
  const fingerAngle1 = (hashString(`${id}-f1`) - 0.5) * 0.95; // within +-27 deg of downwind head
  const fingerAngle2 = (hashString(`${id}-f2`) - 0.5) * 1.45; // secondary flank tongue

  const rawPoints: Array<{ coord: [number, number]; theta: number }> = [];

  for (let i = 0; i < steps; i++) {
    const theta = (2 * Math.PI * i) / steps;

    // 4-octave deterministic angular noise (strong organic irregularity + natural bays/inlets)
    const n1 = 0.24 * Math.sin(theta * 2 + s1);
    const n2 = 0.18 * Math.cos(theta * 3 + s2);
    const n3 = 0.13 * Math.sin(theta * 5 + s3);
    const n4 = 0.08 * Math.cos(theta * 9 + s4);

    // Localized angular finger projections downwind (gaussian bumps along theta)
    const angDiff1 = Math.atan2(
      Math.sin(theta - fingerAngle1),
      Math.cos(theta - fingerAngle1)
    );
    const angDiff2 = Math.atan2(
      Math.sin(theta - fingerAngle2),
      Math.cos(theta - fingerAngle2)
    );
    const finger1 = 0.28 * Math.exp(-(angDiff1 * angDiff1) / 0.14);
    const finger2 = 0.19 * Math.exp(-(angDiff2 * angDiff2) / 0.11);

    // Slight pinch on flanks/tail to break oval symmetry cleanly
    const radialMod = Math.max(0.52, 0.96 + n1 + n2 + n3 + n4 + finger1 + finger2);

    // Downwind shear asymmetry (head stretches forward organically, tail stays irregular & tight)
    const cosT = Math.cos(theta);
    const sinT = Math.sin(theta);
    const forwardScale = cosT >= 0 ? 1.05 : 0.88;
    const lateralSkew = 0.12 * Math.sin(s1) * Math.max(0, cosT) * headKm;

    const forward = centerShift + a * cosT * forwardScale * radialMod;
    const lateral = b * sinT * radialMod + lateralSkew;

    rawPoints.push({
      coord: offsetGeodesic(origin, downwindDeg, forward, lateral),
      theta,
    });
  }

  const perimeter = rawPoints.map((p) => p.coord);
  if (perimeter.length > 0) {
    perimeter.push(perimeter[0]!);
  }

  // Advancing active flame-front rim (downwind head + leading flanks: ~210° arc)
  const mainFront: [number, number][] = [];
  const startIdx = Math.floor((steps * 255) / 360);
  const count = Math.floor((steps * 210) / 360);
  for (let k = 0; k <= count; k++) {
    const pt = rawPoints[(startIdx + k) % steps];
    if (pt) mainFront.push(pt.coord);
  }

  const activeFrontEdges: [number, number][][] = [mainFront];
  if (frp >= 45) {
    const flankPocket: [number, number][] = [];
    const pocketStart = Math.floor(steps * 0.42);
    for (let k = 0; k <= 9; k++) {
      const pt = rawPoints[(pocketStart + k) % steps];
      if (pt) flankPocket.push(pt.coord);
    }
    if (flankPocket.length >= 3) {
      activeFrontEdges.push(flankPocket);
    }
  }

  // Interior sub-pixel thermal detections distributed organically inside the burned scar
  const emberCount = frp >= 85 ? 6 : frp >= 35 ? 4 : 2;
  const interiorEmbers: [number, number][] = [];
  for (let i = 0; i < emberCount; i++) {
    const r1 = hashString(`${id}-e1-${i}`);
    const r2 = hashString(`${id}-e2-${i}`);
    const angle = (r1 - 0.5) * Math.PI * 1.4; // concentrated closer to advancing half
    const radFrac = 0.18 + r2 * 0.56;
    const fwd = centerShift + a * Math.cos(angle) * radFrac;
    const latOff = b * Math.sin(angle) * radFrac;
    interiorEmbers.push(offsetGeodesic(origin, downwindDeg, fwd, latOff));
  }

  return { perimeter, activeFrontEdges, interiorEmbers };
}

/**
 * Generates an aerodynamic teardrop/Gaussian dispersion plume polygon for geometric
 * intersection checks and subtle light-map dispersion rendering.
 */
function buildAerodynamicPlume(
  lat: number,
  lon: number,
  downwindDeg: number,
  lengthKm: number,
  backMarginKm: number,
  maxHalfWidthKm: number
): [number, number][] {
  const origin: [number, number] = [lon, lat];
  const coords: [number, number][] = [];

  const widthAt = (u: number): number => {
    const nose = Math.pow(Math.max(0, 1 - u), 0.45);
    const growth = 0.22 + 0.92 * Math.pow(u, 0.62);
    return maxHalfWidthKm * Math.min(1, growth * nose * 1.32);
  };

  coords.push(offsetGeodesic(origin, downwindDeg, -backMarginKm, 0));

  const sideSteps = 12;
  for (let i = 0; i <= sideSteps; i++) {
    const u = i / sideSteps;
    const fwd = -backMarginKm * 0.4 + u * (lengthKm + backMarginKm * 0.4);
    coords.push(offsetGeodesic(origin, downwindDeg, fwd, widthAt(u)));
  }

  const tipArcSteps = 5;
  for (let i = 1; i < tipArcSteps; i++) {
    const frac = i / tipArcSteps;
    const angle = Math.PI / 2 - frac * Math.PI;
    const fwd = lengthKm - maxHalfWidthKm * 0.14 + Math.cos(angle) * maxHalfWidthKm * 0.18;
    const latOffset = Math.sin(angle) * widthAt(0.95);
    coords.push(offsetGeodesic(origin, downwindDeg, fwd, latOffset));
  }

  for (let i = sideSteps; i >= 0; i--) {
    const u = i / sideSteps;
    const fwd = -backMarginKm * 0.4 + u * (lengthKm + backMarginKm * 0.4);
    coords.push(offsetGeodesic(origin, downwindDeg, fwd, -widthAt(u)));
  }

  coords.push(coords[0]!);
  return coords;
}

/**
 * Generates a realistic multi-sided urban perimeter polygon around a city's center
 * (replacing generic circular outlines with structured architectural urban footprints).
 */
export function buildUrbanPerimeterPolygon(locality: Commune): [number, number][] {
  const seed = hashString(`urban-${locality.id}`) * Math.PI * 2;
  const center = point([locality.lon, locality.lat]);
  const vertices = 14;
  const coords: [number, number][] = [];

  for (let i = 0; i < vertices; i++) {
    const deg = (360 * i) / vertices;
    const rad = (deg * Math.PI) / 180;
    // Irregular polygonal footprint resembling real urban grid expansion along valleys/roads
    const mod =
      0.84 +
      0.22 * Math.sin(rad * 2 + seed) +
      0.14 * Math.cos(rad * 3 + seed * 1.4) +
      0.08 * Math.sin(rad * 5 + seed * 0.7);
    const rKm = locality.urbanRadiusKm * mod;
    const dest = destination(center, rKm, deg, { units: "kilometers" });
    const [dLon, dLat] = dest.geometry.coordinates;
    coords.push([dLat!, dLon!]);
  }
  if (coords.length > 0) coords.push(coords[0]!);
  return coords;
}

function toGeoJsonRing(latLonCoords: [number, number][]): [number, number][] {
  const ring = latLonCoords.map(([lat, lon]) => [lon, lat] as [number, number]);
  if (ring.length > 0) {
    const first = ring[0]!;
    const last = ring[ring.length - 1]!;
    if (first[0] !== last[0] || first[1] !== last[1]) {
      ring.push([first[0], first[1]]);
    }
  }
  return ring;
}

function localityIntersectsPolygon(
  locality: Commune,
  polyCoords: [number, number][]
): boolean {
  if (polyCoords.length < 4) return false;
  const poly = polygon([toGeoJsonRing(polyCoords)]);

  if (booleanPointInPolygon(point([locality.lon, locality.lat]), poly)) {
    return true;
  }

  const center = point([locality.lon, locality.lat]);
  for (let deg = 0; deg < 360; deg += 45) {
    const edgePt = destination(center, locality.urbanRadiusKm, deg, {
      units: "kilometers",
    });
    if (booleanPointInPolygon(edgePt, poly)) {
      return true;
    }
  }
  return false;
}

/**
 * Full wildfire & smoke propagation model with organic fire fronts and city-perimeter analysis.
 */
export function computeDetailedSpreadModel(
  hotspot: Hotspot,
  weather: WeatherData | null,
  fallbackWindFromDeg = 315,
  fallbackWindSpeedKmh = 18
): DetailedSpreadModel {
  const windFromDeg = weather?.windDirection ?? fallbackWindFromDeg;
  const windSpeed = Math.max(0, weather?.windSpeed ?? fallbackWindSpeedKmh);
  const temperature = weather?.temperature ?? 24;
  const humidity = weather?.humidity ?? 45;

  const downwindDeg = getDownwindDirection(windFromDeg);

  const tempFactor = Math.max(0.75, Math.min(1.35, 0.8 + (temperature - 15) * 0.024));
  const humidityFactor = Math.max(0.7, Math.min(1.45, 1.48 - humidity * 0.011));
  const drynessIndex = tempFactor * humidityFactor;

  let fuelDrynessLabel: DetailedSpreadModel["fuelDrynessLabel"] = "Normal";
  if (humidity <= 25 && temperature >= 30) {
    fuelDrynessLabel = "Muy seco";
  } else if (humidity <= 38 || temperature >= 28) {
    fuelDrynessLabel = "Seco";
  } else if (humidity >= 68) {
    fuelDrynessLabel = "Húmedo";
  }

  const frpLog = Math.log10(Math.max(1, hotspot.frp) + 1);
  const intensityScale = Math.min(1.15, Math.max(0.32, Math.pow(hotspot.frp / 40, 0.35)));

  const rawSmokeKm =
    (1.6 + windSpeed * 0.16 + frpLog * 2.2) * Math.min(1.1, 0.55 + intensityScale * 0.5);
  const smokeReachKm = Math.round(Math.min(14, Math.max(2, rawSmokeKm)) * 10) / 10;

  const emberReachKm =
    Math.round(
      Math.min(7.2, Math.max(0.7, smokeReachKm * (0.32 + drynessIndex * 0.08) * intensityScale)) *
        10
    ) / 10;

  const fireHeadKm =
    Math.round(
      Math.min(
        3.1,
        Math.max(0.4, (0.35 + frpLog * 0.48 + windSpeed * 0.026 * drynessIndex) * intensityScale)
      ) * 100
    ) / 100;
  const fireBackKm = Math.round(Math.min(0.6, Math.max(0.18, fireHeadKm * 0.28)) * 100) / 100;

  const lengthToBreadthRatio =
    Math.round(Math.min(3.6, Math.max(1.35, 1.2 + windSpeed * 0.045)) * 10) / 10;
  const fireFlankHalfWidthKm = (fireHeadKm + fireBackKm) / (2 * lengthToBreadthRatio);

  const smokeMaxHalfWidthKm = Math.max(0.65, smokeReachKm * 0.315);
  const emberMaxHalfWidthKm = Math.max(0.42, emberReachKm * 0.25);

  const organicFire = buildOrganicFireGeometry(
    hotspot.id,
    hotspot.lat,
    hotspot.lon,
    downwindDeg,
    fireHeadKm,
    fireBackKm,
    fireFlankHalfWidthKm,
    hotspot.frp
  );

  const emberZonePolygon = buildAerodynamicPlume(
    hotspot.lat,
    hotspot.lon,
    downwindDeg,
    emberReachKm,
    fireBackKm * 1.1,
    emberMaxHalfWidthKm
  );

  const smokePlumePolygon = buildAerodynamicPlume(
    hotspot.lat,
    hotspot.lon,
    downwindDeg,
    smokeReachKm,
    fireBackKm * 1.25,
    smokeMaxHalfWidthKm
  );

  const origin: [number, number] = [hotspot.lon, hotspot.lat];
  const centerline: [number, number][] = [];
  for (let i = 0; i <= 5; i++) {
    centerline.push(offsetGeodesic(origin, downwindDeg, (smokeReachKm * i) / 5, 0));
  }

  const rawSpreadKmh =
    (0.28 + windSpeed * 0.045) * drynessIndex * (0.72 + frpLog * 0.28);
  const estimatedSpreadKmh = Math.round(Math.min(4.8, Math.max(0.2, rawSpreadKmh)) * 10) / 10;
  const estimatedSpreadMMin = Math.round((estimatedSpreadKmh * 1000) / 60);
  const smokeSpeedKmh = Math.round(Math.max(8, windSpeed * 0.88) * 10) / 10;

  const impactedCities: CityImpact[] = [];
  const isSignificantFire = hotspot.frp >= 12 && hotspot.confidence !== "low";

  for (const locality of ARAUCANIA_LOCALITIES) {
    const distKm = calculateDistanceKm(
      hotspot.lat,
      hotspot.lon,
      locality.lat,
      locality.lon
    );
    if (distKm > smokeReachKm + locality.urbanRadiusKm + 2.5) continue;

    let exposure: CityExposureLevel | null = null;
    if (
      isSignificantFire &&
      (localityIntersectsPolygon(locality, organicFire.perimeter) ||
        localityIntersectsPolygon(locality, emberZonePolygon))
    ) {
      exposure = "direct";
    } else if (localityIntersectsPolygon(locality, smokePlumePolygon)) {
      exposure = "smoke";
    } else if (distKm <= Math.max(4.5, locality.urbanRadiusKm + 2.5) && hotspot.frp >= 18) {
      exposure = "nearby";
    }

    if (!exposure) continue;

    const effectiveDist = Math.max(0.3, distKm - locality.urbanRadiusKm * 0.6);
    const smokeEtaMinutes =
      exposure === "nearby"
        ? null
        : Math.max(5, Math.round((effectiveDist / smokeSpeedKmh) * 60));
    const frontEtaMinutes =
      exposure === "direct"
        ? Math.max(10, Math.round((effectiveDist / estimatedSpreadKmh) * 60))
        : null;

    const bearingDeg = calculateBearingDeg(
      hotspot.lat,
      hotspot.lon,
      locality.lat,
      locality.lon
    );

    impactedCities.push({
      locality,
      exposure,
      distanceKm: distKm,
      bearingFromHotspot: bearingToCardinal(bearingDeg),
      smokeEtaMinutes,
      frontEtaMinutes,
      sourceHotspotId: hotspot.id,
      sourceFrp: hotspot.frp,
    });
  }

  const severityOrder: Record<CityExposureLevel, number> = {
    direct: 0,
    smoke: 1,
    nearby: 2,
  };
  impactedCities.sort(
    (a, b) =>
      severityOrder[a.exposure] - severityOrder[b.exposure] ||
      a.distanceKm - b.distanceKm
  );

  return {
    downwindDeg,
    fireFrontPolygon: organicFire.perimeter,
    activeFrontEdges: organicFire.activeFrontEdges,
    interiorEmbers: organicFire.interiorEmbers,
    emberZonePolygon,
    smokePlumePolygon,
    centerline,
    fireHeadKm,
    emberReachKm,
    smokeReachKm,
    estimatedSpreadKmh,
    estimatedSpreadMMin,
    smokeSpeedKmh,
    fuelDrynessLabel,
    lengthToBreadthRatio,
    impactedCities,
  };
}

export function aggregateCityImpacts(
  modelsByHotspot: Array<{ hotspot: Hotspot; model: DetailedSpreadModel }>
): CityImpact[] {
  const severityRank: Record<CityExposureLevel, number> = {
    direct: 0,
    smoke: 1,
    nearby: 2,
  };
  const byCity = new Map<string, CityImpact>();

  for (const { model } of modelsByHotspot) {
    for (const impact of model.impactedCities) {
      const existing = byCity.get(impact.locality.id);
      if (
        !existing ||
        severityRank[impact.exposure] < severityRank[existing.exposure] ||
        (severityRank[impact.exposure] === severityRank[existing.exposure] &&
          impact.distanceKm < existing.distanceKm)
      ) {
        byCity.set(impact.locality.id, impact);
      }
    }
  }

  return Array.from(byCity.values()).sort(
    (a, b) =>
      severityRank[a.exposure] - severityRank[b.exposure] ||
      a.distanceKm - b.distanceKm
  );
}

export function formatEtaEs(minutes: number | null): string {
  if (minutes === null) return "Preventivo";
  if (minutes < 60) return `~${minutes} min`;
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  return m >= 10 ? `~${h} h ${m} min` : `~${h} h`;
}

export function formatCoordsDMS(lat: number, lon: number): string {
  const fmt = (val: number, pos: string, neg: string) => {
    const dir = val >= 0 ? pos : neg;
    const abs = Math.abs(val);
    const d = Math.floor(abs);
    const mFloat = (abs - d) * 60;
    const m = Math.floor(mFloat);
    const s = Math.round((mFloat - m) * 60);
    return `${d}°${String(m).padStart(2, "0")}'${String(s).padStart(2, "0")}"${dir}`;
  };
  return `${fmt(lat, "N", "S")} · ${fmt(lon, "E", "O")}`;
}

export function findNearestCommune(
  lat: number,
  lon: number
): { commune: Commune; distanceKm: number; cardinal: string } {
  let nearest = COMMUNES[0]!;
  let minKm = Number.POSITIVE_INFINITY;

  for (const c of COMMUNES) {
    const d = calculateDistanceKm(c.lat, c.lon, lat, lon);
    if (d < minKm) {
      minKm = d;
      nearest = c;
    }
  }

  const deg = calculateBearingDeg(nearest.lat, nearest.lon, lat, lon);
  return {
    commune: nearest,
    distanceKm: minKm,
    cardinal: bearingToCardinal(deg),
  };
}

export interface IntensityDescription {
  label: "Baja" | "Moderada" | "Alta" | "Extrema";
  dotColor: string;
  textColor: string;
}

export function describeIntensity(
  frp: number,
  confidence: ConfidenceLevel
): IntensityDescription {
  if (frp >= 85) {
    return {
      label: "Extrema",
      dotColor: "#DC2626",
      textColor: "text-[var(--fire-text)]",
    };
  }
  if (frp >= 35) {
    return {
      label: "Alta",
      dotColor: "#EF4444",
      textColor: "text-[var(--fire-text)]",
    };
  }
  if (frp >= 12 || confidence === "high") {
    return {
      label: "Moderada",
      dotColor: "#D97706",
      textColor: "text-[#D97706]",
    };
  }
  return {
    label: "Baja",
    dotColor: "#EAB308",
    textColor: "text-[#CA8A04]",
  };
}

export function confidenceLabelEs(confidence: ConfidenceLevel): string {
  switch (confidence) {
    case "high":
      return "Alta";
    case "nominal":
      return "Nominal";
    case "low":
      return "Baja";
  }
}

export function formatNumberCL(value: number, decimals = 1): string {
  return value.toLocaleString("es-CL", {
    minimumFractionDigits: decimals,
    maximumFractionDigits: decimals,
  });
}

export function formatChileTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return isoTimestamp;

  return new Intl.DateTimeFormat("es-CL", {
    timeZone: "America/Santiago",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatChileDateTime(isoTimestamp: string): string {
  const date = new Date(isoTimestamp);
  if (Number.isNaN(date.getTime())) return isoTimestamp;

  return new Intl.DateTimeFormat("es-CL", {
    timeZone: "America/Santiago",
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
    hour12: false,
  }).format(date);
}

export function formatRelativeTimeEs(isoTimestamp: string, nowMs = Date.now()): string {
  const dateMs = new Date(isoTimestamp).getTime();
  if (Number.isNaN(dateMs)) return "recientemente";

  const diffMin = Math.max(0, Math.round((nowMs - dateMs) / 60000));
  if (diffMin < 1) return "Hace <1 min";
  if (diffMin < 60) return `Hace ${diffMin} min`;
  const hours = Math.floor(diffMin / 60);
  const remMin = diffMin % 60;
  if (hours < 24) {
    return remMin > 0 ? `Hace ${hours}h ${remMin}m` : `Hace ${hours}h`;
  }
  const days = Math.floor(hours / 24);
  return days === 1 ? "Hace 1 día" : `Hace ${days} días`;
}

export function toChileIsoString(date: Date): string {
  const parts = new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/Santiago",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit",
    hour12: false,
    timeZoneName: "shortOffset",
  }).formatToParts(date);

  const get = (type: string) => parts.find((p) => p.type === type)?.value ?? "00";
  const year = get("year");
  const month = get("month");
  const day = get("day");
  const hour = get("hour") === "24" ? "00" : get("hour");
  const minute = get("minute");
  const second = get("second");
  const tzName = get("timeZoneName");

  const offsetMatch = /GMT([+-])(\d{1,2})(?::?(\d{2}))?/.exec(tzName);
  let offset = "-03:00";
  if (offsetMatch) {
    const sign = offsetMatch[1] ?? "-";
    const hh = (offsetMatch[2] ?? "3").padStart(2, "0");
    const mm = (offsetMatch[3] ?? "00").padStart(2, "0");
    offset = `${sign}${hh}:${mm}`;
  }

  return `${year}-${month}-${day}T${hour}:${minute}:${second}${offset}`;
}

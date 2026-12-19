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

/**
 * Helper: offsets an origin point by (forwardKm along downwindDeg, lateralKm perpendicular right)
 * using Turf geodesic destination calls.
 */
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
 * Generates a realistic elliptical wildfire perimeter (Anderson/Rothermel style):
 * fast head downwind, moderate flanks, slow backing fire upwind.
 */
function buildAsymmetricFireEllipse(
  lat: number,
  lon: number,
  downwindDeg: number,
  headKm: number,
  backKm: number,
  flankHalfWidthKm: number,
  steps = 28
): [number, number][] {
  const origin: [number, number] = [lon, lat];
  const a = (headKm + backKm) / 2;
  const centerShift = headKm - a; // Shifts ellipse center downwind
  const b = flankHalfWidthKm;

  const coords: [number, number][] = [];
  for (let i = 0; i <= steps; i++) {
    const theta = (2 * Math.PI * i) / steps;
    const forward = centerShift + a * Math.cos(theta);
    const lateral = b * Math.sin(theta);
    coords.push(offsetGeodesic(origin, downwindDeg, forward, lateral));
  }
  return coords;
}

/**
 * Generates an aerodynamic teardrop/Gaussian dispersion plume polygon:
 * narrower near the ignition source, widening smoothly along the downwind corridor,
 * with a softly rounded leading front (not a sharp flat triangle).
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

  // Smooth profile width(u) for u in [0..1] along downwind axis
  // Peaks around u=0.72 and rounds smoothly to 0 at u=1.0
  const widthAt = (u: number): number => {
    const nose = Math.pow(Math.max(0, 1 - u), 0.45);
    const growth = 0.22 + 0.92 * Math.pow(u, 0.62);
    return maxHalfWidthKm * Math.min(1, growth * nose * 1.32);
  };

  // Start slightly behind origin (upwind heel)
  coords.push(offsetGeodesic(origin, downwindDeg, -backMarginKm, 0));

  // Right flank going downwind
  const sideSteps = 12;
  for (let i = 0; i <= sideSteps; i++) {
    const u = i / sideSteps;
    const fwd = -backMarginKm * 0.4 + u * (lengthKm + backMarginKm * 0.4);
    const w = widthAt(u);
    coords.push(offsetGeodesic(origin, downwindDeg, fwd, w));
  }

  // Smooth rounded leading nose at tip
  const tipArcSteps = 5;
  for (let i = 1; i < tipArcSteps; i++) {
    const frac = i / tipArcSteps; // 0..1 from right to left
    const angle = Math.PI / 2 - frac * Math.PI;
    const fwd = lengthKm - maxHalfWidthKm * 0.14 + Math.cos(angle) * maxHalfWidthKm * 0.18;
    const latOffset = Math.sin(angle) * widthAt(0.95);
    coords.push(offsetGeodesic(origin, downwindDeg, fwd, latOffset));
  }

  // Left flank returning upwind
  for (let i = sideSteps; i >= 0; i--) {
    const u = i / sideSteps;
    const fwd = -backMarginKm * 0.4 + u * (lengthKm + backMarginKm * 0.4);
    const w = widthAt(u);
    coords.push(offsetGeodesic(origin, downwindDeg, fwd, -w));
  }

  coords.push(coords[0]!);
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

/**
 * Checks whether a city (represented by its center + urban perimeter ring) intersects
 * a GeoJSON polygon. This makes the model adapt to city sizes (e.g. Temuco vs Lumaco).
 */
function localityIntersectsPolygon(
  locality: Commune,
  polyCoords: [number, number][]
): boolean {
  if (polyCoords.length < 4) return false;
  const poly = polygon([toGeoJsonRing(polyCoords)]);

  // Check city center
  if (booleanPointInPolygon(point([locality.lon, locality.lat]), poly)) {
    return true;
  }

  // Check 8 urban perimeter boundary points around the city's urbanRadiusKm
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
 * Backwards-compatible wrapper for simple smoke cone callers.
 */
export function computeSmokeConePolygon(
  lat: number,
  lon: number,
  windFromDeg: number,
  windSpeedKmh: number,
  frp: number
): { positions: [number, number][]; lengthKm: number; downwindDeg: number } {
  const model = computeDetailedSpreadModel(
    {
      id: "tmp",
      lat,
      lon,
      frp,
      confidence: "nominal",
      acqDate: "",
      acqTime: "",
      timestamp: "",
      satellite: "",
    },
    null,
    windFromDeg,
    windSpeedKmh
  );
  return {
    positions: model.smokePlumePolygon,
    lengthKm: model.smokeReachKm,
    downwindDeg: model.downwindDeg,
  };
}

/**
 * Computes a 3-tier aerodynamic wildfire & smoke propagation model adapted to local weather
 * and geometrically evaluated against Araucanía cities and localities.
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

  // Fuel dryness multiplier derived from temperature & relative humidity
  const tempFactor = Math.max(0.75, Math.min(1.35, 0.8 + (temperature - 15) * 0.024));
  const humidityFactor = Math.max(0.7, Math.min(1.45, 1.48 - humidity * 0.011));
  const drynessIndex = tempFactor * humidityFactor;

  let fuelDrynessLabel: DetailedSpreadModel["fuelDrynessLabel"] = "Normal";
  if (humidity <= 25 && temperature >= 30) {
    fuelDrynessLabel = "Muy seco (Crítico)";
  } else if (humidity <= 38 || temperature >= 28) {
    fuelDrynessLabel = "Seco";
  } else if (humidity >= 68) {
    fuelDrynessLabel = "Húmedo";
  }

  // Intensity factor from FRP (MW): small anomalies (<10 MW) produce compact plumes,
  // while high-energy wildfires (35-140+ MW) project long ember & smoke corridors.
  const frpLog = Math.log10(Math.max(1, hotspot.frp) + 1); // ~0.3 to ~2.2
  const intensityScale = Math.min(1.15, Math.max(0.32, Math.pow(hotspot.frp / 40, 0.35)));

  // Outer smoke dispersion plume strictly bounded between 2 km and 14 km
  const rawSmokeKm = (1.6 + windSpeed * 0.16 + frpLog * 2.2) * Math.min(1.1, 0.55 + intensityScale * 0.5);
  const smokeReachKm = Math.round(Math.min(14, Math.max(2, rawSmokeKm)) * 10) / 10;

  // Mid ember / dense smoke corridor (scales strongly with FRP + dryness)
  const emberReachKm =
    Math.round(
      Math.min(7.2, Math.max(0.7, smokeReachKm * (0.32 + drynessIndex * 0.08) * intensityScale)) * 10
    ) / 10;

  // Active elliptical fire head (0.35 km - 2.9 km)
  const fireHeadKm =
    Math.round(
      Math.min(
        2.9,
        Math.max(0.35, (0.3 + frpLog * 0.42 + windSpeed * 0.025 * drynessIndex) * intensityScale)
      ) * 100
    ) / 100;
  const fireBackKm = Math.round(Math.min(0.42, Math.max(0.14, fireHeadKm * 0.22)) * 100) / 100;

  // Length-to-Breadth ratio grows with wind speed (stronger wind => narrower, more elongated fire)
  const lengthToBreadthRatio =
    Math.round(Math.min(4.2, Math.max(1.35, 1.2 + windSpeed * 0.055)) * 10) / 10;
  const fireFlankHalfWidthKm = (fireHeadKm + fireBackKm) / (2 * lengthToBreadthRatio);

  // Opening half-width for ~35° outer smoke dispersion cone (tan(17.5°) ≈ 0.315)
  const smokeMaxHalfWidthKm = Math.max(0.65, smokeReachKm * 0.315);
  const emberMaxHalfWidthKm = Math.max(0.42, emberReachKm * 0.25);

  const fireFrontPolygon = buildAsymmetricFireEllipse(
    hotspot.lat,
    hotspot.lon,
    downwindDeg,
    fireHeadKm,
    fireBackKm,
    fireFlankHalfWidthKm
  );

  const emberZonePolygon = buildAerodynamicPlume(
    hotspot.lat,
    hotspot.lon,
    downwindDeg,
    emberReachKm,
    fireBackKm * 1.15,
    emberMaxHalfWidthKm
  );

  const smokePlumePolygon = buildAerodynamicPlume(
    hotspot.lat,
    hotspot.lon,
    downwindDeg,
    smokeReachKm,
    fireBackKm * 1.35,
    smokeMaxHalfWidthKm
  );

  // Geodesic downwind trajectory axis (6 points for smooth animated directional polyline)
  const origin: [number, number] = [hotspot.lon, hotspot.lat];
  const centerline: [number, number][] = [];
  for (let i = 0; i <= 5; i++) {
    centerline.push(offsetGeodesic(origin, downwindDeg, (smokeReachKm * i) / 5, 0));
  }

  // Estimated Rate of Spread (ROS) for fire head & smoke transport speed
  const rawSpreadKmh =
    (0.28 + windSpeed * 0.045) * drynessIndex * (0.72 + frpLog * 0.28);
  const estimatedSpreadKmh = Math.round(Math.min(4.8, Math.max(0.2, rawSpreadKmh)) * 10) / 10;
  const estimatedSpreadMMin = Math.round((estimatedSpreadKmh * 1000) / 60);
  const smokeSpeedKmh = Math.round(Math.max(8, windSpeed * 0.88) * 10) / 10;

  // Spatial City Impact Detection across all 26 Araucanía cities & rural localities
  const impactedCities: CityImpact[] = [];
  for (const locality of ARAUCANIA_LOCALITIES) {
    const distKm = calculateDistanceKm(
      hotspot.lat,
      hotspot.lon,
      locality.lat,
      locality.lon
    );
    // Fast bounding skip
    if (distKm > smokeReachKm + locality.urbanRadiusKm + 2.5) continue;

    let exposure: CityExposureLevel | null = null;
    const isSignificantFire = hotspot.frp >= 12 && hotspot.confidence !== "low";
    if (
      isSignificantFire &&
      (localityIntersectsPolygon(locality, fireFrontPolygon) ||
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
    fireFrontPolygon,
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

/**
 * Aggregates city-level impact alerts across all active hotspots, keeping the highest
 * severity exposure (direct > smoke > nearby) and closest hotspot for each affected town.
 */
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
  plainText: string;
  colorHex: string;
  badgeClass: string;
}

export function describeIntensity(
  frp: number,
  confidence: ConfidenceLevel
): IntensityDescription {
  if (frp >= 85) {
    return {
      label: "Extrema",
      plainText:
        "Foco de energía muy alta, compatible con un incendio activo de gran intensidad.",
      colorHex: "#b91c1c",
      badgeClass: "bg-red-100 text-red-900 border-red-300",
    };
  }
  if (frp >= 35) {
    return {
      label: "Alta",
      plainText:
        "Foco intenso con fuerte liberación de calor y columna de humo probable.",
      colorHex: "#dc2626",
      badgeClass: "bg-red-50 text-red-800 border-red-200",
    };
  }
  if (frp >= 12) {
    return {
      label: "Moderada",
      plainText:
        "Anomalía térmica intermedia; puede ser un foco activo en expansión o quema controlada.",
      colorHex: "#ea580c",
      badgeClass: "bg-orange-50 text-orange-800 border-orange-200",
    };
  }
  return {
    label: "Baja",
    plainText:
      confidence === "low"
        ? "Señal térmica débil y confianza baja; podría ser un aserradero, techo cálido o quema menor."
        : "Energía térmica baja; compatible con foco incipiente, brasas residuales o quema pequeña.",
    colorHex: "#d97706",
    badgeClass: "bg-amber-50 text-amber-800 border-amber-200",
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
  if (diffMin < 1) return "hace menos de 1 min";
  if (diffMin < 60) return `hace ${diffMin} min`;
  const hours = Math.floor(diffMin / 60);
  const remMin = diffMin % 60;
  if (hours < 24) {
    return remMin > 0 ? `hace ${hours} h ${remMin} min` : `hace ${hours} h`;
  }
  const days = Math.floor(hours / 24);
  return days === 1 ? "hace 1 día" : `hace ${days} días`;
}

/**
 * Converts a UTC Date to an ISO-8601 string with the actual America/Santiago offset
 * (automatically handles Chile Summer/Winter DST: -03:00 or -04:00).
 */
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

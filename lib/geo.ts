import { bearing, destination, distance, point } from "@turf/turf";
import { COMMUNES } from "./communes";
import type { Commune, ConfidenceLevel } from "./types";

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
 * Computes a translucent vector cone polygon projecting probable smoke/fire spread
 * downwind from the hotspot.
 * - Direction: downwind = (windFromDeg + 180) % 360
 * - Length: proportional to windSpeed (km/h) and FRP (MW), strictly clamped to [2, 14] km
 * - Aperture: ~35 degrees (±17.5°)
 */
export function computeSmokeConePolygon(
  lat: number,
  lon: number,
  windFromDeg: number,
  windSpeedKmh: number,
  frp: number
): { positions: [number, number][]; lengthKm: number; downwindDeg: number } {
  const downwindDeg = getDownwindDirection(windFromDeg);
  const halfAperture = 17.5; // 35° total opening

  // Length scales smoothly with wind speed and log(FRP), bounded between 2 km and 14 km
  const windContribution = Math.max(0, windSpeedKmh) * 0.16;
  const frpContribution = Math.log10(Math.max(1, frp) + 1) * 2.3;
  const rawLength = 1.6 + windContribution + frpContribution;
  const lengthKm = Math.round(Math.min(14, Math.max(2, rawLength)) * 10) / 10;

  const origin = point([lon, lat]);
  const positions: [number, number][] = [[lat, lon]];

  const arcSteps = 10;
  for (let i = 0; i <= arcSteps; i++) {
    const angle = normalizeDegrees(
      downwindDeg - halfAperture + (halfAperture * 2 * i) / arcSteps
    );
    const dest = destination(origin, lengthKm, angle, { units: "kilometers" });
    const [destLon, destLat] = dest.geometry.coordinates;
    if (typeof destLat === "number" && typeof destLon === "number") {
      positions.push([destLat, destLon]);
    }
  }

  positions.push([lat, lon]);
  return { positions, lengthKm, downwindDeg };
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
  const tzName = get("timeZoneName"); // e.g. "GMT-3" or "GMT-4"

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

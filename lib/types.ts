export type ConfidenceLevel = "low" | "nominal" | "high";

export interface Hotspot {
  id: string;
  lat: number;
  lon: number;
  frp: number; // Fire Radiative Power in MW
  confidence: ConfidenceLevel;
  acqDate: string; // YYYY-MM-DD
  acqTime: string; // HHMM (UTC from FIRMS)
  timestamp: string; // ISO-8601 with America/Santiago offset
  satellite: string;
  zoneHint?: string;
}

export type RiskLevel = "Bajo" | "Moderado" | "Alto" | "Crítico 30-30-30";

export interface Factor30Evaluation {
  tempExceeded: boolean;
  humidityExceeded: boolean;
  windExceeded: boolean;
  metCount: 0 | 1 | 2 | 3;
  riskLevel: RiskLevel;
  summary: string;
  advice: string;
}

export interface WeatherData {
  lat: number;
  lon: number;
  temperature: number; // °C
  humidity: number; // %
  windSpeed: number; // km/h
  windDirection: number; // degrees meteorological (where wind comes FROM)
  downwindDirection: number; // degrees (where smoke/fire advances TO)
  factor30: Factor30Evaluation;
  fetchedAt: string; // ISO string
  source: "open-meteo" | "simulation" | "cache";
}

export interface HotspotsApiResponse {
  status: "ok" | "missing_key" | "error";
  hotspots: Hotspot[];
  fetchedAt: string;
  source: "nasa-firms" | "simulation" | "cache";
  bbox: string;
  message?: string;
}

export interface Commune {
  id: string;
  name: string;
  province: "Cautín" | "Malleco";
  lat: number;
  lon: number;
  urbanRadiusKm: number;
  isPrimaryCommune: boolean;
  criticalRoad: string;
  fuelContext: string;
}

export interface ReferenceLocation {
  id: string;
  label: string;
  province?: "Cautín" | "Malleco";
  lat: number;
  lon: number;
  isGps: boolean;
}

export interface FilterState {
  confidences: Record<ConfidenceLevel, boolean>;
  minFrp: number;
  hideFalsePositives: boolean;
}

export interface CachedReport {
  hotspots: Hotspot[];
  weather: WeatherData | null;
  savedAt: string;
  locationId: string;
}

export type CityExposureLevel = "direct" | "smoke" | "nearby";

export interface CityImpact {
  locality: Commune;
  exposure: CityExposureLevel;
  distanceKm: number;
  bearingFromHotspot: string;
  smokeEtaMinutes: number | null;
  frontEtaMinutes: number | null;
  sourceHotspotId: string;
  sourceFrp: number;
}

export interface DetailedSpreadModel {
  downwindDeg: number;
  fireFrontPolygon: [number, number][]; // Organic irregular charred burn perimeter
  activeFrontEdges: [number, number][][]; // Leading downwind flame-front polylines (glowing rim)
  interiorEmbers: [number, number][]; // Scattered bright thermal ember points inside scar
  emberZonePolygon: [number, number][]; // Mid spotting / interface corridor
  smokePlumePolygon: [number, number][]; // Outer smoke plume bounds (2-14 km)
  centerline: [number, number][]; // Geodesic downwind trajectory axis
  fireHeadKm: number;
  emberReachKm: number;
  smokeReachKm: number;
  estimatedSpreadKmh: number;
  estimatedSpreadMMin: number;
  smokeSpeedKmh: number;
  fuelDrynessLabel: "Húmedo" | "Normal" | "Seco" | "Muy seco";
  lengthToBreadthRatio: number;
  impactedCities: CityImpact[];
}

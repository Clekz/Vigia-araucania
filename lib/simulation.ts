import { getDownwindDirection, toChileIsoString } from "./geo";
import { evaluateFactor30 } from "./weather";
import type { ConfidenceLevel, Hotspot, WeatherData } from "./types";

interface SimulatedSeed {
  id: string;
  lat: number;
  lon: number;
  frp: number;
  confidence: ConfidenceLevel;
  hoursAgo: number;
  satellite: string;
  zoneHint: string;
}

/**
 * Realistic summer critical scenario in Malleco & Cautín (24 hotspots evolving over 48 hours).
 * Covers Lumaco, Purén, Galvarino, Angol, Victoria, Cholchol, Lautaro, Nueva Imperial,
 * and Temuco/Padre Las Casas periphery, including a few low-FRP / low-confidence spots
 * (typical of sawmills or minor agricultural burns) to demonstrate the false-positive filter.
 */
const SIMULATION_SEEDS: SimulatedSeed[] = [
  // 48h - 36h ago: early ignitions in Cordillera de Nahuelbuta (Purén & Lumaco)
  {
    id: "sim-puren-01",
    lat: -38.012,
    lon: -73.042,
    frp: 28.4,
    confidence: "nominal",
    hoursAgo: 45.5,
    satellite: "VIIRS SNPP",
    zoneHint: "Sector Manzanal Alto, Purén",
  },
  {
    id: "sim-lumaco-01",
    lat: -38.148,
    lon: -72.931,
    frp: 41.2,
    confidence: "high",
    hoursAgo: 42.0,
    satellite: "VIIRS SNPP",
    zoneHint: "Cruce Capitán Pastene, Lumaco",
  },
  {
    id: "sim-angol-01",
    lat: -37.842,
    lon: -72.765,
    frp: 19.6,
    confidence: "nominal",
    hoursAgo: 38.5,
    satellite: "VIIRS SNPP",
    zoneHint: "Vegas Blancas, Angol",
  },

  // 36h - 24h ago: growth in Lumaco, Purén & new ignition near Galvarino
  {
    id: "sim-puren-02",
    lat: -38.046,
    lon: -73.015,
    frp: 67.8,
    confidence: "high",
    hoursAgo: 34.0,
    satellite: "VIIRS SNPP",
    zoneHint: "Valle Purén Sur",
  },
  {
    id: "sim-lumaco-02",
    lat: -38.185,
    lon: -72.884,
    frp: 88.5,
    confidence: "high",
    hoursAgo: 31.5,
    satellite: "VIIRS SNPP",
    zoneHint: "Pichipellahuén, Lumaco",
  },
  {
    id: "sim-galvarino-01",
    lat: -38.374,
    lon: -72.812,
    frp: 33.1,
    confidence: "nominal",
    hoursAgo: 28.0,
    satellite: "VIIRS SNPP",
    zoneHint: "Aillinco Norte, Galvarino",
  },
  {
    id: "sim-victoria-01",
    lat: -38.204,
    lon: -72.398,
    frp: 24.7,
    confidence: "nominal",
    hoursAgo: 26.0,
    satellite: "VIIRS SNPP",
    zoneHint: "Quino, Victoria",
  },

  // 24h - 12h ago: afternoon heatwave peak — expansion across Malleco & Cautín
  {
    id: "sim-angol-02",
    lat: -37.826,
    lon: -72.648,
    frp: 74.3,
    confidence: "high",
    hoursAgo: 22.5,
    satellite: "VIIRS SNPP",
    zoneHint: "Camino Tijeral, Angol",
  },
  {
    id: "sim-lumaco-03",
    lat: -38.211,
    lon: -72.842,
    frp: 112.4,
    confidence: "high",
    hoursAgo: 20.0,
    satellite: "VIIRS SNPP",
    zoneHint: "Límite Lumaco – Traiguén",
  },
  {
    id: "sim-galvarino-02",
    lat: -38.429,
    lon: -72.749,
    frp: 58.9,
    confidence: "high",
    hoursAgo: 18.5,
    satellite: "VIIRS SNPP",
    zoneHint: "Cuesta Chufquén, Galvarino",
  },
  {
    id: "sim-victoria-02",
    lat: -38.268,
    lon: -72.285,
    frp: 49.2,
    confidence: "high",
    hoursAgo: 16.5,
    satellite: "VIIRS SNPP",
    zoneHint: "Selva Oscura Oeste, Victoria",
  },
  {
    id: "sim-lautaro-fp",
    lat: -38.518,
    lon: -72.448,
    frp: 4.1,
    confidence: "low",
    hoursAgo: 15.0,
    satellite: "VIIRS SNPP",
    zoneHint: "Parque Industrial Lautaro (posible aserradero)",
  },
  {
    id: "sim-cholchol-01",
    lat: -38.572,
    lon: -72.868,
    frp: 37.6,
    confidence: "nominal",
    hoursAgo: 13.5,
    satellite: "VIIRS SNPP",
    zoneHint: "Malalche, Cholchol",
  },

  // 12h - 4h ago: active critical front pushing southeast with strong NW wind
  {
    id: "sim-puren-03",
    lat: -38.074,
    lon: -72.978,
    frp: 94.6,
    confidence: "high",
    hoursAgo: 11.2,
    satellite: "VIIRS SNPP",
    zoneHint: "Cordón Purén – Lumaco",
  },
  {
    id: "sim-lumaco-04",
    lat: -38.239,
    lon: -72.811,
    frp: 136.8,
    confidence: "high",
    hoursAgo: 9.5,
    satellite: "VIIRS SNPP",
    zoneHint: "Frente Principal Lumaco Sur",
  },
  {
    id: "sim-galvarino-03",
    lat: -38.458,
    lon: -72.712,
    frp: 82.1,
    confidence: "high",
    hoursAgo: 8.0,
    satellite: "VIIRS SNPP",
    zoneHint: "Sector Quetre, Galvarino",
  },
  {
    id: "sim-angol-03",
    lat: -37.861,
    lon: -72.612,
    frp: 61.5,
    confidence: "high",
    hoursAgo: 6.8,
    satellite: "VIIRS SNPP",
    zoneHint: "El Rosario, Angol",
  },
  {
    id: "sim-imperial-01",
    lat: -38.712,
    lon: -72.918,
    frp: 29.4,
    confidence: "nominal",
    hoursAgo: 5.5,
    satellite: "VIIRS SNPP",
    zoneHint: "Boroa Norte, Nueva Imperial",
  },
  {
    id: "sim-temuco-fp",
    lat: -38.698,
    lon: -72.548,
    frp: 3.4,
    confidence: "low",
    hoursAgo: 4.8,
    satellite: "VIIRS SNPP",
    zoneHint: "Acceso Norte Temuco (posible falso positivo)",
  },

  // Last 4 hours: most recent satellite pass (active high-risk hotspots)
  {
    id: "sim-temuco-01",
    lat: -38.668,
    lon: -72.662,
    frp: 54.2,
    confidence: "high",
    hoursAgo: 3.1,
    satellite: "VIIRS SNPP",
    zoneHint: "Camino Cholchol – Labranza, Temuco",
  },
  {
    id: "sim-galvarino-04",
    lat: -38.481,
    lon: -72.685,
    frp: 108.7,
    confidence: "high",
    hoursAgo: 2.3,
    satellite: "VIIRS SNPP",
    zoneHint: "Avance Sureste Galvarino",
  },
  {
    id: "sim-victoria-03",
    lat: -38.292,
    lon: -72.261,
    frp: 44.8,
    confidence: "high",
    hoursAgo: 1.8,
    satellite: "VIIRS SNPP",
    zoneHint: "Río Quino, Victoria",
  },
  {
    id: "sim-plc-01",
    lat: -38.804,
    lon: -72.521,
    frp: 18.9,
    confidence: "nominal",
    hoursAgo: 1.2,
    satellite: "VIIRS SNPP",
    zoneHint: "Niágara – Padre Las Casas",
  },
  {
    id: "sim-lautaro-01",
    lat: -38.554,
    lon: -72.392,
    frp: 6.2,
    confidence: "low",
    hoursAgo: 0.7,
    satellite: "VIIRS SNPP",
    zoneHint: "Pillanlelbún Este (quema menor)",
  },
];

export function generateSimulatedHotspots(referenceTimeMs = Date.now()): Hotspot[] {
  return SIMULATION_SEEDS.map((seed) => {
    const dt = new Date(referenceTimeMs - seed.hoursAgo * 3600 * 1000);
    const acqDate = dt.toISOString().slice(0, 10);
    const hh = String(dt.getUTCHours()).padStart(2, "0");
    const mm = String(dt.getUTCMinutes()).padStart(2, "0");

    return {
      id: seed.id,
      lat: seed.lat,
      lon: seed.lon,
      frp: seed.frp,
      confidence: seed.confidence,
      acqDate,
      acqTime: `${hh}${mm}`,
      timestamp: toChileIsoString(dt),
      satellite: seed.satellite,
      zoneHint: seed.zoneHint,
    };
  });
}

/**
 * Generates realistic critical summer 30-30-30 meteorological conditions
 * with minor spatial variation across La Araucanía.
 */
export function generateSimulatedWeather(lat: number, lon: number): WeatherData {
  // Subtle spatial variation: Malleco (north) slightly hotter/drier; precordillera (east) slightly cooler
  const latFactor = Math.max(-1, Math.min(1, (lat - -38.5) * 1.4)); // north is less negative -> hotter
  const lonFactor = Math.max(-1, Math.min(1, (-72.6 - lon) * 1.1)); // west is slightly windier

  const temperature = Math.round((33.4 + latFactor * 1.6) * 10) / 10;
  const humidity = Math.round(Math.max(16, Math.min(28, 22 - latFactor * 3)));
  const windSpeed = Math.round((37.5 + lonFactor * 4.5) * 10) / 10;
  // Wind blowing FROM Northwest (315°) -> smoke projects Southeast (135°)
  const windDirection = Math.round((312 + lonFactor * 10 + 360) % 360);

  return {
    lat,
    lon,
    temperature,
    humidity,
    windSpeed,
    windDirection,
    downwindDirection: getDownwindDirection(windDirection),
    factor30: evaluateFactor30(temperature, humidity, windSpeed),
    fetchedAt: toChileIsoString(new Date()),
    source: "simulation",
  };
}

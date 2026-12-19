import type { Commune } from "./types";

export const ARAUCANIA_BBOX = "-73.6,-39.6,-70.8,-37.5";

export const ARAUCANIA_BOUNDS: [[number, number], [number, number]] = [
  [-39.6, -73.6],
  [-37.5, -70.8],
];

export const ARAUCANIA_CENTER: [number, number] = [-38.48, -72.62];

export const COMMUNES: Commune[] = [
  { id: "temuco", name: "Temuco", province: "Cautín", lat: -38.7359, lon: -72.5904 },
  { id: "padre-las-casas", name: "Padre Las Casas", province: "Cautín", lat: -38.7667, lon: -72.5961 },
  { id: "angol", name: "Angol", province: "Malleco", lat: -37.7988, lon: -72.7086 },
  { id: "victoria", name: "Victoria", province: "Malleco", lat: -38.2329, lon: -72.3329 },
  { id: "lautaro", name: "Lautaro", province: "Cautín", lat: -38.5306, lon: -72.4366 },
  { id: "villarrica", name: "Villarrica", province: "Cautín", lat: -39.2857, lon: -72.2279 },
  { id: "pucon", name: "Pucón", province: "Cautín", lat: -39.2822, lon: -71.9543 },
  { id: "lumaco", name: "Lumaco", province: "Malleco", lat: -38.1636, lon: -72.9056 },
  { id: "puren", name: "Purén", province: "Malleco", lat: -38.0294, lon: -73.0711 },
  { id: "galvarino", name: "Galvarino", province: "Cautín", lat: -38.4083, lon: -72.7828 },
  { id: "nueva-imperial", name: "Nueva Imperial", province: "Cautín", lat: -38.7444, lon: -72.9503 },
  { id: "cholchol", name: "Cholchol", province: "Cautín", lat: -38.6003, lon: -72.8492 },
];

export const DEFAULT_COMMUNE: Commune = COMMUNES[0]!;

export function getCommuneById(id: string): Commune | undefined {
  return COMMUNES.find((c) => c.id === id);
}

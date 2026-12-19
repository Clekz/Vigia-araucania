import type { Commune } from "./types";

export const ARAUCANIA_BBOX = "-73.6,-39.6,-70.8,-37.5";

export const ARAUCANIA_BOUNDS: [[number, number], [number, number]] = [
  [-39.6, -73.6],
  [-37.5, -70.8],
];

export const ARAUCANIA_CENTER: [number, number] = [-38.46, -72.64];

/**
 * Full locality network across Malleco & Cautín used for spatial plume impact detection
 * and city-aware map overlays. Primary communes (isPrimaryCommune: true) populate the
 * commune selector dropdown.
 */
export const ARAUCANIA_LOCALITIES: Commune[] = [
  // 12 Primary Communes (selector + map)
  {
    id: "temuco",
    name: "Temuco",
    province: "Cautín",
    lat: -38.7359,
    lon: -72.5904,
    urbanRadiusKm: 4.2,
    isPrimaryCommune: true,
    populationLabel: "Capital regional",
  },
  {
    id: "padre-las-casas",
    name: "Padre Las Casas",
    province: "Cautín",
    lat: -38.7667,
    lon: -72.5961,
    urbanRadiusKm: 2.6,
    isPrimaryCommune: true,
    populationLabel: "Área metropolitana",
  },
  {
    id: "angol",
    name: "Angol",
    province: "Malleco",
    lat: -37.7988,
    lon: -72.7086,
    urbanRadiusKm: 2.8,
    isPrimaryCommune: true,
    populationLabel: "Capital de Malleco",
  },
  {
    id: "victoria",
    name: "Victoria",
    province: "Malleco",
    lat: -38.2329,
    lon: -72.3329,
    urbanRadiusKm: 2.3,
    isPrimaryCommune: true,
  },
  {
    id: "lautaro",
    name: "Lautaro",
    province: "Cautín",
    lat: -38.5306,
    lon: -72.4366,
    urbanRadiusKm: 2.2,
    isPrimaryCommune: true,
  },
  {
    id: "villarrica",
    name: "Villarrica",
    province: "Cautín",
    lat: -39.2857,
    lon: -72.2279,
    urbanRadiusKm: 2.4,
    isPrimaryCommune: true,
  },
  {
    id: "pucon",
    name: "Pucón",
    province: "Cautín",
    lat: -39.2822,
    lon: -71.9543,
    urbanRadiusKm: 2.0,
    isPrimaryCommune: true,
  },
  {
    id: "lumaco",
    name: "Lumaco",
    province: "Malleco",
    lat: -38.1636,
    lon: -72.9056,
    urbanRadiusKm: 1.5,
    isPrimaryCommune: true,
  },
  {
    id: "puren",
    name: "Purén",
    province: "Malleco",
    lat: -38.0294,
    lon: -73.0711,
    urbanRadiusKm: 1.6,
    isPrimaryCommune: true,
  },
  {
    id: "galvarino",
    name: "Galvarino",
    province: "Cautín",
    lat: -38.4083,
    lon: -72.7828,
    urbanRadiusKm: 1.5,
    isPrimaryCommune: true,
  },
  {
    id: "nueva-imperial",
    name: "Nueva Imperial",
    province: "Cautín",
    lat: -38.7444,
    lon: -72.9503,
    urbanRadiusKm: 2.0,
    isPrimaryCommune: true,
  },
  {
    id: "cholchol",
    name: "Cholchol",
    province: "Cautín",
    lat: -38.6003,
    lon: -72.8492,
    urbanRadiusKm: 1.4,
    isPrimaryCommune: true,
  },

  // Secondary towns & high-exposure urban-rural interfaces in Malleco & Cautín
  {
    id: "traiguen",
    name: "Traiguén",
    province: "Malleco",
    lat: -38.2496,
    lon: -72.6717,
    urbanRadiusKm: 2.0,
    isPrimaryCommune: false,
  },
  {
    id: "capitan-pastene",
    name: "Capitán Pastene",
    province: "Malleco",
    lat: -38.1904,
    lon: -72.9896,
    urbanRadiusKm: 1.2,
    isPrimaryCommune: false,
  },
  {
    id: "labranza",
    name: "Labranza",
    province: "Cautín",
    lat: -38.7654,
    lon: -72.7568,
    urbanRadiusKm: 2.1,
    isPrimaryCommune: false,
  },
  {
    id: "pillanlelbun",
    name: "Pillanlelbún",
    province: "Cautín",
    lat: -38.6406,
    lon: -72.5236,
    urbanRadiusKm: 1.5,
    isPrimaryCommune: false,
  },
  {
    id: "cajon",
    name: "Cajón",
    province: "Cautín",
    lat: -38.6788,
    lon: -72.5027,
    urbanRadiusKm: 1.4,
    isPrimaryCommune: false,
  },
  {
    id: "selva-oscura",
    name: "Selva Oscura",
    province: "Malleco",
    lat: -38.3536,
    lon: -72.1869,
    urbanRadiusKm: 1.1,
    isPrimaryCommune: false,
  },
  {
    id: "tijeral",
    name: "Tijeral",
    province: "Malleco",
    lat: -37.7347,
    lon: -72.6247,
    urbanRadiusKm: 1.2,
    isPrimaryCommune: false,
  },
  {
    id: "collipulli",
    name: "Collipulli",
    province: "Malleco",
    lat: -37.9547,
    lon: -72.4356,
    urbanRadiusKm: 2.0,
    isPrimaryCommune: false,
  },
  {
    id: "ercilla",
    name: "Ercilla",
    province: "Malleco",
    lat: -38.0608,
    lon: -72.3767,
    urbanRadiusKm: 1.3,
    isPrimaryCommune: false,
  },
  {
    id: "los-sauces",
    name: "Los Sauces",
    province: "Malleco",
    lat: -37.9817,
    lon: -72.8336,
    urbanRadiusKm: 1.4,
    isPrimaryCommune: false,
  },
  {
    id: "carahue",
    name: "Carahue",
    province: "Cautín",
    lat: -38.7114,
    lon: -73.1614,
    urbanRadiusKm: 1.8,
    isPrimaryCommune: false,
  },
  {
    id: "vilcun",
    name: "Vilcún",
    province: "Cautín",
    lat: -38.6686,
    lon: -72.2261,
    urbanRadiusKm: 1.6,
    isPrimaryCommune: false,
  },
  {
    id: "freire",
    name: "Freire",
    province: "Cautín",
    lat: -38.9531,
    lon: -72.6258,
    urbanRadiusKm: 1.6,
    isPrimaryCommune: false,
  },
  {
    id: "pitrufquen",
    name: "Pitrufquén",
    province: "Cautín",
    lat: -38.9867,
    lon: -72.6367,
    urbanRadiusKm: 1.8,
    isPrimaryCommune: false,
  },
];

export const COMMUNES: Commune[] = ARAUCANIA_LOCALITIES.filter(
  (l) => l.isPrimaryCommune
);

export const DEFAULT_COMMUNE: Commune = COMMUNES[0]!;

export function getCommuneById(id: string): Commune | undefined {
  return ARAUCANIA_LOCALITIES.find((c) => c.id === id);
}

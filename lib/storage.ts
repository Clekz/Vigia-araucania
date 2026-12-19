import type { CachedReport, ReferenceLocation } from "./types";

const KEY_LAST_LOCATION = "vigia_araucania_last_location_v1";
const KEY_CACHED_REPORT = "vigia_araucania_cached_report_v1";
const KEY_THEME = "vigia_araucania_theme_v1";

export type ThemeMode = "light" | "dark";

function isBrowser(): boolean {
  return typeof window !== "undefined" && typeof window.localStorage !== "undefined";
}

export function saveLastLocation(location: ReferenceLocation): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEY_LAST_LOCATION, JSON.stringify(location));
  } catch {
    // Ignore storage quota / privacy mode errors
  }
}

export function loadLastLocation(): ReferenceLocation | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(KEY_LAST_LOCATION);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ReferenceLocation>;
    if (
      typeof parsed.id === "string" &&
      typeof parsed.label === "string" &&
      typeof parsed.lat === "number" &&
      typeof parsed.lon === "number"
    ) {
      return {
        id: parsed.id,
        label: parsed.label,
        province: parsed.province,
        lat: parsed.lat,
        lon: parsed.lon,
        isGps: Boolean(parsed.isGps),
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveCachedReport(report: CachedReport): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEY_CACHED_REPORT, JSON.stringify(report));
  } catch {
    // Ignore storage quota errors
  }
}

export function loadCachedReport(): CachedReport | null {
  if (!isBrowser()) return null;
  try {
    const raw = window.localStorage.getItem(KEY_CACHED_REPORT);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<CachedReport>;
    if (
      Array.isArray(parsed.hotspots) &&
      typeof parsed.savedAt === "string" &&
      typeof parsed.locationId === "string"
    ) {
      return {
        hotspots: parsed.hotspots,
        weather: parsed.weather ?? null,
        savedAt: parsed.savedAt,
        locationId: parsed.locationId,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function saveTheme(theme: ThemeMode): void {
  if (!isBrowser()) return;
  try {
    window.localStorage.setItem(KEY_THEME, theme);
  } catch {
    // Ignore storage errors
  }
}

export function loadTheme(): ThemeMode | null {
  if (!isBrowser()) return null;
  try {
    const val = window.localStorage.getItem(KEY_THEME);
    if (val === "dark" || val === "light") return val;
    return null;
  } catch {
    return null;
  }
}

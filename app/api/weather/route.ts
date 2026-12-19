import { NextRequest, NextResponse } from "next/server";
import { DEFAULT_COMMUNE } from "@/lib/communes";
import { getDownwindDirection, toChileIsoString } from "@/lib/geo";
import { checkRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import { evaluateFactor30 } from "@/lib/weather";
import type { WeatherData } from "@/lib/types";

export const dynamic = "force-dynamic";

const UPSTREAM_TIMEOUT_MS = 8000;

// Continental Chile bounding box to prevent abuse as an open worldwide proxy
const CHILE_MIN_LAT = -56.5;
const CHILE_MAX_LAT = -17.0;
const CHILE_MIN_LON = -76.5;
const CHILE_MAX_LON = -66.0;

interface OpenMeteoCurrentResponse {
  current?: {
    temperature_2m?: number;
    relative_humidity_2m?: number;
    wind_speed_10m?: number;
    wind_direction_10m?: number;
  };
}

export async function GET(
  request: NextRequest
): Promise<NextResponse<WeatherData | { error: string }>> {
  const rl = checkRateLimit(request, "weather", 60, 60_000);
  const rlHeaders = rateLimitHeaders(rl);

  if (!rl.allowed) {
    return NextResponse.json(
      { error: "Demasiadas solicitudes meteorológicas. Espera unos segundos e intenta nuevamente." },
      {
        status: 429,
        headers: {
          ...rlHeaders,
          "Cache-Control": "no-store",
        },
      }
    );
  }

  const { searchParams } = new URL(request.url);
  const rawLat = searchParams.get("lat");
  const rawLon = searchParams.get("lon");

  const lat = rawLat !== null ? Number(rawLat) : DEFAULT_COMMUNE.lat;
  const lon = rawLon !== null ? Number(rawLon) : DEFAULT_COMMUNE.lon;

  if (
    Number.isNaN(lat) ||
    Number.isNaN(lon) ||
    lat < CHILE_MIN_LAT ||
    lat > CHILE_MAX_LAT ||
    lon < CHILE_MIN_LON ||
    lon > CHILE_MAX_LON
  ) {
    return NextResponse.json(
      { error: "Coordenadas fuera del rango permitido para Chile." },
      { status: 400, headers: rlHeaders }
    );
  }

  // Round to 3 decimals (~110 m) for user privacy and server cache efficiency
  const roundedLat = Math.round(lat * 1000) / 1000;
  const roundedLon = Math.round(lon * 1000) / 1000;

  const url = `https://api.open-meteo.com/v1/forecast?latitude=${roundedLat}&longitude=${roundedLon}&current=temperature_2m,relative_humidity_2m,wind_speed_10m,wind_direction_10m&wind_speed_unit=kmh&timezone=America%2FSantiago`;

  try {
    const response = await fetch(url, {
      next: { revalidate: 600 },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      headers: {
        Accept: "application/json",
      },
    });

    if (!response.ok) {
      return NextResponse.json(
        { error: `Open-Meteo respondió con estado ${response.status}.` },
        { status: 502, headers: rlHeaders }
      );
    }

    const data = (await response.json()) as OpenMeteoCurrentResponse;
    const current = data.current;

    if (
      !current ||
      typeof current.temperature_2m !== "number" ||
      typeof current.relative_humidity_2m !== "number" ||
      typeof current.wind_speed_10m !== "number" ||
      typeof current.wind_direction_10m !== "number"
    ) {
      return NextResponse.json(
        { error: "Respuesta incompleta desde Open-Meteo." },
        { status: 502, headers: rlHeaders }
      );
    }

    const temperature = Math.round(current.temperature_2m * 10) / 10;
    const humidity = Math.round(current.relative_humidity_2m);
    const windSpeed = Math.round(current.wind_speed_10m * 10) / 10;
    const windDirection = Math.round(current.wind_direction_10m);

    const payload: WeatherData = {
      lat: roundedLat,
      lon: roundedLon,
      temperature,
      humidity,
      windSpeed,
      windDirection,
      downwindDirection: getDownwindDirection(windDirection),
      factor30: evaluateFactor30(temperature, humidity, windSpeed),
      fetchedAt: toChileIsoString(new Date()),
      source: "open-meteo",
    };

    return NextResponse.json(payload, {
      status: 200,
      headers: {
        ...rlHeaders,
        "Cache-Control": "public, s-maxage=600, stale-while-revalidate=120",
      },
    });
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    return NextResponse.json(
      {
        error: isTimeout
          ? "Open-Meteo tardó demasiado en responder (timeout)."
          : "No fue posible consultar el pronóstico meteorológico.",
      },
      { status: isTimeout ? 504 : 502, headers: rlHeaders }
    );
  }
}

import { NextRequest, NextResponse } from "next/server";
import { ARAUCANIA_BBOX } from "@/lib/communes";
import { toChileIsoString } from "@/lib/geo";
import { checkRateLimit, rateLimitHeaders } from "@/lib/rate-limit";
import type { ConfidenceLevel, Hotspot, HotspotsApiResponse } from "@/lib/types";

export const dynamic = "force-dynamic";

const UPSTREAM_TIMEOUT_MS = 8000;

function normalizeConfidence(raw: string | undefined): ConfidenceLevel {
  const val = (raw ?? "").trim().toLowerCase();
  if (val === "h" || val === "high") return "high";
  if (val === "l" || val === "low") return "low";
  if (val === "n" || val === "nominal") return "nominal";

  const numeric = Number(val);
  if (!Number.isNaN(numeric)) {
    if (numeric >= 80) return "high";
    if (numeric >= 40) return "nominal";
    return "low";
  }
  return "nominal";
}

function normalizeSatellite(sat: string | undefined, instrument: string | undefined): string {
  const s = (sat ?? "").trim().toUpperCase();
  const inst = (instrument ?? "VIIRS").trim().toUpperCase();
  if (s === "N" || s === "SUOMI NPP" || s === "SNPP") return `${inst} SNPP`;
  if (s === "1" || s === "N20" || s === "NOAA-20") return `${inst} NOAA-20`;
  if (s === "2" || s === "N21" || s === "NOAA-21") return `${inst} NOAA-21`;
  return s ? `${inst} ${s}` : "VIIRS SNPP";
}

function parseFirmsTimestampToChileIso(acqDate: string, acqTime: string): string {
  const paddedTime = acqTime.trim().padStart(4, "0");
  const hh = paddedTime.slice(0, 2);
  const mm = paddedTime.slice(2, 4);
  const utcDate = new Date(`${acqDate.trim()}T${hh}:${mm}:00Z`);
  if (Number.isNaN(utcDate.getTime())) {
    return toChileIsoString(new Date());
  }
  return toChileIsoString(utcDate);
}

function parseFirmsCsv(csvText: string): Hotspot[] {
  const lines = csvText
    .split(/\r?\n/)
    .map((line) => line.trim())
    .filter((line) => line.length > 0);

  if (lines.length < 2) {
    return [];
  }

  const headerLine = lines[0]!;
  const headers = headerLine.split(",").map((h) => h.trim().toLowerCase());

  const idxLat = headers.indexOf("latitude");
  const idxLon = headers.indexOf("longitude");
  const idxFrp = headers.indexOf("frp");
  const idxConf = headers.indexOf("confidence");
  const idxDate = headers.indexOf("acq_date");
  const idxTime = headers.indexOf("acq_time");
  const idxSat = headers.indexOf("satellite");
  const idxInst = headers.indexOf("instrument");

  if (idxLat === -1 || idxLon === -1) {
    return [];
  }

  const hotspots: Hotspot[] = [];

  for (let i = 1; i < lines.length; i++) {
    const cols = lines[i]!.split(",");
    const lat = Number(cols[idxLat]);
    const lon = Number(cols[idxLon]);
    if (Number.isNaN(lat) || Number.isNaN(lon)) continue;

    const rawFrp = idxFrp !== -1 ? Number(cols[idxFrp]) : 0;
    const frp = Number.isNaN(rawFrp) ? 0 : Math.round(rawFrp * 10) / 10;

    const confidence = normalizeConfidence(idxConf !== -1 ? cols[idxConf] : undefined);
    const acqDate = (idxDate !== -1 ? cols[idxDate] : "")?.trim() || "";
    const acqTime = ((idxTime !== -1 ? cols[idxTime] : "")?.trim() || "0000").padStart(4, "0");
    const satellite = normalizeSatellite(
      idxSat !== -1 ? cols[idxSat] : undefined,
      idxInst !== -1 ? cols[idxInst] : undefined
    );
    const timestamp = parseFirmsTimestampToChileIso(acqDate, acqTime);

    const id = `firms-${lat.toFixed(4)}-${lon.toFixed(4)}-${acqDate}-${acqTime}-${i}`;

    hotspots.push({
      id,
      lat,
      lon,
      frp,
      confidence,
      acqDate,
      acqTime,
      timestamp,
      satellite,
    });
  }

  hotspots.sort(
    (a, b) => new Date(b.timestamp).getTime() - new Date(a.timestamp).getTime()
  );

  return hotspots;
}

export async function GET(
  request: NextRequest
): Promise<NextResponse<HotspotsApiResponse>> {
  const fetchedAt = toChileIsoString(new Date());
  const rl = checkRateLimit(request, "hotspots", 60, 60_000);
  const rlHeaders = rateLimitHeaders(rl);

  if (!rl.allowed) {
    return NextResponse.json(
      {
        status: "error",
        hotspots: [],
        fetchedAt,
        source: "nasa-firms",
        bbox: ARAUCANIA_BBOX,
        message: "Demasiadas solicitudes en poco tiempo. Espera unos segundos e intenta nuevamente.",
      },
      {
        status: 429,
        headers: {
          ...rlHeaders,
          "Cache-Control": "no-store",
        },
      }
    );
  }

  const apiKey = process.env.NASA_FIRMS_MAP_KEY?.trim();

  if (!apiKey || apiKey === "tu_clave_aqui") {
    return NextResponse.json(
      {
        status: "missing_key",
        hotspots: [],
        fetchedAt,
        source: "nasa-firms",
        bbox: ARAUCANIA_BBOX,
        message:
          "Falta configurar NASA_FIRMS_MAP_KEY en el servidor. Puedes activar el Modo Simulación para explorar un escenario realista de verano en La Araucanía.",
      },
      {
        status: 200,
        headers: {
          ...rlHeaders,
          "Cache-Control": "no-store",
        },
      }
    );
  }

  const firmsUrl = `https://firms.modaps.eosdis.nasa.gov/api/area/csv/${encodeURIComponent(
    apiKey
  )}/VIIRS_SNPP_NRT/${ARAUCANIA_BBOX}/2`;

  try {
    const response = await fetch(firmsUrl, {
      next: { revalidate: 600 },
      signal: AbortSignal.timeout(UPSTREAM_TIMEOUT_MS),
      headers: {
        Accept: "text/csv",
      },
    });

    const text = await response.text();

    if (!response.ok) {
      return NextResponse.json(
        {
          status: "error",
          hotspots: [],
          fetchedAt,
          source: "nasa-firms",
          bbox: ARAUCANIA_BBOX,
          message: `NASA FIRMS respondió con código ${response.status}. Puedes usar el Modo Simulación o reintentar en unos minutos.`,
        },
        {
          status: 200,
          headers: {
            ...rlHeaders,
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const trimmed = text.trim();
    if (
      trimmed.toLowerCase().startsWith("invalid") ||
      trimmed.toLowerCase().includes("exceeded") ||
      trimmed.toLowerCase().startsWith("<!doctype") ||
      trimmed.toLowerCase().startsWith("<html")
    ) {
      return NextResponse.json(
        {
          status: "error",
          hotspots: [],
          fetchedAt,
          source: "nasa-firms",
          bbox: ARAUCANIA_BBOX,
          message:
            "La clave de NASA FIRMS fue rechazada o superó su cuota temporal. Activa el Modo Simulación para probar la plataforma.",
        },
        {
          status: 200,
          headers: {
            ...rlHeaders,
            "Cache-Control": "no-store",
          },
        }
      );
    }

    const hotspots = parseFirmsCsv(trimmed);

    return NextResponse.json(
      {
        status: "ok",
        hotspots,
        fetchedAt,
        source: "nasa-firms",
        bbox: ARAUCANIA_BBOX,
      },
      {
        status: 200,
        headers: {
          ...rlHeaders,
          "Cache-Control": "public, s-maxage=600, stale-while-revalidate=120",
        },
      }
    );
  } catch (err) {
    const isTimeout =
      err instanceof Error && (err.name === "TimeoutError" || err.name === "AbortError");
    return NextResponse.json(
      {
        status: "error",
        hotspots: [],
        fetchedAt,
        source: "nasa-firms",
        bbox: ARAUCANIA_BBOX,
        message: isTimeout
          ? "NASA FIRMS tardó demasiado en responder (timeout). Puedes continuar con la caché local o activar el Modo Simulación."
          : "No se pudo conectar con NASA FIRMS en este momento. Puedes continuar con los datos en caché o activar el Modo Simulación.",
      },
      {
        status: 200,
        headers: {
          ...rlHeaders,
          "Cache-Control": "no-store",
        },
      }
    );
  }
}

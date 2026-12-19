import type { Factor30Evaluation, RiskLevel } from "./types";

export const THRESHOLD_TEMP_C = 30;
export const THRESHOLD_HUMIDITY_PCT = 30;
export const THRESHOLD_WIND_KMH = 30;

export function evaluateFactor30(
  temperature: number,
  humidity: number,
  windSpeed: number
): Factor30Evaluation {
  const tempExceeded = temperature >= THRESHOLD_TEMP_C;
  const humidityExceeded = humidity <= THRESHOLD_HUMIDITY_PCT;
  const windExceeded = windSpeed >= THRESHOLD_WIND_KMH;

  const metCount = (Number(tempExceeded) +
    Number(humidityExceeded) +
    Number(windExceeded)) as 0 | 1 | 2 | 3;

  let riskLevel: RiskLevel;
  let summary: string;
  let advice: string;

  switch (metCount) {
    case 3:
      riskLevel = "Crítico 30-30-30";
      summary = "Condiciones extremas de propagación rápida (Regla 30-30-30 activa).";
      advice =
        "Evita cualquier chispa, faena con herramientas o quema al aire libre. Si ves humo, llama al 130 de CONAF y sigue alertas SAE de SENAPRED.";
      break;
    case 2:
      riskLevel = "Alto";
      summary = "Riesgo meteorológico alto: dos umbrales críticos están activos.";
      advice =
        "Vegetación muy receptiva al fuego. Extrema precauciones en sectores rurales y mantén despejado el perímetro de viviendas.";
      break;
    case 1:
      riskLevel = "Moderado";
      summary = "Precaución moderada: un factor meteorológico supera el umbral.";
      advice =
        "Atención a cambios de viento durante la tarde. Recuerda que las quemas agrícolas sin aviso y permiso de CONAF están prohibidas.";
      break;
    default:
      riskLevel = "Bajo";
      summary = "Condiciones meteorológicas estables, bajo los umbrales 30-30-30.";
      advice =
        "Riesgo climático contenido por ahora, pero mantén siempre medidas preventivas en zonas de interfaz urbano-rural.";
      break;
  }

  return {
    tempExceeded,
    humidityExceeded,
    windExceeded,
    metCount,
    riskLevel,
    summary,
    advice,
  };
}

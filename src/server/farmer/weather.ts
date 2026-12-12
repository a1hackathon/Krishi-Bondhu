import "server-only";

import { logger } from "@/server/logger";

export type FarmerWeather = {
  tempC: number;
  feelsLikeC: number;
  humidity: number;
  windKph: number;
  conditionText: string;
  /** WeatherAPI condition code, used to pick an icon; null when missing. */
  conditionCode: number | null;
  isDay: boolean;
  rainChancePct: number | null;
  maxTempC: number | null;
  minTempC: number | null;
  isDefaultLocation: boolean;
};

type WeatherApiResponse = {
  current?: {
    temp_c?: number;
    feelslike_c?: number;
    humidity?: number;
    wind_kph?: number;
    is_day?: number;
    condition?: { text?: string; code?: number };
  };
  forecast?: {
    forecastday?: Array<{
      day?: {
        maxtemp_c?: number;
        mintemp_c?: number;
        daily_chance_of_rain?: number;
      };
    }>;
  };
};

const CACHE_TTL_MS = 10 * 60 * 1000;
const weatherCache = new Map<string, { expiresAt: number; data: Omit<FarmerWeather, "isDefaultLocation"> }>();

export function parseWeatherApiPayload(
  payload: WeatherApiResponse,
  isDefaultLocation: boolean,
): FarmerWeather | null {
  const current = payload.current;
  if (!current || typeof current.temp_c !== "number" || typeof current.humidity !== "number") {
    return null;
  }
  const day = payload.forecast?.forecastday?.[0]?.day;
  return {
    tempC: Math.round(current.temp_c),
    feelsLikeC: Math.round(typeof current.feelslike_c === "number" ? current.feelslike_c : current.temp_c),
    humidity: Math.round(current.humidity),
    windKph: Math.round(typeof current.wind_kph === "number" ? current.wind_kph : 0),
    conditionText: current.condition?.text?.trim() || "",
    conditionCode: typeof current.condition?.code === "number" ? current.condition.code : null,
    isDay: current.is_day !== 0,
    rainChancePct: typeof day?.daily_chance_of_rain === "number" ? Math.round(day.daily_chance_of_rain) : null,
    maxTempC: typeof day?.maxtemp_c === "number" ? Math.round(day.maxtemp_c) : null,
    minTempC: typeof day?.mintemp_c === "number" ? Math.round(day.mintemp_c) : null,
    isDefaultLocation,
  };
}

export async function getFarmerWeather(
  districtName: string | null,
  fetchImpl: typeof fetch = fetch,
): Promise<FarmerWeather | null> {
  const apiKey = process.env.WEATHER_API_KEY?.trim();
  if (!apiKey) return null;

  const isDefaultLocation = !districtName;
  const query = `${districtName ?? "Dhaka"}, Bangladesh`;
  const cached = weatherCache.get(query);
  if (cached && cached.expiresAt > Date.now()) {
    return { ...cached.data, isDefaultLocation };
  }

  const url = new URL("https://api.weatherapi.com/v1/forecast.json");
  url.searchParams.set("key", apiKey);
  url.searchParams.set("q", query);
  url.searchParams.set("days", "1");
  url.searchParams.set("aqi", "no");
  url.searchParams.set("alerts", "no");

  try {
    const response = await fetchImpl(url.toString(), {
      signal: AbortSignal.timeout(5000),
      cache: "no-store",
    });
    if (!response.ok) {
      logger.warn("WeatherAPI returned non-OK status.", { status: response.status });
      return null;
    }
    const json = (await response.json()) as WeatherApiResponse;
    const parsed = parseWeatherApiPayload(json, isDefaultLocation);
    if (!parsed) return null;

    const { isDefaultLocation: _ignored, ...cacheable } = parsed;
    void _ignored;
    weatherCache.set(query, { expiresAt: Date.now() + CACHE_TTL_MS, data: cacheable });
    return parsed;
  } catch (error) {
    logger.warn("WeatherAPI request failed.", {
      error: error instanceof Error ? error.message : "unknown",
    });
    return null;
  }
}

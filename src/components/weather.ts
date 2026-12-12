"use client";

import { useEffect, useState } from "react";
import { Cloud, CloudDrizzle, CloudFog, CloudLightning, CloudMoon, CloudRain, CloudSnow, CloudSun, Moon, Sun, type LucideIcon } from "lucide-react";
import type { FarmerWeather } from "@/server/farmer/weather";

/** Loads the signed-in user's weather (their district, or Dhaka). `weather` is null when unavailable. */
export function useWeather() {
  const [weather, setWeather] = useState<FarmerWeather | null>(null);
  const [loading, setLoading] = useState(true);
  useEffect(() => {
    let cancelled = false;
    fetch("/api/v1/weather", { cache: "no-store", headers: { "x-forwarded-proto": "https" } })
      .then((r) => (r.ok ? r.json() : null))
      .then((data) => { if (!cancelled) setWeather(data); })
      .catch(() => {})
      .finally(() => { if (!cancelled) setLoading(false); });
    return () => { cancelled = true; };
  }, []);
  return { weather, loading };
}

// WeatherAPI condition codes: https://www.weatherapi.com/docs/weather_conditions.json
const fog = new Set([1030, 1135, 1147]);
const drizzle = new Set([1063, 1072, 1150, 1153, 1168, 1171, 1180, 1183]);
const thunder = new Set([1087, 1273, 1276, 1279, 1282]);
const snow = new Set([1066, 1069, 1114, 1117, 1204, 1207, 1210, 1213, 1216, 1219, 1222, 1225, 1237, 1249, 1252, 1255, 1258, 1261, 1264]);

/** Icon for a WeatherAPI condition; anything unrecognised is rain (the 11xx–12xx remainder) or plain cloud. */
export function weatherIcon(code: number | null, isDay: boolean): LucideIcon {
  if (code === 1000) return isDay ? Sun : Moon;
  if (code === 1003) return isDay ? CloudSun : CloudMoon;
  if (code === null || code === 1006 || code === 1009) return Cloud;
  if (fog.has(code)) return CloudFog;
  if (thunder.has(code)) return CloudLightning;
  if (snow.has(code)) return CloudSnow;
  if (drizzle.has(code)) return CloudDrizzle;
  return code >= 1186 && code <= 1246 ? CloudRain : Cloud;
}

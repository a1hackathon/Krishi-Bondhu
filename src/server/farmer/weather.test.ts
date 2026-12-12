import { describe, expect, it, vi } from "vitest";

vi.mock("server-only", () => ({}));

import { getFarmerWeather, parseWeatherApiPayload } from "./weather";

describe("farmer weather service", () => {
  it("parses a valid WeatherAPI forecast payload", () => {
    const result = parseWeatherApiPayload(
      {
        current: {
          temp_c: 29.6,
          feelslike_c: 32.1,
          humidity: 68,
          wind_kph: 11.4,
          is_day: 1,
          condition: { text: "Partly cloudy", code: 1003 },
        },
        forecast: {
          forecastday: [{ day: { maxtemp_c: 32.4, mintemp_c: 22.1, daily_chance_of_rain: 20 } }],
        },
      },
      false,
    );

    expect(result).toEqual({
      tempC: 30,
      feelsLikeC: 32,
      humidity: 68,
      windKph: 11,
      conditionText: "Partly cloudy",
      conditionCode: 1003,
      isDay: true,
      rainChancePct: 20,
      maxTempC: 32,
      minTempC: 22,
      isDefaultLocation: false,
    });
  });

  it("returns null when WEATHER_API_KEY is not configured", async () => {
    const prev = process.env.WEATHER_API_KEY;
    delete process.env.WEATHER_API_KEY;
    const fetchMock = vi.fn();
    try {
      const result = await getFarmerWeather("Bogura", fetchMock as unknown as typeof fetch);
      expect(result).toBeNull();
      expect(fetchMock).not.toHaveBeenCalled();
    } finally {
      if (prev !== undefined) process.env.WEATHER_API_KEY = prev;
    }
  });

  it("returns null gracefully when WeatherAPI fails", async () => {
    const prev = process.env.WEATHER_API_KEY;
    process.env.WEATHER_API_KEY = "test-key";
    const fetchMock = vi.fn().mockResolvedValue({ ok: false, status: 503 });
    try {
      const result = await getFarmerWeather("Sylhet", fetchMock as unknown as typeof fetch);
      expect(result).toBeNull();
      expect(fetchMock).toHaveBeenCalledTimes(1);
    } finally {
      if (prev !== undefined) process.env.WEATHER_API_KEY = prev;
      else delete process.env.WEATHER_API_KEY;
    }
  });
});

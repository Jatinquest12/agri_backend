/**
 * Open-Meteo — free weather API, no API key.
 * https://open-meteo.com/
 */

export type OpenMeteoDaily = {
  time: string[];
  temperature_2m_max: number[];
  temperature_2m_min: number[];
  precipitation_sum: number[];
  soil_moisture_0_to_7cm?: number[];
};

export async function fetchOpenMeteoDaily(
  lat: number,
  lon: number,
): Promise<OpenMeteoDaily> {
  const url = new URL("https://api.open-meteo.com/v1/forecast");
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set("daily", "temperature_2m_max,temperature_2m_min,precipitation_sum");
  url.searchParams.set("hourly", "soil_moisture_0_to_7cm");
  url.searchParams.set("timezone", "auto");
  url.searchParams.set("forecast_days", "7");

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`Open-Meteo error: HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    daily?: OpenMeteoDaily;
    hourly?: { time: string[]; soil_moisture_0_to_7cm?: number[] };
  };
  const daily = json.daily;
  if (!daily?.time?.length) {
    throw new Error("Open-Meteo returned no daily data");
  }
  const soil = json.hourly?.soil_moisture_0_to_7cm;
  return {
    ...daily,
    soil_moisture_0_to_7cm: soil
      ? [soil[soil.length - 1] ?? 0.3]
      : [0.3],
  };
}

export function latestFromOpenMeteo(daily: OpenMeteoDaily): {
  temperature: number;
  rainfall: number;
  soil_moisture: number;
} {
  const i = daily.time.length - 1;
  const tMax = daily.temperature_2m_max[i] ?? 25;
  const tMin = daily.temperature_2m_min[i] ?? 20;
  return {
    temperature: (tMax + tMin) / 2,
    rainfall: daily.precipitation_sum[i] ?? 0,
    soil_moisture: daily.soil_moisture_0_to_7cm?.[0] ?? 0.3,
  };
}

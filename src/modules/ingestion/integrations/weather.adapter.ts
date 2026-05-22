import { store } from "../../../data/store";
import type { NormalizedFarmData } from "../../../types/domain";
import {
  fetchOpenMeteoDaily,
  latestFromOpenMeteo,
} from "../../../integrations/open-meteo";
import { farmService } from "../../farms/farm.service";

/** Weather via Open-Meteo (free, no API key). */
export async function fetchWeatherNormalizedRows(
  farmId: string,
): Promise<NormalizedFarmData[]> {
  const farm = farmService.getById(farmId);
  const daily = await fetchOpenMeteoDaily(
    farm.gps.latitude,
    farm.gps.longitude,
  );
  const latest = latestFromOpenMeteo(daily);
  const now = new Date().toISOString();
  return [
    {
      id: store.nextId("batch"),
      farm_id: farmId,
      timestamp: now,
      soil_moisture: latest.soil_moisture,
      temperature: latest.temperature,
      ndvi_index: 0.35 + (1 - latest.rainfall / 100) * 0.4,
      rainfall: latest.rainfall,
    },
  ];
}

import { store } from "../../../data/store";
import type { NormalizedFarmData } from "../../../types/domain";
import { fetchNasaPowerDaily, parToNdviProxy } from "../../../integrations/nasa-power";
import { farmService } from "../../farms/farm.service";

/** Satellite metrics via NASA POWER (free, no API key). */
export async function fetchSatelliteNormalizedRows(
  farmId: string,
): Promise<NormalizedFarmData[]> {
  const farm = farmService.getById(farmId);
  const { par, solar } = await fetchNasaPowerDaily(
    farm.gps.latitude,
    farm.gps.longitude,
  );
  const ndvi_index = parToNdviProxy(par);
  const now = new Date().toISOString();
  return [
    {
      id: store.nextId("batch"),
      farm_id: farmId,
      timestamp: now,
      soil_moisture: 0.25,
      temperature: 20 + solar * 0.8,
      ndvi_index,
      rainfall: 0,
    },
  ];
}

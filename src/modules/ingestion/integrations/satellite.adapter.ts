import { store } from "../../../data/store";
import type { NormalizedFarmData } from "../../../types/domain";
import {
  blendNdviWithLulc,
  fetchBhuvanLulcJson,
  type BhuvanLulcYear,
} from "../../../integrations/bhuvan-lulc";
import { fetchNasaPowerDaily, parToNdviProxy } from "../../../integrations/nasa-power";
import { farmService } from "../../farms/farm.service";

export type SatelliteFetchOptions = {
  year?: BhuvanLulcYear;
  distcode?: string;
  statcode?: string;
};

/**
 * Satellite metrics: NASA POWER NDVI proxy, optionally blended with
 * Bhuvan LULC agricultural land-cover when district/state code is available.
 */
export async function fetchSatelliteNormalizedRows(
  farmId: string,
  options: SatelliteFetchOptions = {},
): Promise<NormalizedFarmData[]> {
  const farm = farmService.getById(farmId);
  const { par, solar } = await fetchNasaPowerDaily(
    farm.gps.latitude,
    farm.gps.longitude,
  );
  let ndvi_index = parToNdviProxy(par);
  let crop_index = 0;

  const distcode = options.distcode ?? farm.district_code;
  const statcode = options.statcode ?? farm.state_code;
  const year = options.year ?? "1112";

  if (process.env.BHUVAN_LULC_TOKEN?.trim() && (distcode || statcode)) {
    try {
      const lulc = await fetchBhuvanLulcJson({
        year,
        distcode,
        statcode,
      });
      crop_index = lulc.crop_index;
      ndvi_index = blendNdviWithLulc(ndvi_index, crop_index);
    } catch {
      // Bhuvan optional — fall back to NASA POWER only
    }
  }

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

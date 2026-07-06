import {
  fetchBhuvanLulcJson,
  fetchBhuvanLulcPieRaw,
  type BhuvanLulcStats,
  type BhuvanLulcYear,
} from "../../integrations/bhuvan-lulc";
import { farmService } from "../farms/farm.service";

export type LulcQuery = {
  year?: BhuvanLulcYear;
  distcode?: string;
  statcode?: string;
};

function resolveLulcQuery(
  farmId: string | undefined,
  query: LulcQuery,
): LulcQuery & { year: BhuvanLulcYear } {
  const year = query.year ?? "1112";

  if (query.distcode || query.statcode) {
    return { ...query, year };
  }

  if (!farmId) {
    throw new Error("Provide distcode, statcode, or farm_id with district_code set.");
  }

  const farm = farmService.getById(farmId);
  if (farm.district_code) {
    return { distcode: farm.district_code, year };
  }
  if (farm.state_code) {
    return { statcode: farm.state_code, year };
  }

  throw new Error(
    `Farm ${farmId} has no district_code or state_code. Set via PATCH /farms/:farmId or pass distcode/statcode.`,
  );
}

export const satelliteService = {
  async getLulcStats(farmId: string | undefined, query: LulcQuery): Promise<BhuvanLulcStats> {
    const resolved = resolveLulcQuery(farmId, query);
    return fetchBhuvanLulcJson(resolved);
  },

  async getLulcPie(farmId: string | undefined, query: LulcQuery) {
    const resolved = resolveLulcQuery(farmId, query);
    const stats = await fetchBhuvanLulcJson(resolved);
    let pieRaw: Record<string, unknown> | undefined;
    try {
      pieRaw = await fetchBhuvanLulcPieRaw(resolved);
    } catch {
      pieRaw = undefined;
    }
    return { stats, pie: pieRaw };
  },
};

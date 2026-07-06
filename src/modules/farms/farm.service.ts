import { randomUUID } from "crypto";
import { isDatabaseEnabled } from "../../db/connection";
import { farmRepository } from "../../db/repositories/farm.repository";
import { store } from "../../data/store";
import type {
  Coordinates,
  CropType,
  Farm,
  GovtRegistryRecord,
  UserRole,
} from "../../types/domain";
import { recordBlockchainTx } from "../../utils/blockchain";
import { sha256, shortToken } from "../../utils/crypto";
import {
  duplicateFarmHeuristic,
  pointInPolygon,
  ringToPolygonPoints,
  validateGeoJsonPolygonFeature,
} from "../../lib/geojson";

type RegisterFarmInput = {
  farmer_name: string;
  aadhaar_id: string;
  land_survey_number: string;
  crop_type: CropType;
  land_area_acres: number;
  gps: Coordinates;
};

const assertFarm = (farm: Farm | undefined, farmId: string): Farm => {
  if (!farm) {
    throw new Error(`Farm ${farmId} not found`);
  }
  return farm;
};

const registryRecords: GovtRegistryRecord[] = [
  {
    survey_number: "SURVEY-1001",
    owner_aadhaar_id: "111122223333",
    polygon: [
      { lat: 17.3848, lon: 78.4862 },
      { lat: 17.3848, lon: 78.4874 },
      { lat: 17.3858, lon: 78.4874 },
      { lat: 17.3858, lon: 78.4862 },
    ],
  },
  {
    survey_number: "SURVEY-1002",
    owner_aadhaar_id: "444455556666",
    polygon: [
      { lat: 12.9712, lon: 77.5921 },
      { lat: 12.9712, lon: 77.5935 },
      { lat: 12.9724, lon: 77.5935 },
      { lat: 12.9724, lon: 77.5921 },
    ],
  },
];

const allocateFarmId = (): string =>
  isDatabaseEnabled() ? `farm-${randomUUID()}` : store.nextId("farm");

const getFarmIdsForFarmer = (farmerId: string): string[] =>
  store.farmsByFarmerId.get(farmerId) ?? [];

export const farmService = {
  async register(input: RegisterFarmInput) {
    const registryRecord = registryRecords.find(
      (item) => item.survey_number === input.land_survey_number,
    );

    if (!registryRecord) {
      throw new Error("Land survey number not found in government registry.");
    }

    if (registryRecord.owner_aadhaar_id !== input.aadhaar_id) {
      throw new Error("Aadhaar ownership mismatch with government registry.");
    }

    if (!pointInPolygon(input.gps, registryRecord.polygon)) {
      throw new Error(
        "Captured GPS coordinates fall outside registered land boundary.",
      );
    }

    const now = new Date().toISOString();
    const farmId = allocateFarmId();
    const metadataPayload = {
      farm_id: farmId,
      farmer_name: input.farmer_name,
      aadhaar_id: input.aadhaar_id,
      land_survey_number: input.land_survey_number,
      crop_type: input.crop_type,
      land_area_acres: input.land_area_acres,
      gps: input.gps,
      verified_at: now,
    };
    const metadataHash = sha256(JSON.stringify(metadataPayload));
    const metadataStorageRef = `postgres://farm_metadata/${farmId}`;
    const geoJsonStorageRef = `s3://agritrust/farm-geojson/${farmId}.geojson`;
    const blockchainTx = await recordBlockchainTx("createFarm", {
      farm_id: farmId,
      farm_hash: metadataHash,
      owner_did_hash: sha256(`aadhaar:${input.aadhaar_id}`),
      farmer_id: input.aadhaar_id,
      land_survey_number: input.land_survey_number,
      metadata_uri: metadataStorageRef,
      geojson_uri: geoJsonStorageRef,
    });

    const farm: Farm = {
      id: farmId,
      farmer_name: input.farmer_name,
      aadhaar_id: input.aadhaar_id,
      land_survey_number: input.land_survey_number,
      crop_type: input.crop_type,
      land_area_acres: input.land_area_acres,
      gps: input.gps,
      registry_polygon: registryRecord.polygon,
      status: "verified",
      created_at: now,
      metadata_hash: metadataHash,
      metadata_storage_ref: metadataStorageRef,
      geojson_storage_ref: geoJsonStorageRef,
      blockchain_tx_id: blockchainTx.tx_id,
      ownership_status: "verified",
      qr_token: shortToken("qr"),
    };

    const geojsonFeature: Record<string, unknown> = {
      type: "Feature",
      geometry: {
        type: "Polygon",
        coordinates: [
          registryRecord.polygon.map((coordinate) => [
            coordinate.lon,
            coordinate.lat,
          ]),
        ],
      },
      properties: {
        farm_id: farmId,
        survey_number: input.land_survey_number,
      },
    };

    store.postgresFarmMetadata.set(farmId, metadataPayload);
    store.objectStorageGeoJson.set(geoJsonStorageRef, geojsonFeature);

    store.farms.set(farm.id, farm);
    store.farmsByFarmerId.set(input.aadhaar_id, [
      ...getFarmIdsForFarmer(input.aadhaar_id),
      farm.id,
    ]);

    if (isDatabaseEnabled()) {
      await farmRepository.insert(farm, metadataPayload, geojsonFeature);
    }

    return {
      farm,
      registry_verification: {
        ownership_verified: true,
        gps_boundary_verified: true,
      },
      storage: {
        metadata_storage_ref: metadataStorageRef,
        geojson_storage_ref: geoJsonStorageRef,
      },
      blockchain: blockchainTx,
    };
  },

  getById(farmId: string): Farm {
    return assertFarm(store.farms.get(farmId), farmId);
  },

  list(): Farm[] {
    return Array.from(store.farms.values());
  },

  listByFarmerId(farmerId: string): Farm[] {
    const farmIds = getFarmIdsForFarmer(farmerId);
    return farmIds.map((farmId) => assertFarm(store.farms.get(farmId), farmId));
  },

  validateGeoJsonPolygon(input: unknown) {
    return validateGeoJsonPolygonFeature(input);
  },

  duplicateCheck(params: {
    aadhaar_id: string;
    land_survey_number: string;
    geojson?: unknown;
    exclude_farm_id?: string;
  }): { duplicate: boolean; matches: { farm_id: string; reasons: string[] }[] } {
    const matches: { farm_id: string; reasons: string[] }[] = [];
    let candidateRing: ReturnType<typeof ringToPolygonPoints> = null;
    if (params.geojson !== undefined) {
      const parsed = validateGeoJsonPolygonFeature(params.geojson);
      if (!parsed.ok) {
        throw new Error(parsed.error);
      }
      const outer = parsed.feature.geometry.coordinates[0];
      candidateRing = ringToPolygonPoints(outer as number[][]);
      if (!candidateRing) {
        throw new Error("Could not parse outer ring.");
      }
    }

    for (const farm of store.farms.values()) {
      if (params.exclude_farm_id && farm.id === params.exclude_farm_id) {
        continue;
      }
      const sameSurvey =
        farm.land_survey_number === params.land_survey_number &&
        farm.aadhaar_id === params.aadhaar_id;
      const sameAadhaar = farm.aadhaar_id === params.aadhaar_id;

      if (!candidateRing) {
        if (sameSurvey) {
          matches.push({
            farm_id: farm.id,
            reasons: ["Same land survey already registered for this Aadhaar."],
          });
        }
        continue;
      }

      const { duplicate, reasons } = duplicateFarmHeuristic({
        candidate: candidateRing,
        existing: farm.registry_polygon,
        sameSurvey,
        sameAadhaar,
      });
      if (duplicate) {
        matches.push({ farm_id: farm.id, reasons });
      }
    }

    return { duplicate: matches.length > 0, matches };
  },

  async updateFarm(
    farmId: string,
    actor: { id: string; role: UserRole },
    patch: Partial<
      Pick<
        Farm,
        | "crop_type"
        | "land_area_acres"
        | "gps"
        | "farmer_name"
        | "boundary_geojson"
        | "ownership_status"
        | "status"
        | "district_code"
        | "state_code"
      >
    >,
  ): Promise<Farm> {
    const farm = assertFarm(store.farms.get(farmId), farmId);
    const isAdmin = actor.role === "admin";
    const isOwner = farm.owner_user_id === actor.id;
    if (!isAdmin && !isOwner) {
      throw new Error("Not allowed to update this farm.");
    }
    if (!isAdmin && !farm.owner_user_id) {
      throw new Error("Farm not linked to a user; only admin may update.");
    }

    const allowedCrop = new Set<CropType>([
      "wheat",
      "rice",
      "cotton",
      "maize",
      "sugarcane",
    ]);

    if (patch.farmer_name !== undefined) {
      farm.farmer_name = patch.farmer_name;
    }
    if (patch.crop_type !== undefined) {
      if (!allowedCrop.has(patch.crop_type)) {
        throw new Error("Invalid crop_type.");
      }
      farm.crop_type = patch.crop_type;
    }
    if (patch.land_area_acres !== undefined) {
      if (typeof patch.land_area_acres !== "number" || patch.land_area_acres <= 0) {
        throw new Error("land_area_acres must be a positive number.");
      }
      farm.land_area_acres = patch.land_area_acres;
    }
    if (patch.gps !== undefined) {
      const g = patch.gps;
      if (
        typeof g.latitude !== "number" ||
        typeof g.longitude !== "number"
      ) {
        throw new Error("gps must include latitude and longitude.");
      }
      const registryRecord = registryRecords.find(
        (item) => item.survey_number === farm.land_survey_number,
      );
      if (
        registryRecord &&
        !pointInPolygon(g, registryRecord.polygon)
      ) {
        throw new Error("GPS falls outside registered land boundary.");
      }
      farm.gps = g;
    }
    if (patch.boundary_geojson !== undefined) {
      const v = validateGeoJsonPolygonFeature(patch.boundary_geojson);
      if (!v.ok) {
        throw new Error(v.error);
      }
      farm.boundary_geojson = v.feature;
    }
    if (patch.ownership_status !== undefined) {
      if (!isAdmin) {
        throw new Error("Only admin may change ownership status.");
      }
      const allowed: Farm["ownership_status"][] = [
        "draft",
        "pending_registry",
        "verified",
        "rejected",
      ];
      if (!allowed.includes(patch.ownership_status)) {
        throw new Error("Invalid ownership_status.");
      }
      farm.ownership_status = patch.ownership_status;
      if (patch.ownership_status === "verified") {
        farm.status = "verified";
      } else if (patch.ownership_status === "rejected") {
        farm.status = "rejected";
      }
    }
    if (patch.status !== undefined && isAdmin) {
      farm.status = patch.status;
    }
    if (patch.district_code !== undefined) {
      const code = String(patch.district_code).trim();
      if (code && !/^\d{4}$/.test(code)) {
        throw new Error("district_code must be a 4-digit Bhuvan code (e.g. 2301).");
      }
      farm.district_code = code || undefined;
    }
    if (patch.state_code !== undefined) {
      const code = String(patch.state_code).trim().toUpperCase();
      farm.state_code = code || undefined;
    }

    farm.updated_at = new Date().toISOString();
    farm.metadata_hash = sha256(
      JSON.stringify({
        farm_id: farm.id,
        farmer_name: farm.farmer_name,
        aadhaar_id: farm.aadhaar_id,
        land_survey_number: farm.land_survey_number,
        crop_type: farm.crop_type,
        land_area_acres: farm.land_area_acres,
        gps: farm.gps,
        updated_at: farm.updated_at,
      }),
    );
    store.farms.set(farmId, farm);
    store.postgresFarmMetadata.set(farmId, {
      ...(store.postgresFarmMetadata.get(farmId) ?? {}),
      ...farm,
    });
    if (isDatabaseEnabled()) {
      await farmRepository.updateFarm(
        farm,
        store.postgresFarmMetadata.get(farmId) as Record<string, unknown>,
      );
    }
    return farm;
  },

  async getQrPayload(
    farmId: string,
  ): Promise<{ farm_id: string; token: string; issued_at: string }> {
    const farm = assertFarm(store.farms.get(farmId), farmId);
    if (!farm.qr_token) {
      farm.qr_token = shortToken("qr");
      store.farms.set(farmId, farm);
    }
    if (isDatabaseEnabled()) {
      await farmRepository.updateQrToken(farmId, farm.qr_token);
    }
    return {
      farm_id: farmId,
      token: farm.qr_token,
      issued_at: new Date().toISOString(),
    };
  },
};

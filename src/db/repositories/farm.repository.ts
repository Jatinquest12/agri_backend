import { getPool } from "../connection";
import { store } from "../../data/store";
import type {
  CropType,
  Farm,
  FarmOwnershipStatus,
  FarmStatus,
  GeoJSONPolygonFeature,
  PolygonPoint,
} from "../../types/domain";

const mapRow = (row: Record<string, unknown>): Farm => ({
  id: String(row.id),
  farmer_name: String(row.farmer_name),
  aadhaar_id: String(row.aadhaar_id),
  land_survey_number: String(row.land_survey_number),
  crop_type: row.crop_type as CropType,
  land_area_acres: Number(row.land_area_acres),
  gps: {
    latitude: Number(row.gps_lat),
    longitude: Number(row.gps_lon),
  },
  registry_polygon: row.registry_polygon as PolygonPoint[],
  status: row.status as FarmStatus,
  created_at: (row.created_at as Date).toISOString(),
  metadata_hash: String(row.metadata_hash),
  metadata_storage_ref: String(row.metadata_storage_ref),
  geojson_storage_ref: String(row.geojson_storage_ref),
  blockchain_tx_id: String(row.blockchain_tx_id),
  updated_at: row.updated_at
    ? (row.updated_at as Date).toISOString()
    : undefined,
  owner_user_id: row.owner_user_id ? String(row.owner_user_id) : undefined,
  ownership_status: row.ownership_status
    ? (row.ownership_status as FarmOwnershipStatus)
    : undefined,
  qr_token: row.qr_token ? String(row.qr_token) : undefined,
  boundary_geojson: row.boundary_geojson
    ? (row.boundary_geojson as GeoJSONPolygonFeature)
    : undefined,
});

export const farmRepository = {
  async listAll(): Promise<Farm[]> {
    const r = await getPool().query(
      "SELECT * FROM farms ORDER BY created_at ASC",
    );
    return r.rows.map((row) => mapRow(row as Record<string, unknown>));
  },

  async insert(
    farm: Farm,
    metadataPayload: Record<string, unknown>,
    geojsonObject: Record<string, unknown>,
  ): Promise<void> {
    await getPool().query(
      `INSERT INTO farms (
        id, farmer_name, aadhaar_id, land_survey_number, crop_type, land_area_acres,
        gps_lat, gps_lon, registry_polygon, status, created_at,
        metadata_hash, metadata_storage_ref, geojson_storage_ref, blockchain_tx_id,
        updated_at, owner_user_id, ownership_status, qr_token, boundary_geojson,
        metadata_payload, geojson_object
      ) VALUES (
        $1,$2,$3,$4,$5,$6,$7,$8,$9::jsonb,$10,$11,$12,$13,$14,$15,$16,$17,$18,$19,$20::jsonb,
        $21::jsonb,$22::jsonb
      )`,
      [
        farm.id,
        farm.farmer_name,
        farm.aadhaar_id,
        farm.land_survey_number,
        farm.crop_type,
        farm.land_area_acres,
        farm.gps.latitude,
        farm.gps.longitude,
        JSON.stringify(farm.registry_polygon),
        farm.status,
        farm.created_at,
        farm.metadata_hash,
        farm.metadata_storage_ref,
        farm.geojson_storage_ref,
        farm.blockchain_tx_id,
        farm.updated_at ?? null,
        farm.owner_user_id ?? null,
        farm.ownership_status ?? null,
        farm.qr_token ?? null,
        farm.boundary_geojson ? JSON.stringify(farm.boundary_geojson) : null,
        JSON.stringify(metadataPayload),
        JSON.stringify(geojsonObject),
      ],
    );
  },

  async updateFarm(
    farm: Farm,
    metadataPayload: Record<string, unknown>,
  ): Promise<void> {
    await getPool().query(
      `UPDATE farms SET
        farmer_name = $2,
        crop_type = $3,
        land_area_acres = $4,
        gps_lat = $5,
        gps_lon = $6,
        metadata_hash = $7,
        updated_at = $8,
        boundary_geojson = $9::jsonb,
        qr_token = $10,
        metadata_payload = $11::jsonb
      WHERE id = $1`,
      [
        farm.id,
        farm.farmer_name,
        farm.crop_type,
        farm.land_area_acres,
        farm.gps.latitude,
        farm.gps.longitude,
        farm.metadata_hash,
        farm.updated_at ?? new Date().toISOString(),
        farm.boundary_geojson ? JSON.stringify(farm.boundary_geojson) : null,
        farm.qr_token ?? null,
        JSON.stringify(metadataPayload),
      ],
    );
  },

  async updateQrToken(farmId: string, token: string): Promise<void> {
    await getPool().query(
      "UPDATE farms SET qr_token = $2 WHERE id = $1",
      [farmId, token],
    );
  },

  /** Load all farms from Postgres into the in-memory store (used on boot + after external writes). */
  async hydrateToStore(): Promise<void> {
    const farms = await this.listAll();
    store.farms.clear();
    store.farmsByFarmerId.clear();
    for (const farm of farms) {
      store.farms.set(farm.id, farm);
      const list = store.farmsByFarmerId.get(farm.aadhaar_id) ?? [];
      list.push(farm.id);
      store.farmsByFarmerId.set(farm.aadhaar_id, list);
    }

    const metaRows = await getPool().query(
      "SELECT id, metadata_payload, geojson_object, geojson_storage_ref FROM farms",
    );
    for (const row of metaRows.rows) {
      const id = String(row.id);
      store.postgresFarmMetadata.set(
        id,
        row.metadata_payload as Record<string, unknown>,
      );
      store.objectStorageGeoJson.set(
        String(row.geojson_storage_ref),
        row.geojson_object as Record<string, unknown>,
      );
    }
  },
};

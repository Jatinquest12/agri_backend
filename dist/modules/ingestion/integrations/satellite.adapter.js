"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchSatelliteNormalizedRows = fetchSatelliteNormalizedRows;
const store_1 = require("../../../data/store");
const nasa_power_1 = require("../../../integrations/nasa-power");
const farm_service_1 = require("../../farms/farm.service");
/** Satellite metrics via NASA POWER (free, no API key). */
async function fetchSatelliteNormalizedRows(farmId) {
    const farm = farm_service_1.farmService.getById(farmId);
    const { par, solar } = await (0, nasa_power_1.fetchNasaPowerDaily)(farm.gps.latitude, farm.gps.longitude);
    const ndvi_index = (0, nasa_power_1.parToNdviProxy)(par);
    const now = new Date().toISOString();
    return [
        {
            id: store_1.store.nextId("batch"),
            farm_id: farmId,
            timestamp: now,
            soil_moisture: 0.25,
            temperature: 20 + solar * 0.8,
            ndvi_index,
            rainfall: 0,
        },
    ];
}

"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.fetchWeatherNormalizedRows = fetchWeatherNormalizedRows;
const store_1 = require("../../../data/store");
const open_meteo_1 = require("../../../integrations/open-meteo");
const farm_service_1 = require("../../farms/farm.service");
/** Weather via Open-Meteo (free, no API key). */
async function fetchWeatherNormalizedRows(farmId) {
    const farm = farm_service_1.farmService.getById(farmId);
    const daily = await (0, open_meteo_1.fetchOpenMeteoDaily)(farm.gps.latitude, farm.gps.longitude);
    const latest = (0, open_meteo_1.latestFromOpenMeteo)(daily);
    const now = new Date().toISOString();
    return [
        {
            id: store_1.store.nextId("batch"),
            farm_id: farmId,
            timestamp: now,
            soil_moisture: latest.soil_moisture,
            temperature: latest.temperature,
            ndvi_index: 0.35 + (1 - latest.rainfall / 100) * 0.4,
            rainfall: latest.rainfall,
        },
    ];
}

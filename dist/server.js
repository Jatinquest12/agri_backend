"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
const app_1 = require("./app");
const connection_1 = require("./db/connection");
const migrate_1 = require("./db/migrate");
const farm_repository_1 = require("./db/repositories/farm.repository");
const proof_repository_1 = require("./db/repositories/proof.repository");
const audit_service_1 = require("./modules/audit/audit.service");
const store_1 = require("./data/store");
const workers_1 = require("./workers");
const port = Number(process.env.PORT ?? 5000);
async function main() {
    if ((0, connection_1.isDatabaseEnabled)()) {
        await (0, connection_1.ensureDatabaseExists)();
        await (0, migrate_1.runMigrations)();
        await farm_repository_1.farmRepository.hydrateToStore();
        await audit_service_1.auditService.hydrateFromDatabase();
        await proof_repository_1.proofRepository.hydrateToStore(store_1.store.unifiedProofsById, store_1.store.proofDocumentsByHash);
        // eslint-disable-next-line no-console
        console.log("[db] PostgreSQL ready (schema synced, farms hydrated)");
    }
    await (0, workers_1.startBackgroundWorkers)();
    app_1.app.listen(port, () => {
        // eslint-disable-next-line no-console
        console.log(`AgriSentinel backend running on http://localhost:${port}`);
    });
}
main().catch((err) => {
    // eslint-disable-next-line no-console
    console.error(err);
    process.exit(1);
});

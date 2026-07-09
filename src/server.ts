import { app } from "./app";
import { ensureDatabaseExists, isDatabaseEnabled } from "./db/connection";
import { runMigrations } from "./db/migrate";
import { farmRepository } from "./db/repositories/farm.repository";
import { proofRepository } from "./db/repositories/proof.repository";
import { auditService } from "./modules/audit/audit.service";
import { store } from "./data/store";
import { startBackgroundWorkers } from "./workers";

const port = Number(process.env.PORT ?? 5000);

async function main(): Promise<void> {
  if (isDatabaseEnabled()) {
    await ensureDatabaseExists();
    await runMigrations();
    await farmRepository.hydrateToStore();
    await auditService.hydrateFromDatabase();
    await proofRepository.hydrateToStore(
      store.unifiedProofsById,
      store.proofDocumentsByHash,
    );
    // eslint-disable-next-line no-console
    console.log("[db] PostgreSQL ready (schema synced, farms hydrated)");
  }

  await startBackgroundWorkers();

  app.listen(port, "0.0.0.0", () => {
    // eslint-disable-next-line no-console
    console.log(`AgriSentinel backend running on:`);
    // eslint-disable-next-line no-console
    console.log(`- Local:    http://localhost:${port}`);
    // eslint-disable-next-line no-console
    console.log(`- Network:  http://192.168.1.15:${port}`);
  });
}

main().catch((err) => {
  // eslint-disable-next-line no-console
  console.error(err);
  process.exit(1);
});

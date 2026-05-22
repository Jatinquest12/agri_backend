import { Pool, type PoolConfig } from "pg";

let pool: Pool | undefined;

export function isDatabaseEnabled(): boolean {
  return Boolean(
    process.env.DATABASE_URL?.trim() || process.env.DB_NAME?.trim(),
  );
}

export function getConnectionString(): string {
  if (process.env.DATABASE_URL?.trim()) {
    return process.env.DATABASE_URL.trim();
  }
  const host = process.env.DB_HOST ?? "127.0.0.1";
  const port = process.env.DB_PORT ?? "5432";
  const user = encodeURIComponent(process.env.DB_USER ?? "postgres");
  const password = encodeURIComponent(process.env.DB_PASSWORD ?? "");
  const name = process.env.DB_NAME ?? "postgres";
  const ssl =
    String(process.env.DB_SSLMODE ?? "").toLowerCase() === "disable"
      ? "?sslmode=disable"
      : "";
  return `postgresql://${user}:${password}@${host}:${port}/${name}${ssl}`;
}

export function getPool(): Pool {
  if (!pool) {
    const config: PoolConfig = {
      connectionString: getConnectionString(),
      max: Number(process.env.DB_POOL_MAX ?? 10),
      idleTimeoutMillis: 30_000,
    };
    pool = new Pool(config);
  }
  return pool;
}

export async function closePool(): Promise<void> {
  if (pool) {
    await pool.end();
    pool = undefined;
  }
}

export async function pingDatabase(): Promise<boolean> {
  const client = await getPool().connect();
  try {
    await client.query("SELECT 1");
    return true;
  } finally {
    client.release();
  }
}

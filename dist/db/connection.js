"use strict";
Object.defineProperty(exports, "__esModule", { value: true });
exports.isDatabaseEnabled = isDatabaseEnabled;
exports.getConnectionString = getConnectionString;
exports.ensureDatabaseExists = ensureDatabaseExists;
exports.getPool = getPool;
exports.closePool = closePool;
exports.pingDatabase = pingDatabase;
const pg_1 = require("pg");
let pool;
function isDatabaseEnabled() {
    return Boolean(process.env.DATABASE_URL?.trim() || process.env.DB_NAME?.trim());
}
function getConnectionString() {
    if (process.env.DATABASE_URL?.trim()) {
        return process.env.DATABASE_URL.trim();
    }
    const host = process.env.DB_HOST ?? "127.0.0.1";
    const port = process.env.DB_PORT ?? "5432";
    const user = encodeURIComponent(process.env.DB_USER ?? "postgres");
    const password = encodeURIComponent(process.env.DB_PASSWORD ?? "");
    const name = process.env.DB_NAME ?? "postgres";
    const ssl = String(process.env.DB_SSLMODE ?? "").toLowerCase() === "disable"
        ? "?sslmode=disable"
        : "";
    return `postgresql://${user}:${password}@${host}:${port}/${name}${ssl}`;
}
/** Create DB_NAME on the server if missing (dev convenience). */
async function ensureDatabaseExists() {
    const dbName = process.env.DB_NAME?.trim();
    if (!dbName || process.env.DATABASE_URL?.trim()) {
        return;
    }
    const host = process.env.DB_HOST ?? "127.0.0.1";
    const port = process.env.DB_PORT ?? "5432";
    const user = process.env.DB_USER ?? "postgres";
    const password = process.env.DB_PASSWORD ?? "";
    const admin = new pg_1.Pool({
        host,
        port: Number(port),
        user,
        password,
        database: "postgres",
        max: 1,
    });
    try {
        const { rows } = await admin.query("SELECT 1 FROM pg_database WHERE datname = $1", [dbName]);
        if (rows.length === 0) {
            await admin.query(`CREATE DATABASE "${dbName.replace(/"/g, '""')}"`);
            // eslint-disable-next-line no-console
            console.log(`[db] Created database "${dbName}"`);
        }
    }
    finally {
        await admin.end();
    }
}
function getPool() {
    if (!pool) {
        const config = {
            connectionString: getConnectionString(),
            max: Number(process.env.DB_POOL_MAX ?? 10),
            idleTimeoutMillis: 30000,
        };
        pool = new pg_1.Pool(config);
    }
    return pool;
}
async function closePool() {
    if (pool) {
        await pool.end();
        pool = undefined;
    }
}
async function pingDatabase() {
    const client = await getPool().connect();
    try {
        await client.query("SELECT 1");
        return true;
    }
    finally {
        client.release();
    }
}

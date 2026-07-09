https://github.com/Jatinquest12/agri_backend.git# Agritrust Backend

Express + TypeScript backend aligned with the Agritrust proposal workflow:

1. Register and verify farm
2. Ingest IoT/satellite/weather data
3. Generate AI crop insight
4. Generate Proof of Agriculture (PoA) hash
5. Trigger insurance claim on anomaly
6. Generate farmer credit score
7. Issue traceability QR token

## MVP platform services (in-memory)

Authentication uses OTP + JWT access/refresh tokens, RBAC (`farmer`, `admin`, `agronomist`), and refresh session revocation. Farm APIs add GeoJSON validation, duplicate heuristics, QR payloads, and admin/agronomist updates. Ingestion queues jobs with satellite/weather/manual stubs. Proof engine builds canonical JSON, SHA-256 hashes, optional `anchorProof` ledger entries, and public verify. Files support signed upload tickets, AES-256-GCM versions, and lifecycle flags. Notifications use Resend/Twilio/SMTP when configured, with outbox retry workers. Audit logs persist to PostgreSQL when `DATABASE_URL` is set. Weather/satellite ingestion uses Open-Meteo, NASA POWER, and Bhuvan LULC 50k (NRSC). Files upload to local `STORAGE_LOCAL_PATH` or S3/MinIO.

| Area | Routes |
| --- | --- |
| Auth | `POST /api/auth/otp/request`, `POST /api/auth/otp/verify`, `POST /api/auth/refresh`, `POST /api/auth/logout`, `GET /api/auth/me` |
| Farms | `POST /api/farms/geojson/validate`, `POST /api/farms/duplicate-check`, `PATCH /api/farms/:farmId`, `GET /api/farms/:farmId/qr` (+ existing register/list/get) |
| Ingestion | `POST /api/ingestion/jobs`, `GET /api/ingestion/jobs/:jobId`, `POST /api/ingestion/jobs/:jobId/process` |
| Satellite (Bhuvan LULC) | `GET /api/satellite/lulc`, `GET /api/satellite/lulc/pie`, `GET /api/satellite/farms/:farmId/lulc` |
| Proof | `POST /api/proof/create`, `GET /api/proof/:id`, `POST /api/proof/verify` (+ legacy `/documents` routes) |
| Blockchain | `GET /api/blockchain/status` — Fabric gateway health (`Health` on each contract when `FABRIC_ENABLED=true`) |
| Files | `POST /api/files/upload/init`, `PUT /api/files/raw/:uploadId`, `POST /api/files/upload/:uploadId/complete`, `GET /api/files/:assetId/versions`, `GET /api/files/:assetId/download`, `PATCH /api/files/:assetId/lifecycle` |
| Notifications | `POST /api/notifications/send`, `GET /api/notifications/outbox` (admin) |
| Audit | `GET /api/audit/logs?type=&limit=` (admin), `POST /api/audit/compliance` |
| Analytics | `GET /api/analytics/dashboard`, `GET /api/analytics/farms/:farmId`, `GET /api/analytics/crops/trends` |
| OpenAPI aliases | `POST /api/farm/create`, `GET /api/farm/:id`, `PUT /api/farm/update`, `POST /api/sensor/data`, `POST /api/satellite/data`, `POST /api/weather/data`, `POST /api/proof/create`, `GET /api/proof/:id`, `POST /api/proof/verify` |

Copy `.env.example` to `.env`. For deterministic OTP in dev set `DEMO_OTP=123456`. Grant admin with `ADMIN_PHONES` (comma-separated digits). When `DEMO_PHONE` is set, admin phones in `ADMIN_PHONES` are also allowed to request OTP.

**Frontend:** In `agri_frontend/agro_frontend`, copy `.env.example` to `.env.local` and set `NEXT_PUBLIC_BACKEND_API_BASE` (must end with `/api`) to match this server. Farmer and admin dashboards, farm lists, farm detail, public `/verify/p/[farmId]`, farmer proof, and admin verification consume `GET /api/farms`, `GET /api/farms/:farmId`, `GET /api/blockchain/status`, and `GET /api/proof/verify`.

When **`DATABASE_URL`** or **`DB_NAME`** is set, the API runs **PostgreSQL migrations on startup** (`app_users`, `refresh_sessions`, `farms`), persists auth + farms, and **re-hydrates** the in-memory farm cache from the database so existing modules keep working. Check `GET /health/db` after start.

## Run

```bash
npm install
npm run typecheck
npm run dev
```

**Windows + WSL:** If the repo is opened via `\\wsl.localhost\...`, run `npm install` / `npm run typecheck` **inside a WSL shell** (`cd ~/Agritrust/agri_backend`). Running npm from Windows on that UNC path often fails during cleanup (`EISDIR` / `EPERM`), and `cmd` cannot use a UNC path as the current directory so `tsc` may not be found.

Server runs on `http://localhost:5000` by default.

## Main Endpoints

- `GET /health`
- `POST /api/farms/register`
- `POST /api/monitoring/:farmId/ingest/iot`
- `POST /api/monitoring/:farmId/ingest/satellite`
- `POST /api/monitoring/:farmId/ingest/weather`
- `POST /api/monitoring/:farmId/normalize`
- `POST /api/monitoring/:farmId/ai/run`
- `POST /api/poa/:farmId/generate`
- `POST /api/insurance/:farmId/evaluate`
- `POST /api/credit/:farmId/generate`
- `GET /api/farmer/:farmerId/credit-profile`
- `POST /api/traceability/:farmId/products/tag`
- `GET /api/traceability/scan/:token`
- `POST /api/workflow/:farmId/run-cycle`

## Fabric Gateway Integration

Blockchain calls use Hyperledger Fabric when `FABRIC_ENABLED=true`.  
If disabled (default), backend uses in-memory fallback transactions.

Set these env vars to enable Fabric (see `.env.example`):

- `FABRIC_ENABLED=true`
- `FABRIC_GATEWAY_ENDPOINT=localhost:7051`
- `FABRIC_TLS_CERT_PATH=/path/to/peer/tls/ca.crt`
- `FABRIC_MSP_ID=Org1MSP`
- `FABRIC_IDENTITY_CERT_PATH=/path/to/user/signcerts/cert.pem`
- `FABRIC_IDENTITY_KEY_PATH=/path/to/user/keystore/key_sk`
- `FABRIC_CHANNEL=agritrust-channel` (default if omitted)
- `FABRIC_CHAINCODE_FARM`, `FABRIC_CHAINCODE_DATA`, `FABRIC_CHAINCODE_PROOF` — or **`FABRIC_AGGREGATED=true`** with a single **`FABRIC_CHAINCODE`** when using `cmd/agrimvp`
- Optional: `FABRIC_CHANNEL_FARM`, `FABRIC_CHANNEL_DATA`, `FABRIC_CHANNEL_PROOF` for multi-channel routing
- `FABRIC_SERVER_HOST_OVERRIDE=peer0.org1.example.com` (optional)

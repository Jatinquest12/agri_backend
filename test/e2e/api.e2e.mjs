/**
 * Backend API end-to-end tests (Node built-in test runner).
 * Run: npm run test:e2e
 */
import assert from "node:assert/strict";
import { describe, it, before } from "node:test";

const BASE = process.env.E2E_API_BASE ?? "http://127.0.0.1:5000/api";
const PHONE = process.env.DEMO_PHONE ?? "9898989898";
const OTP = process.env.DEMO_OTP ?? "123456";

async function json(method, path, body, token) {
  const res = await fetch(`${BASE}${path}`, {
    method,
    headers: {
      "Content-Type": "application/json",
      ...(token ? { Authorization: `Bearer ${token}` } : {}),
    },
    body: body ? JSON.stringify(body) : undefined,
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    throw new Error(
      `${method} ${path} → ${res.status}: ${data.message ?? JSON.stringify(data)}`,
    );
  }
  return data;
}

describe("Agritrust API E2E", () => {
  let accessToken = "";
  let farmId = "";
  let proofId = "";
  let proofHash = "";

  before(async () => {
    const health = await fetch(`${BASE.replace(/\/api$/, "")}/health`);
    assert.equal(health.ok, true, "Backend /health must be up");
  });

  it("health returns ok", async () => {
    const res = await fetch(`${BASE.replace(/\/api$/, "")}/health`);
    const data = await res.json();
    assert.equal(data.status, "ok");
  });

  it("OTP request + verify issues JWT", async () => {
    await json("POST", "/auth/otp/request", { phone: PHONE });
    const tokens = await json("POST", "/auth/otp/verify", {
      phone: PHONE,
      code: OTP,
    });
    assert.ok(tokens.access_token);
    assert.ok(tokens.refresh_token);
    assert.equal(tokens.user.phone, PHONE);
    accessToken = tokens.access_token;
  });

  it("GET /auth/me returns current user", async () => {
    const { user } = await json("GET", "/auth/me", null, accessToken);
    assert.equal(user.phone, PHONE);
  });

  it("POST /farm/create registers demo farm", async () => {
    const body = {
      farmer_name: "E2E Farmer",
      aadhaar_id: "111122223333",
      land_survey_number: "SURVEY-1001",
      crop_type: "rice",
      land_area_acres: 2.5,
      gps: { latitude: 17.3852, longitude: 78.4869 },
    };
    const reg = await json("POST", "/farm/create", body, accessToken);
    farmId = reg.farm?.id ?? reg.id;
    assert.ok(farmId, "farm id required");
  });

  it("GET /farm/:id returns registered farm", async () => {
    const { farm } = await json("GET", `/farm/${farmId}`, null, accessToken);
    assert.equal(farm.id, farmId);
    assert.equal(farm.crop_type, "rice");
  });

  it("POST /proof/create builds proof document", async () => {
    const { proof } = await json(
      "POST",
      "/proof/create",
      { farm_id: farmId },
      accessToken,
    );
    proofId = proof.id;
    proofHash = proof.content_hash;
    assert.ok(proofId);
    assert.ok(proofHash);
  });

  it("GET /proof/:id fetches proof by id", async () => {
    const { proof } = await json("GET", `/proof/${proofId}`);
    assert.equal(proof.id, proofId);
    assert.equal(proof.content_hash, proofHash);
  });

  it("POST /proof/verify confirms proof", async () => {
    const result = await json("POST", "/proof/verify", {
      farm_id: farmId,
      proof_id: proofId,
      hash: proofHash,
    });
    assert.equal(result.verified, true);
  });

  it("POST /weather/data queues ingestion (Open-Meteo)", async () => {
    const res = await json(
      "POST",
      "/weather/data",
      { farm_id: farmId },
      accessToken,
    );
    assert.ok(res.job?.id || res.raw_record, "weather ingest response");
  });

  it("GET /analytics/crops/trends returns trends", async () => {
    const data = await json("GET", "/analytics/crops/trends", null, accessToken);
    assert.ok(Array.isArray(data.trends));
  });
});

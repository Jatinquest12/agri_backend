/**
 * Bhuvan NRSC LULC 50k statistics API.
 * https://bhuvan-app1.nrsc.gov.in/api/lulc/curljson.php
 */

export type BhuvanLulcYear = "0506" | "1112";

export const BHUVAN_LULC_JSON_URL =
  "https://bhuvan-app1.nrsc.gov.in/api/lulc/curljson.php";
export const BHUVAN_LULC_PIE_URL =
  "https://bhuvan-app1.nrsc.gov.in/api/lulc/curlpie.php";

/** NRSC 50k LULC aggregated class legend (l01–l24). */
export const LULC_CLASS_LABELS: Record<string, string> = {
  l01: "Kharif crop",
  l02: "Rabi crop",
  l03: "Zaid crop",
  l04: "Current fallow",
  l05: "Plantation",
  l06: "Evergreen forest",
  l07: "Semi-evergreen forest",
  l08: "Moist deciduous forest",
  l09: "Dry deciduous forest",
  l10: "Littoral / swamp forest",
  l11: "Scrub / degraded forest",
  l12: "Grassland / grazing land",
  l13: "River / stream",
  l14: "Tank / pond",
  l15: "Reservoir / lake",
  l16: "Canal",
  l17: "Coastal sand",
  l18: "Salt affected",
  l19: "Built-up",
  l20: "Industrial",
  l21: "Mining",
  l22: "Barren / wasteland",
  l23: "Snow / glacier",
  l24: "Others / aquaculture",
};

/** Agricultural LULC classes used for crop-index proxy. */
export const AGRICULTURAL_LULC_KEYS = ["l01", "l02", "l03", "l04", "l05"] as const;

export type LulcClassStat = {
  code: string;
  label: string;
  area_sqkm: number;
  percent: number;
};

export type BhuvanLulcStats = {
  name: string;
  year: BhuvanLulcYear;
  scope: "district" | "state";
  scope_code: string;
  total_area_sqkm: number;
  classes: LulcClassStat[];
  agricultural_area_sqkm: number;
  agricultural_percent: number;
  crop_index: number;
  source: "bhuvan";
  fetched_at: string;
};

type BhuvanRawResponse = Record<string, string>;

const bhuvanHeaders = {
  "Content-Type": "application/x-www-form-urlencoded",
};

function parseNum(raw: string | undefined): number {
  const n = Number.parseFloat(String(raw ?? "").trim());
  return Number.isFinite(n) ? n : 0;
}

function getBhuvanToken(): string {
  const token = process.env.BHUVAN_LULC_TOKEN?.trim();
  if (!token) {
    throw new Error(
      "BHUVAN_LULC_TOKEN is not configured. Register at Bhuvan and set the token in .env.",
    );
  }
  return token;
}

function buildBhuvanUrl(
  baseUrl: string,
  params: {
    year: BhuvanLulcYear;
    distcode?: string;
    statcode?: string;
  },
): string {
  const url = new URL(baseUrl);
  url.searchParams.set("year", params.year);
  url.searchParams.set("token", getBhuvanToken());
  if (params.distcode) {
    url.searchParams.set("distcode", params.distcode);
  } else if (params.statcode) {
    url.searchParams.set("statcode", params.statcode);
  } else {
    throw new Error("Either distcode or statcode is required for Bhuvan LULC.");
  }
  return url.toString();
}

export function parseBhuvanLulcResponse(
  raw: BhuvanRawResponse,
  params: {
    year: BhuvanLulcYear;
    distcode?: string;
    statcode?: string;
  },
): BhuvanLulcStats {
  const name = String(raw.name ?? raw["0"] ?? "Unknown").trim();
  const total = parseNum(raw.totalarea ?? raw["1"]);
  const scope: BhuvanLulcStats["scope"] = params.distcode ? "district" : "state";
  const scope_code = params.distcode ?? params.statcode ?? "";

  const classes: LulcClassStat[] = [];
  for (let i = 1; i <= 24; i += 1) {
    const code = `l${String(i).padStart(2, "0")}`;
    const area = parseNum(raw[code] ?? raw[String(i + 1)]);
    const percent = total > 0 ? (area / total) * 100 : 0;
    if (area <= 0) continue;
    classes.push({
      code,
      label: LULC_CLASS_LABELS[code] ?? code,
      area_sqkm: Number(area.toFixed(4)),
      percent: Number(percent.toFixed(4)),
    });
  }

  classes.sort((a, b) => b.area_sqkm - a.area_sqkm);

  let agricultural_area_sqkm = 0;
  for (const key of AGRICULTURAL_LULC_KEYS) {
    agricultural_area_sqkm += parseNum(raw[key]);
  }
  const agricultural_percent =
    total > 0 ? (agricultural_area_sqkm / total) * 100 : 0;
  const crop_index = Number(
    Math.min(1, Math.max(0, agricultural_percent / 100)).toFixed(4),
  );

  return {
    name,
    year: params.year,
    scope,
    scope_code,
    total_area_sqkm: Number(total.toFixed(4)),
    classes,
    agricultural_area_sqkm: Number(agricultural_area_sqkm.toFixed(4)),
    agricultural_percent: Number(agricultural_percent.toFixed(4)),
    crop_index,
    source: "bhuvan",
    fetched_at: new Date().toISOString(),
  };
}

export async function fetchBhuvanLulcJson(params: {
  year?: BhuvanLulcYear;
  distcode?: string;
  statcode?: string;
}): Promise<BhuvanLulcStats> {
  const year = params.year ?? "1112";
  const url = buildBhuvanUrl(BHUVAN_LULC_JSON_URL, { ...params, year });

  const res = await fetch(url, { headers: bhuvanHeaders });
  if (!res.ok) {
    throw new Error(`Bhuvan LULC error: HTTP ${res.status}`);
  }

  const raw = (await res.json()) as BhuvanRawResponse;
  if (!raw || typeof raw !== "object") {
    throw new Error("Bhuvan LULC returned invalid JSON.");
  }
  if (Object.keys(raw).length === 0) {
    throw new Error("Bhuvan LULC returned empty response for the given code.");
  }

  return parseBhuvanLulcResponse(raw, { year, ...params });
}

/** Pie/chart endpoint — same params, raw JSON passthrough for chart widgets. */
export async function fetchBhuvanLulcPieRaw(params: {
  year?: BhuvanLulcYear;
  distcode?: string;
  statcode?: string;
}): Promise<Record<string, unknown>> {
  const year = params.year ?? "1112";
  const url = buildBhuvanUrl(BHUVAN_LULC_PIE_URL, { ...params, year });

  const res = await fetch(url, { headers: bhuvanHeaders });
  if (!res.ok) {
    throw new Error(`Bhuvan LULC pie error: HTTP ${res.status}`);
  }
  return (await res.json()) as Record<string, unknown>;
}

/** Blend NASA NDVI proxy with Bhuvan agricultural land-cover share. */
export function blendNdviWithLulc(
  ndviProxy: number,
  cropIndex: number,
  weight = 0.35,
): number {
  const w = Math.min(1, Math.max(0, weight));
  return Number((ndviProxy * (1 - w) + cropIndex * w).toFixed(4));
}

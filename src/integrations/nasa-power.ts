/**
 * NASA POWER — free agro-meteorology API (no key).
 * PAR used as vegetation vigor proxy for NDVI estimate.
 */

export async function fetchNasaPowerDaily(
  lat: number,
  lon: number,
): Promise<{ par: number; solar: number }> {
  const end = new Date();
  const start = new Date(end.getTime() - 7 * 24 * 60 * 60 * 1000);
  const fmt = (d: Date) =>
    `${d.getUTCFullYear()}${String(d.getUTCMonth() + 1).padStart(2, "0")}${String(d.getUTCDate()).padStart(2, "0")}`;

  const url = new URL(
    "https://power.larc.nasa.gov/api/temporal/daily/point",
  );
  url.searchParams.set("parameters", "ALLSKY_SFC_PAR_TOT,ALLSKY_SFC_SW_DWN");
  url.searchParams.set("community", "AG");
  url.searchParams.set("longitude", String(lon));
  url.searchParams.set("latitude", String(lat));
  url.searchParams.set("start", fmt(start));
  url.searchParams.set("end", fmt(end));
  url.searchParams.set("format", "JSON");

  const res = await fetch(url.toString());
  if (!res.ok) {
    throw new Error(`NASA POWER error: HTTP ${res.status}`);
  }
  const json = (await res.json()) as {
    properties?: {
      parameter?: {
        ALLSKY_SFC_PAR_TOT?: Record<string, number>;
        ALLSKY_SFC_SW_DWN?: Record<string, number>;
      };
    };
  };
  const parMap = json.properties?.parameter?.ALLSKY_SFC_PAR_TOT ?? {};
  const solarMap = json.properties?.parameter?.ALLSKY_SFC_SW_DWN ?? {};
  const parKeys = Object.keys(parMap).sort();
  const lastKey = parKeys[parKeys.length - 1];
  const par = lastKey ? (parMap[lastKey] ?? 20) : 20;
  const solar = lastKey ? (solarMap[lastKey] ?? 15) : 15;
  return { par, solar };
}

/** Map PAR (mol/m²/day) to NDVI-like index 0–1 */
export function parToNdviProxy(par: number): number {
  const normalized = Math.min(1, Math.max(0, par / 35));
  return 0.2 + normalized * 0.65;
}

import type { Coordinates, GeoJSONPolygonFeature, PolygonPoint } from "../types/domain";

const isFiniteNumber = (n: unknown): n is number =>
  typeof n === "number" && Number.isFinite(n);

/** Ray casting: point inside polygon (lat/lon vertices). */
export const pointInPolygon = (
  point: Coordinates,
  polygon: PolygonPoint[],
): boolean => {
  if (polygon.length < 3) return false;
  let isInside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i, i += 1) {
    const xi = polygon[i].lon;
    const yi = polygon[i].lat;
    const xj = polygon[j].lon;
    const yj = polygon[j].lat;

    const intersects =
      yi > point.latitude !== yj > point.latitude &&
      point.longitude <
        ((xj - xi) * (point.latitude - yi)) / (yj - yi === 0 ? 1e-9 : yj - yi) +
          xi;

    if (intersects) {
      isInside = !isInside;
    }
  }
  return isInside;
};

export function ringToPolygonPoints(ring: number[][]): PolygonPoint[] | null {
  if (!Array.isArray(ring) || ring.length < 4) return null;
  const pts: PolygonPoint[] = [];
  for (const pair of ring) {
    if (!Array.isArray(pair) || pair.length < 2) return null;
    const lon = pair[0];
    const lat = pair[1];
    if (!isFiniteNumber(lon) || !isFiniteNumber(lat)) return null;
    if (lat < -90 || lat > 90 || lon < -180 || lon > 180) return null;
    pts.push({ lat, lon });
  }
  const first = pts[0];
  const last = pts[pts.length - 1];
  if (first.lat !== last.lat || first.lon !== last.lon) return null;
  return pts;
}

export function validateGeoJsonPolygonFeature(
  input: unknown,
): { ok: true; feature: GeoJSONPolygonFeature } | { ok: false; error: string } {
  if (!input || typeof input !== "object") {
    return { ok: false, error: "Body must be a GeoJSON object." };
  }
  const obj = input as Record<string, unknown>;
  if (obj.type !== "Feature") {
    return { ok: false, error: "GeoJSON type must be Feature." };
  }
  const geom = obj.geometry;
  if (!geom || typeof geom !== "object") {
    return { ok: false, error: "Missing geometry." };
  }
  const g = geom as Record<string, unknown>;
  if (g.type !== "Polygon") {
    return { ok: false, error: "Geometry type must be Polygon." };
  }
  const coords = g.coordinates;
  if (!Array.isArray(coords) || coords.length === 0) {
    return { ok: false, error: "Polygon coordinates missing." };
  }
  const outer = coords[0];
  const ring = ringToPolygonPoints(outer as number[][]);
  if (!ring) {
    return {
      ok: false,
      error:
        "Outer ring invalid: need closed ring (first=last), ≥4 positions, lat/lon in valid ranges.",
    };
  }
  const feature: GeoJSONPolygonFeature = {
    type: "Feature",
    geometry: { type: "Polygon", coordinates: coords as number[][][] },
    properties:
      obj.properties && typeof obj.properties === "object"
        ? (obj.properties as Record<string, string | number | boolean>)
        : undefined,
  };
  return { ok: true, feature };
}

export function bboxOfPolygon(poly: PolygonPoint[]): {
  minLat: number;
  maxLat: number;
  minLon: number;
  maxLon: number;
} {
  let minLat = poly[0].lat;
  let maxLat = poly[0].lat;
  let minLon = poly[0].lon;
  let maxLon = poly[0].lon;
  for (const p of poly) {
    minLat = Math.min(minLat, p.lat);
    maxLat = Math.max(maxLat, p.lat);
    minLon = Math.min(minLon, p.lon);
    maxLon = Math.max(maxLon, p.lon);
  }
  return { minLat, maxLat, minLon, maxLon };
}

/** Intersection over union of axis-aligned bounding boxes (MVP overlap proxy). */
export function bboxOverlapRatio(a: PolygonPoint[], b: PolygonPoint[]): number {
  const A = bboxOfPolygon(a);
  const B = bboxOfPolygon(b);
  const ix = Math.max(0, Math.min(A.maxLon, B.maxLon) - Math.max(A.minLon, B.minLon));
  const iy = Math.max(0, Math.min(A.maxLat, B.maxLat) - Math.max(A.minLat, B.minLat));
  const inter = ix * iy;
  if (inter <= 0) return 0;
  const areaA = (A.maxLon - A.minLon) * (A.maxLat - A.minLat);
  const areaB = (B.maxLon - B.minLon) * (B.maxLat - B.minLat);
  const union = areaA + areaB - inter;
  return union <= 0 ? 0 : inter / union;
}

export function centroid(poly: PolygonPoint[]): Coordinates {
  let lat = 0;
  let lon = 0;
  const n = poly.length - 1;
  for (let i = 0; i < n; i += 1) {
    lat += poly[i].lat;
    lon += poly[i].lon;
  }
  return { latitude: lat / n, longitude: lon / n };
}

export function duplicateFarmHeuristic(args: {
  candidate: PolygonPoint[];
  existing: PolygonPoint[];
  sameSurvey: boolean;
  sameAadhaar: boolean;
}): { duplicate: boolean; reasons: string[] } {
  const reasons: string[] = [];
  if (args.sameSurvey && args.sameAadhaar) {
    reasons.push("Same land survey already registered for this Aadhaar.");
    return { duplicate: true, reasons };
  }
  const ratio = bboxOverlapRatio(args.candidate, args.existing);
  const c = centroid(args.candidate);
  const inside = pointInPolygon(c, args.existing);
  if (args.sameAadhaar && ratio > 0.85) {
    reasons.push("Boundary bounding boxes highly overlapping for this farmer.");
    return { duplicate: true, reasons };
  }
  if (args.sameAadhaar && inside && ratio > 0.35) {
    reasons.push("Centroid lies inside an existing farm boundary with material overlap.");
    return { duplicate: true, reasons };
  }
  return { duplicate: false, reasons };
}

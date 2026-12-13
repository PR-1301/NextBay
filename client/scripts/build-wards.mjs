/**
 * Builds src/data/geo/bhosari-wards.json from DataMeet's PCMC electoral ward
 * boundaries (CC BY-SA 2.5 IN):
 *   https://github.com/datameet/Municipal_Spatial_Data/blob/master/PCMC/pcmc-electoral-wards.geojson
 *
 * Usage: node scripts/build-wards.mjs <path-to-pcmc-electoral-wards.geojson>
 *
 * Keeps the wards that intersect the Bhosari / MIDC cluster bounding box and
 * simplifies each ring (Douglas–Peucker, ~8 m tolerance) so the file stays small.
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const SRC = process.argv[2];
if (!SRC) {
  console.error("Pass the path to pcmc-electoral-wards.geojson");
  process.exit(1);
}

const BBOX = { minLon: 73.806, maxLon: 73.886, minLat: 18.598, maxLat: 18.662 };
const TOLERANCE = 0.00007; // degrees, ≈ 7–8 m

const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, "../src/data/geo/bhosari-wards.json");

function perpDist(p, a, b) {
  const dx = b[0] - a[0];
  const dy = b[1] - a[1];
  if (dx === 0 && dy === 0) return Math.hypot(p[0] - a[0], p[1] - a[1]);
  const t = ((p[0] - a[0]) * dx + (p[1] - a[1]) * dy) / (dx * dx + dy * dy);
  const cx = a[0] + t * dx;
  const cy = a[1] + t * dy;
  return Math.hypot(p[0] - cx, p[1] - cy);
}

function simplify(points, tol) {
  if (points.length < 4) return points;
  let maxD = 0;
  let idx = 0;
  for (let i = 1; i < points.length - 1; i++) {
    const d = perpDist(points[i], points[0], points[points.length - 1]);
    if (d > maxD) {
      maxD = d;
      idx = i;
    }
  }
  if (maxD <= tol) return [points[0], points[points.length - 1]];
  const left = simplify(points.slice(0, idx + 1), tol);
  const right = simplify(points.slice(idx), tol);
  return left.slice(0, -1).concat(right);
}

const ringArea = (r) => {
  let a = 0;
  for (let i = 0, j = r.length - 1; i < r.length; j = i++) a += (r[j][0] + r[i][0]) * (r[j][1] - r[i][1]);
  return Math.abs(a / 2);
};

const src = JSON.parse(readFileSync(SRC, "utf8"));
const wards = [];

for (const f of src.features) {
  const g = f.geometry;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  // Use the outer ring of the largest polygon part.
  const outer = polys.map((p) => p[0]).sort((a, b) => ringArea(b) - ringArea(a))[0];
  const lons = outer.map((p) => p[0]);
  const lats = outer.map((p) => p[1]);
  const intersects =
    Math.max(...lons) >= BBOX.minLon &&
    Math.min(...lons) <= BBOX.maxLon &&
    Math.max(...lats) >= BBOX.minLat &&
    Math.min(...lats) <= BBOX.maxLat;
  if (!intersects) continue;

  const ring = simplify(outer.map((p) => [p[0], p[1]]), TOLERANCE).map(([x, y]) => [
    Number(x.toFixed(5)),
    Number(y.toFixed(5)),
  ]);
  wards.push({
    id: `w${f.properties.wardnum}`,
    num: f.properties.wardnum,
    zone: f.properties.zone,
    name: `Ward ${f.properties.wardnum}`,
    ring,
  });
}

wards.sort((a, b) => a.num - b.num);
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(
  OUT,
  JSON.stringify({
    source: "DataMeet — PCMC electoral wards (Municipal_Spatial_Data/PCMC)",
    sourceUrl:
      "https://github.com/datameet/Municipal_Spatial_Data/blob/master/PCMC/pcmc-electoral-wards.geojson",
    license: "CC BY-SA 2.5 IN",
    bbox: BBOX,
    wards,
  })
);
console.log(`Wrote ${wards.length} wards → ${OUT}`);

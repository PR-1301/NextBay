/**
 * Builds simplified cluster ward JSON files from a GeoJSON FeatureCollection.
 *
 * Supported presets (--cluster):
 *   - midc-bhosari  -> src/data/geo/bhosari-wards.json
 *   - midc-nagpur   -> src/data/geo/nagpur-hingna-wards.json
 *   - mihan-nagpur  -> src/data/geo/nagpur-mihan-wards.json
 *
 * Usage:
 *   node scripts/build-wards.mjs [--cluster midc-nagpur] <path-to-wards.geojson>
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const CLUSTER_PRESETS = {
  "midc-bhosari": {
    out: "../src/data/geo/bhosari-wards.json",
    bbox: { minLon: 73.806, maxLon: 73.886, minLat: 18.598, maxLat: 18.662 },
    prefix: "w",
    source: "DataMeet — PCMC electoral wards (Municipal_Spatial_Data/PCMC)",
    sourceUrl: "https://github.com/datameet/Municipal_Spatial_Data/blob/master/PCMC/pcmc-electoral-wards.geojson",
    license: "CC BY-SA 2.5 IN",
  },
  "midc-nagpur": {
    out: "../src/data/geo/nagpur-hingna-wards.json",
    bbox: { minLon: 78.962, maxLon: 79.018, minLat: 21.088, maxLat: 21.132 },
    prefix: "nh-w",
    source: "MIDC Hingna Industrial Estate & NMC Ward Sectors (Nagpur)",
    sourceUrl: "https://nagpur.gov.in/",
    license: "CC BY-SA 2.5 IN",
  },
  "mihan-nagpur": {
    out: "../src/data/geo/nagpur-mihan-wards.json",
    bbox: { minLon: 79.006, maxLon: 79.064, minLat: 21.034, maxLat: 21.094 },
    prefix: "mn-w",
    source: "MIHAN SEZ & Airport Industrial Corridor (Nagpur)",
    sourceUrl: "https://www.maharashtra.gov.in/",
    license: "CC BY-SA 2.5 IN",
  },
};

const args = process.argv.slice(2);
let clusterId = "midc-bhosari";
let srcPath = null;

for (let i = 0; i < args.length; i += 1) {
  if (args[i] === "--cluster" && args[i + 1]) {
    clusterId = args[i + 1];
    i += 1;
  } else if (!args[i].startsWith("--")) {
    srcPath = args[i];
  }
}

const preset = CLUSTER_PRESETS[clusterId];
if (!preset) {
  console.error(`Unknown cluster "${clusterId}". Valid options: ${Object.keys(CLUSTER_PRESETS).join(", ")}`);
  process.exit(1);
}
if (!srcPath) {
  console.error("Pass the path to a GeoJSON FeatureCollection file.");
  process.exit(1);
}

const TOLERANCE = 0.00007; // degrees, ~7–8 m
const here = dirname(fileURLToPath(import.meta.url));
const OUT = resolve(here, preset.out);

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

const src = JSON.parse(readFileSync(srcPath, "utf8"));
const wards = [];
let seq = 1;

for (const f of src.features || []) {
  const g = f.geometry;
  if (!g) continue;
  const polys = g.type === "Polygon" ? [g.coordinates] : g.coordinates;
  const outer = polys.map((p) => p[0]).sort((a, b) => ringArea(b) - ringArea(a))[0];
  if (!outer) continue;

  const lons = outer.map((p) => p[0]);
  const lats = outer.map((p) => p[1]);
  const intersects =
    Math.max(...lons) >= preset.bbox.minLon &&
    Math.min(...lons) <= preset.bbox.maxLon &&
    Math.max(...lats) >= preset.bbox.minLat &&
    Math.min(...lats) <= preset.bbox.maxLat;
  if (!intersects) continue;

  const ring = simplify(outer.map((p) => [p[0], p[1]]), TOLERANCE).map(([x, y]) => [
    Number(x.toFixed(5)),
    Number(y.toFixed(5)),
  ]);
  const props = f.properties || {};
  const num = props.wardnum ?? props.WARD_NO ?? props.num ?? seq;
  const zone = props.zone ?? props.ZONE ?? "E";
  const name = props.name ?? props.WARD_NAME ?? `Sector ${num}`;

  wards.push({
    id: `${preset.prefix}${num}`,
    num,
    zone,
    name,
    industrial: Boolean(props.industrial),
    ring,
  });
  seq += 1;
}

wards.sort((a, b) => String(a.num).localeCompare(String(b.num), undefined, { numeric: true }));
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(
  OUT,
  JSON.stringify({
    clusterId,
    source: preset.source,
    sourceUrl: preset.sourceUrl,
    license: preset.license,
    bbox: preset.bbox,
    wards,
  })
);
console.log(`Wrote ${wards.length} wards for ${clusterId} -> ${OUT}`);

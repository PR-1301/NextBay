# Geographic data

Cluster ward/sector JSON files used by `src/lib/geo.js` and `src/three/CityEngine.js`:

- `nagpur-hingna-wards.json` (`midc-nagpur`) — MIDC Hingna Industrial Estate sectors (Nagpur).
- `nagpur-mihan-wards.json` (`mihan-nagpur`) — MIHAN SEZ & Airport Industrial Corridor sectors (Nagpur).
- `bhosari-wards.json` (`midc-bhosari`) — Pimpri Chinchwad Municipal Corporation (PCMC) electoral ward boundaries around Bhosari / MIDC (Pune), simplified (~8 m tolerance) from DataMeet `Municipal_Spatial_Data/PCMC` (`CC BY-SA 2.5 IN`).

What is real vs illustrative in the 3D city:

- Real: geographic coordinates, bounding boxes, and unit/holder positions (from the app's data).
- Illustrative (procedurally generated, seeded): street grid, building footprints and heights,
  parks, traffic and the elevated corridor. They give the scene a realistic urban texture but do
  not represent surveyed buildings or roads.

To regenerate any cluster from a GeoJSON FeatureCollection:

    node scripts/build-wards.mjs --cluster midc-nagpur /path/to/nagpur-wards.geojson
    node scripts/build-wards.mjs --cluster mihan-nagpur /path/to/mihan-wards.geojson
    node scripts/build-wards.mjs --cluster midc-bhosari /path/to/pcmc-electoral-wards.geojson

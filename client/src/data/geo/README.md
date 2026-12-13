# Geographic data

`bhosari-wards.json` — Pimpri Chinchwad Municipal Corporation (PCMC) electoral ward
boundaries around Bhosari / MIDC, simplified (~8 m tolerance) by `scripts/build-wards.mjs`.

- Source: DataMeet, Municipal_Spatial_Data —
  https://github.com/datameet/Municipal_Spatial_Data/blob/master/PCMC/pcmc-electoral-wards.geojson
- Licence: Creative Commons Attribution-ShareAlike 2.5 India (CC BY-SA 2.5 IN).
  This derived file is shared under the same licence.

What is real vs illustrative in the 3D city:

- Real: ward polygons, ward numbers and PCMC zones; unit/holder positions (from the app's own data).
- Illustrative (procedurally generated, seeded): street grid, building footprints and heights,
  parks, traffic and the elevated corridor. They give the scene a realistic urban texture but do
  not represent surveyed buildings or roads.

To regenerate:

    node scripts/build-wards.mjs /path/to/pcmc-electoral-wards.geojson

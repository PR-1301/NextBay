/**
 * Basemap styles for the Nagpur map.
 *
 * Data: OpenFreeMap vector tiles (OpenStreetMap, OpenMapTiles schema) — free, no API key.
 *   https://openfreemap.org  ·  © OpenStreetMap contributors (ODbL)
 * Satellite: Esri World Imagery raster tiles (free for non-commercial / development use
 *   with attribution; production use falls under Esri's terms — see README).
 *
 * Basemap layer ids start with "bm-". Overlay layers (added by MapEngine) start with "sl-".
 */

export const OFM_SOURCE = "openfreemap";
export const OFM_URL = import.meta.env.VITE_MAP_TILES_URL || "https://tiles.openfreemap.org/planet";
export const GLYPHS_URL = import.meta.env.VITE_MAP_GLYPHS_URL || "https://tiles.openfreemap.org/fonts/{fontstack}/{range}.pbf";
export const SATELLITE_URL =
  import.meta.env.VITE_MAP_SATELLITE_URL ||
  "https://server.arcgisonline.com/ArcGIS/rest/services/World_Imagery/MapServer/tile/{z}/{y}/{x}";

const OSM_ATTRIBUTION =
  '<a href="https://openfreemap.org" target="_blank" rel="noreferrer">OpenFreeMap</a> · © <a href="https://www.openstreetmap.org/copyright" target="_blank" rel="noreferrer">OpenStreetMap</a> contributors';

const NAME = ["coalesce", ["get", "name:en"], ["get", "name_en"], ["get", "name"]];
const FONT_REG = ["Noto Sans Regular"];
const FONT_BOLD = ["Noto Sans Bold"];

export const PALETTES = {
  night: {
    background: "#080F20",
    landcover: "#0B1D24",
    park: "#0C2427",
    residential: "#0B1528",
    commercial: "#0E1932",
    water: "#0A2647",
    waterway: "#0E3460",
    runway: "#18243F",
    roadMinor: "#16233D",
    roadTertiary: "#1C2C4B",
    roadSecondary: "#25395F",
    roadPrimary: "#2F4877",
    roadTrunk: "#B9761A",
    roadMotorway: "#F59E0B",
    casing: "#080F20",
    rail: "#2A3956",
    buildingFlat: "#142039",
    buildingLow: "#1A2946",
    buildingMid: "#22375F",
    buildingHigh: "#2E4C82",
    buildingOpacity: 0.94,
    label: "#CBD5E1",
    labelMuted: "#7C8BA5",
    labelHalo: "#080F20",
    boundary: "#334155",
  },
  day: {
    background: "#EDF0F4",
    landcover: "#DCEBD9",
    park: "#CFE7CC",
    residential: "#E6E9EE",
    commercial: "#E9E6EE",
    water: "#A8CDEB",
    waterway: "#8DBDE3",
    runway: "#D3D8E0",
    roadMinor: "#FFFFFF",
    roadTertiary: "#FFFFFF",
    roadSecondary: "#FFF6E0",
    roadPrimary: "#FDE8B9",
    roadTrunk: "#FACF7E",
    roadMotorway: "#F5A524",
    casing: "#CBD2DC",
    rail: "#A5AFBF",
    buildingFlat: "#D9DEE6",
    buildingLow: "#DFE4EB",
    buildingMid: "#C9D3E1",
    buildingHigh: "#AFC0D8",
    buildingOpacity: 0.95,
    label: "#1E293B",
    labelMuted: "#55637A",
    labelHalo: "#FFFFFF",
    boundary: "#94A3B8",
  },
};

const lineWidth = (base, max) => ["interpolate", ["exponential", 1.6], ["zoom"], 8, base, 18, max];

function roadLayers(p, { satellite }) {
  const roads = [
    { id: "minor", classes: ["minor", "service", "track"], color: p.roadMinor, w: [0.2, 9], min: 12 },
    { id: "tertiary", classes: ["tertiary"], color: p.roadTertiary, w: [0.4, 12], min: 10 },
    { id: "secondary", classes: ["secondary"], color: p.roadSecondary, w: [0.6, 15], min: 8 },
    { id: "primary", classes: ["primary"], color: p.roadPrimary, w: [0.8, 18], min: 7 },
    { id: "trunk", classes: ["trunk"], color: p.roadTrunk, w: [1, 20], min: 5 },
    { id: "motorway", classes: ["motorway"], color: p.roadMotorway, w: [1.1, 22], min: 5 },
  ];
  const layers = [];
  if (!satellite) {
    roads
      .filter((r) => ["secondary", "primary", "trunk", "motorway"].includes(r.id))
      .forEach((r) =>
        layers.push({
          id: `bm-road-${r.id}-casing`,
          type: "line",
          source: OFM_SOURCE,
          "source-layer": "transportation",
          minzoom: Math.max(r.min, 11),
          filter: ["in", ["get", "class"], ["literal", r.classes]],
          layout: { "line-cap": "round", "line-join": "round" },
          paint: { "line-color": p.casing, "line-width": lineWidth(r.w[0] + 1, r.w[1] + 3) },
        })
      );
  }
  roads.forEach((r) =>
    layers.push({
      id: `bm-road-${r.id}`,
      type: "line",
      source: OFM_SOURCE,
      "source-layer": "transportation",
      minzoom: r.min,
      filter: ["all", ["in", ["get", "class"], ["literal", r.classes]], ["!=", ["get", "brunnel"], "tunnel"]],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": satellite ? "rgba(255,255,255,0.55)" : r.color,
        "line-width": satellite ? lineWidth(r.w[0] * 0.5, r.w[1] * 0.35) : lineWidth(r.w[0], r.w[1]),
      },
    })
  );
  layers.push({
    id: "bm-road-rail",
    type: "line",
    source: OFM_SOURCE,
    "source-layer": "transportation",
    minzoom: 10,
    filter: ["in", ["get", "class"], ["literal", ["rail", "transit"]]],
    paint: { "line-color": p.rail, "line-width": lineWidth(0.6, 3), "line-dasharray": [3, 2] },
  });
  return layers;
}

function buildingLayers(p, { satellite }) {
  return [
    {
      id: "bm-building-flat",
      type: "fill",
      source: OFM_SOURCE,
      "source-layer": "building",
      minzoom: 13,
      layout: { visibility: "none" },
      paint: { "fill-color": p.buildingFlat, "fill-outline-color": p.buildingMid, "fill-opacity": satellite ? 0.5 : 1 },
    },
    {
      id: "bm-building-3d",
      type: "fill-extrusion",
      source: OFM_SOURCE,
      "source-layer": "building",
      minzoom: 13,
      filter: ["!=", ["get", "hide_3d"], true],
      paint: {
        // render_height: OSM height / building:levels where mapped, otherwise the
        // OpenMapTiles default — see the legend note in the app.
        "fill-extrusion-color": [
          "interpolate",
          ["linear"],
          ["coalesce", ["get", "render_height"], 0],
          0,
          p.buildingLow,
          18,
          p.buildingMid,
          60,
          p.buildingHigh,
        ],
        "fill-extrusion-height": ["interpolate", ["linear"], ["zoom"], 13, 0, 13.6, ["coalesce", ["get", "render_height"], 4]],
        "fill-extrusion-base": ["coalesce", ["get", "render_min_height"], 0],
        "fill-extrusion-opacity": satellite ? 0.72 : p.buildingOpacity,
        "fill-extrusion-vertical-gradient": true,
      },
    },
  ];
}

function labelLayers(p) {
  return [
    {
      id: "bm-label-road",
      type: "symbol",
      source: OFM_SOURCE,
      "source-layer": "transportation_name",
      minzoom: 13,
      filter: ["in", ["get", "class"], ["literal", ["motorway", "trunk", "primary", "secondary", "tertiary"]]],
      layout: {
        "symbol-placement": "line",
        "text-field": NAME,
        "text-font": FONT_REG,
        "text-size": ["interpolate", ["linear"], ["zoom"], 13, 10, 18, 13],
        "text-letter-spacing": 0.02,
      },
      paint: { "text-color": p.labelMuted, "text-halo-color": p.labelHalo, "text-halo-width": 1.4 },
    },
    {
      id: "bm-label-water",
      type: "symbol",
      source: OFM_SOURCE,
      "source-layer": "water_name",
      minzoom: 11,
      layout: { "text-field": NAME, "text-font": FONT_REG, "text-size": 11 },
      paint: { "text-color": p.waterway, "text-halo-color": p.labelHalo, "text-halo-width": 1.2 },
    },
    {
      id: "bm-label-place-minor",
      type: "symbol",
      source: OFM_SOURCE,
      "source-layer": "place",
      minzoom: 11,
      filter: ["in", ["get", "class"], ["literal", ["suburb", "quarter", "neighbourhood", "village", "hamlet"]]],
      layout: {
        "text-field": NAME,
        "text-font": FONT_REG,
        "text-size": ["interpolate", ["linear"], ["zoom"], 11, 10, 16, 13],
        "text-transform": "uppercase",
        "text-letter-spacing": 0.08,
        "text-max-width": 8,
      },
      paint: { "text-color": p.labelMuted, "text-halo-color": p.labelHalo, "text-halo-width": 1.4 },
    },
    {
      id: "bm-label-place-major",
      type: "symbol",
      source: OFM_SOURCE,
      "source-layer": "place",
      minzoom: 5,
      filter: ["in", ["get", "class"], ["literal", ["city", "town"]]],
      layout: {
        "text-field": NAME,
        "text-font": FONT_BOLD,
        "text-size": ["interpolate", ["linear"], ["zoom"], 6, 12, 12, 18],
        "text-max-width": 8,
      },
      paint: { "text-color": p.label, "text-halo-color": p.labelHalo, "text-halo-width": 1.6 },
    },
  ];
}

/**
 * @param {{theme?: "night"|"day", imagery?: "street"|"satellite"}} opts
 */
export function buildStyle({ theme = "night", imagery = "street" } = {}) {
  const p = PALETTES[theme] || PALETTES.night;
  const satellite = imagery === "satellite";

  const sources = {
    [OFM_SOURCE]: { type: "vector", url: OFM_URL, attribution: OSM_ATTRIBUTION },
  };
  if (satellite) {
    sources.satellite = {
      type: "raster",
      tiles: [SATELLITE_URL],
      tileSize: 256,
      maxzoom: 19,
      attribution: "Imagery © Esri, Maxar, Earthstar Geographics",
    };
  }

  const base = satellite
    ? [{ id: "bm-satellite", type: "raster", source: "satellite", paint: { "raster-saturation": -0.15, "raster-brightness-max": theme === "night" ? 0.75 : 1 } }]
    : [
        {
          id: "bm-landcover",
          type: "fill",
          source: OFM_SOURCE,
          "source-layer": "landcover",
          filter: ["in", ["get", "class"], ["literal", ["grass", "wood", "farmland", "wetland", "scrub"]]],
          paint: { "fill-color": p.landcover, "fill-opacity": 0.7 },
        },
        {
          id: "bm-landuse-residential",
          type: "fill",
          source: OFM_SOURCE,
          "source-layer": "landuse",
          filter: ["in", ["get", "class"], ["literal", ["residential", "suburb", "neighbourhood"]]],
          paint: { "fill-color": p.residential },
        },
        {
          id: "bm-landuse-commercial",
          type: "fill",
          source: OFM_SOURCE,
          "source-layer": "landuse",
          filter: ["in", ["get", "class"], ["literal", ["commercial", "retail"]]],
          paint: { "fill-color": p.commercial },
        },
        {
          id: "bm-park",
          type: "fill",
          source: OFM_SOURCE,
          "source-layer": "park",
          paint: { "fill-color": p.park },
        },
        {
          id: "bm-water",
          type: "fill",
          source: OFM_SOURCE,
          "source-layer": "water",
          paint: { "fill-color": p.water },
        },
        {
          id: "bm-waterway",
          type: "line",
          source: OFM_SOURCE,
          "source-layer": "waterway",
          minzoom: 9,
          paint: { "line-color": p.waterway, "line-width": lineWidth(0.4, 6) },
        },
        {
          id: "bm-aeroway",
          type: "fill",
          source: OFM_SOURCE,
          "source-layer": "aeroway",
          filter: ["in", ["get", "class"], ["literal", ["runway", "taxiway", "aerodrome"]]],
          paint: { "fill-color": p.runway },
        },
      ];

  return {
    version: 8,
    name: `sparelink-${theme}-${imagery}`,
    glyphs: GLYPHS_URL,
    sources,
    layers: [
      { id: "bm-background", type: "background", paint: { "background-color": p.background } },
      ...base,
      {
        id: "bm-boundary",
        type: "line",
        source: OFM_SOURCE,
        "source-layer": "boundary",
        filter: ["all", ["<=", ["get", "admin_level"], 8], ["!=", ["get", "maritime"], 1]],
        paint: { "line-color": p.boundary, "line-width": 1, "line-dasharray": [3, 2], "line-opacity": 0.6 },
      },
      ...roadLayers(p, { satellite }),
      ...buildingLayers(p, { satellite }),
      ...labelLayers(p),
    ],
  };
}

/** Style with no remote sources — used when the tile service cannot be reached. */
export function buildOfflineStyle({ theme = "night" } = {}) {
  const p = PALETTES[theme] || PALETTES.night;
  return {
    version: 8,
    name: "sparelink-offline",
    sources: {},
    layers: [{ id: "bm-background", type: "background", paint: { "background-color": p.background } }],
  };
}

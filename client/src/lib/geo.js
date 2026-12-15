import wardData from "../data/geo/bhosari-wards.json";
import { DEMO_UNITS, MOCK_HOLDERS } from "../data/mockData";

/** Projection origin — centre of the Bhosari / MIDC cluster. */
export const ORIGIN = { lat: 18.63, lng: 73.845 };
/** World units per metre (1 unit = 10 m). */
export const UNITS_PER_M = 0.1;

const M_PER_DEG_LAT = 110574;
const M_PER_DEG_LNG = 111320 * Math.cos((ORIGIN.lat * Math.PI) / 180);

/** lng/lat → local planar coordinates (x east, y north) in world units. */
export function project(lng, lat) {
  return [
    (lng - ORIGIN.lng) * M_PER_DEG_LNG * UNITS_PER_M,
    (lat - ORIGIN.lat) * M_PER_DEG_LAT * UNITS_PER_M,
  ];
}

export function pointInRing(x, y, ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

function ringCentroid(ring) {
  let a = 0;
  let cx = 0;
  let cy = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const f = ring[j][0] * ring[i][1] - ring[i][0] * ring[j][1];
    a += f;
    cx += (ring[j][0] + ring[i][0]) * f;
    cy += (ring[j][1] + ring[i][1]) * f;
  }
  a *= 0.5;
  if (Math.abs(a) < 1e-12) return ring[0];
  return [cx / (6 * a), cy / (6 * a)];
}

/**
 * Zone colours from the Junction palette. Each PCMC administrative zone gets a
 * hue family; wards inside a zone alternate between two tints so neighbours read apart.
 */
export const ZONE_COLORS = {
  E: ["#F28C28", "#F6A75A"],
  C: ["#2864C5", "#55B9EF"],
  F: ["#23B8A4", "#5FD0C0"],
  A: ["#A69AE8", "#C4BCF2"],
  D: ["#51BD83", "#86D6AA"],
};
export const ZONE_FALLBACK = ["#8A96AD", "#AEB7C8"];

export const MATCH_COLORS = {
  Exact: "#51BD83",
  Equivalent: "#55B9EF",
  "Possible substitute": "#A69AE8",
  closed: "#8A96AD",
  self: "#F28C28",
  dealer: "#23B8A4",
};

const zoneCounters = {};

/** Real PCMC wards with projected rings, centroids and display colours. */
export const WARDS = wardData.wards.map((w) => {
  const projected = w.ring.map(([lng, lat]) => project(lng, lat));
  let centroid = ringCentroid(projected);
  if (!pointInRing(centroid[0], centroid[1], projected)) {
    const n = projected.length;
    centroid = [
      projected.reduce((s, p) => s + p[0], 0) / n,
      projected.reduce((s, p) => s + p[1], 0) / n,
    ];
  }
  const tints = ZONE_COLORS[w.zone] || ZONE_FALLBACK;
  const k = (zoneCounters[w.zone] = (zoneCounters[w.zone] || 0) + 1);
  return {
    ...w,
    projected,
    centroid,
    color: tints[k % 2],
    zoneColor: tints[0],
  };
});

export const GEO_SOURCE = {
  label: wardData.source,
  url: wardData.sourceUrl,
  license: wardData.license,
};

export function wardAt(x, y) {
  return WARDS.find((w) => pointInRing(x, y, w.projected)) || null;
}

export function wardForLngLat(lng, lat) {
  const [x, y] = project(lng, lat);
  return wardAt(x, y);
}

/** Bounding box of all wards in world units. */
export const WORLD_BOUNDS = WARDS.reduce(
  (b, w) => {
    w.projected.forEach(([x, y]) => {
      b.minX = Math.min(b.minX, x);
      b.maxX = Math.max(b.maxX, x);
      b.minY = Math.min(b.minY, y);
      b.maxY = Math.max(b.maxY, y);
    });
    return b;
  },
  { minX: Infinity, maxX: -Infinity, minY: Infinity, maxY: -Infinity }
);

/**
 * Builds the list of network locations from the app's own data
 * (the signed-in unit, the other demo unit and the matched holders),
 * de-duplicating entries that share coordinates.
 */
export function buildNetworkUnits(user, waveState) {
  const list = [];
  const seen = new Map();
  const push = (u) => {
    const key = `${u.lat.toFixed(4)},${u.lng.toFixed(4)}`;
    if (seen.has(key)) {
      const existing = seen.get(key);
      existing.aliases.push(u.name);
      if (u.holder && !existing.holder) existing.holder = u.holder;
      return;
    }
    const [x, y] = project(u.lng, u.lat);
    const ward = wardAt(x, y);
    const entry = { ...u, x, y, ward, aliases: [] };
    seen.set(key, entry);
    list.push(entry);
  };

  const self = user?.unit;
  if (self) {
    push({
      id: self.id,
      name: self.name,
      kind: "self",
      role: self.role,
      lat: self.lat,
      lng: self.lng,
      address: self.address,
      color: MATCH_COLORS.self,
    });
  }

  Object.values(DEMO_UNITS).forEach((u) => {
    if (self && u.id === self.id) return;
    push({
      id: u.id,
      name: u.name,
      kind: u.role === "dealer" ? "dealer" : "factory",
      role: u.role,
      lat: u.lat,
      lng: u.lng,
      address: u.address,
      color: u.role === "dealer" ? MATCH_COLORS.dealer : MATCH_COLORS.Equivalent,
    });
  });

  MOCK_HOLDERS.forEach((h) => {
    push({
      id: h.id,
      name: h.unitName,
      kind: "holder",
      role: h.role,
      lat: h.lat,
      lng: h.lng,
      address: h.address,
      holder: h,
      waveStatus: waveState?.statuses?.[h.id] || null,
      color: h.isOpen ? MATCH_COLORS[h.matchType] || MATCH_COLORS.Equivalent : MATCH_COLORS.closed,
    });
  });

  return list;
}

/** Network units grouped by ward id. */
export function unitsByWard(units) {
  const map = {};
  units.forEach((u) => {
    if (!u.ward) return;
    (map[u.ward.id] = map[u.ward.id] || []).push(u);
  });
  return map;
}

/** Analysis layers for the 2D ward map. */
export const MAP_LAYERS = ["network", "stock", "response"];

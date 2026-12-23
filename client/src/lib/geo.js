import wardData from "../data/geo/areas.json";
import { DEMO_UNITS } from "../data/mockData";

/**
 * The schematic area grid is generated once, in local metres, around (0, 0).
 * GRID_ORIGIN is only the reference used to lay that grid out; it is not a real place.
 */
const GRID_ORIGIN = { lat: 21.1, lng: 79.015 };
/** Where (0, 0) sits on the real map: the signed-in company's own location. */
let origin = { ...GRID_ORIGIN };

/** Centres the map on a company's location, so the same grid works anywhere in India. */
export function setGeoOrigin(lat, lng) {
  if (Number.isFinite(lat) && Number.isFinite(lng)) origin = { lat, lng };
}
/** World units per metre (1 unit = 10 m). */
export const UNITS_PER_M = 0.1;

const M_PER_DEG_LAT = 110574;

function projectFrom(o, lng, lat) {
  const mPerDegLng = 111320 * Math.cos((o.lat * Math.PI) / 180);
  return [(lng - o.lng) * mPerDegLng * UNITS_PER_M, (lat - o.lat) * M_PER_DEG_LAT * UNITS_PER_M];
}

/** lng/lat → local planar coordinates (x east, y north) in world units, relative to the company. */
export function project(lng, lat) {
  return projectFrom(origin, lng, lat);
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
 * Zone colours from the Junction palette. Each schematic zone gets a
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
  Substitute: "#A69AE8",
  "Check first": "#f59e0b",
  closed: "#8A96AD",
  self: "#F28C28",
  dealer: "#23B8A4",
};

const zoneCounters = {};

/** Schematic areas with projected rings, centroids and display colours. */
export const WARDS = wardData.wards.map((w) => {
  const projected = w.ring.map(([lng, lat]) => projectFrom(GRID_ORIGIN, lng, lat));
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
 * Builds the list of network locations shown on the maps.
 * Live: registered units from the API, decorated with the open request's matched holders.
 * Offline demo: the sample units and sample holders.
 */
export function buildNetworkUnits({ user, waveState, holders = [], networkUnits = [], live = false, typeNames = {} }) {
  setGeoOrigin(user?.unit?.lat, user?.unit?.lng);
  const list = [];
  const seen = new Map();
  const push = (u) => {
    if (u.lat == null || u.lng == null) return;
    const [x, y] = project(u.lng, u.lat);
    const ward = wardAt(x, y);
    if (!ward && u.kind !== "self") return; // outside this cluster's map
    const key = u.mapKey || (live ? `${u.lat},${u.lng}` : `${u.lat.toFixed(4)},${u.lng.toFixed(4)}`);
    if (seen.has(key)) {
      const existing = seen.get(key);
      if (u.name !== existing.name) existing.aliases.push(u.name);
      if (u.holder && !existing.holder) existing.holder = u.holder;
      return;
    }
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

  holders.forEach((h) => {
    push({
      id: h.id,
      name: h.unitName,
      kind: "holder",
      role: h.role,
      lat: h.lat,
      lng: h.lng,
      mapKey: h.mapKey,
      address: h.address,
      holder: h,
      waveStatus: waveState?.statuses?.[h.id] || null,
      color: h.isOpen ? MATCH_COLORS[h.matchType] || MATCH_COLORS.Equivalent : MATCH_COLORS.closed,
    });
  });

  const others = live ? networkUnits : Object.values(DEMO_UNITS);
  others.forEach((u) => {
    if (self && u.id === self.id) return;
    const role = (u.role || u.unitType) === "dealer" ? "dealer" : "factory";
    push({
      id: u.id,
      // Other companies are not named on the map.
      name: u.name || u.companyName || typeNames[u.unitType] || role,
      kind: role,
      role,
      lat: u.lat,
      lng: u.lng,
      address: u.address,
      color: role === "dealer" ? MATCH_COLORS.dealer : MATCH_COLORS.Equivalent,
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

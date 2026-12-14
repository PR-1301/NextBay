import bhosariWardData from "../data/geo/bhosari-wards.json";
import hingnaWardData from "../data/geo/nagpur-hingna-wards.json";
import mihanWardData from "../data/geo/nagpur-mihan-wards.json";
import { getClusterSeed } from "../data/mockData";

export const DEFAULT_CLUSTER_ID = "midc-nagpur";

/** World units per metre (1 unit = 10 m). */
export const UNITS_PER_M = 0.1;
const M_PER_DEG_LAT = 110574;

/**
 * Zone colours from the Junction palette. Each administrative zone gets a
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

/** Analysis layers for the 2D ward map. */
export const MAP_LAYERS = ["network", "stock", "response"];

export const CLUSTERS = {
  "midc-nagpur": {
    id: "midc-nagpur",
    name: "MIDC Hingna, Nagpur",
    shortName: "MIDC Hingna",
    city: "Nagpur",
    authority: "MIDC Hingna",
    origin: { lat: 21.1102, lng: 78.9905 },
    wardData: hingnaWardData,
    industrialWards: ["nh-w1", "nh-w2", "nh-w4", "nh-w5", "nh-w6", "nh-w8"],
  },
  "mihan-nagpur": {
    id: "mihan-nagpur",
    name: "MIHAN SEZ, Nagpur",
    shortName: "MIHAN SEZ",
    city: "Nagpur",
    authority: "MIHAN SEZ",
    origin: { lat: 21.0645, lng: 79.0355 },
    wardData: mihanWardData,
    industrialWards: ["mn-w2", "mn-w3", "mn-w4", "mn-w5", "mn-w6", "mn-w8"],
  },
  "midc-bhosari": {
    id: "midc-bhosari",
    name: "Bhosari MIDC, Pune",
    shortName: "Bhosari",
    city: "Pune",
    authority: "PCMC",
    origin: { lat: 18.63, lng: 73.845 },
    wardData: bhosariWardData,
    industrialWards: ["w29", "w30", "w33", "w34", "w35", "w36", "w37", "w38"],
  },
};

export const CLUSTER_LIST = Object.values(CLUSTERS);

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

const clusterGeoCache = new Map();

/**
 * Returns projected wards, bounds, projection helpers, and unit builder
 * parameterized for a given clusterId.
 */
export function getClusterGeo(clusterId = DEFAULT_CLUSTER_ID) {
  const resolvedId = CLUSTERS[clusterId] ? clusterId : DEFAULT_CLUSTER_ID;
  if (clusterGeoCache.has(resolvedId)) return clusterGeoCache.get(resolvedId);

  const cfg = CLUSTERS[resolvedId];
  const mPerDegLng = 111320 * Math.cos((cfg.origin.lat * Math.PI) / 180);

  const projectCoords = (lng, lat) => [
    (lng - cfg.origin.lng) * mPerDegLng * UNITS_PER_M,
    (lat - cfg.origin.lat) * M_PER_DEG_LAT * UNITS_PER_M,
  ];

  const zoneCounters = {};
  const wards = cfg.wardData.wards.map((w) => {
    const projected = w.ring.map(([lng, lat]) => projectCoords(lng, lat));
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

  const worldBounds = wards.reduce(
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

  const findWardAt = (x, y) => wards.find((w) => pointInRing(x, y, w.projected)) || null;
  const findWardForLngLat = (lng, lat) => {
    const [x, y] = projectCoords(lng, lat);
    return findWardAt(x, y);
  };

  const geoSource = {
    label: cfg.wardData.source,
    url: cfg.wardData.sourceUrl,
    license: cfg.wardData.license,
  };

  const industrialWards = new Set(
    cfg.industrialWards || wards.filter((w) => w.industrial).map((w) => w.id)
  );

  const buildUnitsForCluster = (user, waveState, liveUnits = null, liveHolders = null) => {
    const seed = getClusterSeed(resolvedId);
    const list = [];
    const seen = new Map();
    const push = (u) => {
      if (u.lat == null || u.lng == null) return;
      const key = `${Number(u.lat).toFixed(4)},${Number(u.lng).toFixed(4)}`;
      if (seen.has(key)) {
        const existing = seen.get(key);
        if (!existing.aliases.includes(u.name) && existing.name !== u.name) {
          existing.aliases.push(u.name);
        }
        if (u.holder && !existing.holder) existing.holder = u.holder;
        if (u.waveStatus && !existing.waveStatus) existing.waveStatus = u.waveStatus;
        return;
      }
      const [x, y] = projectCoords(u.lng, u.lat);
      const ward = findWardAt(x, y);
      const entry = { ...u, x, y, ward, aliases: [] };
      seen.set(key, entry);
      list.push(entry);
    };

    const self = user?.unit;
    if (self && (!self.clusterId || self.clusterId === resolvedId)) {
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

    const isBhosari = resolvedId === "midc-bhosari";
    const holdersToPlot =
      Array.isArray(liveHolders) && liveHolders.length > 0
        ? liveHolders
        : isBhosari
          ? []
          : seed.holders;
    holdersToPlot.forEach((h) => {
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

    if (Array.isArray(liveUnits) && liveUnits.length > 0) {
      liveUnits
        .filter((u) => !u.clusterId || u.clusterId === resolvedId)
        .forEach((u) => {
          if (self && u.id === self.id) return;
          const r = u.unitType === "dealer" ? "dealer" : "factory";
          push({
            id: u.id,
            name: u.name || u.companyName,
            kind: r === "dealer" ? "dealer" : "factory",
            role: r,
            lat: u.lat,
            lng: u.lng,
            address: u.address,
            color: r === "dealer" ? MATCH_COLORS.dealer : MATCH_COLORS.Equivalent,
          });
        });
    } else if (!isBhosari) {
      Object.values(seed.demoUnits).forEach((u) => {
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
    }

    return list;
  };

  const bundle = {
    id: resolvedId,
    name: cfg.name,
    shortName: cfg.shortName,
    city: cfg.city,
    authority: cfg.authority,
    origin: cfg.origin,
    wards,
    worldBounds,
    geoSource,
    industrialWards,
    project: projectCoords,
    wardAt: findWardAt,
    wardForLngLat: findWardForLngLat,
    buildNetworkUnits: buildUnitsForCluster,
  };

  clusterGeoCache.set(resolvedId, bundle);
  return bundle;
}

const defaultGeo = getClusterGeo(DEFAULT_CLUSTER_ID);

export const ORIGIN = defaultGeo.origin;
export const WARDS = defaultGeo.wards;
export const WORLD_BOUNDS = defaultGeo.worldBounds;
export const GEO_SOURCE = defaultGeo.geoSource;

export function project(lng, lat, clusterId = DEFAULT_CLUSTER_ID) {
  return getClusterGeo(clusterId).project(lng, lat);
}

export function wardAt(x, y, clusterId = DEFAULT_CLUSTER_ID) {
  return getClusterGeo(clusterId).wardAt(x, y);
}

export function wardForLngLat(lng, lat, clusterId = DEFAULT_CLUSTER_ID) {
  return getClusterGeo(clusterId).wardForLngLat(lng, lat);
}

export function buildNetworkUnits(
  user,
  waveState,
  clusterId = DEFAULT_CLUSTER_ID,
  liveUnits = null,
  liveHolders = null
) {
  return getClusterGeo(clusterId).buildNetworkUnits(user, waveState, liveUnits, liveHolders);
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

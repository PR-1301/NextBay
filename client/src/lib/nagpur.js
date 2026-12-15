/**
 * Nagpur geography for SpareLink.
 *
 * REAL: cluster names/locations (sources below) and — rendered at runtime from
 * OpenStreetMap vector tiles — roads, buildings, industrial land-use and place names.
 * DEMO: the businesses and links are the app's demo set (names and stock from
 * src/data/mockData.js), placed at illustrative positions inside MIDC Hingna for the
 * landing-page map. They are not registered business locations; the UI badges them.
 */
import { DEMO_UNITS, INITIAL_LOANS, MOCK_HOLDERS } from "../data/mockData";

/** Zero Mile, Nagpur — geographic centre of India marker (Wikipedia: 21.1458° N, 79.0882° E). */
export const NAGPUR_CENTER = [79.0882, 21.1458];

/**
 * Real MIDC industrial areas around Nagpur. Centres are approximate; the actual
 * industrial-area polygons on the map are OpenStreetMap landuse=industrial features.
 */
export const CLUSTERS = [
  {
    id: "hingna",
    name: "MIDC Hingna",
    center: [78.984, 21.094],
    radiusKm: 3.2,
    note: "Industrial suburb on Hingna Road, west Nagpur. Centre approximate.",
    source: "Wikipedia — Hingna (21.074° N, 78.961° E town centre)",
    sourceUrl: "https://en.wikipedia.org/wiki/Hingna",
  },
  {
    id: "butibori",
    name: "MIDC Butibori",
    center: [78.9064, 20.9707],
    radiusKm: 4,
    note: "Five-star MIDC industrial area south of Nagpur.",
    source: "MIDC pre-feasibility report, Butibori Phase II (20°58′14″ N, 78°54′23″ E)",
    sourceUrl:
      "https://environmentclearance.nic.in/writereaddata/Online/TOR/0_0_12_Sep_2014_1547569501PFRMIDCPHASEII.pdf",
  },
  {
    id: "kalmeshwar",
    name: "MIDC Kalmeshwar",
    center: [78.87695, 21.2182],
    radiusKm: 2.5,
    note: "MIDC industrial area at Kalmeshwar, north-west of Nagpur.",
    source: "India Post locality centroid, PIN 441501",
    sourceUrl: "https://indiamapia.com/Nagpur/Midc_Kalmeshwar.html",
  },
];

export const ENTITY_COLORS = {
  factory: "#F59E0B", // orange
  dealer: "#38BDF8", // cyan
  supplier: "#22C55E", // green — holds the matched part
  closed: "#64748B",
};

export const STATUS_COLORS = {
  Sent: "#38BDF8",
  Seen: "#A78BFA",
  Yes: "#22C55E",
  Partial: "#F59E0B",
  No: "#64748B",
  matched: "#94A3B8",
  loanIn: "#F59E0B",
  loanOut: "#38BDF8",
  overdue: "#EF4444",
};

const toRad = (d) => (d * Math.PI) / 180;

/** Great-circle distance in km. */
export function haversineKm([lng1, lat1], [lng2, lat2]) {
  const R = 6371;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a = Math.sin(dLat / 2) ** 2 + Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) ** 2;
  return 2 * R * Math.asin(Math.sqrt(a));
}

export function clusterFor([lng, lat]) {
  let best = null;
  CLUSTERS.forEach((c) => {
    const d = haversineKm(c.center, [lng, lat]);
    if (d <= c.radiusKm && (!best || d < best.d)) best = { c, d };
  });
  return best?.c || null;
}

/** A geodesic-looking curved line between two points (quadratic bezier, bowed sideways). */
export function curvedLine(a, b, bow = 0.22, steps = 48) {
  const [x1, y1] = a;
  const [x2, y2] = b;
  const mx = (x1 + x2) / 2;
  const my = (y1 + y2) / 2;
  const dx = x2 - x1;
  const dy = y2 - y1;
  const cx = mx - dy * bow;
  const cy = my + dx * bow;
  const pts = [];
  for (let i = 0; i <= steps; i++) {
    const t = i / steps;
    const u = 1 - t;
    pts.push([u * u * x1 + 2 * u * t * cx + t * t * x2, u * u * y1 + 2 * u * t * cy + t * t * y2]);
  }
  return pts;
}

/**
 * Illustrative Nagpur positions for the demo businesses (MIDC Hingna area).
 * Holder distances from the factory match the `distanceKm` values in the demo data.
 */
const DEMO_POSITIONS = {
  [DEMO_UNITS.factory.id]: { lat: 21.094, lng: 78.984, address: "Plot E-14, MIDC Hingna, Nagpur" },
  [DEMO_UNITS.dealer.id]: { lat: 21.10121, lng: 79.01286, address: "Shop 8, Hingna Road, Nagpur" },
  "h-1": { lat: 21.10227, lng: 78.99144, address: "Plot C-22, MIDC Hingna, Nagpur" },
  "h-2": { lat: 21.08091, lng: 78.97223, address: "Plot A-9, MIDC Hingna, Nagpur" },
  "h-3": { lat: 21.10121, lng: 79.01286, address: "Shop 8, Hingna Road, Nagpur" },
  "h-4": { lat: 21.07375, lng: 78.99653, address: "Gate 4, Wadi, Nagpur" },
};

/** Demo wave statuses used to animate the landing map (illustrative only). */
const DEMO_WAVE = { "h-1": "Yes", "h-2": "Seen", "h-3": "Sent" };

/** The landing-page demo network: units + relationships, all flagged demo. */
export function buildLandingNetwork() {
  const units = [];
  const byKey = new Map();
  const self = DEMO_UNITS.factory;
  const selfPos = [DEMO_POSITIONS[self.id].lng, DEMO_POSITIONS[self.id].lat];

  const push = (u) => {
    const pos = [u.lng, u.lat];
    const key = `${u.lat.toFixed(4)},${u.lng.toFixed(4)}`;
    if (byKey.has(key)) {
      const e = byKey.get(key);
      e.aliases.push(u.name);
      if (u.holder && !e.holder) Object.assign(e, { holder: u.holder, waveStatus: u.waveStatus });
      return;
    }
    const entry = {
      ...u,
      pos,
      cluster: clusterFor(pos),
      distanceFromSelfKm: u.kind === "self" ? null : haversineKm(selfPos, pos),
      aliases: [],
      demo: true,
    };
    byKey.set(key, entry);
    units.push(entry);
  };

  push({ id: self.id, name: self.name, kind: "self", role: "factory", ...DEMO_POSITIONS[self.id] });
  push({ id: DEMO_UNITS.dealer.id, name: DEMO_UNITS.dealer.name, kind: "unit", role: "dealer", ...DEMO_POSITIONS[DEMO_UNITS.dealer.id] });
  MOCK_HOLDERS.forEach((h) =>
    push({ id: h.id, name: h.unitName, kind: "holder", role: h.role, holder: h, waveStatus: DEMO_WAVE[h.id] || null, ...DEMO_POSITIONS[h.id] })
  );
  units.forEach((u) => {
    u.category = u.role === "dealer" ? "dealer" : u.holder ? "supplier" : "factory";
    u.color = u.holder && !u.holder.isOpen ? ENTITY_COLORS.closed : ENTITY_COLORS[u.category];
  });

  const byName = new Map();
  units.forEach((u) => [u.name, ...u.aliases].forEach((n) => byName.set(n, u)));
  const links = [];
  units
    .filter((u) => u.holder)
    .forEach((u) => {
      const status = u.waveStatus;
      links.push({
        id: `match-${u.id}`,
        type: status ? "wave" : "match",
        from: self.id,
        to: u.id,
        status: status || "matched",
        color: STATUS_COLORS[status || "matched"],
        animated: Boolean(status),
      });
    });
  INITIAL_LOANS.forEach((l) => {
    const other = byName.get(l.otherUnit);
    if (!other || l.status === "Settled") return;
    links.push({
      id: `loan-${l.id}`,
      type: "loan",
      from: l.direction === "borrowed" ? other.id : self.id,
      to: l.direction === "borrowed" ? self.id : other.id,
      status: l.status,
      color: l.status === "Overdue" ? STATUS_COLORS.overdue : l.direction === "borrowed" ? STATUS_COLORS.loanIn : STATUS_COLORS.loanOut,
      animated: true,
    });
  });
  return { units, links };
}

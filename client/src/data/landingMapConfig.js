// Centralized configuration and illustrative demo data for the SpareLink
// Bhosari MIDC geographical map on the public landing page.
//
// All coordinates for factories, dealers, requests, and cluster zones are
// approximate illustrative demonstration locations within Bhosari MIDC, Pune —
// they do not represent real business addresses or live factory inventory.

export const MAP_CONFIG = {
  styleUrl:
    import.meta.env.VITE_MAP_STYLE_URL ||
    "https://tiles.openfreemap.org/styles/dark",
  routingUrl: import.meta.env.VITE_MAP_ROUTING_URL || "",
  providerName: "OpenFreeMap",
  attributionText: "OpenFreeMap · OpenStreetMap contributors · Demo markers illustrative",
  initialCenter: [73.8445, 18.6305], // Bhosari MIDC, Pimpri-Chinchwad, Pune
  initialZoom: 13.35,
  minZoom: 11.2,
  maxZoom: 17.5,
  pitch: 18,
  bearing: -6,
};

export const PART_FILTERS = [
  "ALL",
  "SKF 6205-2RS",
  "FAG 6205-2RS",
  "SKF 6205-ZZ",
];

export const CATEGORY_FILTERS = [
  { id: "all", labelEn: "ALL", labelHi: "सभी" },
  { id: "factory", labelEn: "FACTORIES", labelHi: "फैक्ट्रियां" },
  { id: "dealer", labelEn: "DEALERS", labelHi: "डीलर" },
  { id: "request", labelEn: "REQUESTS", labelHi: "अनुरोध" },
  { id: "exchange", labelEn: "ACTIVE EXCHANGES", labelHi: "सक्रिय विनिमय" },
];

export const MATCH_CLASSIFICATIONS = {
  "SKF 6205-2RS": {
    tier: "EXACT",
    labelEn: "EXACT OEM MATCH · 25 × 52 × 15 mm · 2RS Rubber Seal",
    labelHi: "सटीक OEM मिलान · 25 × 52 × 15 mm · 2RS रबर सील",
  },
  "FAG 6205-2RS": {
    tier: "EQUIVALENT",
    labelEn: "EQUIVALENT · 25 × 52 × 15 mm · Drop-in Replacement",
    labelHi: "समतुल्य · 25 × 52 × 15 mm · ड्रॉप-इन रिप्लेसमेंट",
  },
  "SKF 6205-ZZ": {
    tier: "POSSIBLE SUBSTITUTE",
    labelEn: "POSSIBLE SUBSTITUTE · ZZ Metal Shield · Supervisor Check",
    labelHi: "संभावित विकल्प · ZZ मेटल शील्ड · सुपरवाइजर जांच",
  },
};

// Illustrative demonstration markers positioned approximately within Bhosari MIDC.
export const DEMO_LOCATIONS = [
  {
    id: "unit-b",
    code: "UNIT-B",
    name: "Bharat Gears — Unit B",
    category: "request",
    kindLabelEn: "LINE-DOWN REQUEST",
    kindLabelHi: "लाइन-डाउन अनुरोध",
    zone: "ZONE E — PRECISION",
    areaNote: "Approx. Plot E-14 sector, Bhosari MIDC (Demo)",
    lng: 73.8412,
    lat: 18.6298,
    partCode: "SKF 6205-2RS",
    quantity: 1,
    partSummaryEn: "Requests SKF 6205-2RS × 1",
    partSummaryHi: "अनुरोध: SKF 6205-2RS × 1",
    lendingStatusEn: "Wave 1 Alert Active · Lathe Line 2",
    lendingStatusHi: "वेव 1 अलर्ट सक्रिय · लेथ लाइन 2",
    matchingStatusEn: "4 illustrative nearby holders matched",
    matchingStatusHi: "4 नजदीकी उदाहरण होल्डर मिले",
    distanceLabel: "Origin",
    matchTier: "REQUEST",
    nearbyHolderIds: ["unit-d", "unit-k", "dlr-1", "dlr-2"],
  },
  {
    id: "unit-d",
    code: "UNIT-D",
    name: "Apex Precision — Unit D",
    category: "factory",
    kindLabelEn: "FACTORY HOLDER",
    kindLabelHi: "फैक्ट्री होल्डर",
    zone: "ZONE E — PRECISION",
    areaNote: "Approx. Sector 7, Bhosari MIDC (Demo)",
    lng: 73.8465,
    lat: 18.6345,
    partCode: "FAG 6205-2RS",
    quantity: 3,
    partSummaryEn: "FAG 6205-2RS × 3",
    partSummaryHi: "FAG 6205-2RS × 3",
    lendingStatusEn: "Lend 7 days (₹480 fallback)",
    lendingStatusHi: "7 दिन उधार (₹480 बैकअप मूल्य)",
    distanceLabel: "1.2 km · 8 min (demo)",
    matchTier: "EQUIVALENT",
  },
  {
    id: "unit-k",
    code: "UNIT-K",
    name: "Kaveri Auto Components",
    category: "factory",
    kindLabelEn: "FACTORY HOLDER",
    kindLabelHi: "फैक्ट्री होल्डर",
    zone: "ZONE C — FORGE",
    areaNote: "Approx. Telco Rd corridor, Bhosari MIDC (Demo)",
    lng: 73.8355,
    lat: 18.6242,
    partCode: "SKF 6205-ZZ",
    quantity: 5,
    partSummaryEn: "SKF 6205-ZZ × 5",
    partSummaryHi: "SKF 6205-ZZ × 5",
    lendingStatusEn: "Lend 5 days · Supervisor fit check",
    lendingStatusHi: "5 दिन उधार · सुपरवाइजर फिट जांच",
    distanceLabel: "1.9 km · 11 min (demo)",
    matchTier: "POSSIBLE SUBSTITUTE",
  },
  {
    id: "dlr-1",
    code: "DLR-01",
    name: "Shree Ganesh Bearings",
    category: "dealer",
    kindLabelEn: "INDUSTRIAL DEALER",
    kindLabelHi: "औद्योगिक डीलर",
    zone: "ZONE F — MARKET",
    areaNote: "Approx. Industrial Estate Gate 2 area (Demo)",
    lng: 73.8548,
    lat: 18.6415,
    partCode: "SKF 6205-2RS",
    quantity: 12,
    partSummaryEn: "SKF 6205-2RS × 12",
    partSummaryHi: "SKF 6205-2RS × 12",
    examplePrice: "₹520 / pc (demo)",
    availabilityCategoryEn: "Open · Counter Sale",
    availabilityCategoryHi: "खुला · काउंटर बिक्री",
    distanceLabel: "3.1 km · 16 min (demo)",
    matchTier: "EXACT",
  },
  {
    id: "dlr-2",
    code: "DLR-02",
    name: "Mahalaxmi Industrial Mart",
    category: "dealer",
    kindLabelEn: "INDUSTRIAL DEALER",
    kindLabelHi: "औद्योगिक डीलर",
    zone: "ZONE A — AUTO",
    areaNote: "Approx. Bhosari Market Yard area (Demo)",
    lng: 73.8495,
    lat: 18.618,
    partCode: "SKF 6205-2RS",
    quantity: 8,
    partSummaryEn: "SKF 6205-2RS × 8",
    partSummaryHi: "SKF 6205-2RS × 8",
    examplePrice: "₹510 / pc (demo)",
    availabilityCategoryEn: "Closed · Opens 9:00 AM",
    availabilityCategoryHi: "बंद · सुबह 9:00 बजे खुलेगा",
    distanceLabel: "2.6 km · 14 min (demo)",
    matchTier: "EXACT",
  },
];

// Illustrative SpareLink demo cluster zones in Bhosari MIDC.
// These polygons are schematic operational groupings for demonstration,
// not official municipal or MIDC parcel boundaries.
export const DEMO_CLUSTER_ZONES = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: {
        id: "zone-a",
        label: "ZONE A — AUTO (DEMO)",
        shortLabel: "ZONE A · AUTO",
        fillColor: "#5E7B8C",
        lineColor: "#8FA8B8",
      },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [73.828, 18.636],
            [73.841, 18.639],
            [73.842, 18.628],
            [73.831, 18.626],
            [73.828, 18.636],
          ],
        ],
      },
    },
    {
      type: "Feature",
      properties: {
        id: "zone-e",
        label: "ZONE E — PRECISION (DEMO)",
        shortLabel: "ZONE E · PRECISION",
        fillColor: "#E16F3D",
        lineColor: "#E16F3D",
      },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [73.841, 18.639],
            [73.854, 18.638],
            [73.853, 18.627],
            [73.842, 18.628],
            [73.841, 18.639],
          ],
        ],
      },
    },
    {
      type: "Feature",
      properties: {
        id: "zone-c",
        label: "ZONE C — FORGE (DEMO)",
        shortLabel: "ZONE C · FORGE",
        fillColor: "#51BD83",
        lineColor: "#86D6AA",
      },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [73.829, 18.626],
            [73.842, 18.628],
            [73.844, 18.615],
            [73.831, 18.616],
            [73.829, 18.626],
          ],
        ],
      },
    },
    {
      type: "Feature",
      properties: {
        id: "zone-f",
        label: "ZONE F — MARKET (DEMO)",
        shortLabel: "ZONE F · MARKET",
        fillColor: "#A8B6AA",
        lineColor: "#A8B6AA",
      },
      geometry: {
        type: "Polygon",
        coordinates: [
          [
            [73.851, 18.628],
            [73.852, 18.645],
            [73.86, 18.644],
            [73.858, 18.616],
            [73.843, 18.617],
            [73.842, 18.628],
            [73.851, 18.628],
          ],
        ],
      },
    },
  ],
};

export const DEMO_CLUSTER_LABELS = {
  type: "FeatureCollection",
  features: [
    {
      type: "Feature",
      properties: { title: "ZONE A — AUTO\n(ILLUSTRATIVE)" },
      geometry: { type: "Point", coordinates: [73.8345, 18.6345] },
    },
    {
      type: "Feature",
      properties: { title: "ZONE E — PRECISION\n(ILLUSTRATIVE)" },
      geometry: { type: "Point", coordinates: [73.8465, 18.6368] },
    },
    {
      type: "Feature",
      properties: { title: "ZONE C — FORGE\n(ILLUSTRATIVE)" },
      geometry: { type: "Point", coordinates: [73.8355, 18.6205] },
    },
    {
      type: "Feature",
      properties: { title: "ZONE F — MARKET\n(ILLUSTRATIVE)" },
      geometry: { type: "Point", coordinates: [73.8548, 18.6295] },
    },
  ],
};

// Example Exchange: UNIT-B (Bharat Gears) <- UNIT-D (Apex Precision)
export const EXAMPLE_EXCHANGE = {
  id: "ex-b-d",
  requesterId: "unit-b",
  holderId: "unit-d",
  requesterCode: "UNIT-B",
  requesterName: "Bharat Gears",
  requestedPart: "SKF 6205-2RS × 1",
  holderCode: "UNIT-D",
  holderName: "Apex Precision",
  offeredPart: "FAG 6205-2RS × 3",
  matchClassification: "EQUIVALENT",
  distanceLabel: "1.2 km · 8 min (demo)",
  connectionTypeLabelEn: "Illustrative connection (approximate demo points)",
  connectionTypeLabelHi: "उदाहरण कनेक्शन (अनुमानित डेमो बिंदु)",
  // Smooth multi-point illustrative corridor between UNIT-D and UNIT-B
  coordinates: [
    [73.8465, 18.6345], // UNIT-D
    [73.8453, 18.6331],
    [73.8439, 18.6317],
    [73.8425, 18.6306],
    [73.8412, 18.6298], // UNIT-B
  ],
};

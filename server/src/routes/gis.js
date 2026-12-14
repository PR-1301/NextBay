import express from "express";

const router = express.Router();

const DEPT_SERVICE_URL =
  "https://gis.midcindia.org/server/rest/services/Application/Department_Main_Map_Service/MapServer";
const CITIZEN_PLOT_URL =
  "https://gis.midcindia.org/server/rest/services/CitizenPortal/MIDC_Main_Map_Service/MapServer/11";

const LAYER_IDS = {
  plots: 67,
  buildings: 63,
  roads: 53,
};

const CLUSTER_IA_MAP = {
  "midc-nagpur": {
    iaCode: 1004,
    iaName: "Nagpur (Hingna) Industrial Area",
    extent: {
      xmin: 78.97477936809119,
      ymin: 21.101654591337827,
      xmax: 79.0174394103682,
      ymax: 21.15282045922465,
    },
  },
  "mihan-nagpur": {
    iaCode: 1004,
    iaName: "Nagpur (Hingna) Industrial Area",
    extent: {
      xmin: 78.97477936809119,
      ymin: 21.101654591337827,
      xmax: 79.0174394103682,
      ymax: 21.15282045922465,
    },
  },
  "midc-bhosari": null,
};

const CACHE_TTL_MS = 6 * 60 * 60 * 1000;
const clusterGisCache = new Map();
let domainMapsCache = null;

async function getPlotDomainMaps() {
  if (domainMapsCache) return domainMapsCache;
  try {
    const res = await fetch(`${DEPT_SERVICE_URL}/${LAYER_IDS.plots}?f=json`, {
      signal: AbortSignal.timeout(12000),
    });
    if (!res.ok) return { landUse: {}, allotment: {} };
    const meta = await res.json();
    const landUse = {};
    const allotment = {};

    for (const field of meta.fields || []) {
      if (field.name === "MIDC_LAND_USE" && field.domain?.codedValues) {
        for (const cv of field.domain.codedValues) {
          landUse[String(cv.code)] = cv.name;
        }
      }
      if (field.name === "ALLOTED_STATUS_TYPE" && field.domain?.codedValues) {
        for (const cv of field.domain.codedValues) {
          allotment[String(cv.code)] = cv.name;
        }
      }
    }
    domainMapsCache = { landUse, allotment };
    return domainMapsCache;
  } catch {
    return { landUse: {}, allotment: {} };
  }
}

async function queryLayerGeoJson({ layerUrl, where, outFields, pageSize = 10000 }) {
  const features = [];
  let offset = 0;
  let hasMore = true;

  while (hasMore && offset < 25000) {
    const params = new URLSearchParams({
      where,
      outFields,
      outSR: "4326",
      resultOffset: String(offset),
      resultRecordCount: String(pageSize),
      f: "geojson",
    });

    const res = await fetch(`${layerUrl}/query?${params.toString()}`, {
      signal: AbortSignal.timeout(25000),
    });
    if (!res.ok) {
      throw new Error(`MIDC GIS layer returned HTTP ${res.status}`);
    }
    const data = await res.json();
    if (data.error) {
      throw new Error(data.error.message || "MIDC GIS query failed");
    }

    const batch = Array.isArray(data.features) ? data.features : [];
    features.push(...batch);
    hasMore =
      Boolean(data.exceededTransferLimit || data.properties?.exceededTransferLimit) &&
      batch.length > 0;
    offset += batch.length;
  }

  return { type: "FeatureCollection", features };
}

async function fetchClusterGisData(cfg) {
  const domains = await getPlotDomainMaps();
  const where = `IA_CODE=${cfg.iaCode}`;

  const [plotsRes, roadsRes, buildingsRes] = await Promise.allSettled([
    queryLayerGeoJson({
      layerUrl: `${DEPT_SERVICE_URL}/${LAYER_IDS.plots}`,
      where,
      outFields:
        "OBJECTID,IA_NAME,IA_CODE,PLOT_NUMBER,MIDC_LAND_USE,ALLOTED_STATUS_TYPE,MIDC_PLOT_AREA,DRONE_PLOT_AREA,PLOT_ID",
      pageSize: 10000,
    }).catch(() =>
      queryLayerGeoJson({
        layerUrl: CITIZEN_PLOT_URL,
        where,
        outFields:
          "OBJECTID,IA_NAME,IA_CODE,PLOT_NUMBER,MIDC_LAND_USE,ALLOTED_STATUS_TYPE,MIDC_PLOT_AREA,DRONE_PLOT_AREA,PLOT_ID",
        pageSize: 2000,
      })
    ),
    queryLayerGeoJson({
      layerUrl: `${DEPT_SERVICE_URL}/${LAYER_IDS.roads}`,
      where,
      outFields: "OBJECTID,IA_NAME,IA_CODE,ROAD_CODE,ROAD_NAME,TYPE_OF_ROAD,ROW_WIDTH_MIDC",
      pageSize: 10000,
    }),
    queryLayerGeoJson({
      layerUrl: `${DEPT_SERVICE_URL}/${LAYER_IDS.buildings}`,
      where,
      outFields: "OBJECTID,IA_CODE,DRONE_AREA",
      pageSize: 10000,
    }),
  ]);

  if (plotsRes.status !== "fulfilled") {
    throw new Error(plotsRes.reason?.message || "Failed to fetch MIDC Plot Boundary layer");
  }

  const plotsGeoJson = {
    type: "FeatureCollection",
    features: plotsRes.value.features.map((f) => {
      const p = f.properties || {};
      return {
        ...f,
        properties: {
          ...p,
          LAND_USE_LABEL: domains.landUse[String(p.MIDC_LAND_USE)] || null,
          ALLOTMENT_LABEL: domains.allotment[String(p.ALLOTED_STATUS_TYPE)] || null,
        },
      };
    }),
  };

  const roadsGeoJson =
    roadsRes.status === "fulfilled"
      ? roadsRes.value
      : { type: "FeatureCollection", features: [] };

  const buildingsGeoJson =
    buildingsRes.status === "fulfilled"
      ? buildingsRes.value
      : { type: "FeatureCollection", features: [] };

  return {
    available: plotsGeoJson.features.length > 0,
    iaCode: cfg.iaCode,
    iaName: cfg.iaName,
    extent: cfg.extent,
    count: plotsGeoJson.features.length,
    roadCount: roadsGeoJson.features.length,
    buildingCount: buildingsGeoJson.features.length,
    source: "MIDC GIS Portal (Application/Department_Main_Map_Service · Layers 67, 63, 53)",
    geojson: plotsGeoJson,
    roadsGeoJson,
    buildingsGeoJson,
  };
}

// GET /api/gis/plots?clusterId=midc-nagpur
router.get("/plots", async (req, res) => {
  const clusterId = String(req.query.clusterId || "midc-nagpur").trim();
  const cfg = CLUSTER_IA_MAP[clusterId];

  if (!cfg) {
    return res.json({
      clusterId,
      available: false,
      source: "MIDC GIS Portal",
      message: "No verified MIDC plot boundary dataset is mapped for this cluster.",
      count: 0,
      roadCount: 0,
      buildingCount: 0,
      geojson: { type: "FeatureCollection", features: [] },
      roadsGeoJson: { type: "FeatureCollection", features: [] },
      buildingsGeoJson: { type: "FeatureCollection", features: [] },
    });
  }

  const cached = clusterGisCache.get(clusterId);
  if (cached && Date.now() - cached.ts < CACHE_TTL_MS) {
    return res.json(cached.payload);
  }

  try {
    const data = await fetchClusterGisData(cfg);
    const payload = { clusterId, ...data };
    clusterGisCache.set(clusterId, { ts: Date.now(), payload });
    return res.json(payload);
  } catch (err) {
    console.warn("[gis] MIDC GIS fetch failed:", err.message);
    return res.status(502).json({
      clusterId,
      available: false,
      error: "Official MIDC GIS service is temporarily unavailable.",
      details: err.message,
      source: "MIDC GIS Portal (Application/Department_Main_Map_Service)",
    });
  }
});

export default router;

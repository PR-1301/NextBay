import { useEffect, useMemo, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { AlertCircle, Layers, Loader2, LocateFixed, Minus, Plus, X } from "lucide-react";
import { api } from "../../lib/api";
import { CLUSTERS, MATCH_COLORS } from "../../lib/geo";

maplibregl.setWorkerUrl(maplibreWorkerUrl);

const BASEMAP_STYLES = {
  liberty: "https://tiles.openfreemap.org/styles/liberty",
  dark: import.meta.env.VITE_MAP_STYLE_URL || "https://tiles.openfreemap.org/styles/dark",
};

const EMPTY_FC = { type: "FeatureCollection", features: [] };

function applyDarkCartographicPalette(map) {
  const style = map.getStyle();
  if (!style || !Array.isArray(style.layers)) return;
  for (const layer of style.layers) {
    try {
      const id = layer.id.toLowerCase();
      if (layer.type === "background") {
        map.setPaintProperty(layer.id, "background-color", "#111620");
      } else if (layer.type === "fill") {
        if (id.includes("water")) {
          map.setPaintProperty(layer.id, "fill-color", "#0b1422");
        } else if (id.includes("industrial") || id.includes("commercial")) {
          map.setPaintProperty(layer.id, "fill-color", "#17202e");
          map.setPaintProperty(layer.id, "fill-opacity", 0.78);
        } else if (id.includes("park") || id.includes("green") || id.includes("forest")) {
          map.setPaintProperty(layer.id, "fill-color", "#13201c");
        } else if (id.includes("building")) {
          map.setPaintProperty(layer.id, "fill-color", "#1d2838");
          map.setPaintProperty(layer.id, "fill-opacity", 0.65);
        }
      } else if (layer.type === "line") {
        if (id.includes("motorway") || id.includes("trunk") || id.includes("primary")) {
          map.setPaintProperty(layer.id, "line-color", id.includes("casing") ? "#0d121a" : "#647b96");
        } else if (id.includes("secondary") || id.includes("tertiary")) {
          map.setPaintProperty(layer.id, "line-color", id.includes("casing") ? "#0f151e" : "#465870");
        } else if (
          id.includes("road") ||
          id.includes("street") ||
          id.includes("highway") ||
          id.includes("minor") ||
          id.includes("service")
        ) {
          map.setPaintProperty(layer.id, "line-color", id.includes("casing") ? "#101620" : "#2b384a");
        }
      } else if (layer.type === "symbol" && layer.layout && layer.layout["text-field"]) {
        map.setPaintProperty(layer.id, "text-color", "#cbd5e1");
        map.setPaintProperty(layer.id, "text-halo-color", "#0e141d");
        map.setPaintProperty(layer.id, "text-halo-width", 1.4);
      }
    } catch {
      /* ignore layers without paint override support */
    }
  }
}

function buildNetworkGeoJson(units, selfUnit) {
  if (!selfUnit?.lng || !selfUnit?.lat) return EMPTY_FC;
  const features = units
    .filter((u) => u.kind === "holder" && u.holder?.isOpen && u.lng != null && u.lat != null)
    .map((u) => ({
      type: "Feature",
      properties: {
        id: u.id,
        matchType: u.holder?.matchType || "Equivalent",
        color:
          u.waveStatus === "Yes"
            ? "#f28c28"
            : u.holder?.matchType === "Exact"
              ? "#22a06b"
              : u.holder?.matchType === "Equivalent"
                ? "#3b82f6"
                : "#f28c28",
      },
      geometry: {
        type: "LineString",
        coordinates: [
          [selfUnit.lng, selfUnit.lat],
          [u.lng, u.lat],
        ],
      },
    }));
  return { type: "FeatureCollection", features };
}

function markerColorForUnit(u) {
  if (u.kind === "self") return "#f28c28";
  if (u.holder) {
    if (!u.holder.isOpen) return "#64748b";
    if (u.holder.matchType === "Exact") return "#16a34a";
    if (u.holder.matchType === "Equivalent") return "#2563eb";
    return "#d97706";
  }
  if (u.role === "dealer") return "#0d9488";
  return MATCH_COLORS.Equivalent;
}

export function ClusterMapLibre({
  clusterId,
  units = [],
  selectedUnitId = null,
  onSelectUnit,
}) {
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const markersRef = useRef(new Map());
  const onSelectUnitRef = useRef(onSelectUnit);
  onSelectUnitRef.current = onSelectUnit;

  const [basemapKey, setBasemapKey] = useState("liberty");
  const [styleReadySeq, setStyleReadySeq] = useState(0);
  const [selectedPlot, setSelectedPlot] = useState(null);
  const [layersOpen, setLayersOpen] = useState(false);

  const [gisState, setGisState] = useState({
    loading: false,
    error: null,
    available: false,
    source: "",
    extent: null,
    count: 0,
    roadCount: 0,
    buildingCount: 0,
    plotsGeoJson: EMPTY_FC,
    roadsGeoJson: EMPTY_FC,
    buildingsGeoJson: EMPTY_FC,
  });

  const [visibleLayers, setVisibleLayers] = useState({
    plots: true,
    roads: true,
    buildings: true,
    factories: true,
    dealers: true,
    self: true,
    network: true,
  });

  const latestDataRef = useRef({
    plotsGeoJson: EMPTY_FC,
    roadsGeoJson: EMPTY_FC,
    buildingsGeoJson: EMPTY_FC,
    networkGeoJson: EMPTY_FC,
    visibleLayers,
    basemapKey,
  });

  const clusterCfg = CLUSTERS[clusterId] || CLUSTERS["midc-nagpur"];
  const selfUnit = useMemo(() => units.find((u) => u.kind === "self") || null, [units]);
  const networkGeoJson = useMemo(() => buildNetworkGeoJson(units, selfUnit), [units, selfUnit]);

  latestDataRef.current = {
    plotsGeoJson: gisState.plotsGeoJson,
    roadsGeoJson: gisState.roadsGeoJson,
    buildingsGeoJson: gisState.buildingsGeoJson,
    networkGeoJson,
    visibleLayers,
    basemapKey,
  };

  const hasFactories = useMemo(
    () => units.some((u) => u.kind !== "self" && u.role !== "dealer"),
    [units]
  );
  const hasDealers = useMemo(
    () => units.some((u) => u.kind !== "self" && u.role === "dealer"),
    [units]
  );
  const hasNetwork = networkGeoJson.features.length > 0;

  // Fetch official MIDC GIS layers (67 Plots, 63 Buildings, 53 Roads) via backend proxy
  useEffect(() => {
    let cancelled = false;
    setSelectedPlot(null);
    setGisState((prev) => ({ ...prev, loading: true, error: null }));

    api
      .getGisPlots(clusterId)
      .then((res) => {
        if (cancelled) return;
        setGisState({
          loading: false,
          error: res.available ? null : res.message || null,
          available: Boolean(res.available),
          source: res.source || "MIDC GIS Portal",
          extent: res.extent || null,
          count: res.count || res.geojson?.features?.length || 0,
          roadCount: res.roadCount || res.roadsGeoJson?.features?.length || 0,
          buildingCount: res.buildingCount || res.buildingsGeoJson?.features?.length || 0,
          plotsGeoJson: res.geojson || EMPTY_FC,
          roadsGeoJson: res.roadsGeoJson || EMPTY_FC,
          buildingsGeoJson: res.buildingsGeoJson || EMPTY_FC,
        });
      })
      .catch((err) => {
        if (cancelled) return;
        setGisState({
          loading: false,
          error: err?.message || "Official MIDC GIS dataset is unavailable.",
          available: false,
          source: "MIDC GIS Portal",
          extent: null,
          count: 0,
          roadCount: 0,
          buildingCount: 0,
          plotsGeoJson: EMPTY_FC,
          roadsGeoJson: EMPTY_FC,
          buildingsGeoJson: EMPTY_FC,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [clusterId]);

  // Helper to attach GIS sources & layers whenever MapLibre style loads
  const attachGisLayers = (map) => {
    const cur = latestDataRef.current;
    const isDark = cur.basemapKey === "dark";

    if (!map.getSource("midc-plots")) {
      map.addSource("midc-plots", {
        type: "geojson",
        data: cur.plotsGeoJson,
        promoteId: "OBJECTID",
      });
    }
    if (!map.getSource("midc-roads")) {
      map.addSource("midc-roads", {
        type: "geojson",
        data: cur.roadsGeoJson,
      });
    }
    if (!map.getSource("midc-buildings")) {
      map.addSource("midc-buildings", {
        type: "geojson",
        data: cur.buildingsGeoJson,
      });
    }
    if (!map.getSource("matching-network")) {
      map.addSource("matching-network", {
        type: "geojson",
        data: cur.networkGeoJson,
      });
    }

    // Layer 4: MIDC Plot Boundaries (muted blue-grey outlines, subtle fill, orange selection)
    if (!map.getLayer("midc-plots-fill")) {
      map.addLayer({
        id: "midc-plots-fill",
        type: "fill",
        source: "midc-plots",
        paint: {
          "fill-color": [
            "case",
            ["boolean", ["feature-state", "selected"], false],
            "#f28c28",
            ["boolean", ["feature-state", "hover"], false],
            isDark ? "#64748b" : "#3b82f6",
            isDark ? "#1e293b" : "#334155",
          ],
          "fill-opacity": [
            "case",
            ["boolean", ["feature-state", "selected"], false],
            0.36,
            ["boolean", ["feature-state", "hover"], false],
            0.24,
            isDark ? 0.12 : 0.09,
          ],
        },
      });
    }

    if (!map.getLayer("midc-plots-line")) {
      map.addLayer({
        id: "midc-plots-line",
        type: "line",
        source: "midc-plots",
        paint: {
          "line-color": [
            "case",
            ["boolean", ["feature-state", "selected"], false],
            "#f28c28",
            ["boolean", ["feature-state", "hover"], false],
            isDark ? "#94a3b8" : "#2563eb",
            isDark ? "#56677d" : "#475569",
          ],
          "line-width": [
            "case",
            ["boolean", ["feature-state", "selected"], false],
            2.4,
            ["boolean", ["feature-state", "hover"], false],
            1.6,
            0.85,
          ],
          "line-opacity": [
            "case",
            ["boolean", ["feature-state", "selected"], false],
            0.95,
            ["boolean", ["feature-state", "hover"], false],
            0.9,
            isDark ? 0.58 : 0.55,
          ],
        },
      });
    }

    // Layer 3: Real MIDC Building Footprints (Layer 63)
    if (!map.getLayer("midc-buildings-fill")) {
      map.addLayer({
        id: "midc-buildings-fill",
        type: "fill",
        source: "midc-buildings",
        minzoom: 13.5,
        paint: {
          "fill-color": isDark ? "#2a3648" : "#475569",
          "fill-opacity": isDark ? 0.5 : 0.28,
        },
      });
    }

    // Layer 2: MIDC Road Centerlines (Layer 53)
    if (!map.getLayer("midc-roads-line")) {
      map.addLayer({
        id: "midc-roads-line",
        type: "line",
        source: "midc-roads",
        paint: {
          "line-color": isDark ? "#64748b" : "#475569",
          "line-width": 1.15,
          "line-opacity": isDark ? 0.55 : 0.5,
        },
      });
    }

    if (!map.getLayer("midc-roads-labels")) {
      map.addLayer({
        id: "midc-roads-labels",
        type: "symbol",
        source: "midc-roads",
        minzoom: 14.8,
        layout: {
          "symbol-placement": "line",
          "text-field": ["get", "ROAD_NAME"],
          "text-size": 10,
        },
        paint: {
          "text-color": isDark ? "#e2e8f0" : "#1e293b",
          "text-halo-color": isDark ? "#0f172a" : "#ffffff",
          "text-halo-width": 1.4,
        },
      });
    }

    if (!map.getLayer("midc-plots-labels")) {
      map.addLayer({
        id: "midc-plots-labels",
        type: "symbol",
        source: "midc-plots",
        minzoom: 15.2,
        layout: {
          "text-field": ["get", "PLOT_NUMBER"],
          "text-size": 10,
          "text-allow-overlap": false,
          "text-ignore-placement": false,
        },
        paint: {
          "text-color": isDark ? "#f8fafc" : "#0f172a",
          "text-halo-color": isDark ? "#0f172a" : "#ffffff",
          "text-halo-width": 1.4,
        },
      });
    }

    // Layer 5: SpareLink Matching Network
    if (!map.getLayer("matching-network-line")) {
      map.addLayer({
        id: "matching-network-line",
        type: "line",
        source: "matching-network",
        layout: {
          "line-cap": "round",
          "line-join": "round",
        },
        paint: {
          "line-color": ["get", "color"],
          "line-width": 2,
          "line-dasharray": [2.2, 2.2],
          "line-opacity": 0.78,
        },
      });
    }
  };

  // Initialize MapLibre instance
  useEffect(() => {
    if (!containerRef.current) return undefined;

    const map = new maplibregl.Map({
      container: containerRef.current,
      style: BASEMAP_STYLES[basemapKey],
      center: [clusterCfg.origin.lng, clusterCfg.origin.lat],
      zoom: 13.8,
      minZoom: 11,
      maxZoom: 18.5,
      pitch: 0,
      bearing: 0,
      attributionControl: false,
    });

    map.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution: "OpenFreeMap · OpenStreetMap · Official MIDC GIS Portal",
      }),
      "bottom-right"
    );

    let hoveredId = null;
    let selectedId = null;

    map.on("style.load", () => {
      if (latestDataRef.current.basemapKey === "dark") {
        applyDarkCartographicPalette(map);
      }
      attachGisLayers(map);
      setStyleReadySeq((s) => s + 1);
    });

    map.on("mousemove", "midc-plots-fill", (e) => {
      if (!e.features?.length) return;
      map.getCanvas().style.cursor = "pointer";
      const id = e.features[0].id;
      if (hoveredId !== null && hoveredId !== id) {
        map.setFeatureState({ source: "midc-plots", id: hoveredId }, { hover: false });
      }
      hoveredId = id;
      if (hoveredId != null) {
        map.setFeatureState({ source: "midc-plots", id: hoveredId }, { hover: true });
      }
    });

    map.on("mouseleave", "midc-plots-fill", () => {
      map.getCanvas().style.cursor = "";
      if (hoveredId !== null) {
        map.setFeatureState({ source: "midc-plots", id: hoveredId }, { hover: false });
        hoveredId = null;
      }
    });

    map.on("click", "midc-plots-fill", (e) => {
      const feat = e.features?.[0];
      if (!feat) return;
      if (selectedId !== null) {
        map.setFeatureState({ source: "midc-plots", id: selectedId }, { selected: false });
      }
      selectedId = feat.id;
      if (selectedId != null) {
        map.setFeatureState({ source: "midc-plots", id: selectedId }, { selected: true });
      }
      setSelectedPlot({
        ...feat.properties,
        _featureId: feat.id,
      });
    });

    const ro = new ResizeObserver(() => {
      map.resize();
    });
    ro.observe(containerRef.current);

    mapRef.current = map;

    return () => {
      ro.disconnect();
      for (const m of markersRef.current.values()) m.remove();
      markersRef.current.clear();
      map.remove();
      mapRef.current = null;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [clusterId]);

  // Switch basemap style cleanly when toggled
  useEffect(() => {
    const map = mapRef.current;
    if (!map) return;
    map.setStyle(BASEMAP_STYLES[basemapKey]);
  }, [basemapKey]);

  // Push GeoJSON data into sources when GIS response or style changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleReadySeq === 0) return;
    map.getSource("midc-plots")?.setData(gisState.plotsGeoJson);
    map.getSource("midc-roads")?.setData(gisState.roadsGeoJson);
    map.getSource("midc-buildings")?.setData(gisState.buildingsGeoJson);
    map.getSource("matching-network")?.setData(networkGeoJson);
  }, [
    gisState.plotsGeoJson,
    gisState.roadsGeoJson,
    gisState.buildingsGeoJson,
    networkGeoJson,
    styleReadySeq,
  ]);

  // Fit bounds to actual Hingna extent when loaded
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !gisState.extent || styleReadySeq === 0) return;
    const { xmin, ymin, xmax, ymax } = gisState.extent;
    map.fitBounds(
      [
        [xmin, ymin],
        [xmax, ymax],
      ],
      { padding: 28, duration: 500, maxZoom: 15.2 }
    );
  }, [gisState.extent, styleReadySeq]);

  // Apply layer visibility toggles
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleReadySeq === 0) return;
    const setVis = (layerId, on) => {
      if (map.getLayer(layerId)) {
        map.setLayoutProperty(layerId, "visibility", on ? "visible" : "none");
      }
    };
    setVis("midc-plots-fill", visibleLayers.plots);
    setVis("midc-plots-line", visibleLayers.plots);
    setVis("midc-plots-labels", visibleLayers.plots);
    setVis("midc-roads-line", visibleLayers.roads);
    setVis("midc-roads-labels", visibleLayers.roads);
    setVis("midc-buildings-fill", visibleLayers.buildings);
    setVis("matching-network-line", visibleLayers.network);
  }, [visibleLayers, styleReadySeq]);

  // Render & synchronize unit markers
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleReadySeq === 0) return;

    for (const m of markersRef.current.values()) m.remove();
    markersRef.current.clear();

    const filtered = units.filter((u) => {
      if (u.lng == null || u.lat == null) return false;
      if (u.kind === "self") return visibleLayers.self;
      if (u.role === "dealer") return visibleLayers.dealers;
      return visibleLayers.factories;
    });

    for (const u of filtered) {
      const color = markerColorForUnit(u);
      const isSelected = selectedUnitId === u.id;

      const el = document.createElement("button");
      el.type = "button";
      const roleClass = u.role === "dealer" ? "is-dealer" : "is-factory";
      el.className = `sl-map-marker ${roleClass} ${u.kind === "self" ? "is-self" : ""} ${isSelected ? "is-selected" : ""}`;
      el.style.setProperty("--marker-color", color);
      el.setAttribute("aria-label", u.name);
      el.title = u.name;

      const dot = document.createElement("span");
      dot.className = "sl-map-marker__dot";
      el.appendChild(dot);

      if (u.kind === "self" || isSelected) {
        const label = document.createElement("span");
        label.className = "sl-map-marker__label";
        label.textContent = u.kind === "self" ? "MY UNIT" : u.name.split("—")[0].trim();
        el.appendChild(label);
      }

      el.addEventListener("click", (ev) => {
        ev.stopPropagation();
        onSelectUnitRef.current?.(u.id);
      });

      const marker = new maplibregl.Marker({ element: el, anchor: "center" })
        .setLngLat([u.lng, u.lat])
        .addTo(map);

      markersRef.current.set(u.id, marker);
    }
  }, [units, visibleLayers, selectedUnitId, styleReadySeq]);

  // Fly to selected unit when selection changes
  useEffect(() => {
    const map = mapRef.current;
    if (!map || styleReadySeq === 0 || !selectedUnitId) return;
    const u = units.find((item) => item.id === selectedUnitId);
    if (!u || u.lng == null || u.lat == null) return;
    const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
    map.flyTo({
      center: [u.lng, u.lat],
      zoom: Math.max(map.getZoom(), 15.2),
      duration: prefersReduced ? 0 : 650,
    });
  }, [selectedUnitId, units, styleReadySeq]);

  const handleClearPlot = () => {
    const map = mapRef.current;
    if (map && selectedPlot?._featureId != null) {
      map.setFeatureState({ source: "midc-plots", id: selectedPlot._featureId }, { selected: false });
    }
    setSelectedPlot(null);
  };

  const handleZoomIn = () => mapRef.current?.zoomIn({ duration: 250 });
  const handleZoomOut = () => mapRef.current?.zoomOut({ duration: 250 });
  const handleResetView = () => {
    const map = mapRef.current;
    if (!map) return;
    if (gisState.extent) {
      const { xmin, ymin, xmax, ymax } = gisState.extent;
      map.fitBounds(
        [
          [xmin, ymin],
          [xmax, ymax],
        ],
        { padding: 28, duration: 500, maxZoom: 15.2 }
      );
      return;
    }
    map.flyTo({
      center: [clusterCfg.origin.lng, clusterCfg.origin.lat],
      zoom: 13.8,
      duration: 500,
    });
  };

  const toggleLayer = (key) => {
    setVisibleLayers((prev) => ({ ...prev, [key]: !prev[key] }));
  };

  const layerOptions = [
    gisState.available ? { key: "plots", label: `Plot Boundaries (${gisState.count})` } : null,
    gisState.buildingCount > 0
      ? { key: "buildings", label: `Building Footprints (${gisState.buildingCount})` }
      : null,
    gisState.roadCount > 0 ? { key: "roads", label: `MIDC Roads (${gisState.roadCount})` } : null,
    hasFactories ? { key: "factories", label: "Factories" } : null,
    hasDealers ? { key: "dealers", label: "Dealers" } : null,
    selfUnit ? { key: "self", label: "My Unit" } : null,
    hasNetwork ? { key: "network", label: "Matching Network" } : null,
  ].filter(Boolean);

  return (
    <div className="sl-map-wrap">
      <div ref={containerRef} className="sl-map-canvas" />

      {/* Status pill for MIDC GIS loading / error */}
      {gisState.loading && (
        <div className="sl-map-status" role="status">
          <Loader2 size={14} className="spin-precision" />
          <span>Loading official MIDC GIS layers…</span>
        </div>
      )}

      {!gisState.loading && gisState.error && (
        <div className="sl-map-status sl-map-status--warn" role="status">
          <AlertCircle size={14} />
          <span>{gisState.error}</span>
        </div>
      )}

      {/* Top-right Map Controls */}
      <div className="sl-map-controls">
        <div className="sl-map-style-seg" role="group" aria-label="Basemap style">
          <button
            type="button"
            className={basemapKey === "liberty" ? "is-on" : ""}
            onClick={() => setBasemapKey("liberty")}
          >
            Street
          </button>
          <button
            type="button"
            className={basemapKey === "dark" ? "is-on" : ""}
            onClick={() => setBasemapKey("dark")}
          >
            Dark
          </button>
        </div>

        <div className="sl-map-ctrl-group">
          <button type="button" onClick={handleZoomIn} aria-label="Zoom in" title="Zoom in">
            <Plus size={15} />
          </button>
          <button type="button" onClick={handleZoomOut} aria-label="Zoom out" title="Zoom out">
            <Minus size={15} />
          </button>
          <button type="button" onClick={handleResetView} aria-label="Reset Hingna extent" title="Reset view">
            <LocateFixed size={15} />
          </button>
        </div>

        <div className="sl-map-layers-anchor">
          <button
            type="button"
            className={`sl-map-layers-btn ${layersOpen ? "is-open" : ""}`}
            onClick={() => setLayersOpen((v) => !v)}
            aria-expanded={layersOpen}
          >
            <Layers size={14} />
            <span>Layers</span>
          </button>

          {layersOpen && (
            <div className="sl-map-layers-pop" role="group" aria-label="Map layers">
              {layerOptions.map((opt) => (
                <label key={opt.key} className="sl-map-layer-opt">
                  <input
                    type="checkbox"
                    checked={Boolean(visibleLayers[opt.key])}
                    onChange={() => toggleLayer(opt.key)}
                  />
                  <span>{opt.label}</span>
                </label>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Selected MIDC Plot Info Panel */}
      {selectedPlot && (
        <aside className="sl-plot-card" aria-live="polite">
          <header className="sl-plot-card__head">
            <div>
              <span className="sl-plot-card__eyebrow">Official MIDC GIS Reference</span>
              <h4>Plot {selectedPlot.PLOT_NUMBER || "N/A"}</h4>
            </div>
            <button
              type="button"
              className="icon-btn"
              onClick={handleClearPlot}
              aria-label="Close plot details"
            >
              <X size={15} />
            </button>
          </header>
          <dl className="sl-plot-card__facts">
            <div>
              <dt>Industrial Area</dt>
              <dd>{selectedPlot.IA_NAME || clusterCfg.name}</dd>
            </div>
            {(selectedPlot.LAND_USE_LABEL || selectedPlot.MIDC_LAND_USE != null) && (
              <div>
                <dt>Land Use</dt>
                <dd>{selectedPlot.LAND_USE_LABEL || `Code ${selectedPlot.MIDC_LAND_USE}`}</dd>
              </div>
            )}
            {(selectedPlot.ALLOTMENT_LABEL || selectedPlot.ALLOTED_STATUS_TYPE != null) && (
              <div>
                <dt>Allotment</dt>
                <dd>{selectedPlot.ALLOTMENT_LABEL || `Code ${selectedPlot.ALLOTED_STATUS_TYPE}`}</dd>
              </div>
            )}
            {(selectedPlot.MIDC_PLOT_AREA || selectedPlot.DRONE_PLOT_AREA) && (
              <div>
                <dt>Plot Area</dt>
                <dd>
                  {Number(selectedPlot.MIDC_PLOT_AREA || selectedPlot.DRONE_PLOT_AREA).toLocaleString("en-IN")} m²
                </dd>
              </div>
            )}
          </dl>
          <p className="sl-plot-card__note">
            Source: {gisState.source}. Reference GIS overlay only, not a legal cadastral survey.
          </p>
        </aside>
      )}
    </div>
  );
}

/**
 * MapEngine — imperative MapLibre wrapper for the SpareLink Nagpur workspace.
 *
 * Kept outside React so the map instance is created once and React state changes
 * only call small setters (setUnits, setSelection, setLayer…).
 */
import { LngLatBounds, Map as MapLibreMap, Marker, setWorkerUrl } from "maplibre-gl";
import "maplibre-gl/dist/maplibre-gl.css";
// MapLibre 6 resolves its worker from a runtime-built URL that bundlers cannot see, so the
// worker is bundled explicitly here (Vite "?worker&url") and handed to MapLibre.
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?worker&url";
import { CLUSTERS, NAGPUR_CENTER, curvedLine, haversineKm } from "../../lib/nagpur";
import { DEFAULT_LAYERS } from "./defaults";
import { buildOfflineStyle, buildStyle, OFM_SOURCE } from "./style";

setWorkerUrl(maplibreWorkerUrl);

const AMBER = "#F59E0B";


/** The opening shot: MIDC Hingna, tilted, with the demo network in frame. */
export const INITIAL_VIEW = { center: [78.9915, 21.0905], zoom: 13.55, pitch: 62, bearing: -28 };

function circlePolygon([lng, lat], radiusKm, steps = 72) {
  const coords = [];
  const dLat = radiusKm / 110.574;
  const dLng = radiusKm / (111.32 * Math.cos((lat * Math.PI) / 180));
  for (let i = 0; i <= steps; i++) {
    const a = (i / steps) * Math.PI * 2;
    coords.push([lng + dLng * Math.cos(a), lat + dLat * Math.sin(a)]);
  }
  return coords;
}

/** Approximate polygon area in km² (local equirectangular projection). */
function ringAreaKm2(ring) {
  if (!ring?.length) return 0;
  const lat0 = (ring[0][1] * Math.PI) / 180;
  const kx = 111.32 * Math.cos(lat0);
  const ky = 110.574;
  let a = 0;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    a += ring[j][0] * kx * (ring[i][1] * ky) - ring[i][0] * kx * (ring[j][1] * ky);
  }
  return Math.abs(a / 2);
}

function pointInRing([x, y], ring) {
  let inside = false;
  for (let i = 0, j = ring.length - 1; i < ring.length; j = i++) {
    const [xi, yi] = ring[i];
    const [xj, yj] = ring[j];
    if (yi > y !== yj > y && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) inside = !inside;
  }
  return inside;
}

const polygonsOf = (geom) =>
  geom?.type === "Polygon" ? [geom.coordinates] : geom?.type === "MultiPolygon" ? geom.coordinates : [];

const fc = (features = []) => ({ type: "FeatureCollection", features });

export class MapEngine {
  constructor(container, opts = {}) {
    this.container = container;
    this.opts = opts;
    this.theme = opts.theme === "day" ? "day" : "night";
    this.imagery = opts.imagery === "satellite" ? "satellite" : "street";
    this.mode = opts.mode === "2d" ? "2d" : "3d";
    this.layers = { ...DEFAULT_LAYERS, ...(opts.layers || {}) };
    this.compact = Boolean(opts.compact);
    this.reducedMotion = window.matchMedia?.("(prefers-reduced-motion: reduce)")?.matches ?? false;
    this.units = [];
    this.links = [];
    this.selection = null;
    this.unitMarkers = new Map();
    this.clusterMarkers = new Map();
    this.offline = false;
    this.tilesOk = 0;
    this.tileErrors = 0;
    this.disposed = false;

    const start = this.compact
      ? { center: INITIAL_VIEW.center, zoom: 12.4, pitch: 0, bearing: 0 }
      : this.reducedMotion
        ? INITIAL_VIEW
        : { center: NAGPUR_CENTER, zoom: 11.2, pitch: 40, bearing: 0 };

    this.map = new MapLibreMap({
      container,
      style: buildStyle({ theme: this.theme, imagery: this.imagery }),
      ...start,
      maxPitch: 78,
      minZoom: 8,
      maxZoom: 19,
      attributionControl: { compact: true },
      canvasContextAttributes: { antialias: true },
      dragRotate: !this.compact,
      pitchWithRotate: !this.compact,
      // On a scrolling page the map must not capture the wheel / one-finger swipe.
      cooperativeGestures: Boolean(opts.cooperative),
      fadeDuration: 200,
    });

    this.map.on("style.load", () => this._onStyleLoad());
    this.map.on("error", (e) => this._onError(e));
    this.map.on("data", (e) => {
      if (e.sourceId === OFM_SOURCE && e.tile) this.tilesOk += 1;
    });
    this.map.on("zoom", () => this._updateZoomClass());
    this.map.on("mousemove", (e) => this._onMouseMove(e));
    this.map.on("mouseout", () => this._clearHover());
    this.map.on("click", (e) => this._onClick(e));
    this.map.once("style.load", () => {
      if (!this.compact && !this.reducedMotion) {
        setTimeout(() => !this.disposed && this.map.flyTo({ ...INITIAL_VIEW, duration: 3200, essential: true }), 250);
      }
    });

    // If no vector tile has arrived and the tile service is erroring, fall back to an
    // offline basemap so the network overlays still work.
    this.offlineTimer = setTimeout(() => {
      if (!this.tilesOk && this.tileErrors > 0) this._goOffline();
    }, 9000);

    this._loop = this._loop.bind(this);
    this.raf = requestAnimationFrame(this._loop);
    this._updateZoomClass();
  }

  // ---------------------------------------------------------------------------
  // style + overlays
  // ---------------------------------------------------------------------------
  _onError(e) {
    const msg = String(e?.error?.message || e?.error || "");
    const tileRelated = e?.sourceId === OFM_SOURCE || e?.sourceId === "satellite" || /openfreemap|arcgisonline|fonts/i.test(msg);
    if (tileRelated) {
      this.tileErrors += 1;
      if (this.tileErrors > 6 && !this.tilesOk) this._goOffline();
    } else if (msg) {
      console.warn("[map]", msg);
    }
  }

  _goOffline() {
    if (this.offline || this.disposed) return;
    this.offline = true;
    this.map.setStyle(buildOfflineStyle({ theme: this.theme }));
    this.opts.onStatus?.({ state: "offline" });
  }

  _firstSymbolId() {
    return this.map.getStyle().layers.find((l) => l.type === "symbol")?.id;
  }

  _onStyleLoad() {
    const map = this.map;
    const hasTiles = Boolean(map.getSource(OFM_SOURCE));
    const before = this._firstSymbolId();
    const night = this.theme === "night";

    const addSource = (id, data) => {
      if (!map.getSource(id)) map.addSource(id, { type: "geojson", data });
    };
    addSource("sl-clusters", fc());
    addSource("sl-coverage", fc());
    addSource("sl-parts", fc());
    addSource("sl-links", fc());
    addSource("sl-dots", fc());
    addSource("sl-hover", fc());
    addSource("sl-zone-hl", fc());

    if (hasTiles) {
      // Industrial land use straight from OpenStreetMap.
      map.addLayer(
        {
          id: "sl-zones-fill",
          type: "fill",
          source: OFM_SOURCE,
          "source-layer": "landuse",
          filter: ["==", ["get", "class"], "industrial"],
          paint: { "fill-color": AMBER, "fill-opacity": night ? 0.13 : 0.2 },
        },
        map.getLayer("bm-boundary") ? "bm-boundary" : before
      );
      map.addLayer(
        {
          id: "sl-zones-glow",
          type: "line",
          source: OFM_SOURCE,
          "source-layer": "landuse",
          filter: ["==", ["get", "class"], "industrial"],
          paint: { "line-color": AMBER, "line-width": 6, "line-blur": 5, "line-opacity": night ? 0.28 : 0.22 },
        },
        before
      );
      map.addLayer(
        {
          id: "sl-zones-line",
          type: "line",
          source: OFM_SOURCE,
          "source-layer": "landuse",
          filter: ["==", ["get", "class"], "industrial"],
          paint: { "line-color": AMBER, "line-width": 1.1, "line-opacity": 0.75 },
        },
        before
      );
      map.addLayer(
        {
          id: "sl-heat-poi",
          type: "heatmap",
          source: OFM_SOURCE,
          "source-layer": "poi",
          maxzoom: 17,
          paint: {
            "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 11, 10, 16, 32],
            "heatmap-intensity": ["interpolate", ["linear"], ["zoom"], 11, 0.6, 16, 1.4],
            "heatmap-opacity": 0.7,
            "heatmap-color": [
              "interpolate",
              ["linear"],
              ["heatmap-density"],
              0,
              "rgba(56,189,248,0)",
              0.3,
              "rgba(56,189,248,0.45)",
              0.6,
              "rgba(167,139,250,0.65)",
              1,
              "rgba(245,158,11,0.9)",
            ],
          },
        },
        before
      );
    }

    map.addLayer({
      id: "sl-zone-hl-glow",
      type: "line",
      source: "sl-zone-hl",
      paint: { "line-color": AMBER, "line-width": 10, "line-blur": 8, "line-opacity": 0.55 },
    }, before);
    map.addLayer({
      id: "sl-zone-hl",
      type: "line",
      source: "sl-zone-hl",
      paint: { "line-color": "#FCD34D", "line-width": 2.4 },
    }, before);

    map.addLayer({
      id: "sl-cluster-ring",
      type: "line",
      source: "sl-clusters",
      paint: {
        "line-color": ["case", ["get", "active"], AMBER, "#64748B"],
        "line-width": ["case", ["==", ["get", "id"], ["coalesce", ["global-state", "clusterId"], ""]], 2.6, 1.3],
        "line-dasharray": [2, 2],
        "line-opacity": 0.85,
      },
    }, before);

    map.addLayer({
      id: "sl-coverage",
      type: "fill",
      source: "sl-coverage",
      paint: { "fill-color": ["get", "color"], "fill-opacity": 0.1, "fill-outline-color": ["get", "color"] },
    }, before);

    map.addLayer({
      id: "sl-heat-parts",
      type: "heatmap",
      source: "sl-parts",
      paint: {
        "heatmap-weight": ["interpolate", ["linear"], ["get", "qty"], 0, 0, 12, 1],
        "heatmap-radius": ["interpolate", ["linear"], ["zoom"], 10, 20, 16, 90],
        "heatmap-intensity": 1.1,
        "heatmap-opacity": 0.75,
        "heatmap-color": [
          "interpolate",
          ["linear"],
          ["heatmap-density"],
          0,
          "rgba(34,197,94,0)",
          0.35,
          "rgba(34,197,94,0.45)",
          0.7,
          "rgba(245,158,11,0.7)",
          1,
          "rgba(239,68,68,0.85)",
        ],
      },
    }, before);

    if (hasTiles) {
      map.addLayer({
        id: "sl-hover",
        type: "fill-extrusion",
        source: "sl-hover",
        paint: {
          "fill-extrusion-color": AMBER,
          "fill-extrusion-height": ["get", "height"],
          "fill-extrusion-base": ["get", "base"],
          "fill-extrusion-opacity": 0.95,
        },
      });
    }

    const sel = ["coalesce", ["global-state", "selectedId"], ""];
    const touchesSel = ["any", ["==", ["get", "from"], sel], ["==", ["get", "to"], sel]];
    map.addLayer({
      id: "sl-links-glow",
      type: "line",
      source: "sl-links",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: {
        "line-color": ["get", "color"],
        "line-width": ["case", touchesSel, 12, 8],
        "line-blur": 7,
        "line-opacity": ["case", ["==", sel, ""], 0.35, ["case", touchesSel, 0.6, 0.06]],
      },
    });
    const linkPaint = {
      "line-color": ["get", "color"],
      "line-width": ["case", touchesSel, 3.4, 2.2],
      "line-opacity": ["case", ["==", sel, ""], 0.9, ["case", touchesSel, 1, 0.2]],
    };
    map.addLayer({
      id: "sl-links",
      type: "line",
      source: "sl-links",
      filter: ["!", ["get", "dashed"]],
      layout: { "line-cap": "round", "line-join": "round" },
      paint: linkPaint,
    });
    map.addLayer({
      id: "sl-links-dashed",
      type: "line",
      source: "sl-links",
      filter: ["get", "dashed"],
      layout: { "line-cap": "butt", "line-join": "round" },
      paint: { ...linkPaint, "line-dasharray": [2, 1.6] },
    });
    map.addLayer({
      id: "sl-dots",
      type: "circle",
      source: "sl-dots",
      paint: {
        "circle-radius": 3.6,
        "circle-color": "#FFFFFF",
        "circle-stroke-color": ["get", "color"],
        "circle-stroke-width": 2.4,
        "circle-opacity": ["case", ["==", sel, ""], 1, ["case", touchesSel, 1, 0.15]],
        "circle-stroke-opacity": ["case", ["==", sel, ""], 1, ["case", touchesSel, 1, 0.15]],
      },
    });

    this._pushData();
    this._applyLayerVisibility();
    this._applyMode(false);
    this._applySelectionState();
    this.opts.onStatus?.({ state: this.offline ? "offline" : "ready", offline: this.offline });
  }

  _pushData() {
    const map = this.map;
    const set = (id, data) => map.getSource(id)?.setData(data);
    const byId = new Map(this.units.map((u) => [u.id, u]));

    set(
      "sl-clusters",
      fc(
        CLUSTERS.map((c) => ({
          type: "Feature",
          properties: { id: c.id, active: this.units.some((u) => u.cluster?.id === c.id) },
          geometry: { type: "LineString", coordinates: circlePolygon(c.center, c.radiusKm) },
        }))
      )
    );
    set(
      "sl-coverage",
      fc(
        this.units.map((u) => ({
          type: "Feature",
          properties: { id: u.id, color: u.color },
          geometry: { type: "Polygon", coordinates: [circlePolygon(u.pos, 1)] },
        }))
      )
    );
    set(
      "sl-parts",
      fc(
        this.units
          .filter((u) => u.holder?.isOpen)
          .map((u) => ({ type: "Feature", properties: { qty: u.holder.quantity }, geometry: { type: "Point", coordinates: u.pos } }))
      )
    );

    this.linkGeoms = this.links
      .map((l, i) => {
        const a = byId.get(l.from);
        const b = byId.get(l.to);
        if (!a || !b) return null;
        const coords = curvedLine(a.pos, b.pos, i % 2 ? -0.2 : 0.2);
        return { link: l, coords, lengthKm: haversineKm(a.pos, b.pos) };
      })
      .filter(Boolean);
    set(
      "sl-links",
      fc(
        this.linkGeoms.map(({ link, coords }) => ({
          type: "Feature",
          properties: { id: link.id, from: link.from, to: link.to, color: link.color, dashed: link.type === "match" },
          geometry: { type: "LineString", coordinates: coords },
        }))
      )
    );
    this._updateDots(performance.now());
  }

  _updateDots(now) {
    const src = this.map.getSource?.("sl-dots");
    if (!src || !this.linkGeoms) return;
    const feats = [];
    this.linkGeoms.forEach(({ link, coords }, i) => {
      if (!link.animated) return;
      const n = coords.length - 1;
      const count = 3;
      for (let k = 0; k < count; k++) {
        const t = this.reducedMotion ? (k + 1) / (count + 1) : ((now / 2600 + i * 0.13 + k / count) % 1);
        const f = t * n;
        const i0 = Math.floor(f);
        const r = f - i0;
        const p0 = coords[i0];
        const p1 = coords[Math.min(n, i0 + 1)];
        feats.push({
          type: "Feature",
          properties: { from: link.from, to: link.to, color: link.color },
          geometry: { type: "Point", coordinates: [p0[0] + (p1[0] - p0[0]) * r, p0[1] + (p1[1] - p0[1]) * r] },
        });
      }
    });
    src.setData(fc(feats));
  }

  _loop(now) {
    if (this.disposed) return;
    this.raf = requestAnimationFrame(this._loop);
    if (document.hidden || this.reducedMotion || !this.layers.links) return;
    if (now - (this.lastDots || 0) < 33) return;
    this.lastDots = now;
    if (this.map.isStyleLoaded()) this._updateDots(now);
  }

  // ---------------------------------------------------------------------------
  // markers
  // ---------------------------------------------------------------------------
  setUnits(units, links = []) {
    this.units = units;
    this.links = links;
    const seen = new Set();
    units.forEach((u) => {
      seen.add(u.id);
      let m = this.unitMarkers.get(u.id);
      if (!m) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "mk";
        el.innerHTML =
          '<span class="mk__pin"><span class="mk__ring"></span><span class="mk__core"></span></span><span class="mk__label"><b></b><small></small></span>';
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          this.opts.onSelect?.({ type: "unit", id: u.id });
        });
        el.addEventListener("mouseenter", () => this.opts.onHover?.({ type: "unit", id: u.id }));
        el.addEventListener("mouseleave", () => this.opts.onHover?.(null));
        const marker = new Marker({ element: el, anchor: "center" }).setLngLat(u.pos).addTo(this.map);
        marker.getElement().style.zIndex = "2";
        m = { el, marker };
        this.unitMarkers.set(u.id, m);
      }
      m.marker.setLngLat(u.pos);
      m.el.className = `mk mk--${u.category}${u.kind === "self" ? " mk--self" : ""}${u.holder && !u.holder.isOpen ? " mk--closed" : ""}`;
      m.el.style.setProperty("--c", u.color);
      m.el.querySelector("b").textContent = u.name;
      m.el.querySelector("small").textContent = this.opts.describeUnit?.(u) || "";
      m.el.setAttribute("aria-label", `${u.name}. ${this.opts.describeUnit?.(u) || ""}`);
    });
    this.unitMarkers.forEach((m, id) => {
      if (!seen.has(id)) {
        m.marker.remove();
        this.unitMarkers.delete(id);
      }
    });

    CLUSTERS.forEach((c) => {
      let m = this.clusterMarkers.get(c.id);
      if (!m) {
        const el = document.createElement("button");
        el.type = "button";
        el.className = "ck";
        el.innerHTML = '<span class="ck__dot"></span><span><b></b><small></small></span>';
        el.addEventListener("click", (e) => {
          e.stopPropagation();
          this.opts.onSelect?.({ type: "cluster", id: c.id });
        });
        const marker = new Marker({ element: el, anchor: "center" }).setLngLat(c.center).addTo(this.map);
        marker.getElement().style.zIndex = "1";
        m = { el, marker };
        this.clusterMarkers.set(c.id, m);
      }
      const count = units.filter((u) => u.cluster?.id === c.id).length;
      m.el.classList.toggle("ck--active", count > 0);
      m.el.querySelector("b").textContent = c.name;
      m.el.querySelector("small").textContent = this.opts.describeCluster?.(c, count) || "";
      m.el.setAttribute("aria-label", `${c.name}. ${this.opts.describeCluster?.(c, count) || ""}`);
    });

    this._applyLayerVisibility();
    this._applySelectionState();
    if (this.map.isStyleLoaded()) this._pushData();
  }

  _updateZoomClass() {
    const z = this.map.getZoom();
    this.container.classList.toggle("map-z-far", z < 12.6);
    this.container.classList.toggle("map-z-near", z >= 14.8);
  }

  // ---------------------------------------------------------------------------
  // interaction
  // ---------------------------------------------------------------------------
  _queryable() {
    return ["sl-zones-fill", "bm-building-3d", "bm-building-flat"].filter((id) => this.map.getLayer(id));
  }

  _onMouseMove(e) {
    if (this.compact) return;
    this.pendingMove = e.point;
    if (this.moveScheduled) return;
    this.moveScheduled = true;
    requestAnimationFrame(() => {
      this.moveScheduled = false;
      if (this.disposed || !this.pendingMove) return;
      const layers = this._queryable();
      const feats = layers.length ? this.map.queryRenderedFeatures(this.pendingMove, { layers }) : [];
      const building = feats.find((f) => f.layer.id.startsWith("bm-building"));
      const zone = feats.find((f) => f.layer.id === "sl-zones-fill");
      this.map.getCanvas().style.cursor = building || zone ? "pointer" : "";
      const hoverSrc = this.map.getSource("sl-hover");
      if (hoverSrc) {
        hoverSrc.setData(
          building && this.mode === "3d" && this.layers.buildings
            ? fc([
                {
                  type: "Feature",
                  properties: {
                    height: (building.properties.render_height || 4) + 0.4,
                    base: building.properties.render_min_height || 0,
                  },
                  geometry: building.geometry,
                },
              ])
            : fc()
        );
      }
      const key = building ? `b:${building.properties.render_height}:${JSON.stringify(building.geometry.coordinates[0]?.[0])}` : zone ? "zone" : null;
      if (key !== this.lastHoverKey) {
        this.lastHoverKey = key;
        this.opts.onHover?.(
          building
            ? { type: "building", height: building.properties.render_height, base: building.properties.render_min_height }
            : zone
              ? { type: "zone" }
              : null
        );
      }
    });
  }

  _clearHover() {
    this.pendingMove = null;
    this.map.getSource("sl-hover")?.setData(fc());
    if (this.lastHoverKey) {
      this.lastHoverKey = null;
      this.opts.onHover?.(null);
    }
  }

  _onClick(e) {
    const layers = this._queryable();
    const feats = layers.length ? this.map.queryRenderedFeatures(e.point, { layers }) : [];
    const zone = feats.find((f) => f.layer.id === "sl-zones-fill");
    const building = feats.find((f) => f.layer.id.startsWith("bm-building"));
    if (zone) {
      const polys = polygonsOf(zone.geometry);
      const areaKm2 = polys.reduce((s, p) => s + ringAreaKm2(p[0]), 0);
      const inside = this.units.filter((u) => polys.some((p) => pointInRing(u.pos, p[0])));
      const nearest = CLUSTERS.map((c) => ({ c, d: haversineKm(c.center, [e.lngLat.lng, e.lngLat.lat]) })).sort((a, b) => a.d - b.d)[0];
      this.map.getSource("sl-zone-hl")?.setData(
        fc(polys.map((p) => ({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: p[0] } })))
      );
      this.opts.onSelect?.({
        type: "zone",
        id: `zone-${e.lngLat.lng.toFixed(4)}-${e.lngLat.lat.toFixed(4)}`,
        lngLat: [e.lngLat.lng, e.lngLat.lat],
        areaKm2,
        unitIds: inside.map((u) => u.id),
        nearestCluster: nearest?.c.id,
        nearestKm: nearest?.d,
      });
      return;
    }
    if (building) {
      this.opts.onSelect?.({
        type: "building",
        id: `bld-${e.lngLat.lng.toFixed(5)}-${e.lngLat.lat.toFixed(5)}`,
        lngLat: [e.lngLat.lng, e.lngLat.lat],
        height: building.properties.render_height,
        base: building.properties.render_min_height,
      });
      return;
    }
    this.opts.onSelect?.(null);
  }

  /** Highlights the real OSM industrial polygons inside a cluster's search radius. */
  highlightClusterZones(clusterId) {
    const c = CLUSTERS.find((x) => x.id === clusterId);
    const src = this.map.getSource("sl-zone-hl");
    if (!c || !src || !this.map.getSource(OFM_SOURCE)) return Promise.resolve(null);
    // Not "idle": the animated link dots keep the map busy. Wait for the camera to settle
    // and the vector tiles in view to finish loading instead.
    return new Promise((resolve) => {
      const ready = () =>
        new Promise((done) => {
          const t0 = performance.now();
          const poll = () => {
            if (this.disposed) return done();
            if (this.map.isSourceLoaded(OFM_SOURCE) || performance.now() - t0 > 4000) return done();
            setTimeout(poll, 150);
          };
          poll();
        });
      const run = () => ready().then(() => {
        if (this.disposed) return resolve(null);
        const feats = this.map.querySourceFeatures(OFM_SOURCE, {
          sourceLayer: "landuse",
          filter: ["==", ["get", "class"], "industrial"],
        });
        const lines = [];
        let area = 0;
        feats.forEach((f) => {
          polygonsOf(f.geometry).forEach((p) => {
            const ring = p[0];
            const cx = ring.reduce((s, q) => s + q[0], 0) / ring.length;
            const cy = ring.reduce((s, q) => s + q[1], 0) / ring.length;
            if (haversineKm(c.center, [cx, cy]) <= c.radiusKm) {
              lines.push({ type: "Feature", properties: {}, geometry: { type: "LineString", coordinates: ring } });
              area += ringAreaKm2(ring);
            }
          });
        });
        src.setData(fc(lines));
        resolve({ polygons: lines.length, areaKm2: area });
      });
      if (this.map.isMoving()) this.map.once("moveend", run);
      else setTimeout(() => (this.map.isMoving() ? this.map.once("moveend", run) : run()), 60);
    });
  }

  // ---------------------------------------------------------------------------
  // selection
  // ---------------------------------------------------------------------------
  setSelection(sel, { fly = true } = {}) {
    this.selection = sel;
    this._applySelectionState();
    if (!sel || sel.type === "unit" || sel.type === "cluster") this.map.getSource("sl-zone-hl")?.setData(fc());
    if (!fly || !sel) return;
    if (sel.type === "unit") {
      const u = this.units.find((x) => x.id === sel.id);
      if (u) this.map.flyTo({ center: u.pos, zoom: Math.max(15.6, this.map.getZoom()), pitch: this.mode === "3d" ? 64 : 0, duration: 1600, essential: true });
    } else if (sel.type === "cluster") {
      const c = CLUSTERS.find((x) => x.id === sel.id);
      if (c) this.map.flyTo({ center: c.center, zoom: 13.9, pitch: this.mode === "3d" ? 58 : 0, bearing: this.map.getBearing(), duration: 1800, essential: true });
    } else if (sel.type === "zone" || sel.type === "building") {
      this.map.easeTo({ center: sel.lngLat, duration: 900 });
    }
  }

  _applySelectionState() {
    const sel = this.selection;
    const unitId = sel?.type === "unit" ? sel.id : null;
    this.unitMarkers.forEach((m, id) => m.el.classList.toggle("is-selected", id === unitId));
    this.clusterMarkers.forEach((m, id) => m.el.classList.toggle("is-selected", sel?.type === "cluster" && sel.id === id));
    if (this.map.isStyleLoaded()) {
      this.map.setGlobalStateProperty("selectedId", unitId);
      this.map.setGlobalStateProperty("clusterId", sel?.type === "cluster" ? sel.id : null);
    }
  }

  // ---------------------------------------------------------------------------
  // camera
  // ---------------------------------------------------------------------------
  setPadding(padding) {
    this.padding = padding;
    this.map.setPadding(padding);
  }

  _fit(points, { pitch, bearing = this.map.getBearing(), maxZoom = 15.2 } = {}) {
    if (!points.length) return;
    const b = new LngLatBounds(points[0], points[0]);
    points.forEach((p) => b.extend(p));
    this.map.fitBounds(b, {
      padding: { top: 90, bottom: 90, left: 90, right: 90 },
      pitch: this.mode === "3d" ? pitch : 0,
      bearing: this.mode === "3d" ? bearing : 0,
      maxZoom,
      duration: 1600,
      essential: true,
    });
  }

  preset(name) {
    const self = this.units.find((u) => u.kind === "self");
    if (name === "reset") return this.map.flyTo({ ...INITIAL_VIEW, pitch: this.mode === "3d" ? INITIAL_VIEW.pitch : 0, bearing: this.mode === "3d" ? INITIAL_VIEW.bearing : 0, duration: 1600, essential: true });
    if (name === "city") return this._fit([NAGPUR_CENTER, ...CLUSTERS.map((c) => c.center)], { pitch: 45, bearing: -12, maxZoom: 12 });
    if (name === "cluster") {
      const c = CLUSTERS.find((x) => x.id === (self?.cluster?.id || "hingna"));
      return this.map.flyTo({ center: c.center, zoom: 13.9, pitch: this.mode === "3d" ? 58 : 0, bearing: this.mode === "3d" ? -24 : 0, duration: 1600, essential: true });
    }
    if (name === "network") return this._fit(this.units.map((u) => u.pos), { pitch: 55, bearing: -20 });
    if (name === "unit" && self) return this.map.flyTo({ center: self.pos, zoom: 16.4, pitch: this.mode === "3d" ? 66 : 0, duration: 1600, essential: true });
    if (name === "plan") {
      this.setMode("2d");
      return this._fit(this.units.map((u) => u.pos), { pitch: 0, bearing: 0 });
    }
  }

  flyToLngLat(lngLat, zoom = 15) {
    this.map.flyTo({ center: lngLat, zoom, duration: 1600, essential: true });
  }

  zoomIn() {
    this.map.zoomIn({ duration: 300 });
  }

  zoomOut() {
    this.map.zoomOut({ duration: 300 });
  }

  // ---------------------------------------------------------------------------
  // layers, mode, theme
  // ---------------------------------------------------------------------------
  setLayer(key, on) {
    this.layers = { ...this.layers, [key]: on };
    this._applyLayerVisibility();
  }

  _applyLayerVisibility() {
    const map = this.map;
    const L = this.layers;
    const vis = (id, on) => map.getLayer(id) && map.setLayoutProperty(id, "visibility", on ? "visible" : "none");
    if (map.isStyleLoaded()) {
      map.getStyle().layers.forEach((l) => {
        if (l.id.startsWith("bm-road") || l.id === "bm-label-road") vis(l.id, L.roads);
      });
      vis("bm-building-3d", L.buildings && this.mode === "3d");
      vis("bm-building-flat", L.buildings && this.mode === "2d");
      vis("sl-hover", L.buildings && this.mode === "3d");
      ["sl-zones-fill", "sl-zones-glow", "sl-zones-line"].forEach((id) => vis(id, L.zones));
      ["sl-links", "sl-links-dashed", "sl-links-glow", "sl-dots"].forEach((id) => vis(id, L.links));
      vis("sl-heat-poi", L.heatPoi);
      vis("sl-heat-parts", L.heatParts);
      vis("sl-coverage", L.coverage);
    }
    const hideMarkers = !L.markers;
    this.unitMarkers.forEach((m) => (m.el.style.display = hideMarkers ? "none" : ""));
  }

  setMode(mode) {
    const next = mode === "2d" ? "2d" : "3d";
    const changed = next !== this.mode;
    this.mode = next;
    this._applyMode(true);
    if (changed) this.opts.onModeChange?.(next);
  }

  _applyMode(animate) {
    this._applyLayerVisibility();
    if (!animate) return;
    if (this.mode === "2d") this.map.easeTo({ pitch: 0, bearing: 0, duration: 900 });
    else this.map.easeTo({ pitch: 60, bearing: -24, duration: 900 });
  }

  setTheme(theme) {
    const t = theme === "day" ? "day" : "night";
    if (t === this.theme) return;
    this.theme = t;
    this._reloadStyle();
  }

  setImagery(imagery) {
    const i = imagery === "satellite" ? "satellite" : "street";
    if (i === this.imagery) return;
    this.imagery = i;
    this._reloadStyle();
  }

  _reloadStyle() {
    this.map.setStyle(
      this.offline ? buildOfflineStyle({ theme: this.theme }) : buildStyle({ theme: this.theme, imagery: this.imagery }),
      { diff: false }
    );
  }

  resize() {
    this.map.resize();
  }

  dispose() {
    this.disposed = true;
    cancelAnimationFrame(this.raf);
    clearTimeout(this.offlineTimer);
    this.unitMarkers.forEach((m) => m.marker.remove());
    this.clusterMarkers.forEach((m) => m.marker.remove());
    this.unitMarkers.clear();
    this.clusterMarkers.clear();
    this.map.remove();
  }
}

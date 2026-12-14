import { useEffect, useRef, useState } from "react";
import * as maplibregl from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { EXAMPLE_EXCHANGE, MAP_CONFIG } from "../../data/landingMapConfig";

maplibregl.setWorkerUrl(maplibreWorkerUrl);

const ROUTE_SOURCE_ID = "sl-cinematic-route";
const SIGNAL_SOURCE_ID = "sl-cinematic-signal";

// 4 meaningful illustrative markers in Bhosari MIDC
const HERO_MARKERS = [
  {
    id: "unit-b",
    code: "UNIT-B · REQUEST",
    kind: "request",
    lng: 73.8412,
    lat: 18.6298,
  },
  {
    id: "unit-d",
    code: "UNIT-D · FACTORY",
    kind: "factory",
    lng: 73.8465,
    lat: 18.6345,
  },
  {
    id: "dlr-01",
    code: "DLR-01",
    kind: "dealer",
    lng: 73.8548,
    lat: 18.6415,
  },
  {
    id: "dlr-02",
    code: "DLR-02",
    kind: "dealer",
    lng: 73.8495,
    lat: 18.618,
  },
];

// Route from UNIT-B (requester) to UNIT-D (matching factory)
const ROUTE_COORDS = [...EXAMPLE_EXCHANGE.coordinates].reverse();
const ROUTE_MIDPOINT = [73.8439, 18.6321];

function easeInOutCubic(t) {
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
}

function sliceLineString(coords, progress) {
  if (progress <= 0) return [coords[0], coords[0]];
  if (progress >= 1) return coords;
  const totalSegs = coords.length - 1;
  const scaled = progress * totalSegs;
  const idx = Math.min(totalSegs - 1, Math.floor(scaled));
  const localT = scaled - idx;
  const [x1, y1] = coords[idx];
  const [x2, y2] = coords[idx + 1];
  const tip = [x1 + (x2 - x1) * localT, y1 + (y2 - y1) * localT];
  return [...coords.slice(0, idx + 1), tip];
}

function applyIndustrialPalette(map, theme = "dark") {
  const style = map.getStyle();
  if (!style || !Array.isArray(style.layers)) return;
  const isLight = theme === "light";

  for (const layer of style.layers) {
    try {
      const id = layer.id.toLowerCase();
      if (layer.type === "background") {
        map.setPaintProperty(layer.id, "background-color", isLight ? "#EAE7DD" : "#101820");
      } else if (layer.type === "fill") {
        if (id.includes("water")) {
          map.setPaintProperty(layer.id, "fill-color", isLight ? "#CFE0E8" : "#0A1016");
        } else if (id.includes("industrial") || id.includes("commercial")) {
          map.setPaintProperty(layer.id, "fill-color", isLight ? "#E2DFD5" : "#17222D");
          map.setPaintProperty(layer.id, "fill-opacity", 0.75);
        } else if (id.includes("park") || id.includes("green") || id.includes("forest") || id.includes("grass")) {
          map.setPaintProperty(layer.id, "fill-color", isLight ? "#DCE4DA" : "#131F1B");
        } else if (id.includes("building")) {
          map.setPaintProperty(layer.id, "fill-color", isLight ? "#D6D2C7" : "#1B2733");
          map.setPaintProperty(layer.id, "fill-opacity", 0.55);
        }
      } else if (layer.type === "line") {
        if (id.includes("motorway") || id.includes("trunk") || id.includes("primary")) {
          map.setPaintProperty(
            layer.id,
            "line-color",
            id.includes("casing") ? (isLight ? "#EAE7DD" : "#0C131A") : (isLight ? "#7A8A99" : "#556E85")
          );
        } else if (id.includes("secondary") || id.includes("tertiary")) {
          map.setPaintProperty(
            layer.id,
            "line-color",
            id.includes("casing") ? (isLight ? "#EAE7DD" : "#0D151D") : (isLight ? "#9AA8B5" : "#3A4E61")
          );
        } else if (
          id.includes("road") ||
          id.includes("street") ||
          id.includes("highway") ||
          id.includes("minor") ||
          id.includes("service")
        ) {
          map.setPaintProperty(
            layer.id,
            "line-color",
            id.includes("casing") ? (isLight ? "#EAE7DD" : "#0E161E") : (isLight ? "#BDC7D0" : "#263645")
          );
        } else if (id.includes("rail")) {
          map.setPaintProperty(layer.id, "line-color", isLight ? "#9AA6B2" : "#2E4050");
        }
      } else if (layer.type === "symbol" && layer.layout && layer.layout["text-field"]) {
        map.setPaintProperty(layer.id, "text-color", isLight ? "#28343E" : "#B4C2B7");
        map.setPaintProperty(layer.id, "text-halo-color", isLight ? "#F2F0E8" : "#0D141B");
        map.setPaintProperty(layer.id, "text-halo-width", 1.5);
      }
    } catch {
      // Ignore layer paint overrides that don't apply to a custom style
    }
  }
}

export function IndustrialMap({ lang = "en", theme = "light", ready = true }) {
  const isHi = lang === "hi";
  const themeRef = useRef(theme);
  themeRef.current = theme;
  const containerRef = useRef(null);
  const mapRef = useRef(null);
  const mapLoadedRef = useRef(false);
  const entranceStartedRef = useRef(false);
  const markerElsRef = useRef(new Map());
  const badgeElsRef = useRef({});

  const [mapLoaded, setMapLoaded] = useState(false);
  const [inViewport, setInViewport] = useState(true);

  // Re-apply map palette whenever theme toggles
  useEffect(() => {
    if (mapRef.current && mapLoadedRef.current) {
      applyIndustrialPalette(mapRef.current, theme);
    }
  }, [theme]);

  // Pause exchange animation loop when hero is scrolled off-screen
  useEffect(() => {
    const el = containerRef.current;
    if (!el) return;
    const obs = new IntersectionObserver(
      ([entry]) => setInViewport(entry.isIntersecting),
      { threshold: 0.05 }
    );
    obs.observe(el);
    return () => obs.disconnect();
  }, []);

  // Initialize non-interactive MapLibre background at a slightly wider view
  useEffect(() => {
    if (!containerRef.current || mapRef.current) return;

    const isMobile = typeof window !== "undefined" && window.innerWidth < 900;
    const finalCenter = isMobile ? [73.844, 18.633] : [73.8345, 18.6312];
    const finalZoom = isMobile ? 12.85 : 13.65;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    let map;
    try {
      map = new maplibregl.Map({
        container: containerRef.current,
        style: MAP_CONFIG.styleUrl,
        center: prefersReduced ? finalCenter : [finalCenter[0] - 0.004, finalCenter[1] + 0.002],
        zoom: prefersReduced ? finalZoom : finalZoom - 0.55,
        pitch: 20,
        bearing: -6,
        interactive: false,
        dragPan: false,
        scrollZoom: false,
        boxZoom: false,
        dragRotate: false,
        keyboard: false,
        doubleClickZoom: false,
        touchZoomRotate: false,
        touchPitch: false,
        attributionControl: false,
      });
    } catch {
      return;
    }

    mapRef.current = map;

    map.addControl(
      new maplibregl.AttributionControl({
        compact: true,
        customAttribution: MAP_CONFIG.attributionText,
      }),
      "bottom-right"
    );

    map.on("style.load", () => {
      applyIndustrialPalette(map, themeRef.current);

      if (!map.getSource(ROUTE_SOURCE_ID)) {
        map.addSource(ROUTE_SOURCE_ID, {
          type: "geojson",
          data: {
            type: "Feature",
            geometry: {
              type: "LineString",
              coordinates: [ROUTE_COORDS[0], ROUTE_COORDS[0]],
            },
          },
        });
        map.addLayer({
          id: "sl-cinematic-route-glow",
          type: "line",
          source: ROUTE_SOURCE_ID,
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#E16F3D",
            "line-width": 7,
            "line-opacity": 0.24,
          },
        });
        map.addLayer({
          id: "sl-cinematic-route-line",
          type: "line",
          source: ROUTE_SOURCE_ID,
          layout: { "line-cap": "round", "line-join": "round" },
          paint: {
            "line-color": "#E16F3D",
            "line-width": 2.75,
            "line-opacity": 0.95,
          },
        });
      }

      if (!map.getSource(SIGNAL_SOURCE_ID)) {
        map.addSource(SIGNAL_SOURCE_ID, {
          type: "geojson",
          data: {
            type: "Feature",
            geometry: {
              type: "Point",
              coordinates: ROUTE_COORDS[0],
            },
          },
        });
        map.addLayer({
          id: "sl-cinematic-signal-halo",
          type: "circle",
          source: SIGNAL_SOURCE_ID,
          paint: {
            "circle-radius": 10,
            "circle-color": "#E16F3D",
            "circle-opacity": 0.28,
          },
        });
        map.addLayer({
          id: "sl-cinematic-signal-dot",
          type: "circle",
          source: SIGNAL_SOURCE_ID,
          paint: {
            "circle-radius": 4.5,
            "circle-color": "#F2F0E8",
            "circle-stroke-color": "#E16F3D",
            "circle-stroke-width": 2.5,
            "circle-opacity": 0,
            "circle-stroke-opacity": 0,
          },
        });
      }

      // Mount non-interactive markers
      const createdMarkers = [];
      for (const m of HERO_MARKERS) {
        const root = document.createElement("div");
        root.className = `sl-cine-marker sl-cine-marker--${m.kind}`;

        const pulse = document.createElement("span");
        pulse.className = "sl-cine-marker__pulse";
        const dot = document.createElement("span");
        dot.className = "sl-cine-marker__dot";
        const label = document.createElement("span");
        label.className = "sl-cine-marker__label";
        label.textContent = m.code;

        root.appendChild(pulse);
        root.appendChild(dot);
        root.appendChild(label);

        if (m.id === "unit-b" || m.id === "unit-d") {
          const stageTag = document.createElement("span");
          stageTag.className = "sl-cine-stage-tag";
          stageTag.textContent =
            m.id === "unit-b"
              ? isHi
                ? "स्पेयर पार्ट आवश्यक"
                : "SPARE PART REQUIRED"
              : isHi
                ? "मैच मिला"
                : "MATCH FOUND";
          root.appendChild(stageTag);
          badgeElsRef.current[m.id] = stageTag;
        }

        const marker = new maplibregl.Marker({ element: root, anchor: "left" })
          .setLngLat([m.lng, m.lat])
          .addTo(map);
        createdMarkers.push(marker);
        markerElsRef.current.set(m.id, root);
      }

      // Floating midpoint match badge for Stage 3
      const midRoot = document.createElement("div");
      midRoot.className = "sl-cine-mid-badge";
      midRoot.innerHTML = `<span class="sl-cine-mid-badge__tier">${
        isHi ? "समतुल्य मिलान" : "EQUIVALENT MATCH"
      }</span><span class="sl-cine-mid-badge__dist">1.2 km · DEMO</span>`;
      const midMarker = new maplibregl.Marker({ element: midRoot, anchor: "bottom" })
        .setLngLat(ROUTE_MIDPOINT)
        .addTo(map);
      createdMarkers.push(midMarker);
      badgeElsRef.current.mid = midRoot;

      mapLoadedRef.current = true;
      setMapLoaded(true);

      // Keep reference for cleanup
      map._slMarkers = createdMarkers;
    });

    const handleResize = () => {
      if (!mapRef.current) return;
      const mobile = window.innerWidth < 900;
      mapRef.current.jumpTo({
        center: mobile ? [73.844, 18.633] : [73.8345, 18.6312],
        zoom: mobile ? 12.85 : 13.65,
      });
    };
    window.addEventListener("resize", handleResize);

    const markerMap = markerElsRef.current;
    return () => {
      window.removeEventListener("resize", handleResize);
      if (map._slMarkers) {
        map._slMarkers.forEach((mk) => mk.remove());
      }
      markerMap.clear();
      map.remove();
      mapRef.current = null;
    };
  }, [isHi]);

  // Phase 2 & 3: Cinematic camera reveal + marker entrance (runs once after introDone)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded || !ready || entranceStartedRef.current) return;
    entranceStartedRef.current = true;

    const isMobile = typeof window !== "undefined" && window.innerWidth < 900;
    const finalCenter = isMobile ? [73.844, 18.633] : [73.8345, 18.6312];
    const finalZoom = isMobile ? 12.85 : 13.65;
    const prefersReduced =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    if (!prefersReduced) {
      map.easeTo({
        center: finalCenter,
        zoom: finalZoom,
        duration: 1550,
        easing: (t) => 1 - Math.pow(1 - t, 3),
      });
    }

    const timers = [];
    for (const [id, el] of markerElsRef.current.entries()) {
      const delay = prefersReduced ? 0 : id === "unit-b" ? 380 : id === "unit-d" ? 620 : 860;
      timers.push(setTimeout(() => el.classList.add("is-mounted"), delay));
    }

    return () => {
      timers.forEach(clearTimeout);
    };
  }, [mapLoaded, ready]);

  // Phase 4: 3-Stage Continuous Storytelling Animation Loop (pauses when off-screen)
  useEffect(() => {
    const map = mapRef.current;
    if (!map || !mapLoaded || !ready || !inViewport) return;

    const prefersReducedMotion =
      typeof window !== "undefined" &&
      window.matchMedia("(prefers-reduced-motion: reduce)").matches;

    const unitBEl = markerElsRef.current.get("unit-b");
    const unitDEl = markerElsRef.current.get("unit-d");
    const reqTag = badgeElsRef.current["unit-b"];
    const matchTag = badgeElsRef.current["unit-d"];
    const midTag = badgeElsRef.current.mid;

    const applyStaticCompletedState = () => {
      unitBEl?.classList.add("is-active");
      unitDEl?.classList.add("is-active");
      reqTag?.classList.remove("is-visible");
      matchTag?.classList.remove("is-visible");
      midTag?.classList.add("is-visible");

      const routeSrc = map.getSource(ROUTE_SOURCE_ID);
      if (routeSrc) {
        routeSrc.setData({
          type: "Feature",
          geometry: { type: "LineString", coordinates: ROUTE_COORDS },
        });
      }
      if (map.getLayer("sl-cinematic-signal-dot")) {
        map.setPaintProperty("sl-cinematic-signal-dot", "circle-opacity", 0);
        map.setPaintProperty("sl-cinematic-signal-dot", "circle-stroke-opacity", 0);
        map.setPaintProperty("sl-cinematic-signal-halo", "circle-opacity", 0);
      }
    };

    if (prefersReducedMotion) {
      applyStaticCompletedState();
      return;
    }

    // 9.6s total cycle:
    // 0.0 - 2.8s: Stage 1 (UNIT-B pulses + "SPARE PART REQUIRED")
    // 2.8 - 5.2s: Stage 2 (UNIT-D glows + "MATCH FOUND")
    // 5.2 - 6.8s: Stage 3a (Route progressively draws UNIT-B -> UNIT-D)
    // 6.8 - 9.0s: Stage 3b (Both pulse + "EQUIVALENT MATCH" / "1.2 km · DEMO" hold)
    // 9.0 - 9.6s: Calm fade out before restarting
    const CYCLE_MS = 9600;
    let startTime = null;
    let rafId = null;

    const tick = (ts) => {
      if (!startTime) startTime = ts;
      const elapsed = (ts - startTime) % CYCLE_MS;

      const inStage1 = elapsed < 2800;
      const inStage2 = elapsed >= 2800 && elapsed < 5200;
      const inStage3Draw = elapsed >= 5200 && elapsed < 6800;
      const inStage3Hold = elapsed >= 6800 && elapsed < 9000;
      const inFade = elapsed >= 9000;

      // Marker highlights
      unitBEl?.classList.toggle("is-active", inStage1 || inStage3Draw || inStage3Hold);
      unitBEl?.classList.toggle("is-pulsing", inStage1 || (elapsed >= 6800 && elapsed < 7800));

      unitDEl?.classList.toggle("is-active", inStage2 || inStage3Draw || inStage3Hold);
      unitDEl?.classList.toggle("is-pulsing", inStage2 || (elapsed >= 6800 && elapsed < 7800));

      // Stage tags
      reqTag?.classList.toggle("is-visible", inStage1);
      matchTag?.classList.toggle("is-visible", inStage2);
      midTag?.classList.toggle("is-visible", inStage3Hold);

      // Route drawing & signal point
      const routeSrc = map.getSource(ROUTE_SOURCE_ID);
      const signalSrc = map.getSource(SIGNAL_SOURCE_ID);

      if (inStage1 || inStage2 || inFade) {
        if (routeSrc) {
          routeSrc.setData({
            type: "Feature",
            geometry: {
              type: "LineString",
              coordinates: [ROUTE_COORDS[0], ROUTE_COORDS[0]],
            },
          });
        }
        if (map.getLayer("sl-cinematic-signal-dot")) {
          map.setPaintProperty("sl-cinematic-signal-dot", "circle-opacity", 0);
          map.setPaintProperty("sl-cinematic-signal-dot", "circle-stroke-opacity", 0);
          map.setPaintProperty("sl-cinematic-signal-halo", "circle-opacity", 0);
        }
      } else if (inStage3Draw) {
        const rawT = (elapsed - 5200) / 1600;
        const t = easeInOutCubic(Math.max(0, Math.min(1, rawT)));
        const sliced = sliceLineString(ROUTE_COORDS, t);
        if (routeSrc) {
          routeSrc.setData({
            type: "Feature",
            geometry: { type: "LineString", coordinates: sliced },
          });
        }
        if (signalSrc) {
          signalSrc.setData({
            type: "Feature",
            geometry: { type: "Point", coordinates: sliced[sliced.length - 1] },
          });
        }
        if (map.getLayer("sl-cinematic-signal-dot")) {
          map.setPaintProperty("sl-cinematic-signal-dot", "circle-opacity", 1);
          map.setPaintProperty("sl-cinematic-signal-dot", "circle-stroke-opacity", 1);
          map.setPaintProperty("sl-cinematic-signal-halo", "circle-opacity", 0.3);
        }
      } else if (inStage3Hold) {
        if (routeSrc) {
          routeSrc.setData({
            type: "Feature",
            geometry: { type: "LineString", coordinates: ROUTE_COORDS },
          });
        }
        if (map.getLayer("sl-cinematic-signal-dot")) {
          map.setPaintProperty("sl-cinematic-signal-dot", "circle-opacity", 0);
          map.setPaintProperty("sl-cinematic-signal-dot", "circle-stroke-opacity", 0);
          map.setPaintProperty("sl-cinematic-signal-halo", "circle-opacity", 0);
        }
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => {
      if (rafId) cancelAnimationFrame(rafId);
    };
  }, [mapLoaded, ready, inViewport]);

  return (
    <div className={`sl-cine-map ${mapLoaded && ready ? "is-loaded" : ""}`} aria-hidden="true">
      <div ref={containerRef} className="sl-cine-map__canvas" />
    </div>
  );
}

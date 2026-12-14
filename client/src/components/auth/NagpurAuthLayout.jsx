import { useEffect } from "react";
import { useNavigate } from "react-router-dom";
import * as maplibregl from "maplibre-gl";
import maplibreWorkerUrl from "maplibre-gl/dist/maplibre-gl-worker.mjs?url";
import "maplibre-gl/dist/maplibre-gl.css";
import { ArrowLeft, Globe } from "lucide-react";
import sparelinkLogo from "../../assets/sparelink-logo.png";
import { MAP_CONFIG } from "../../data/landingMapConfig";
import { useApp } from "../../context/useApp";
import "../../styles/auth.css";

maplibregl.setWorkerUrl(maplibreWorkerUrl);

const NAGPUR_FINAL_CENTER = [79.0882, 21.1458];
const NAGPUR_FINAL_ZOOM = 12.75;
const NAGPUR_WIDER_CENTER = [79.076, 21.154];
const NAGPUR_WIDER_ZOOM = 11.75;

const NAGPUR_NODES = [
  { id: "ngp-a", code: "NODE A", kind: "request", lng: 79.062, lat: 21.138 },
  { id: "ngp-b", code: "NODE B", kind: "factory", lng: 79.106, lat: 21.156 },
  { id: "ngp-c", code: "NODE C", kind: "dealer", lng: 79.089, lat: 21.124 },
];

const NAGPUR_ROUTE = [
  [79.062, 21.138],
  [79.075, 21.143],
  [79.091, 21.15],
  [79.106, 21.156],
];
const NAGPUR_CONNECTED_POINT = [79.086, 21.148];

// Singleton persistent background map so switching between /login and /signup
// keeps the same Nagpur MapLibre instance alive without reloading tiles.
let authBgState = {
  portalEl: null,
  mapEl: null,
  map: null,
  markers: [],
  rafId: null,
  activeUsers: 0,
  cleanupTimer: null,
  lastMode: null,
};

function getCameraOffset(mode) {
  if (typeof window === "undefined" || window.innerWidth < 1024) return [0, 0];
  const shiftX = Math.round(window.innerWidth * 0.22);
  // On login (map left), shift Nagpur center left; on signup (map right), shift it right
  return mode === "signup" ? [shiftX, 0] : [-shiftX, 0];
}

function applyNagpurPalette(map) {
  const style = map.getStyle();
  if (!style || !Array.isArray(style.layers)) return;
  for (const layer of style.layers) {
    try {
      const id = layer.id.toLowerCase();
      if (layer.type === "background") {
        map.setPaintProperty(layer.id, "background-color", "#0D151D");
      } else if (layer.type === "fill") {
        if (id.includes("water")) {
          map.setPaintProperty(layer.id, "fill-color", "#080E14");
        } else if (id.includes("industrial") || id.includes("commercial")) {
          map.setPaintProperty(layer.id, "fill-color", "#182430");
          map.setPaintProperty(layer.id, "fill-opacity", 0.75);
        } else if (id.includes("park") || id.includes("green") || id.includes("forest")) {
          map.setPaintProperty(layer.id, "fill-color", "#13201C");
        } else if (id.includes("building")) {
          map.setPaintProperty(layer.id, "fill-color", "#1B2835");
          map.setPaintProperty(layer.id, "fill-opacity", 0.58);
        }
      } else if (layer.type === "line") {
        if (id.includes("motorway") || id.includes("trunk") || id.includes("primary")) {
          map.setPaintProperty(layer.id, "line-color", id.includes("casing") ? "#0A1016" : "#5A748D");
        } else if (id.includes("secondary") || id.includes("tertiary")) {
          map.setPaintProperty(layer.id, "line-color", id.includes("casing") ? "#0B1218" : "#3B5064");
        } else if (
          id.includes("road") ||
          id.includes("street") ||
          id.includes("highway") ||
          id.includes("minor") ||
          id.includes("service")
        ) {
          map.setPaintProperty(layer.id, "line-color", id.includes("casing") ? "#0C131A" : "#263544");
        }
      } else if (layer.type === "symbol" && layer.layout && layer.layout["text-field"]) {
        map.setPaintProperty(layer.id, "text-color", "#C2D0C5");
        map.setPaintProperty(layer.id, "text-halo-color", "#0B1117");
        map.setPaintProperty(layer.id, "text-halo-width", 1.5);
      }
    } catch {
      // Ignore layers that don't support override
    }
  }
}

function sliceLine(coords, t) {
  if (t <= 0) return [coords[0], coords[0]];
  if (t >= 1) return coords;
  const segs = coords.length - 1;
  const scaled = t * segs;
  const idx = Math.min(segs - 1, Math.floor(scaled));
  const localT = scaled - idx;
  const [x1, y1] = coords[idx];
  const [x2, y2] = coords[idx + 1];
  return [...coords.slice(0, idx + 1), [x1 + (x2 - x1) * localT, y1 + (y2 - y1) * localT]];
}

function mountNagpurSingleton(initialMode = "login") {
  if (authBgState.cleanupTimer) {
    clearTimeout(authBgState.cleanupTimer);
    authBgState.cleanupTimer = null;
  }
  if (authBgState.portalEl) {
    // Smoothly pan the Nagpur network to the exposed half when switching Login <-> Signup
    if (authBgState.map) {
      const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;
      authBgState.map.easeTo({
        center: NAGPUR_FINAL_CENTER,
        zoom: NAGPUR_FINAL_ZOOM,
        offset: getCameraOffset(initialMode),
        duration: prefersReduced ? 0 : 750,
        easing: (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2),
      });
    }
    return;
  }

  const portal = document.createElement("div");
  portal.className = "sl-auth-bg-portal";
  portal.setAttribute("aria-hidden", "true");

  const mapWrap = document.createElement("div");
  mapWrap.className = "sl-auth-map";

  const canvasDiv = document.createElement("div");
  canvasDiv.className = "sl-auth-map__canvas";

  const scrim = document.createElement("div");
  scrim.className = "sl-auth-scrim";

  mapWrap.appendChild(canvasDiv);
  portal.appendChild(mapWrap);
  portal.appendChild(scrim);
  document.body.prepend(portal);

  authBgState.portalEl = portal;
  authBgState.mapEl = mapWrap;

  const prefersReduced = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  let map;
  try {
    map = new maplibregl.Map({
      container: canvasDiv,
      style: MAP_CONFIG.styleUrl,
      center: prefersReduced ? NAGPUR_FINAL_CENTER : NAGPUR_WIDER_CENTER,
      zoom: prefersReduced ? NAGPUR_FINAL_ZOOM : NAGPUR_WIDER_ZOOM,
      pitch: 20,
      bearing: -5,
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

  authBgState.map = map;

  map.addControl(
    new maplibregl.AttributionControl({
      compact: true,
      customAttribution: "OpenFreeMap · OpenStreetMap contributors · Nagpur illustrative network",
    }),
    "bottom-right"
  );

  map.on("style.load", () => {
    applyNagpurPalette(map);
    // Stage 1: Dramatic radial geographical reveal + camera ease
    mapWrap.classList.add("is-loaded");

    if (!prefersReduced) {
      map.easeTo({
        center: NAGPUR_FINAL_CENTER,
        zoom: NAGPUR_FINAL_ZOOM,
        offset: getCameraOffset(initialMode),
        duration: 1250,
        easing: (t) => 1 - Math.pow(1 - t, 3),
      });
    } else {
      map.jumpTo({
        center: NAGPUR_FINAL_CENTER,
        zoom: NAGPUR_FINAL_ZOOM,
        offset: getCameraOffset(initialMode),
      });
    }

    map.addSource("ngp-route", {
      type: "geojson",
      data: {
        type: "Feature",
        geometry: {
          type: "LineString",
          coordinates: prefersReduced ? NAGPUR_ROUTE : [NAGPUR_ROUTE[0], NAGPUR_ROUTE[0]],
        },
      },
    });
    map.addLayer({
      id: "ngp-route-glow",
      type: "line",
      source: "ngp-route",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#E16F3D", "line-width": 7, "line-opacity": 0.25 },
    });
    map.addLayer({
      id: "ngp-route-line",
      type: "line",
      source: "ngp-route",
      layout: { "line-cap": "round", "line-join": "round" },
      paint: { "line-color": "#E16F3D", "line-width": 2.6, "line-opacity": 0.94 },
    });

    map.addSource("ngp-signal", {
      type: "geojson",
      data: { type: "Feature", geometry: { type: "Point", coordinates: NAGPUR_ROUTE[0] } },
    });
    map.addLayer({
      id: "ngp-signal-halo",
      type: "circle",
      source: "ngp-signal",
      paint: {
        "circle-radius": 11,
        "circle-color": "#E16F3D",
        "circle-opacity": 0,
      },
    });
    map.addLayer({
      id: "ngp-signal-dot",
      type: "circle",
      source: "ngp-signal",
      paint: {
        "circle-radius": 4.8,
        "circle-color": "#F2F0E8",
        "circle-stroke-color": "#E16F3D",
        "circle-stroke-width": 2.6,
        "circle-opacity": 0,
        "circle-stroke-opacity": 0,
      },
    });

    const nodeEls = {};
    NAGPUR_NODES.forEach((n, idx) => {
      const el = document.createElement("div");
      el.className = `sl-auth-node sl-auth-node--${n.kind}`;
      el.innerHTML = `<span class="sl-auth-node__pulse"></span><span class="sl-auth-node__dot"></span><span>${n.code}</span>`;
      const mk = new maplibregl.Marker({ element: el, anchor: "left" })
        .setLngLat([n.lng, n.lat])
        .addTo(map);
      authBgState.markers.push(mk);
      nodeEls[n.id] = el;
      // Stage 2: Quick scale + opacity reveal (650ms - 1050ms)
      setTimeout(() => el.classList.add("is-visible"), prefersReduced ? 0 : 650 + idx * 170);
    });

    const connectedEl = document.createElement("div");
    connectedEl.className = "sl-auth-connected-tag";
    connectedEl.textContent = "NETWORK CONNECTED";
    const connectedMk = new maplibregl.Marker({ element: connectedEl, anchor: "bottom" })
      .setLngLat(NAGPUR_CONNECTED_POINT)
      .addTo(map);
    authBgState.markers.push(connectedMk);

    if (prefersReduced) {
      connectedEl.classList.add("is-visible");
      return;
    }

    // Stage 3 (1150ms - 2600ms) -> Stage 4 Continuous Ambient Loop
    let start = null;
    const INITIAL_DRAW_START = 1150;
    const INITIAL_DRAW_DUR = 950;
    const AMBIENT_PERIOD = 5200;

    const step = (ts) => {
      if (!authBgState.map) return;
      if (!start) start = ts;
      const elapsed = ts - start;
      const routeSrc = map.getSource("ngp-route");
      const sigSrc = map.getSource("ngp-signal");

      if (elapsed < INITIAL_DRAW_START) {
        // Wait for Stage 1 & 2
        nodeEls["ngp-a"]?.classList.toggle("is-pulsing", elapsed > 700);
      } else if (elapsed < INITIAL_DRAW_START + INITIAL_DRAW_DUR) {
        // Stage 3a: Progressive route draw + glowing particle
        const raw = (elapsed - INITIAL_DRAW_START) / INITIAL_DRAW_DUR;
        const eased = raw < 0.5 ? 4 * raw * raw * raw : 1 - Math.pow(-2 * raw + 2, 3) / 2;
        const sliced = sliceLine(NAGPUR_ROUTE, eased);
        routeSrc?.setData({
          type: "Feature",
          geometry: { type: "LineString", coordinates: sliced },
        });
        sigSrc?.setData({
          type: "Feature",
          geometry: { type: "Point", coordinates: sliced[sliced.length - 1] },
        });
        map.setPaintProperty("ngp-signal-dot", "circle-opacity", 1);
        map.setPaintProperty("ngp-signal-dot", "circle-stroke-opacity", 1);
        map.setPaintProperty("ngp-signal-halo", "circle-opacity", 0.34);
        nodeEls["ngp-a"]?.classList.add("is-pulsing");
      } else {
        // Route complete: Stage 3b pulse + NETWORK CONNECTED, then Stage 4 ambient signal
        routeSrc?.setData({
          type: "Feature",
          geometry: { type: "LineString", coordinates: NAGPUR_ROUTE },
        });

        const afterDraw = elapsed - (INITIAL_DRAW_START + INITIAL_DRAW_DUR);
        const showConnected = afterDraw < 2200;
        connectedEl.classList.toggle("is-visible", showConnected);

        const ambientPhase = afterDraw % AMBIENT_PERIOD;
        const pulseA = ambientPhase < 1200;
        const pulseB = afterDraw < 1400 || (ambientPhase >= 1600 && ambientPhase < 2800);
        nodeEls["ngp-a"]?.classList.toggle("is-pulsing", pulseA);
        nodeEls["ngp-b"]?.classList.toggle("is-pulsing", pulseB);

        if (ambientPhase < 1800) {
          const t = ambientPhase / 1800;
          const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
          const sliced = sliceLine(NAGPUR_ROUTE, eased);
          sigSrc?.setData({
            type: "Feature",
            geometry: { type: "Point", coordinates: sliced[sliced.length - 1] },
          });
          map.setPaintProperty("ngp-signal-dot", "circle-opacity", 0.95);
          map.setPaintProperty("ngp-signal-dot", "circle-stroke-opacity", 0.95);
          map.setPaintProperty("ngp-signal-halo", "circle-opacity", 0.28);
        } else {
          map.setPaintProperty("ngp-signal-dot", "circle-opacity", 0);
          map.setPaintProperty("ngp-signal-dot", "circle-stroke-opacity", 0);
          map.setPaintProperty("ngp-signal-halo", "circle-opacity", 0);
        }
      }

      authBgState.rafId = requestAnimationFrame(step);
    };

    authBgState.rafId = requestAnimationFrame(step);
  });
}

function releaseNagpurSingleton() {
  authBgState.cleanupTimer = setTimeout(() => {
    if (authBgState.activeUsers > 0) return;
    if (authBgState.rafId) cancelAnimationFrame(authBgState.rafId);
    authBgState.markers.forEach((m) => m.remove());
    authBgState.markers = [];
    authBgState.map?.remove();
    authBgState.map = null;
    authBgState.portalEl?.remove();
    authBgState.portalEl = null;
    authBgState.mapEl = null;
    authBgState.lastMode = null;
  }, 80);
}

export function NagpurAuthLayout({ children, wide = false, mode = "login" }) {
  const { lang, setLang, t } = useApp();
  const navigate = useNavigate();
  const isHi = lang === "hi";
  const isMirrored = mode === "signup";

  const transitionClass =
    authBgState.lastMode === "login" && mode === "signup"
      ? "sl-auth-shell--to-signup"
      : authBgState.lastMode === "signup" && mode === "login"
        ? "sl-auth-shell--to-login"
        : "";

  useEffect(() => {
    authBgState.activeUsers += 1;
    authBgState.lastMode = mode;
    mountNagpurSingleton(mode);
    return () => {
      authBgState.activeUsers = Math.max(0, authBgState.activeUsers - 1);
      if (authBgState.activeUsers === 0) {
        releaseNagpurSingleton();
      }
    };
  }, [mode]);

  return (
    <div
      className={`sl-auth-shell ${isMirrored ? "sl-auth-shell--mirrored" : ""} ${transitionClass}`}
    >
      {/* Left Visual Column (Nagpur Map sits behind this column) */}
      <div className="sl-auth-visual">
        <div className="sl-auth-visual__top">
          <button
            type="button"
            onClick={() => navigate("/")}
            className="sl-auth-chip"
          >
            <ArrowLeft size={14} />
            <span>{t.auth.back}</span>
          </button>

          <button
            type="button"
            onClick={() => setLang(lang === "en" ? "hi" : "en")}
            className="sl-auth-chip sl-mobile-lang"
          >
            <Globe size={14} />
            <span>{lang === "en" ? "हिंदी" : "English"}</span>
          </button>
        </div>

        <div className="sl-auth-visual__bottom">
          <div className="sl-auth-brand">
            <div className="sl-auth-brand__mark">
              <img src={sparelinkLogo} alt="SpareLink" />
            </div>
            <div>
              <div className="sl-auth-brand__name">SPARELINK</div>
              <div className="sl-auth-brand__sub">INDUSTRIAL SPARE EXCHANGE</div>
            </div>
          </div>

          <p className="sl-auth-statement">
            {isHi
              ? "उद्योगों को जोड़ना। उत्पादन को गतिशील रखना।"
              : "Connecting industries. Keeping production moving."}
          </p>

          <div className="sl-auth-map-caption">
            {isHi
              ? "नागपुर · उदाहरण औद्योगिक नेटवर्क पृष्ठभूमि"
              : "NAGPUR, MAHARASHTRA · ILLUSTRATIVE NETWORK VISUALIZATION"}
          </div>
        </div>
      </div>

      {/* Right Spacious Authentication Column */}
      <main className="sl-auth-form-col">
        <div className="sl-auth-form-topbar">
          <button
            type="button"
            onClick={() => setLang(lang === "en" ? "hi" : "en")}
            className="sl-auth-chip"
          >
            <Globe size={14} />
            <span>{lang === "en" ? "हिंदी" : "English"}</span>
          </button>
        </div>

        <div className={`sl-auth-panel ${wide ? "sl-auth-panel--wide" : ""}`}>
          {children}
        </div>
      </main>
    </div>
  );
}

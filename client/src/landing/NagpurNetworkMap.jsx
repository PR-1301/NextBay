import { useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import {
  Box,
  Building2,
  ChevronRight,
  Expand,
  ExternalLink,
  FlaskConical,
  Layers,
  Map as MapIcon,
  MapPin,
  Minimize,
  Minus,
  Moon,
  Navigation,
  Plus,
  Radar,
  RotateCcw,
  Satellite,
  SlidersHorizontal,
  Square,
  Store,
  Sun,
  X,
} from "lucide-react";
import { useApp } from "../context/useApp";
import { CLUSTERS, buildLandingNetwork } from "../lib/nagpur";
import { DEFAULT_LAYERS } from "./map/defaults";
import { SchematicMap } from "./SchematicMap";
import "./landing-map.css";

function webglAvailable() {
  try {
    const c = document.createElement("canvas");
    return Boolean(window.WebGLRenderingContext && (c.getContext("webgl2") || c.getContext("webgl")));
  } catch {
    return false;
  }
}

const fmt = (s, v) => String(s).replace(/\{(\w+)\}/g, (_, k) => v[k] ?? "");

function DemoBadge({ text, title }) {
  return (
    <span className="lnm-demo" title={title}>
      <FlaskConical size={12} aria-hidden="true" /> {text}
    </span>
  );
}

/**
 * Landing-page section: interactive 3D map of Nagpur's MIDC clusters with the demo
 * spare-parts network on top. Real geography (OpenStreetMap via OpenFreeMap tiles),
 * demo businesses and links — labelled as such.
 */
export function NagpurNetworkMap({ siteTheme = "dark" }) {
  const { t } = useApp();
  const L = t.landingMap;
  const { units, links } = useMemo(() => buildLandingNetwork(), []);

  const sectionRef = useRef(null);
  const frameRef = useRef(null);
  const hostRef = useRef(null);
  const engineRef = useRef(null);
  const latest = useRef(null);

  const [near, setNear] = useState(false);
  const [status, setStatus] = useState(() => (webglAvailable() ? "idle" : "unsupported"));
  const [selection, setSelection] = useState(null);
  const [clusterInfo, setClusterInfo] = useState(undefined);
  const [hover, setHover] = useState(null);
  const [mode, setMode] = useState("3d");
  const siteMapTheme = siteTheme === "light" ? "day" : "night";
  const [theme, setTheme] = useState(siteMapTheme);
  const [seenSiteTheme, setSeenSiteTheme] = useState(siteMapTheme);
  if (seenSiteTheme !== siteMapTheme) {
    // site theme changed: follow it (the map's own toggle can still override afterwards)
    setSeenSiteTheme(siteMapTheme);
    setTheme(siteMapTheme);
  }
  const [imagery, setImagery] = useState("street");
  const [layers, setLayers] = useState(DEFAULT_LAYERS);
  const [railOpen, setRailOpen] = useState(() => (typeof window === "undefined" ? true : window.innerWidth > 700));
  const [fullscreen, setFullscreen] = useState(false);
  const [engineState, setEngineState] = useState(null);
  useEffect(() => {
    engineState?.setTheme(theme);
  }, [engineState, theme]);
  const offline = status === "offline";

  useLayoutEffect(() => {
    latest.current = { L, theme };
  });

  // Mount the map only when the section approaches the viewport (keeps the landing fast).
  useEffect(() => {
    const el = sectionRef.current;
    if (!el || near) return undefined;
    const io = new IntersectionObserver((entries) => entries.some((e) => e.isIntersecting) && setNear(true), { rootMargin: "400px 0px" });
    io.observe(el);
    return () => io.disconnect();
  }, [near]);

  const select = (sel) => {
    setSelection(sel);
    const e = engineState;
    e?.setSelection(sel);
    if (sel?.type === "cluster") {
      setClusterInfo(undefined);
      e?.highlightClusterZones(sel.id).then(setClusterInfo);
    }
  };
  const selectRef = useRef(select);
  useLayoutEffect(() => {
    selectRef.current = select;
  });

  useEffect(() => {
    if (!near || status === "unsupported") return undefined;
    let engine = null;
    let cancelled = false;
    import("./map/MapEngine")
      .then(({ MapEngine }) => {
        if (cancelled || !hostRef.current) return;
        try {
          engine = new MapEngine(hostRef.current, {
            cooperative: true,
            theme: latest.current.theme,
            onSelect: (s) => selectRef.current(s),
            onHover: (h) => setHover(h),
            onModeChange: (m) => setMode(m),
            onStatus: ({ state }) => !cancelled && setStatus(state),
            describeUnit: (u) =>
              latest.current.L.kind[u.category] + (u.distanceFromSelfKm != null ? ` · ${u.distanceFromSelfKm.toFixed(1)} km` : ""),
            describeCluster: (c, n) => (n ? fmt(latest.current.L.clusterUnits, { n }) : latest.current.L.clusterIdle),
          });
        } catch (err) {
          console.error("Map failed to initialise", err);
          setStatus("unsupported");
          return;
        }
        engineRef.current = engine;
        engine.setUnits(units, links);
        setEngineState(engine);
      })
      .catch((err) => {
        console.error("Map module failed to load", err);
        if (!cancelled) setStatus("unsupported");
      });
    return () => {
      cancelled = true;
      engine?.dispose();
      engineRef.current = null;
      setEngineState(null);
    };
  }, [near]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    const onFs = () => {
      setFullscreen(document.fullscreenElement === frameRef.current);
      setTimeout(() => engineRef.current?.resize(), 50);
    };
    document.addEventListener("fullscreenchange", onFs);
    return () => document.removeEventListener("fullscreenchange", onFs);
  }, []);

  const e = engineState;
  const ready = status === "ready" || status === "offline";
  const setLayer = (k, v) => {
    setLayers((x) => ({ ...x, [k]: v }));
    engineRef.current?.setLayer(k, v);
  };
  const toggleFullscreen = () => {
    if (document.fullscreenElement) document.exitFullscreen?.();
    else frameRef.current?.requestFullscreen?.().catch(() => {});
  };

  const sel = selection;
  const unit = sel?.type === "unit" ? units.find((u) => u.id === sel.id) : null;
  const cluster = sel?.type === "cluster" ? CLUSTERS.find((c) => c.id === sel.id) : null;

  return (
    <section id="network" ref={sectionRef} className="container-max lnm" aria-labelledby="lnm-title">
      <header className="lnm-head">
        <span className="lnm-eyebrow">
          <Radar size={14} /> {L.eyebrow}
        </span>
        <h2 id="lnm-title">
          {L.title} <span>{L.titleHl}</span>
        </h2>
        <p>{L.body}</p>
      </header>

      <div className={`lnm-frame ${fullscreen ? "is-fullscreen" : ""}`} ref={frameRef}>
        {status === "unsupported" ? (
          <div className="lnm-fallback">
            <SchematicMap units={units} links={links} selection={sel} onSelect={select} />
          </div>
        ) : (
          <div ref={hostRef} className="lnm-host" />
        )}
        {(status === "idle" || status === "loading") && (
          <div className="lnm-loading" role="status">
            <span className="lnm-spinner" aria-hidden="true" /> {L.loading}
          </div>
        )}
        {(offline || status === "unsupported") && (
          <p className="lnm-notice" role="status">
            {offline ? L.offline : L.noWebgl}
          </p>
        )}

        {/* info card */}
        <aside className="lnm-card" aria-live="polite">
          {!sel && (
            <>
              <div className="lnm-card__head">
                <span className="lnm-chip" style={{ "--c": "#F59E0B" }}>
                  <Building2 size={13} /> {L.realClusters}
                </span>
                <DemoBadge text={L.demo} title={L.demoTip} />
              </div>
              <h3>{L.cardTitle}</h3>
              <p className="lnm-muted">{L.cardBody}</p>
              <ul className="lnm-list">
                {CLUSTERS.map((c) => {
                  const n = units.filter((u) => u.cluster?.id === c.id).length;
                  return (
                    <li key={c.id}>
                      <button type="button" onClick={() => select({ type: "cluster", id: c.id })} disabled={!ready && status !== "unsupported"}>
                        <span className={`lnm-dot ${n ? "is-on" : ""}`} />
                        <span>
                          <b>{c.name}</b>
                          <small>{n ? fmt(L.clusterUnits, { n }) : L.clusterIdle}</small>
                        </span>
                      </button>
                    </li>
                  );
                })}
              </ul>
            </>
          )}

          {unit && (
            <>
              <div className="lnm-card__head">
                <span className="lnm-chip" style={{ "--c": unit.color }}>
                  {unit.role === "dealer" ? <Store size={13} /> : <Building2 size={13} />} {L.kind[unit.category]}
                </span>
                <DemoBadge text={L.demo} title={L.demoTip} />
                <button type="button" className="lnm-x" onClick={() => select(null)} aria-label={L.close}>
                  <X size={15} />
                </button>
              </div>
              <h3>{unit.name}</h3>
              <dl className="lnm-facts">
                <div>
                  <dt>
                    <MapPin size={12} /> {L.location}
                  </dt>
                  <dd>{unit.address}</dd>
                </div>
                {unit.distanceFromSelfKm != null && (
                  <div>
                    <dt>
                      <Navigation size={12} /> {L.distance}
                    </dt>
                    <dd>{fmt(L.distanceVal, { km: unit.distanceFromSelfKm.toFixed(1) })}</dd>
                  </div>
                )}
                {unit.holder && (
                  <>
                    <div>
                      <dt>{L.part}</dt>
                      <dd>
                        {unit.holder.partListed} · {unit.holder.matchType}
                      </dd>
                    </div>
                    <div>
                      <dt>{L.stock}</dt>
                      <dd>
                        {unit.holder.isOpen ? `${unit.holder.quantity} pcs · ${unit.holder.replyBadge}` : L.closed}
                      </dd>
                    </div>
                  </>
                )}
                {unit.waveStatus && (
                  <div>
                    <dt>{L.wave}</dt>
                    <dd>
                      <span className={`lnm-wave lnm-wave--${unit.waveStatus}`}>{L.waveStatus[unit.waveStatus]}</span>
                    </dd>
                  </div>
                )}
              </dl>
            </>
          )}

          {cluster && (
            <>
              <div className="lnm-card__head">
                <span className="lnm-chip" style={{ "--c": "#F59E0B" }}>
                  <Building2 size={13} /> {L.clusterKind}
                </span>
                <button type="button" className="lnm-x" onClick={() => select(null)} aria-label={L.close}>
                  <X size={15} />
                </button>
              </div>
              <h3>{cluster.name}</h3>
              <p className="lnm-muted">{cluster.note}</p>
              <dl className="lnm-facts">
                <div>
                  <dt>{L.osmLand}</dt>
                  <dd>
                    {status === "unsupported" || offline
                      ? L.needsTiles
                      : clusterInfo === undefined
                        ? L.measuring
                        : clusterInfo
                          ? fmt(L.osmLandVal, { area: clusterInfo.areaKm2.toFixed(2) })
                          : L.needsTiles}
                  </dd>
                </div>
                <div>
                  <dt>{L.networkUnits}</dt>
                  <dd>
                    {units.filter((u) => u.cluster?.id === cluster.id).length} <DemoBadge text={L.demo} title={L.demoTip} />
                  </dd>
                </div>
                <div>
                  <dt>{L.source}</dt>
                  <dd>
                    <a href={cluster.sourceUrl} target="_blank" rel="noreferrer">
                      {cluster.source} <ExternalLink size={11} />
                    </a>
                  </dd>
                </div>
              </dl>
            </>
          )}

          {sel?.type === "zone" && (
            <>
              <div className="lnm-card__head">
                <span className="lnm-chip" style={{ "--c": "#F59E0B" }}>
                  OpenStreetMap · landuse=industrial
                </span>
                <button type="button" className="lnm-x" onClick={() => select(null)} aria-label={L.close}>
                  <X size={15} />
                </button>
              </div>
              <h3>{L.zoneTitle}</h3>
              <dl className="lnm-facts">
                <div>
                  <dt>{L.area}</dt>
                  <dd>≈ {sel.areaKm2.toFixed(2)} km²</dd>
                </div>
                <div>
                  <dt>{L.nearest}</dt>
                  <dd>
                    {CLUSTERS.find((c) => c.id === sel.nearestCluster)?.name} · {sel.nearestKm.toFixed(1)} km
                  </dd>
                </div>
              </dl>
              <p className="lnm-muted lnm-small">{L.zoneNote}</p>
            </>
          )}

          {sel?.type === "building" && (
            <>
              <div className="lnm-card__head">
                <span className="lnm-chip" style={{ "--c": "#38BDF8" }}>
                  OpenStreetMap
                </span>
                <button type="button" className="lnm-x" onClick={() => select(null)} aria-label={L.close}>
                  <X size={15} />
                </button>
              </div>
              <h3>{L.building}</h3>
              <dl className="lnm-facts">
                <div>
                  <dt>{L.height}</dt>
                  <dd>{sel.height != null ? `${Math.round(sel.height)} m` : "—"}</dd>
                </div>
              </dl>
              <p className="lnm-muted lnm-small">{L.heightNote}</p>
            </>
          )}
        </aside>

        {/* side control rail: views, layers and map tools in one place */}
        <div className={`lnm-rail ${railOpen ? "" : "is-collapsed"}`} role="toolbar" aria-label={L.controls}>
          <button type="button" className="lnm-rail__toggle" onClick={() => setRailOpen((v) => !v)} aria-expanded={railOpen} aria-label={L.controls} title={L.controls}>
            {railOpen ? <ChevronRight size={16} /> : <SlidersHorizontal size={16} />}
          </button>
          <div className="lnm-rail__body">
            <div className="lnm-rail__sec" role="group" aria-label={L.views}>
              <span className="lnm-rail__title">{L.views}</span>
              {["cluster", "network", "unit", "city"].map((k) => (
                <button key={k} type="button" className="lnm-rail__item" disabled={!e} onClick={() => e?.preset(k)}>
                  <Navigation size={13} aria-hidden="true" />
                  {L.view[k]}
                </button>
              ))}
            </div>
            <div className="lnm-rail__sec" role="group" aria-label={L.layers}>
              <span className="lnm-rail__title">
                <Layers size={12} aria-hidden="true" /> {L.layers}
              </span>
              {[
                ["buildings", L.layer.buildings, true],
                ["zones", L.layer.zones, true],
                ["links", L.layer.links, false],
                ["heatPoi", L.layer.heatPoi, true],
                ["heatParts", L.layer.heatParts, false],
              ].map(([k, label, needsTiles]) => (
                <button
                  key={k}
                  type="button"
                  aria-pressed={Boolean(layers[k])}
                  className={`lnm-rail__item lnm-rail__switch ${layers[k] ? "is-on" : ""}`}
                  disabled={!e || (needsTiles && offline)}
                  onClick={() => setLayer(k, !layers[k])}
                >
                  <span className="lnm-rail__knob" aria-hidden="true" />
                  {label}
                </button>
              ))}
            </div>
            <div className="lnm-rail__tools">
              <button type="button" onClick={() => e?.zoomIn()} disabled={!e} aria-label={L.zoomIn} title={L.zoomIn}>
                <Plus size={15} />
              </button>
              <button type="button" onClick={() => e?.zoomOut()} disabled={!e} aria-label={L.zoomOut} title={L.zoomOut}>
                <Minus size={15} />
              </button>
              <button type="button" onClick={() => e?.preset("reset")} disabled={!e} aria-label={L.reset} title={L.reset}>
                <RotateCcw size={14} />
              </button>
              <button
                type="button"
                onClick={() => {
                  const m = mode === "3d" ? "2d" : "3d";
                  setMode(m);
                  e?.setMode(m);
                }}
                disabled={!e}
                aria-label={mode === "3d" ? L.to2d : L.to3d}
                title={mode === "3d" ? L.to2d : L.to3d}
              >
                {mode === "3d" ? <Box size={15} /> : <Square size={14} />}
                <i>{mode.toUpperCase()}</i>
              </button>
              <button
                type="button"
                onClick={() => {
                  const v = imagery === "street" ? "satellite" : "street";
                  setImagery(v);
                  e?.setImagery(v);
                }}
                disabled={!e || offline}
                aria-label={imagery === "street" ? L.satellite : L.street}
                title={imagery === "street" ? L.satellite : L.street}
              >
                {imagery === "street" ? <Satellite size={15} /> : <MapIcon size={15} />}
              </button>
              <button
                type="button"
                onClick={() => setTheme(theme === "night" ? "day" : "night")}
                disabled={!e}
                aria-label={theme === "night" ? L.day : L.night}
                title={theme === "night" ? L.day : L.night}
              >
                {theme === "night" ? <Sun size={15} /> : <Moon size={15} />}
              </button>
              <button type="button" onClick={toggleFullscreen} aria-label={fullscreen ? L.exitFullscreen : L.fullscreen} title={fullscreen ? L.exitFullscreen : L.fullscreen}>
                {fullscreen ? <Minimize size={14} /> : <Expand size={14} />}
              </button>
            </div>
          </div>
        </div>

        {hover && hover.type !== "unit" && (
          <div className="lnm-hover" role="status">
            {hover.type === "building" ? `${L.building} · ${hover.height != null ? Math.round(hover.height) + " m" : "—"} · OSM` : L.zoneHover}
          </div>
        )}
      </div>

      <ul className="lnm-sources">
        <li>
          <b>{L.src1Title}</b> {L.src1}
        </li>
        <li>
          <b>{L.src2Title}</b> {L.src2}
        </li>
        <li>
          <b>{L.src3Title}</b> {L.src3}
        </li>
      </ul>
    </section>
  );
}

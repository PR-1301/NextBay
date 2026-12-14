import { Component, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from "react";
import { useLocation } from "react-router-dom";
import { useApp } from "../../context/useApp";
import { buildNetworkUnits, getClusterGeo } from "../../lib/geo";
import { detectQuality, isWebGLAvailable } from "../../lib/webgl";
import { CityContext } from "./cityContext";
import { CityTooltip } from "./CityTooltip";
import { WardMap2D } from "./WardMap2D";

/** Which route gets which scene mode. Overview renders its own dark WardMap2D centerpiece. */
function modeForPath(pathname) {
  if (pathname.startsWith("/app/monitor")) return "paused";
  if (pathname.startsWith("/app/overview")) return "paused";
  return "ambient";
}

export class SceneBoundary extends Component {
  constructor(props) {
    super(props);
    this.state = { failed: false };
  }
  static getDerivedStateFromError() {
    return { failed: true };
  }
  componentDidCatch(err) {
    this.props.onError?.(err);
  }
  render() {
    return this.state.failed ? null : this.props.children;
  }
}

/**
 * Owns the single CityEngine instance for the authenticated app, so the scene is
 * built once and survives navigation between dashboard routes.
 */
export function CityProvider({ children }) {
  const { user, waveState, activeRequest, theme, t, clusterId, clusterUnits } = useApp();
  const location = useLocation();
  const mode = modeForPath(location.pathname);

  const engineRef = useRef(null);
  const [status, setStatus] = useState(() => (isWebGLAvailable() ? "loading" : "unsupported"));
  const [stats, setStats] = useState(null);
  const [hover, setHover] = useState(null);
  const [selection, setSelectionState] = useState(null);
  const [layer, setLayerState] = useState("zones");
  const [zoomHint, setZoomHint] = useState(false);
  const hintTimer = useRef(null);

  const clusterGeo = useMemo(() => getClusterGeo(clusterId), [clusterId]);
  const units = useMemo(
    () => buildNetworkUnits(user, waveState, clusterId, clusterUnits, activeRequest?.holders),
    [user, waveState, clusterId, clusterUnits, activeRequest]
  );

  useEffect(() => {
    setSelectionState(null);
  }, [clusterId]);

  const setSelection = useCallback((sel, { fly = true } = {}) => {
    setSelectionState(sel);
    const engine = engineRef.current;
    if (!engine) return;
    engine.setSelection(sel);
    if (fly && sel?.type === "unit") engine.focusUnit(sel.id);
    if (fly && sel?.type === "ward") engine.focusWard(sel.id);
  }, []);

  const api = useMemo(
    () => ({
      preset: (name) => engineRef.current?.preset(name),
      zoomIn: () => engineRef.current?.zoomBy(1 / 1.35),
      zoomOut: () => engineRef.current?.zoomBy(1.35),
    }),
    []
  );

  const setLayer = useCallback((l) => {
    setLayerState(l);
    engineRef.current?.setLayer(l);
  }, []);

  // keep latest callbacks for the engine without re-creating it
  const handlers = useRef(null);
  useLayoutEffect(() => {
    handlers.current = {
      onHover: (h) => setHover(h),
      onSelect: (sel) => setSelection(sel),
      onZoomHint: () => {
        setZoomHint(true);
        clearTimeout(hintTimer.current);
        hintTimer.current = setTimeout(() => setZoomHint(false), 1400);
      },
    };
  });
  useEffect(() => () => clearTimeout(hintTimer.current), []);

  return (
    <CityContext.Provider
      value={{
        status,
        stats,
        clusterId,
        clusterGeo,
        units,
        hover,
        selection,
        setSelection,
        layer,
        setLayer,
        api,
        mode,
        zoomHint,
        engineRef,
      }}
    >
      <div className={`city-stage city-stage--${mode}`} data-status={status}>
        {mode !== "paused" && status !== "unsupported" && status !== "error" && (
          <SceneBoundary onError={() => setStatus("error")}>
            <CityScene
              key={clusterId}
              engineRef={engineRef}
              handlers={handlers}
              clusterId={clusterId}
              theme={theme}
              mode={mode}
              units={units}
              selection={selection}
              layer={layer}
              labels={{ ward: t.dash.ward, zone: t.dash.zone }}
              dispatch={
                activeRequest && waveState?.active
                  ? Object.entries(waveState.statuses).map(([id, s]) => ({ id, status: s }))
                  : null
              }
              selfId={activeRequest?.requesterId || user?.unit?.id}
              onReady={(s) => {
                setStats(s);
                setStatus("ready");
              }}
              onError={() => setStatus("error")}
            />
          </SceneBoundary>
        )}

        {(status === "unsupported" || status === "error") && mode !== "paused" && (
          <div className="city-fallback">
            <WardMap2D
              clusterId={clusterId}
              units={units}
              variant={theme === "dark" ? "blueprint" : "paper"}
              selectedWardId={selection?.type === "ward" ? selection.id : null}
              selectedUnitId={selection?.type === "unit" ? selection.id : null}
              onSelect={(sel) => setSelection(sel, { fly: false })}
              decorative={mode !== "interactive"}
            />
          </div>
        )}

        {status === "loading" && mode !== "paused" && (
          <div className="city-loading" role="status">
            <div className="city-loading__grid" />
            <span className="city-loading__text">{t.dash.plotting}</span>
          </div>
        )}
        <div className="city-stage__veil" />
      </div>

      <CityTooltip hover={mode === "interactive" && status === "ready" ? hover : null} units={units} wards={clusterGeo.wards} />

      {children}
    </CityContext.Provider>
  );
}

/** Mounts the engine (three.js is code-split and only loaded here). */
export function CityScene({ engineRef, handlers, clusterId, theme, mode, units, selection, layer, labels, dispatch, selfId, onReady, onError }) {
  const hostRef = useRef(null);
  const latest = useRef(null);
  useLayoutEffect(() => {
    latest.current = { clusterId, theme, mode, units, selection, layer, labels, dispatch, selfId, onReady, onError };
  });

  useEffect(() => {
    let disposed = false;
    let engine = null;
    import("../../three/CityEngine")
      .then(({ CityEngine }) => {
        if (disposed || !hostRef.current) return;
        const p = latest.current;
        engine = new CityEngine(hostRef.current, {
          clusterId: p.clusterId,
          theme: p.theme,
          mode: p.mode,
          quality: detectQuality(),
          labels: p.labels,
          onHover: (h) => handlers.current?.onHover(h),
          onSelect: (s) => handlers.current?.onSelect(s),
          onZoomHint: () => handlers.current?.onZoomHint(),
          onReady: (s) => latest.current.onReady(s),
          onError: (e) => latest.current.onError(e),
        });
        engineRef.current = engine;
        engine.setMode(p.mode);
        engine.setUnits(p.units);
        engine.setLayer(p.layer);
        engine.setSelection(p.selection);
        engine.setDispatch(p.selfId, p.dispatch || []);
      })
      .catch((err) => {
        console.error("City scene failed to initialise", err);
        latest.current.onError(err);
      });
    return () => {
      disposed = true;
      engine?.dispose();
      engineRef.current = null;
    };
  }, [engineRef, handlers]);

  useEffect(() => {
    const e = engineRef.current;
    if (!e) return;
    e.setUnits(units);
    e.setSelection(latest.current.selection);
    e.setDispatch(latest.current.selfId, latest.current.dispatch || []);
  }, [units, engineRef]);
  useEffect(() => {
    engineRef.current?.applyTheme(theme);
  }, [theme, engineRef]);
  useEffect(() => {
    engineRef.current?.setMode(mode);
  }, [mode, engineRef]);
  useEffect(() => {
    engineRef.current?.setLayer(layer);
  }, [layer, engineRef]);
  useEffect(() => {
    engineRef.current?.setSelection(selection);
  }, [selection, engineRef]);
  const { ward: wardLabel, zone: zoneLabel } = labels;
  useEffect(() => {
    engineRef.current?.setLabelsText({ ward: wardLabel, zone: zoneLabel });
  }, [wardLabel, zoneLabel, engineRef]);
  const dispatchKey = JSON.stringify(dispatch);
  useEffect(() => {
    engineRef.current?.setDispatch(selfId, JSON.parse(dispatchKey) || []);
  }, [dispatchKey, selfId, engineRef]);

  return <div ref={hostRef} className="city-host" />;
}

import { useCallback, useEffect, useLayoutEffect, useRef, useState } from "react";
import { useApp } from "../../context/useApp";
import { isWebGLAvailable } from "../../lib/webgl";
import { CityScene, SceneBoundary } from "./CityProvider";
import { WardMap2D } from "./WardMap2D";

const EMPTY_UNITS = [];

export function PublicCityStage() {
  const { theme, t, introDone, clusterId } = useApp();
  const engineRef = useRef(null);
  const [status, setStatus] = useState(() => (isWebGLAvailable() ? "loading" : "unsupported"));

  const handlers = useRef(null);
  useLayoutEffect(() => {
    handlers.current = {
      onHover: () => {},
      onSelect: () => {},
      onZoomHint: () => {},
    };
  });

  const frameInsideCity = useCallback(() => {
    const engine = engineRef.current;
    if (!engine) return;
    engine.setAutoOrbit(true, 0.35);
    engine.flyTo({
      target: engine.center,
      distance: 215,
      polar: 0.94,
      azimuth: -0.45,
      shift: 0,
    });
  }, []);

  const handleReady = useCallback(() => {
    setStatus("ready");
    frameInsideCity();
  }, [frameInsideCity]);

  useEffect(() => {
    if (introDone && status === "ready") {
      frameInsideCity();
    }
  }, [introDone, status, frameInsideCity]);

  return (
    <div
      className={`city-stage city-stage--ambient city-stage-choreo ${introDone ? "is-ready" : ""}`}
      data-status={status}
      style={{ pointerEvents: "none" }}
    >
      {status !== "unsupported" && status !== "error" && (
        <SceneBoundary onError={() => setStatus("error")}>
          <CityScene
            key={clusterId}
            engineRef={engineRef}
            handlers={handlers}
            clusterId={clusterId}
            theme={theme}
            mode="ambient"
            units={EMPTY_UNITS}
            selection={null}
            layer="zones"
            labels={{ ward: t.dash.ward, zone: t.dash.zone }}
            dispatch={null}
            selfId={null}
            onReady={handleReady}
            onError={() => setStatus("error")}
          />
        </SceneBoundary>
      )}

      {(status === "unsupported" || status === "error") && (
        <div className="city-fallback">
          <WardMap2D
            clusterId={clusterId}
            units={EMPTY_UNITS}
            variant={theme === "dark" ? "blueprint" : "paper"}
            decorative
          />
        </div>
      )}

      {status === "loading" && (
        <div className="city-loading" role="status">
          <div className="city-loading__grid" />
          <span className="city-loading__text">{t.dash.plotting}</span>
        </div>
      )}

      <div
        className="city-stage__veil"
        style={{
          background:
            "radial-gradient(ellipse 70% 60% at 50% 48%, rgba(var(--j-veil), 0.72) 0%, rgba(var(--j-veil), 0.25) 100%)",
        }}
      />
    </div>
  );
}

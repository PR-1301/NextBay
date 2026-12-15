import { useEffect, useLayoutEffect, useRef, useState } from "react";

function webgl() {
  try {
    const c = document.createElement("canvas");
    return Boolean(c.getContext("webgl2") || c.getContext("webgl"));
  } catch {
    return false;
  }
}

/** Static drawing shown while three.js loads, or when WebGL is unavailable. */
export function BearingDrawing() {
  return (
    <svg className="bearing-drawing" viewBox="0 0 200 200" aria-hidden="true">
      <circle cx="100" cy="100" r="92" className="bd-outer" />
      <circle cx="100" cy="100" r="78" className="bd-line" />
      <circle cx="100" cy="100" r="58" className="bd-line" />
      <circle cx="100" cy="100" r="44" className="bd-inner" />
      {Array.from({ length: 9 }, (_, i) => {
        const a = (i / 9) * Math.PI * 2;
        return <circle key={i} cx={100 + Math.cos(a) * 68} cy={100 + Math.sin(a) * 68} r="12" className="bd-ball" />;
      })}
    </svg>
  );
}

/**
 * 3D 6205-2RS bearing. `explode` (0–1) drives the exploded view; `callouts` are
 * [{ part, label, minExplode }] rendered as HTML labels the scene positions.
 */
export function Bearing3D({ theme = "dark", explode = 0, callouts = [], className = "" }) {
  const hostRef = useRef(null);
  const sceneRef = useRef(null);
  const labelRefs = useRef([]);
  const [state, setState] = useState(() => (webgl() ? "loading" : "fallback"));
  const latest = useRef({ theme, explode });
  useLayoutEffect(() => {
    latest.current = { theme, explode };
  });

  useEffect(() => {
    if (state === "fallback") return undefined;
    let scene = null;
    let io = null;
    let cancelled = false;
    import("./bearingScene")
      .then(({ BearingScene }) => {
        if (cancelled || !hostRef.current) return;
        try {
          scene = new BearingScene(hostRef.current, {
            theme: latest.current.theme,
            callouts: callouts.map((c, i) => ({ ...c, el: labelRefs.current[i] })),
          });
        } catch (err) {
          console.error("Bearing scene failed", err);
          setState("fallback");
          return;
        }
        sceneRef.current = scene;
        scene.setExplode(latest.current.explode);
        io = new IntersectionObserver(([e]) => (e.isIntersecting && !document.hidden ? scene.start() : scene.stop()), { threshold: 0.01 });
        io.observe(hostRef.current);
        setState("ready");
      })
      .catch(() => !cancelled && setState("fallback"));
    const onVis = () => (document.hidden ? sceneRef.current?.stop() : null);
    document.addEventListener("visibilitychange", onVis);
    return () => {
      cancelled = true;
      io?.disconnect();
      document.removeEventListener("visibilitychange", onVis);
      scene?.dispose();
      sceneRef.current = null;
    };
  }, [state === "fallback"]); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    sceneRef.current?.setTheme(theme);
  }, [theme]);
  useEffect(() => {
    sceneRef.current?.setExplode(explode);
  }, [explode]);

  return (
    <div className={`bearing3d ${className}`} data-state={state}>
      <div ref={hostRef} className="bearing3d__host" />
      {state !== "ready" && <BearingDrawing />}
      {state !== "fallback" &&
        callouts.map((c, i) => (
          <span key={c.part} ref={(el) => (labelRefs.current[i] = el)} className={`bearing3d__callout ${c.side === "left" ? "is-left" : ""}`} style={{ opacity: 0 }}>
            <i />
            <span>{c.label}</span>
          </span>
        ))}
    </div>
  );
}

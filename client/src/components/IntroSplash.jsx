import { useEffect, useState } from "react";
import { useApp } from "../context/useApp";
import { BrandLogo } from "./BrandLogo";

export function IntroSplash() {
  const { setIntroDone } = useApp();
  const [fading, setFading] = useState(false);
  const [done, setDone] = useState(false);

  useEffect(() => {
    const fadeTimer = setTimeout(() => {
      setFading(true);
    }, 950);
    const doneTimer = setTimeout(() => {
      setDone(true);
      setIntroDone(true);
    }, 1340);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, [setIntroDone]);

  if (done) return null;

  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: "#060913",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "20px",
        opacity: fading ? 0 : 1,
        transform: fading ? "scale(1.04)" : "scale(1)",
        transition: "opacity 0.36s cubic-bezier(0.16, 1, 0.3, 1), transform 0.36s cubic-bezier(0.16, 1, 0.3, 1)",
        pointerEvents: fading ? "none" : "auto",
      }}
    >
      <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div
          className="spin-precision"
          style={{
            position: "absolute",
            width: "84px",
            height: "84px",
            borderRadius: "9999px",
            border: "1.5px solid transparent",
            borderTopColor: "#22d3ee",
            borderRightColor: "rgba(249, 115, 22, 0.65)",
          }}
        />
        <BrandLogo size={58} />
      </div>

      <div style={{ textAlign: "center" }}>
        <div
          className="font-display"
          style={{
            fontSize: "1.35rem",
            fontWeight: 700,
            letterSpacing: "0.14em",
            color: "#ffffff",
          }}
        >
          SPARELINK
        </div>
        <div
          style={{
            fontSize: "0.66rem",
            letterSpacing: "0.22em",
            textTransform: "uppercase",
            color: "var(--brand-accent)",
            marginTop: "4px",
          }}
        >
          CLUSTER EXCHANGE
        </div>
      </div>

      <div
        style={{
          width: "160px",
          height: "3px",
          borderRadius: "9999px",
          background: "rgba(255, 255, 255, 0.08)",
          overflow: "hidden",
        }}
      >
        <div
          className="intro-progress-bar"
          style={{
            width: "100%",
            height: "100%",
            background: "linear-gradient(90deg, #f97316, #22d3ee)",
          }}
        />
      </div>
    </div>
  );
}

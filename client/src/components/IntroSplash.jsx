import { useEffect, useState } from "react";
import { BrandLogo } from "./BrandLogo";
import { useApp } from "../context/useApp";

export function IntroSplash() {
  const [fading, setFading] = useState(false);
  const [done, setDone] = useState(false);
  const dark = useApp().theme === "dark";

  useEffect(() => {
    const fadeTimer = setTimeout(() => setFading(true), 1050);
    const doneTimer = setTimeout(() => setDone(true), 1420);
    return () => {
      clearTimeout(fadeTimer);
      clearTimeout(doneTimer);
    };
  }, []);

  if (done) return null;

  return (
    <div
      aria-hidden="true"
      style={{
        position: "fixed",
        inset: 0,
        zIndex: 9999,
        background: dark ? "#0B1428" : "#F6F3EC",
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        gap: "20px",
        opacity: fading ? 0 : 1,
        transform: fading ? "scale(1.03)" : "scale(1)",
        transition: "opacity 0.36s cubic-bezier(0.16, 1, 0.3, 1), transform 0.36s cubic-bezier(0.16, 1, 0.3, 1)",
        pointerEvents: fading ? "none" : "auto",
      }}
    >
      <div style={{ position: "relative", display: "flex", alignItems: "center", justifyContent: "center" }}>
        <div
          className="spin-precision"
          style={{
            position: "absolute",
            width: "160px",
            height: "160px",
            borderRadius: "9999px",
            border: "1.5px solid transparent",
            borderTopColor: "#55B9EF",
            borderRightColor: "rgba(242, 140, 40, 0.65)",
          }}
        />
        <BrandLogo size={132} full />
      </div>

      <div style={{ textAlign: "center" }}>
        <div
          className="font-display"
          style={{
            fontSize: "1.35rem",
            fontWeight: 700,
            letterSpacing: "0.14em",
            color: dark ? "#ffffff" : "#0B1428",
          }}
        >
          NEXTBAY
        </div>
        <div
          style={{
            fontSize: "0.66rem",
            letterSpacing: "0.22em",
            textTransform: "uppercase",
            color: dark ? "var(--brand-accent)" : "#B45309",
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
          background: dark ? "rgba(255, 255, 255, 0.08)" : "rgba(11, 20, 40, 0.08)",
          overflow: "hidden",
        }}
      >
        <div
          className="intro-progress-bar"
          style={{
            width: "100%",
            height: "100%",
            background: "linear-gradient(90deg, #F28C28, #55B9EF)",
          }}
        />
      </div>
    </div>
  );
}

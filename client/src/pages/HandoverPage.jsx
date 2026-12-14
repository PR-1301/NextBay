import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  CheckCircle2,
  Clock,
  MapPin,
  Navigation,
  Phone,
  ShieldCheck,
  TrendingUp,
} from "lucide-react";
import { useApp } from "../context/useApp";
import { MOCK_HOLDERS } from "../data/mockData";

export function HandoverPage() {
  const { activeHandover, acceptOffer, verifyPickupCode, markLineRunning, clusterStats, t } = useApp();
  const navigate = useNavigate();

  const [codeInput, setCodeInput] = useState("");
  const [errorMsg, setErrorMsg] = useState("");

  if (!activeHandover) {
    return (
      <div className="glass-panel" style={{ borderRadius: "22px", padding: "32px", textAlign: "center", maxWidth: "540px" }}>
        <ShieldCheck size={34} color="#55B9EF" style={{ marginBottom: "10px" }} />
        <h2 className="font-display" style={{ fontSize: "1.35rem", color: "#fff" }}>
          {t.handover.noActiveTitle}
        </h2>
        <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", margin: "8px 0 20px" }}>
          {t.handover.noActiveDesc}
        </p>
        <div style={{ display: "flex", justifyContent: "center", gap: "10px", flexWrap: "wrap" }}>
          <button type="button" onClick={() => navigate("/app/line-down")} className="btn-primary">
            {t.handover.openLineDown}
          </button>
          <button
            type="button"
            onClick={() => acceptOffer(MOCK_HOLDERS[0])}
            className="btn-secondary"
          >
            {t.handover.loadSample}
          </button>
        </div>
      </div>
    );
  }

  const handleVerify = async (e) => {
    e.preventDefault();
    const res = await verifyPickupCode(codeInput.trim());
    if (!res.ok) {
      if (res.error) {
        setErrorMsg(res.error);
      } else if (res.attempts >= 3) {
        setErrorMsg("3 wrong attempts. Please call the other unit directly to confirm.");
      } else {
        setErrorMsg(
          activeHandover.hasPlaintextCode
            ? `Incorrect code (${res.attempts}/3). Try ${activeHandover.pickupCode}.`
            : `Incorrect code (${res.attempts}/3). Check your Telegram Bot for the 4-digit pickup code.`
        );
      }
    } else {
      setErrorMsg("");
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "740px" }}>
      <div>
        <div style={{ fontSize: "0.72rem", fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--brand-accent)" }}>
          {t.handover.eyebrow}
        </div>
        <h1 className="font-display" style={{ fontSize: "1.65rem", color: "#fff" }}>
          {activeHandover.partName} × {activeHandover.quantity}
        </h1>
      </div>

      {/* Pickup Details Card */}
      <div className="glass-panel" style={{ borderRadius: "22px", padding: "22px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "16px", alignItems: "center" }}>
          <div>
            <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{t.handover.holderUnit}</div>
            <div className="font-display" style={{ fontSize: "1.2rem", color: "#fff" }}>
              {activeHandover.holder.unitName}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "4px", marginTop: "8px", fontSize: "0.86rem", color: "var(--text-secondary)" }}>
              <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <MapPin size={14} color="#F28C28" /> {activeHandover.holder.address}
              </span>
              <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                <Phone size={14} color="#55B9EF" /> {activeHandover.holder.phone}
              </span>
            </div>
          </div>

          <div
            style={{
              padding: "14px 20px",
              borderRadius: "16px",
              background: "rgba(85, 185, 239, 0.1)",
              border: "1px solid rgba(85, 185, 239, 0.35)",
              textAlign: "center",
            }}
          >
            <div style={{ fontSize: "0.7rem", textTransform: "uppercase", letterSpacing: "0.12em", color: "var(--brand-accent)", fontWeight: 700 }}>
              {t.handover.pickupCode}
            </div>
            <div className="font-mono" style={{ fontSize: "2rem", fontWeight: 700, color: "#fff", letterSpacing: "0.18em" }}>
              {activeHandover.pickupCode}
            </div>
          </div>
        </div>

        <div style={{ marginTop: "16px", display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <a
            href={`https://www.openstreetmap.org/?mlat=${activeHandover.holder.lat}&mlon=${activeHandover.holder.lng}#map=16/${activeHandover.holder.lat}/${activeHandover.holder.lng}`}
            target="_blank"
            rel="noreferrer"
            className="btn-secondary"
          >
            <Navigation size={15} />
            <span>{t.handover.navigate}</span>
          </a>
        </div>
      </div>

      {/* Step A: Holder Enters Pickup Code */}
      {activeHandover.status === "awaiting_pickup" && (
        <form onSubmit={handleVerify} className="glass-panel" style={{ borderRadius: "22px", padding: "22px" }}>
          <h3 className="font-display" style={{ fontSize: "1.15rem", color: "#fff", marginBottom: "6px" }}>
            {t.handover.gateTitle}
          </h3>
          <p style={{ fontSize: "0.86rem", color: "var(--text-secondary)", margin: "0 0 14px" }}>
            {t.handover.gateDesc}
          </p>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <input
              type="text"
              maxLength={4}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value)}
              placeholder={t.handover.enterCode}
              className="font-mono"
              style={{
                width: "180px",
                padding: "12px 14px",
                borderRadius: "12px",
                background: "rgba(255,255,255,0.05)",
                border: "1px solid rgba(255,255,255,0.16)",
                color: "#fff",
                fontSize: "1.1rem",
                letterSpacing: "0.2em",
                textAlign: "center",
              }}
            />
            <button type="submit" className="btn-primary">
              <ShieldCheck size={17} />
              <span>{t.handover.confirmHandover}</span>
            </button>
          </div>
          {errorMsg && <div style={{ marginTop: "10px", fontSize: "0.84rem", color: "#F48A8A" }}>{errorMsg}</div>}
        </form>
      )}

      {/* Step B: Line Running Button */}
      {activeHandover.status === "handed_over" && (
        <div
          className="glass-panel"
          style={{
            borderRadius: "22px",
            padding: "24px",
            borderColor: "rgba(81, 189, 131, 0.35)",
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: "0.84rem", color: "#34d399", fontWeight: 700, marginBottom: "8px" }}>
            {t.handover.handedOverBadge}
          </div>
          <h3 className="font-display" style={{ fontSize: "1.35rem", color: "#fff", marginBottom: "16px" }}>
            {t.handover.fittedPrompt}
          </h3>
          <div style={{ display: "flex", justifyContent: "center", gap: "12px", flexWrap: "wrap" }}>
            <button
              type="button"
              onClick={() => markLineRunning(true)}
              style={{
                padding: "14px 28px",
                borderRadius: "14px",
                border: "1px solid rgba(255,255,255,0.2)",
                background: "linear-gradient(135deg, #34d399 0%, #51BD83 100%)",
                color: "#0B1428",
                fontWeight: 700,
                fontSize: "1rem",
                cursor: "pointer",
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
              }}
            >
              <CheckCircle2 size={18} />
              <span>{t.handover.lineRunningBtn}</span>
            </button>
            <button type="button" onClick={() => markLineRunning(false)} className="btn-secondary">
              {t.handover.solvedAnotherWay}
            </button>
          </div>
        </div>
      )}

      {/* Step C: Downtime Summary + Cluster Totals */}
      {activeHandover.status === "line_running" && (
        <div
          className="glass-panel"
          style={{
            borderRadius: "22px",
            padding: "24px",
            background: "rgba(81, 189, 131, 0.1)",
            border: "1px solid rgba(81, 189, 131, 0.38)",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px", color: "#34d399", fontWeight: 700 }}>
            <CheckCircle2 size={20} />
            <span>{t.handover.runningBadge}</span>
          </div>
          <h3 className="font-display" style={{ fontSize: "1.5rem", color: "#fff", marginTop: "8px" }}>
            {t.handover.lineDownFor} {activeHandover.downtimeMin} {t.handover.minPartFrom}{" "}
            {activeHandover.holder.unitName}
          </h3>

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
              gap: "12px",
              marginTop: "18px",
              paddingTop: "16px",
              borderTop: "1px solid rgba(255,255,255,0.1)",
            }}
          >
            <div>
              <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "4px" }}>
                <TrendingUp size={13} /> {t.handover.clusterSolved}
              </div>
              <div className="font-display" style={{ fontSize: "1.35rem", fontWeight: 700, color: "#fff" }}>
                {clusterStats.breakdownsSolved}
              </div>
            </div>
            <div>
              <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "4px" }}>
                <Clock size={13} /> {t.handover.medianDowntime}
              </div>
              <div className="font-display" style={{ fontSize: "1.35rem", fontWeight: 700, color: "#fff" }}>
                {clusterStats.medianDowntimeMin} min
              </div>
            </div>
            <div>
              <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{t.handover.clusterFillRate}</div>
              <div className="font-display" style={{ fontSize: "1.35rem", fontWeight: 700, color: "#fff" }}>
                {clusterStats.clusterFillRate}%
              </div>
            </div>
          </div>

          <div style={{ marginTop: "18px" }}>
            <button type="button" onClick={() => navigate("/app/loans")} className="btn-primary">
              {t.handover.viewLoans}
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

import { useState } from "react";
import { Check, Clock, MapPin, Radio, X } from "lucide-react";
import { useApp } from "../context/useApp";

export function DealerRequestsPage() {
  const { incomingAlerts, setIncomingAlerts, respondToIncomingAlert, t } = useApp();
  const [replyingId, setReplyingId] = useState(null);
  const [mode, setMode] = useState("sell");
  const [price, setPrice] = useState(520);
  const [returnDays, setReturnDays] = useState(7);

  const handleConfirmReply = async (id, replyType) => {
    const termsObj =
      replyType === "yes"
        ? mode === "sell"
          ? { type: "sell", price }
          : { type: "lend", returnDays }
        : null;
    setIncomingAlerts((prev) =>
      prev.map((a) =>
        a.id === id
          ? {
              ...a,
              status: replyType,
              offeredTerms:
                replyType === "yes"
                  ? mode === "sell"
                    ? `₹${price}`
                    : `${returnDays}d`
                  : replyType === "partial"
                    ? t.dealer.partialBtn
                    : t.dealer.noBtn,
            }
          : a
      )
    );
    setReplyingId(null);
    await respondToIncomingAlert(id, {
      status: replyType,
      offeredTerms: termsObj,
    });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div>
        <div
          style={{
            fontSize: "0.72rem",
            fontWeight: 700,
            letterSpacing: "0.12em",
            textTransform: "uppercase",
            color: "var(--brand-accent)",
          }}
        >
          {t.dealer.eyebrow}
        </div>
        <h1 className="font-display" style={{ fontSize: "1.65rem", color: "#fff" }}>
          {t.dealer.title}
        </h1>
        <p style={{ margin: "4px 0 0", fontSize: "0.88rem", color: "var(--text-secondary)" }}>
          {t.dealer.subtitle}
        </p>
      </div>

      <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        {incomingAlerts.map((alert) => {
          const isReplying = replyingId === alert.id;
          return (
            <div
              key={alert.id}
              className="glass-panel"
              style={{
                borderRadius: "20px",
                padding: "20px",
                borderColor:
                  alert.status === "yes"
                    ? "rgba(81, 189, 131, 0.45)"
                    : alert.status === "pending"
                      ? "rgba(242, 140, 40, 0.35)"
                      : "rgba(255,255,255,0.08)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.78rem", color: "#F6A75A", fontWeight: 700 }}>
                    <Radio size={14} />
                    <span>Wave {alert.wave} • {alert.urgency}</span>
                  </div>
                  <h2 className="font-display" style={{ fontSize: "1.2rem", color: "#fff", marginTop: "4px" }}>
                    {alert.requesterUnit}
                  </h2>
                </div>

                <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                  <MapPin size={15} color="#F28C28" /> {alert.distanceKm} {t.dealer.away}
                </span>
              </div>

              <div
                style={{
                  marginTop: "14px",
                  padding: "12px 14px",
                  borderRadius: "12px",
                  background: "rgba(255,255,255,0.04)",
                  display: "flex",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "10px",
                }}
              >
                <div>
                  <div style={{ fontSize: "0.74rem", color: "var(--text-muted)" }}>{t.dealer.needs}</div>
                  <div className="font-mono" style={{ fontWeight: 700, color: "#fff" }}>
                    {alert.neededPart} × {alert.neededQty}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "0.74rem", color: "var(--text-muted)" }}>
                    {t.dealer.yourStock} ({alert.matchType})
                  </div>
                  <div className="font-mono" style={{ fontWeight: 700, color: "#34d399" }}>
                    {alert.yourStockMatch}
                  </div>
                </div>
              </div>

              {alert.status === "pending" && !isReplying && (
                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "16px" }}>
                  <button type="button" onClick={() => setReplyingId(alert.id)} className="btn-primary">
                    <Check size={16} />
                    <span>{t.dealer.yesBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmReply(alert.id, "partial")}
                    className="btn-secondary"
                  >
                    <Clock size={16} />
                    <span>{t.dealer.partialBtn}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmReply(alert.id, "no")}
                    className="btn-secondary"
                  >
                    <X size={16} />
                    <span>{t.dealer.noBtn}</span>
                  </button>
                </div>
              )}

              {isReplying && (
                <div
                  style={{
                    marginTop: "16px",
                    padding: "16px",
                    borderRadius: "14px",
                    background: "rgba(85, 185, 239, 0.06)",
                    border: "1px solid rgba(85, 185, 239, 0.25)",
                    display: "flex",
                    flexDirection: "column",
                    gap: "12px",
                  }}
                >
                  <div style={{ display: "flex", gap: "8px" }}>
                    {["sell", "lend"].map((m) => (
                      <button
                        key={m}
                        type="button"
                        onClick={() => setMode(m)}
                        style={{
                          padding: "7px 14px",
                          borderRadius: "8px",
                          border: "none",
                          cursor: "pointer",
                          fontWeight: 700,
                          fontSize: "0.82rem",
                          textTransform: "capitalize",
                          background: mode === m ? "var(--brand-accent)" : "rgba(255,255,255,0.08)",
                          color: mode === m ? "#0B1428" : "#fff",
                        }}
                      >
                        {m}
                      </button>
                    ))}
                  </div>

                  {mode === "sell" ? (
                    <div>
                      <label style={{ display: "block", fontSize: "0.78rem", color: "var(--text-secondary)", marginBottom: "6px" }}>
                        {t.dealer.sellLabel}
                      </label>
                      <input
                        type="number"
                        value={price}
                        onChange={(e) => setPrice(Number(e.target.value))}
                        style={{
                          width: "160px",
                          padding: "10px 12px",
                          borderRadius: "10px",
                          background: "#0B1428",
                          border: "1px solid rgba(255,255,255,0.16)",
                          color: "#fff",
                        }}
                      />
                    </div>
                  ) : (
                    <div>
                      <label style={{ display: "block", fontSize: "0.78rem", color: "var(--text-secondary)", marginBottom: "6px" }}>
                        {t.dealer.lendLabel}
                      </label>
                      <input
                        type="number"
                        value={returnDays}
                        onChange={(e) => setReturnDays(Number(e.target.value))}
                        style={{
                          width: "160px",
                          padding: "10px 12px",
                          borderRadius: "10px",
                          background: "#0B1428",
                          border: "1px solid rgba(255,255,255,0.16)",
                          color: "#fff",
                        }}
                      />
                    </div>
                  )}

                  <div style={{ display: "flex", gap: "10px" }}>
                    <button type="button" onClick={() => handleConfirmReply(alert.id, "yes")} className="btn-primary">
                      {t.dealer.confirmOffer}
                    </button>
                    <button type="button" onClick={() => setReplyingId(null)} className="btn-secondary">
                      {t.dealer.cancel}
                    </button>
                  </div>
                </div>
              )}

              {alert.status !== "pending" && (
                <div
                  style={{
                    marginTop: "14px",
                    fontSize: "0.86rem",
                    fontWeight: 700,
                    color: alert.status === "yes" ? "#34d399" : "var(--text-muted)",
                  }}
                >
                  {t.dealer.responseSent}: {alert.offeredTerms}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

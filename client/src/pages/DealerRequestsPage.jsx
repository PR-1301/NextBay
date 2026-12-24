import { useState } from "react";
import { Check, Clock, MapPin, Radio, X, Inbox } from "lucide-react";
import { Reasons, TierTag } from "../components/MatchParts";
import { useApp } from "../context/useApp";
import { fmt } from "../lib/format";

export function DealerRequestsPage() {
  const { user, incomingAlerts, respondToIncomingAlert, t } = useApp();
  const f = t.flow;
  const u = t.up;
  const [replying, setReplying] = useState(null); // { id, kind: 'yes' | 'partial' }
  const [mode, setMode] = useState(user?.role === "dealer" ? "sell" : "lend");
  const [price, setPrice] = useState("");
  const [priceLater, setPriceLater] = useState(false);
  const [returnDays, setReturnDays] = useState(7);
  const [partialQty, setPartialQty] = useState(1);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const handleConfirmReply = async (id, replyType) => {
    if (replyType !== "no" && mode === "sell" && !priceLater && !(Number(price) > 0)) {
      setError(f.priceRequired);
      return;
    }
    let offeredTerms = null;
    if (replyType === "yes" || replyType === "partial") {
      offeredTerms =
        mode === "sell" ? (priceLater ? { type: "sell", priceLater: true } : { type: "sell", price }) : { type: "lend", returnDays, fallbackPrice: price };
      if (replyType === "partial") offeredTerms.quantity = partialQty;
    }
    setError("");
    setBusy(true);
    try {
      await respondToIncomingAlert(id, { status: replyType, offeredTerms });
      setReplying(null);
    } catch (err) {
      setError(err?.message || f.genericError);
    } finally {
      setBusy(false);
    }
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
            color: "var(--c-accent-text)",
          }}
        >
          {t.dealer.eyebrow}
        </div>
        <h1 className="font-display" style={{ fontSize: "1.65rem", color: "var(--c-strong)" }}>
          {t.dealer.title}
        </h1>
        <p style={{ margin: "4px 0 0", fontSize: "0.88rem", color: "var(--text-secondary)" }}>
          {u.dealer.subtitle}
        </p>
      </div>

      {error && !(replying && error === f.priceRequired && Number(price) > 0) && (
        <div role="alert" style={{ color: "#e06060", fontSize: "0.86rem" }}>
          {error}
        </div>
      )}

      <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
        {incomingAlerts.length === 0 && (
          <div className="empty-state">
            <div className="glass-panel empty-card">
              <span className="empty-card__icon" aria-hidden="true">
                <Inbox size={28} />
              </span>
              <p>{f.noIncoming}</p>
            </div>
          </div>
        )}
        {incomingAlerts.map((alert) => {
          const isReplying = replying?.id === alert.id;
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
                      : "rgba(var(--c-tint), 0.08)",
              }}
            >
              <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "10px" }}>
                <div>
                  <div style={{ display: "flex", alignItems: "center", gap: "8px", fontSize: "0.78rem", color: "#F6A75A", fontWeight: 700 }}>
                    <Radio size={14} />
                    <span>{fmt(u.dealer.wave, { n: alert.wave })} · {alert.urgency}</span>
                  </div>
                  <h2 className="font-display" style={{ fontSize: "1.2rem", color: "var(--c-strong)", marginTop: "4px" }}>
                    {alert.requesterUnit}
                  </h2>
                </div>

                {alert.distanceKm !== "—" && (
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.84rem", color: "var(--text-secondary)" }}>
                    <MapPin size={15} color="#F28C28" /> {alert.distanceKm} {t.dealer.away}
                  </span>
                )}
              </div>

              <div
                style={{
                  marginTop: "14px",
                  padding: "12px 14px",
                  borderRadius: "12px",
                  background: "rgba(var(--c-tint), 0.04)",
                  display: "flex",
                  justifyContent: "space-between",
                  flexWrap: "wrap",
                  gap: "10px",
                }}
              >
                <div>
                  <div style={{ fontSize: "0.74rem", color: "var(--text-muted)" }}>{t.dealer.needs}</div>
                  <div className="font-mono" style={{ fontWeight: 700, color: "var(--c-strong)" }}>
                    {alert.neededPart} × {alert.neededQty}
                  </div>
                </div>
                <div>
                  <div style={{ fontSize: "0.74rem", color: "var(--text-muted)" }}>
                    {alert.matchType === "Live" ? f.neededFor : `${t.dealer.yourStock} (${alert.matchType})`}
                  </div>
                  <div className="font-mono" style={{ fontWeight: 700, color: "var(--c-ok-text)" }}>
                    {alert.yourStockMatch}
                  </div>
                </div>
              </div>

              {alert.unlisted && ["pending", "no"].includes(alert.status) && <p className="ask-note">{u.dealer.ask}</p>}
              {alert.yourPart && (
                <div className="your-part">
                  <span>
                    {u.dealer.yourPart}: <b className="font-mono">{alert.yourPart}</b>
                  </span>
                  {alert.yourTier && <TierTag tier={alert.yourTier} />}
                  <Reasons forSupplier reasons={alert.reasons.filter((r) => r.effect)} />
                </div>
              )}

              {alert.status === "pending" && !isReplying && (
                <p style={{ margin: "14px 0 0", fontSize: "0.8rem", color: "var(--text-secondary)" }}>{f.checkShelf}</p>
              )}

              {alert.status === "pending" && !isReplying && (
                <div style={{ display: "flex", gap: "10px", flexWrap: "wrap", marginTop: "10px" }}>
                  <button type="button" onClick={() => setReplying({ id: alert.id, kind: "yes" })} className="btn-primary">
                    <Check size={16} />
                    <span>{t.dealer.yesBtn}</span>
                  </button>
                  {alert.neededQty > 1 && (
                  <button
                    type="button"
                    onClick={() => {
                      setPartialQty(Math.max(1, alert.neededQty - 1));
                      setReplying({ id: alert.id, kind: "partial" });
                    }}
                    className="btn-secondary"
                  >
                    <Clock size={16} />
                    <span>{t.dealer.partialBtn}</span>
                  </button>
                  )}
                  <button
                    type="button"
                    disabled={busy}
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
                          background: mode === m ? "var(--brand-accent)" : "rgba(var(--c-tint), 0.08)",
                          color: mode === m ? "#0B1428" : "var(--c-strong)",
                        }}
                      >
                        {m === "sell" ? f.sellMode : f.lendMode}
                      </button>
                    ))}
                  </div>

                  {replying.kind === "partial" && (
                    <label style={{ display: "block", fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                      {f.partialQtyLabel}
                      <input
                        type="number"
                        min={1}
                        max={alert.neededQty - 1}
                        value={partialQty}
                        onChange={(e) => setPartialQty(Number(e.target.value))}
                        style={{ display: "block", marginTop: "6px", width: "160px", padding: "10px 12px", borderRadius: "10px", background: "var(--c-field)", border: "1px solid rgba(var(--c-tint), 0.16)", color: "var(--c-strong)" }}
                      />
                    </label>
                  )}

                  {mode === "sell" ? (
                    <div>
                      <label style={{ display: "block", fontSize: "0.78rem", color: "var(--text-secondary)", marginBottom: "6px" }}>
                        {t.dealer.sellLabel}
                      </label>
                      <input
                        type="number"
                        value={price}
                        onChange={(e) => setPrice(e.target.value)}
                        style={{
                          width: "160px",
                          padding: "10px 12px",
                          borderRadius: "10px",
                          background: "var(--c-field)",
                          border: "1px solid rgba(var(--c-tint), 0.16)",
                          color: "var(--c-strong)",
                        }}
                        disabled={priceLater}
                      />
                      <label className="check-line">
                        <input type="checkbox" checked={priceLater} onChange={(e) => setPriceLater(e.target.checked)} />
                        {u.dealer.priceLater}
                      </label>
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
                          background: "var(--c-field)",
                          border: "1px solid rgba(var(--c-tint), 0.16)",
                          color: "var(--c-strong)",
                        }}
                      />
                      <label style={{ display: "block", fontSize: "0.78rem", color: "var(--text-secondary)", marginTop: "12px" }}>
                        {f.fallbackPriceLabel}
                        <input
                          type="number"
                          min={0}
                          value={price}
                          onChange={(e) => setPrice(e.target.value)}
                          style={{ display: "block", marginTop: "6px", width: "160px", padding: "10px 12px", borderRadius: "10px", background: "var(--c-field)", border: "1px solid rgba(var(--c-tint), 0.16)", color: "var(--c-strong)" }}
                        />
                      </label>
                    </div>
                  )}

                  <div style={{ display: "flex", gap: "10px" }}>
                    <button type="button" disabled={busy} onClick={() => handleConfirmReply(alert.id, replying.kind)} className="btn-primary">
                      {replying.kind === "partial" ? f.sendReply : t.dealer.confirmOffer}
                    </button>
                    <button type="button" onClick={() => setReplying(null)} className="btn-secondary">
                      {t.dealer.cancel}
                    </button>
                  </div>
                </div>
              )}

              {alert.canChange && !isReplying && (
                <button type="button" className="btn-secondary change-mind" onClick={() => setReplying({ id: alert.id, kind: "yes" })}>
                  <Check size={16} />
                  <span>{u.dealer.changeMind}</span>
                </button>
              )}

              {alert.status !== "pending" && (
                <div
                  style={{
                    marginTop: "14px",
                    fontSize: "0.86rem",
                    fontWeight: 700,
                    color: alert.status === "yes" ? "var(--c-ok-text)" : "var(--text-muted)",
                  }}
                >
                  {alert.status === "expired"
                    ? f.closedAlert
                    : `${t.dealer.responseSent}: ${
                        alert.status === "no" ? t.dealer.noBtn : alert.offeredTerms || (alert.status === "partial" ? t.dealer.partialBtn : t.dealer.yesBtn)
                      }`}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </div>
  );
}

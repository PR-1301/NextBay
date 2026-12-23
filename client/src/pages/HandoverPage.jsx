import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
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
import { fmt, formatINR } from "../lib/format";

function HandoverList({ handovers, activeId, onSelect, f }) {
  const label = { awaiting_pickup: f.statusAwaiting, handed_over: f.statusHandedOver, line_running: f.statusRunning };
  return (
    <div className="glass-panel" style={{ borderRadius: "22px", padding: "18px" }}>
      <h3 className="font-display" style={{ fontSize: "1.05rem", color: "var(--c-strong)", marginBottom: "10px" }}>
        {f.otherHandovers}
      </h3>
      <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
        {handovers.map((h) => (
          <button
            key={h.id}
            type="button"
            onClick={() => onSelect(h.id)}
            className="btn-secondary"
            style={{
              justifyContent: "space-between",
              textAlign: "left",
              borderColor: h.id === activeId ? "var(--brand-accent)" : undefined,
            }}
          >
            <span>
              {h.partName} × {h.quantity} · {h.role === "holder" ? h.requester.unitName : h.holder.unitName}
            </span>
            <span style={{ fontSize: "0.75rem", opacity: 0.8 }}>{label[h.status] || h.status}</span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function HandoverPage() {
  const {
    user,
    authMode,
    activeHandover,
    handovers,
    selectHandover,
    acceptOffer,
    verifyPickupCode,
    regeneratePickupCode,
    cancelHandover,
    markLineRunning,
    clusterStats,
    t,
  } = useApp();
  const navigate = useNavigate();
  const f = t.flow;
  const u = t.up.handover;

  const [codeInput, setCodeInput] = useState("");
  const [errorMsg, setErrorMsg] = useState("");
  const [busy, setBusy] = useState(false);

  const run = async (action) => {
    setErrorMsg("");
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setErrorMsg(err?.message || f.genericError);
    } finally {
      setBusy(false);
    }
  };

  if (!activeHandover) {
    return (
      <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", gap: "16px", width: "100%", maxWidth: "540px", minHeight: "calc(100svh - 190px)", margin: "0 auto" }}>
        <div className="glass-panel" style={{ borderRadius: "22px", padding: "32px", textAlign: "center" }}>
          <ShieldCheck size={34} color="#55B9EF" style={{ display: "block", margin: "0 auto 10px" }} />
          <h2 className="font-display" style={{ fontSize: "1.35rem", color: "var(--c-strong)" }}>
            {t.handover.noActiveTitle}
          </h2>
          <p style={{ color: "var(--text-secondary)", fontSize: "0.9rem", margin: "8px 0 20px" }}>
            {t.handover.noActiveDesc}
          </p>
          <div style={{ display: "flex", justifyContent: "center", gap: "10px", flexWrap: "wrap" }}>
            <button type="button" onClick={() => navigate(user?.role === "dealer" ? "/app/requests" : "/app/line-down")} className="btn-primary">
              {user?.role === "dealer" ? t.appNav.requests : t.handover.openLineDown}
            </button>
            {authMode === "demo" && (
              <button type="button" onClick={() => acceptOffer(MOCK_HOLDERS[0])} className="btn-secondary">
                {t.handover.loadSample}
              </button>
            )}
          </div>
        </div>
        {handovers.length > 0 && (
          <HandoverList handovers={handovers} activeId={null} onSelect={selectHandover} f={f} />
        )}
      </div>
    );
  }

  const demo = authMode === "demo";
  const isHolder = activeHandover.role === "holder";
  const misfit = activeHandover.partFit === "no";
  const other = isHolder ? activeHandover.requester : activeHandover.holder;
  const hasLocation = activeHandover.holder.lat != null && activeHandover.holder.lng != null;

  const handleVerify = async (e) => {
    e.preventDefault();
    // A second click while the first is in flight would use up another of the three attempts.
    if (busy) return;
    setErrorMsg("");
    setBusy(true);
    try {
      const res = await verifyPickupCode(codeInput.trim());
      if (!res.ok) {
        setErrorMsg(res.error || fmt(f.incorrectDemo, { n: res.attempts }));
      } else {
        setCodeInput("");
      }
    } finally {
      setBusy(false);
    }
  };

  const handleNewCode = () => {
    if (activeHandover.pickupCode && !window.confirm(f.confirmNewCode)) return;
    run(regeneratePickupCode);
  };

  const handleCancel = () => {
    if (!window.confirm(isHolder ? f.confirmCancelHandoverHolder : f.confirmCancelHandover)) return;
    run(cancelHandover);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px", maxWidth: "740px" }}>
      <div>
        <div style={{ fontSize: "0.72rem", fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--c-accent-text)" }}>
          {t.handover.eyebrow} · {isHolder ? f.youAreHolder : f.youAreRequester}
        </div>
        <h1 className="font-display" style={{ fontSize: "1.65rem", color: "var(--c-strong)" }}>
          {activeHandover.partName} × {activeHandover.quantity}
        </h1>
      </div>

      <div className="glass-panel" style={{ borderRadius: "22px", padding: "22px" }}>
        <div style={{ display: "flex", justifyContent: "space-between", flexWrap: "wrap", gap: "16px", alignItems: "center" }}>
          <div>
            <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
              {isHolder ? f.requesterUnit : t.handover.holderUnit}
            </div>
            <div className="font-display" style={{ fontSize: "1.2rem", color: "var(--c-strong)" }}>
              {other.unitName}
            </div>
            <div style={{ display: "flex", flexDirection: "column", gap: "4px", marginTop: "8px", fontSize: "0.86rem", color: "var(--text-secondary)" }}>
              {activeHandover.terms?.type === "sell" && (
                <span>
                  {u.price}: <b>{activeHandover.terms.price ? formatINR(activeHandover.terms.price) : t.up.priceLater}</b>
                </span>
              )}
              {activeHandover.terms?.type === "lend" && (
                <span>
                  {fmt(f.termsLend, { days: activeHandover.terms.returnDays ?? 7 })}
                  {activeHandover.terms.price ? fmt(t.up.ifKept, { price: activeHandover.terms.price }) : ""}
                </span>
              )}
              {other.address && (
                <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <MapPin size={14} color="#F28C28" /> {other.address}
                </span>
              )}
              {other.phone && (
                <span style={{ display: "flex", alignItems: "center", gap: "6px" }}>
                  <Phone size={14} color="#55B9EF" /> {other.phone}
                </span>
              )}
            </div>
          </div>

          {!isHolder && activeHandover.status === "awaiting_pickup" && (
            <div
              style={{
                padding: "14px 20px",
                borderRadius: "16px",
                background: "rgba(85, 185, 239, 0.1)",
                border: "1px solid rgba(85, 185, 239, 0.35)",
                textAlign: "center",
                maxWidth: "280px",
              }}
            >
              <div style={{ fontSize: "0.7rem", textTransform: "uppercase", letterSpacing: "0.12em", color: "var(--c-accent-text)", fontWeight: 700 }}>
                {t.handover.pickupCode}
              </div>
              <div className="font-mono" data-testid="pickup-code" style={{ fontSize: "2rem", fontWeight: 700, color: "var(--c-strong)", letterSpacing: "0.18em" }}>
                {activeHandover.pickupCode || "••••"}
              </div>
              <p style={{ fontSize: "0.74rem", color: "var(--text-secondary)", margin: "6px 0 10px" }}>
                {activeHandover.pickupCode ? f.codeHint : f.codeHidden}
              </p>
              <button type="button" disabled={busy} onClick={handleNewCode} className="btn-secondary" style={{ fontSize: "0.78rem" }}>
                {f.newCode}
              </button>
            </div>
          )}
        </div>

        <div style={{ marginTop: "16px", display: "flex", gap: "10px", flexWrap: "wrap" }}>
          {!isHolder && hasLocation && (
            <a
              href={`https://www.openstreetmap.org/?mlat=${activeHandover.holder.lat}&mlon=${activeHandover.holder.lng}#map=16/${activeHandover.holder.lat}/${activeHandover.holder.lng}`}
              target="_blank"
              rel="noreferrer"
              className="btn-secondary"
            >
              <Navigation size={15} />
              <span>{t.handover.navigate}</span>
            </a>
          )}
          {activeHandover.status === "awaiting_pickup" && (
            <button type="button" disabled={busy} onClick={handleCancel} className="btn-secondary">
              {f.cancelHandover}
            </button>
          )}
        </div>
      </div>

      {errorMsg && (
        <div role="alert" style={{ fontSize: "0.86rem", color: "#e06060" }}>
          {errorMsg}
        </div>
      )}

      {activeHandover.status === "awaiting_pickup" && (isHolder || demo) && (
        <form onSubmit={handleVerify} className="glass-panel" style={{ borderRadius: "22px", padding: "22px" }}>
          <h3 className="font-display" style={{ fontSize: "1.15rem", color: "var(--c-strong)", marginBottom: "6px" }}>
            {t.handover.gateTitle}
          </h3>
          <p style={{ fontSize: "0.86rem", color: "var(--text-secondary)", margin: "0 0 14px" }}>
            {f.holderGate}
          </p>
          <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
            <input
              type="text"
              inputMode="numeric"
              maxLength={4}
              value={codeInput}
              onChange={(e) => setCodeInput(e.target.value.replace(/\D/g, ""))}
              aria-label={t.handover.enterCode}
              placeholder={t.handover.enterCode}
              className="font-mono"
              style={{
                width: "180px",
                padding: "12px 14px",
                borderRadius: "12px",
                background: "rgba(var(--c-tint), 0.05)",
                border: "1px solid rgba(var(--c-tint), 0.16)",
                color: "var(--c-strong)",
                fontSize: "1.1rem",
                letterSpacing: "0.2em",
                textAlign: "center",
              }}
            />
            <button type="submit" disabled={busy || codeInput.length !== 4} className="btn-primary">
              <ShieldCheck size={17} />
              <span>{t.handover.confirmHandover}</span>
            </button>
          </div>
        </form>
      )}

      {activeHandover.status === "handed_over" && isHolder && (
        <div className="glass-panel" style={{ borderRadius: "22px", padding: "22px", color: "var(--text-secondary)" }}>
          {f.waitingForRequester}
        </div>
      )}

      {activeHandover.status === "handed_over" && !isHolder && (
        <div
          className="glass-panel"
          style={{
            borderRadius: "22px",
            padding: "24px",
            borderColor: "rgba(81, 189, 131, 0.35)",
            textAlign: "center",
          }}
        >
          <div style={{ fontSize: "0.84rem", color: "var(--c-ok-text)", fontWeight: 700, marginBottom: "8px" }}>
            {t.handover.handedOverBadge}
          </div>
          <h3 className="font-display" style={{ fontSize: "1.35rem", color: "var(--c-strong)", marginBottom: "16px" }}>
            {t.handover.fittedPrompt}
          </h3>
          <div style={{ display: "flex", justifyContent: "center", gap: "12px", flexWrap: "wrap" }}>
            <button
              type="button"
              disabled={busy}
              onClick={() => run(() => markLineRunning(true))}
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
            <button type="button" disabled={busy} onClick={() => run(() => markLineRunning(false))} className="btn-secondary">
              {t.handover.solvedAnotherWay}
            </button>
            <button type="button" disabled={busy} onClick={() => run(() => markLineRunning(false, "no"))} className="btn-secondary">
              {u.notFit}
            </button>
          </div>
          <p style={{ margin: "12px 0 0", fontSize: "0.78rem", color: "var(--text-secondary)" }}>{u.notFitHelp}</p>
        </div>
      )}

      {/* Step C: Downtime Summary + Cluster Totals */}
      {activeHandover.status === "line_running" && (
        <div
          className="glass-panel"
          style={{
            borderRadius: "22px",
            padding: "24px",
            background: `color-mix(in srgb, ${misfit ? "#f59e0b" : "#51bd83"} 12%, var(--c-field))`,
            border: `1px solid ${misfit ? "rgba(245, 158, 11, 0.38)" : "rgba(81, 189, 131, 0.38)"}`,
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "10px", color: misfit ? "var(--c-strong)" : "var(--c-ok-text)", fontWeight: 700 }}>
            {misfit ? <AlertTriangle size={20} color="#f59e0b" /> : <CheckCircle2 size={20} />}
            <span>{misfit ? u.notFitClosed : activeHandover.partFit === "other" ? t.handover.solvedAnotherWay : t.handover.runningBadge}</span>
          </div>
          {misfit ? (
            <>
              <p style={{ margin: "8px 0 14px", color: "var(--text-secondary)" }}>{u.notFitNext}</p>
              {!isHolder && (
                <button type="button" className="btn-primary" onClick={() => navigate("/app/line-down")}>
                  {u.searchAgain}
                </button>
              )}
            </>
          ) : (
            <h3 className="font-display" style={{ fontSize: "1.5rem", color: "var(--c-strong)", marginTop: "8px" }}>
              {t.handover.lineDownFor} {activeHandover.downtimeMin ?? "—"} {t.handover.minPartFrom}{" "}
              {activeHandover.holder.unitName}
            </h3>
          )}

          {activeHandover.costSaved > 0 ? (
            <div className="saved-box">
              <small>{u.saved}</small>
              <b className="font-display">{formatINR(Math.round(activeHandover.costSaved))}</b>
              <span>{u.savedHow}</span>
            </div>
          ) : (
            !misfit && !isHolder && activeHandover.usualWaitMin == null && <p className="saved-none">{u.savedNone}</p>
          )}

          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(150px, 1fr))",
              gap: "12px",
              marginTop: "18px",
              paddingTop: "16px",
              borderTop: "1px solid rgba(var(--c-tint), 0.1)",
            }}
          >
            <div>
              <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "4px" }}>
                <TrendingUp size={13} /> {t.handover.clusterSolved}
              </div>
              <div className="font-display" style={{ fontSize: "1.35rem", fontWeight: 700, color: "var(--c-strong)" }}>
                {clusterStats.breakdownsSolved}
              </div>
            </div>
            <div>
              <div style={{ fontSize: "0.75rem", color: "var(--text-muted)", display: "flex", alignItems: "center", gap: "4px" }}>
                <Clock size={13} /> {t.handover.medianDowntime}
              </div>
              <div className="font-display" style={{ fontSize: "1.35rem", fontWeight: 700, color: "var(--c-strong)" }}>
                {clusterStats.breakdownsSolved > 0 ? `${clusterStats.medianDowntimeMin} min` : "—"}
              </div>
            </div>
            <div>
              <div style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>{t.handover.clusterFillRate}</div>
              <div className="font-display" style={{ fontSize: "1.35rem", fontWeight: 700, color: "var(--c-strong)" }}>
                {clusterStats.breakdownsSolved > 0 ? `${clusterStats.clusterFillRate}%` : "—"}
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

      {handovers.length > 1 && (
        <HandoverList handovers={handovers} activeId={activeHandover.id} onSelect={selectHandover} f={f} />
      )}
    </div>
  );
}

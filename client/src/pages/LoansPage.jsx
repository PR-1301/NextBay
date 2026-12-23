import { CountUp } from "../components/CountUp";
import { useEffect, useState } from "react";
import { AlertTriangle, Award, Banknote, Check, ShieldCheck, X, HandCoins, Handshake } from "lucide-react";
import { useApp } from "../context/useApp";

export function LoansPage() {
  const { user, loans, returnLoan, settleLoan, disputeLoan, t } = useApp();
  const f = t.flow;
  const [tab, setTab] = useState("borrowed");
  const [payingLoan, setPayingLoan] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  const filtered = loans.filter((l) => l.direction === tab);

  const statusColor = (status) => {
    if (status === "Settled") return "#51BD83";
    if (status === "Overdue") return "#EF5A5A";
    if (status === "Due soon") return "#f59e0b";
    return "#55B9EF";
  };

  const run = async (action) => {
    setError("");
    setBusy(true);
    try {
      await action();
    } catch (err) {
      setError(err?.message || f.genericError);
    } finally {
      setBusy(false);
    }
  };

  // Escape closes the payment dialog
  useEffect(() => {
    if (!payingLoan) return;
    const onKey = (e) => e.key === "Escape" && setPayingLoan(null);
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [payingLoan]);

  const handleMarkReturned = (id) => run(() => returnLoan(id));

  const handleConfirmPayment = () => {
    if (!payingLoan) return;
    const target = payingLoan;
    setPayingLoan(null);
    run(() => settleLoan(target.id, { amountPaid: (target.agreedPrice || 0) + (target.lendingFee || 0) }));
  };

  const handleDispute = (id) => {
    const reason = window.prompt(f.disputePrompt)?.trim();
    if (reason) run(() => disputeLoan(id, reason));
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "14px" }}>
        <div>
          <h1 className="font-display" style={{ fontSize: "1.65rem", color: "var(--c-strong)" }}>
            {t.loans.title}
          </h1>
          <p style={{ margin: "4px 0 0", fontSize: "0.88rem", color: "var(--text-secondary)" }}>
            {t.loans.subtitle}
          </p>
        </div>

        <div
          className="glass-panel"
          style={{
            borderRadius: "16px",
            padding: "12px 18px",
            display: "flex",
            alignItems: "center",
            gap: "18px",
          }}
        >
          <div>
            <div style={{ fontSize: "0.7rem", textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-muted)" }}>
              {t.loans.credits}
            </div>
            <div className="font-display" style={{ fontSize: "1.2rem", fontWeight: 700, color: "#F28C28", display: "flex", alignItems: "center", gap: "6px" }}>
              <Award size={17} /> <CountUp value={user?.unit?.credits ?? 0} />
            </div>
          </div>
          <div style={{ width: "1px", height: "32px", background: "rgba(var(--c-tint), 0.1)" }} />
          <div>
            <div style={{ fontSize: "0.7rem", textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-muted)" }}>
              {t.loans.trustScore}
            </div>
            <div className="font-display" style={{ fontSize: "1.2rem", fontWeight: 700, color: "#51BD83", display: "flex", alignItems: "center", gap: "6px" }}>
              <ShieldCheck size={17} /> {user?.unit?.trustScore == null ? "—" : <CountUp value={user.unit.trustScore} />}/100
            </div>
          </div>
        </div>
      </div>

      <div
        style={{
          display: "inline-flex",
          padding: "4px",
          borderRadius: "12px",
          background: "rgba(var(--c-tint), 0.05)",
          border: "1px solid rgba(var(--c-tint), 0.1)",
          alignSelf: "flex-start",
        }}
      >
        {[
          { id: "borrowed", label: t.loans.borrowed },
          { id: "lent", label: t.loans.lent },
        ].map((item) => (
          <button
            key={item.id}
            type="button"
            onClick={() => setTab(item.id)}
            style={{
              padding: "8px 18px",
              borderRadius: "9px",
              border: "none",
              cursor: "pointer",
              fontWeight: 600,
              fontSize: "0.88rem",
              background: tab === item.id ? "var(--brand-primary)" : "transparent",
              color: tab === item.id ? "#0B1428" : "var(--text-secondary)",
            }}
          >
            {item.label}
          </button>
        ))}
      </div>

      {error && (
        <div role="alert" style={{ color: "#e06060", fontSize: "0.86rem" }}>
          {error}
        </div>
      )}
      {filtered.length === 0 && (
        <div className="empty-state">
          <div className="glass-panel empty-card">
            <span className="empty-card__icon" aria-hidden="true">
              {tab === "borrowed" ? <HandCoins size={28} /> : <Handshake size={28} />}
            </span>
            <p>{f.noLoans}</p>
          </div>
        </div>
      )}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "14px" }}>
        {filtered.map((loan) => (
          <div key={loan.id} className="glass-panel" style={{ borderRadius: "18px", padding: "18px", display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
              <div>
                <div className="font-mono" style={{ fontWeight: 700, color: "var(--c-strong)", fontSize: "0.98rem" }}>
                  {loan.partName} × {loan.quantity}
                </div>
                <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)", marginTop: "2px" }}>
                  {loan.otherUnit}
                </div>
              </div>
              <span style={{ fontSize: "0.75rem", fontWeight: 700, color: statusColor(loan.status) }}>
                {f.loanStatus[loan.status] || loan.status}
              </span>
            </div>

            <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
              {loan.status === "Settled"
                ? `${t.loans.settledIssued} ${loan.dateIssued}`
                : loan.daysLeft < 0
                  ? `${Math.abs(loan.daysLeft)} ${loan.type === "sell" ? f.daysOverduePay : t.loans.overdueSuffix}`
                  : `${loan.daysLeft} ${loan.type === "sell" ? f.daysToPay : t.loans.daysLeftSuffix}`}
            </div>

            {loan.disputeReason && loan.status !== "Settled" && (
              <div style={{ fontSize: "0.8rem", color: "#f59e0b" }}>
                {f.disputed}: {loan.disputeReason}
              </div>
            )}

            {loan.status !== "Settled" && (
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", paddingTop: "8px", borderTop: "1px solid rgba(var(--c-tint), 0.07)" }}>
                {tab === "borrowed" ? (
                  <span style={{ fontSize: "0.78rem", color: "var(--text-secondary)" }}>
                    {loan.type === "sell" ? f.borrowerPayHint : f.borrowerReturnHint}
                  </span>
                ) : (
                  <>
                    {loan.type !== "sell" && (
                      <button
                        type="button"
                        disabled={busy}
                        onClick={() => handleMarkReturned(loan.id)}
                        className="btn-primary"
                        style={{ padding: "8px 14px", fontSize: "0.8rem" }}
                      >
                        <Check size={14} />
                        <span>{t.loans.confirmReceipt}</span>
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => setPayingLoan(loan)}
                      className={loan.type === "sell" ? "btn-primary" : "btn-secondary"}
                      style={{ padding: "8px 14px", fontSize: "0.8rem" }}
                    >
                      <Banknote size={14} />
                      <span>{f.paymentReceived}</span>
                    </button>
                  </>
                )}
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => handleDispute(loan.id)}
                  className="btn-secondary"
                  style={{ padding: "8px 12px", fontSize: "0.8rem" }}
                >
                  <AlertTriangle size={14} color="#f59e0b" />
                  <span>{t.loans.dispute}</span>
                </button>
              </div>
            )}
          </div>
        ))}
      </div>

      {payingLoan && (
        <div
          style={{
            position: "fixed",
            inset: 0,
            zIndex: 80,
            background: "rgba(3, 5, 12, 0.8)",
            backdropFilter: "blur(12px)",
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            padding: "16px",
          }}
        >
          <div className="glass-panel modal-pop" role="dialog" aria-modal="true" aria-label={f.paymentReceived} style={{ width: "100%", maxWidth: "420px", borderRadius: "22px", padding: "24px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
              <h3 className="font-display" style={{ fontSize: "1.2rem", color: "var(--c-strong)" }}>
                {f.paymentReceived}
              </h3>
              <button
                type="button"
                onClick={() => setPayingLoan(null)}
                aria-label={f.closeDialog}
                autoFocus
                className="btn-secondary"
                style={{ width: "32px", height: "32px", padding: 0, borderRadius: "9999px" }}
              >
                <X size={15} />
              </button>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "0.9rem", marginBottom: "18px" }}>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "var(--text-secondary)" }}>{t.loans.agreedPrice}</span>
                <span className="font-mono">₹{payingLoan.agreedPrice}</span>
              </div>
              <div style={{ display: "flex", justifyContent: "space-between" }}>
                <span style={{ color: "var(--text-secondary)" }}>{t.loans.lendingFee}</span>
                <span className="font-mono">₹{payingLoan.lendingFee}</span>
              </div>
              <div
                style={{
                  display: "flex",
                  justifyContent: "space-between",
                  paddingTop: "10px",
                  borderTop: "1px solid rgba(var(--c-tint), 0.1)",
                  fontWeight: 700,
                  color: "var(--c-strong)",
                }}
              >
                <span>{t.loans.totalPayable}</span>
                <span className="font-mono" style={{ color: "var(--c-accent-text)" }}>
                  ₹{payingLoan.agreedPrice + payingLoan.lendingFee}
                </span>
              </div>
            </div>

            <button type="button" onClick={handleConfirmPayment} className="btn-primary" style={{ width: "100%" }}>
              <Banknote size={17} />
              <span>{f.confirmPaymentReceived}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

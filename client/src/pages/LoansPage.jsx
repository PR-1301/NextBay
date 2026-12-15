import { useState } from "react";
import { AlertTriangle, Award, Banknote, Check, ShieldCheck, X } from "lucide-react";
import { useApp } from "../context/useApp";

export function LoansPage() {
  const { user, loans, setLoans, returnLoan, settleLoan, t } = useApp();
  const [tab, setTab] = useState("borrowed");
  const [payingLoan, setPayingLoan] = useState(null);

  const filtered = loans.filter((l) => l.direction === tab);

  const statusColor = (status) => {
    if (status === "Settled") return "#51BD83";
    if (status === "Overdue") return "#EF5A5A";
    if (status === "Due soon") return "#f59e0b";
    return "#55B9EF";
  };

  const handleMarkReturned = async (id) => {
    setLoans((prev) =>
      prev.map((l) => (l.id === id ? { ...l, status: "Settled", daysLeft: 0 } : l))
    );
    await returnLoan(id);
  };

  const handleConfirmPayment = async () => {
    if (!payingLoan) return;
    const targetId = payingLoan.id;
    const amountPaid = (payingLoan.agreedPrice || 0) + (payingLoan.lendingFee || 0);
    setLoans((prev) =>
      prev.map((l) => (l.id === targetId ? { ...l, status: "Settled", daysLeft: 0 } : l))
    );
    setPayingLoan(null);
    await settleLoan(targetId, { amountPaid });
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "14px" }}>
        <div>
          <h1 className="font-display" style={{ fontSize: "1.65rem", color: "#fff" }}>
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
              <Award size={17} /> {user?.unit?.credits || 420}
            </div>
          </div>
          <div style={{ width: "1px", height: "32px", background: "rgba(255,255,255,0.1)" }} />
          <div>
            <div style={{ fontSize: "0.7rem", textTransform: "uppercase", letterSpacing: "0.1em", color: "var(--text-muted)" }}>
              {t.loans.trustScore}
            </div>
            <div className="font-display" style={{ fontSize: "1.2rem", fontWeight: 700, color: "#51BD83", display: "flex", alignItems: "center", gap: "6px" }}>
              <ShieldCheck size={17} /> {user?.unit?.trustScore || 92}/100
            </div>
          </div>
        </div>
      </div>

      <div
        style={{
          display: "inline-flex",
          padding: "4px",
          borderRadius: "12px",
          background: "rgba(255,255,255,0.05)",
          border: "1px solid rgba(255,255,255,0.1)",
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

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(300px, 1fr))", gap: "14px" }}>
        {filtered.map((loan) => (
          <div key={loan.id} className="glass-panel" style={{ borderRadius: "18px", padding: "18px", display: "flex", flexDirection: "column", gap: "12px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
              <div>
                <div className="font-mono" style={{ fontWeight: 700, color: "#fff", fontSize: "0.98rem" }}>
                  {loan.partName} × {loan.quantity}
                </div>
                <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)", marginTop: "2px" }}>
                  {loan.otherUnit}
                </div>
              </div>
              <span style={{ fontSize: "0.75rem", fontWeight: 700, color: statusColor(loan.status) }}>
                {loan.status}
              </span>
            </div>

            <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>
              {loan.status === "Settled"
                ? `${t.loans.settledIssued} ${loan.dateIssued}`
                : loan.daysLeft < 0
                  ? `${Math.abs(loan.daysLeft)} ${t.loans.overdueSuffix}`
                  : `${loan.daysLeft} ${t.loans.daysLeftSuffix}`}
            </div>

            {loan.status !== "Settled" && (
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", paddingTop: "8px", borderTop: "1px solid rgba(255,255,255,0.07)" }}>
                {tab === "borrowed" ? (
                  <>
                    <button
                      type="button"
                      onClick={() => handleMarkReturned(loan.id)}
                      className="btn-secondary"
                      style={{ padding: "8px 12px", fontSize: "0.8rem" }}
                    >
                      <Check size={14} color="#51BD83" />
                      <span>{t.loans.markReturned}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setPayingLoan(loan)}
                      className="btn-primary"
                      style={{ padding: "8px 14px", fontSize: "0.8rem" }}
                    >
                      <Banknote size={14} />
                      <span>{t.loans.payInstead}</span>
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => handleMarkReturned(loan.id)}
                      className="btn-primary"
                      style={{ padding: "8px 14px", fontSize: "0.8rem" }}
                    >
                      <Check size={14} />
                      <span>{t.loans.confirmReceipt}</span>
                    </button>
                    <button
                      type="button"
                      className="btn-secondary"
                      style={{ padding: "8px 12px", fontSize: "0.8rem" }}
                    >
                      <AlertTriangle size={14} color="#f59e0b" />
                      <span>{t.loans.dispute}</span>
                    </button>
                  </>
                )}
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
          <div className="glass-panel modal-pop" style={{ width: "100%", maxWidth: "420px", borderRadius: "22px", padding: "24px" }}>
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "14px" }}>
              <h3 className="font-display" style={{ fontSize: "1.2rem", color: "#fff" }}>
                {t.loans.payModalTitle}
              </h3>
              <button
                type="button"
                onClick={() => setPayingLoan(null)}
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
                  borderTop: "1px solid rgba(255,255,255,0.1)",
                  fontWeight: 700,
                  color: "#fff",
                }}
              >
                <span>{t.loans.totalPayable}</span>
                <span className="font-mono" style={{ color: "var(--brand-accent)" }}>
                  ₹{payingLoan.agreedPrice + payingLoan.lendingFee}
                </span>
              </div>
            </div>

            <button type="button" onClick={handleConfirmPayment} className="btn-primary" style={{ width: "100%" }}>
              <Banknote size={17} />
              <span>{t.loans.confirmDemoPay}</span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
}

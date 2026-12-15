import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  Check,
  Clock,
  Info,
  MapPin,
  Radio,
  ShieldCheck,
  Wrench,
} from "lucide-react";
import { LeafletMap } from "../components/LeafletMap";
import { useApp } from "../context/useApp";

export function LineDownPage() {
  const {
    user,
    authMode,
    t,
    stock,
    activeRequest,
    startLineDown,
    waveState,
    launchWaveAlerts,
    simulateHolderYes,
    acceptOffer,
  } = useApp();
  const navigate = useNavigate();

  const [view, setView] = useState(activeRequest ? "matches" : "trigger"); // 'trigger' | 'describe' | 'matching' | 'matches'
  const [inputMode, setInputMode] = useState("type"); // 'type' | 'photo'
  const [queryText, setQueryText] = useState("6205 bearing");
  const [qty, setQty] = useState(1);
  const [machine, setMachine] = useState(user?.unit?.machines?.[0] || "Lathe Line 2");
  const [selectedHolderId, setSelectedHolderId] = useState(
    () => activeRequest?.holders?.[0]?.id || "h-1"
  );
  const [checkedIds, setCheckedIds] = useState(() =>
    (activeRequest?.holders || []).length > 0
      ? activeRequest.holders.slice(0, 3).map((h) => h.id)
      : ["h-1", "h-2", "h-3"]
  );
  const [countdown, setCountdown] = useState(298);

  // Check if unit already has matching part in own stock
  const ownStockMatch =
    activeRequest?.ownStockMatch ||
    stock.find(
      (s) =>
        s.quantity > 0 &&
        (s.cleanedName.toLowerCase().includes(queryText.toLowerCase().split(" ")[0]) ||
          (s.partKey?.code || "").toLowerCase().includes(queryText.toLowerCase().split(" ")[0]))
    );

  useEffect(() => {
    if (!waveState.active || waveState.winningHolder) return;
    const timer = setInterval(() => {
      setCountdown((c) => (c > 0 ? c - 1 : 0));
    }, 1000);
    return () => clearInterval(timer);
  }, [waveState.active, waveState.winningHolder]);

  const formatSec = (s) => {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
  };

  const handleConfirmPart = async (e) => {
    e.preventDefault();
    setView("matching");
    try {
      const [req] = await Promise.all([
        startLineDown({
          rawQuery: queryText,
          quantity: qty,
          machine,
        }),
        new Promise((resolve) => setTimeout(resolve, 650)),
      ]);
      const nextHolders = req?.holders || [];
      if (nextHolders.length > 0) {
        setSelectedHolderId(nextHolders[0].id);
        setCheckedIds(nextHolders.slice(0, 3).map((h) => h.id));
      } else {
        setSelectedHolderId(null);
        setCheckedIds([]);
      }
      setView("matches");
    } catch {
      setView("describe");
    }
  };

  const handleAcceptWinner = async (holder) => {
    try {
      await acceptOffer(holder);
      navigate("/app/handover");
    } catch {
      /* keep user on matches view if acceptOffer fails */
    }
  };

  if (view === "trigger") {
    return (
      <div
        style={{
          minHeight: "calc(100dvh - 180px)",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          gap: "24px",
        }}
      >
        <div>
          <h1 className="font-display" style={{ fontSize: "clamp(1.65rem, 3vw, 2.2rem)", color: "#fff" }}>
            {t.lineDown.title}
          </h1>
          <p style={{ color: "var(--text-secondary)", maxWidth: "420px", margin: "8px auto 0" }}>
            {t.lineDown.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setView("describe")}
          className="btn-line-down"
          style={{
            width: "210px",
            height: "210px",
            borderRadius: "9999px",
            border: "2px solid rgba(255,255,255,0.28)",
            background: "radial-gradient(circle at 35% 30%, #F48A8A 0%, #EF5A5A 48%, #b91c1c 100%)",
            color: "#ffffff",
            cursor: "pointer",
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            gap: "10px",
            transition: "transform 0.2s ease",
          }}
        >
          <AlertTriangle size={44} strokeWidth={2} />
          <span className="font-display" style={{ fontSize: "1.45rem", fontWeight: 700, letterSpacing: "0.06em" }}>
            {t.lineDown.button}
          </span>
          <span style={{ fontSize: "0.75rem", opacity: 0.88 }}>{t.lineDown.buttonSub}</span>
        </button>
      </div>
    );
  }

  if (view === "describe") {
    return (
      <div className="glass-panel" style={{ borderRadius: "24px", padding: "clamp(20px, 4vw, 32px)", maxWidth: "680px" }}>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginBottom: "20px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
            <span
              style={{
                width: "10px",
                height: "10px",
                borderRadius: "9999px",
                background: "#EF5A5A",
                boxShadow: "0 0 12px #EF5A5A",
              }}
            />
            <h2 className="font-display" style={{ fontSize: "1.35rem", color: "#fff" }}>
              {t.lineDown.describeTitle}
            </h2>
          </div>
          <span className="font-mono" style={{ fontSize: "0.8rem", color: "#F48A8A" }}>
            {t.lineDown.timerRunning}
          </span>
        </div>

        {/* Mode Tabs */}
        <div
          style={{
            display: "inline-flex",
            padding: "4px",
            borderRadius: "12px",
            background: "rgba(255,255,255,0.05)",
            border: "1px solid rgba(255,255,255,0.1)",
            marginBottom: "18px",
          }}
        >
          {[
            { id: "type", label: t.lineDown.typeTab, icon: Wrench },
            { id: "photo", label: t.lineDown.photoTab, icon: Camera },
          ].map((tab) => {
            const Icon = tab.icon;
            const active = inputMode === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setInputMode(tab.id)}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "6px",
                  padding: "8px 14px",
                  borderRadius: "9px",
                  border: "none",
                  cursor: "pointer",
                  fontSize: "0.84rem",
                  fontWeight: 600,
                  background: active ? "var(--brand-primary)" : "transparent",
                  color: active ? "#0B1428" : "var(--text-secondary)",
                }}
              >
                <Icon size={15} />
                {tab.label}
              </button>
            );
          })}
        </div>

        <form onSubmit={handleConfirmPart} style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
          {inputMode === "type" ? (
            <div>
              <input
                required
                value={queryText}
                onChange={(e) => setQueryText(e.target.value)}
                placeholder={t.lineDown.placeholder}
                style={{
                  width: "100%",
                  padding: "13px 14px",
                  borderRadius: "12px",
                  background: "rgba(255,255,255,0.05)",
                  border: "1px solid rgba(255,255,255,0.15)",
                  color: "#fff",
                  fontSize: "1rem",
                  outline: "none",
                }}
              />
            </div>
          ) : (
            <label
              style={{
                border: "1.5px dashed rgba(85, 185, 239, 0.35)",
                borderRadius: "14px",
                padding: "24px",
                textAlign: "center",
                cursor: "pointer",
                background: "rgba(85, 185, 239, 0.04)",
              }}
            >
              <Camera size={24} color="#55B9EF" style={{ marginBottom: "6px" }} />
              <div style={{ fontSize: "0.9rem", fontWeight: 600, color: "#fff" }}>
                {t.lineDown.photoTitle}
              </div>
              <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                {t.lineDown.photoDetected}
              </div>
              <input type="file" accept="image/*" hidden onChange={() => setQueryText("6205 bearing")} />
            </label>
          )}

          {/* Own Stock Warning */}
          {ownStockMatch && (
            <div
              style={{
                padding: "12px 14px",
                borderRadius: "12px",
                background: "rgba(245, 158, 11, 0.12)",
                border: "1px solid rgba(245, 158, 11, 0.35)",
                display: "flex",
                alignItems: "flex-start",
                gap: "10px",
                fontSize: "0.84rem",
                color: "#fde68a",
              }}
            >
              <Info size={17} style={{ flexShrink: 0, marginTop: "2px" }} />
              <span>
                {t.lineDown.ownStockPrefix} <strong>{ownStockMatch.cleanedName}</strong> ({ownStockMatch.quantity}{" "}
                {ownStockMatch.unit}). {t.lineDown.ownStockSuffix}
              </span>
            </div>
          )}

          {/* Standardized PartKey Preview */}
          <div
            style={{
              padding: "14px",
              borderRadius: "14px",
              background: "rgba(85, 185, 239, 0.08)",
              border: "1px solid rgba(85, 185, 239, 0.25)",
            }}
          >
            <div
              style={{
                fontSize: "0.7rem",
                fontWeight: 700,
                textTransform: "uppercase",
                letterSpacing: "0.12em",
                color: "var(--brand-accent)",
                marginBottom: "4px",
              }}
            >
              {t.lineDown.understood}
            </div>
            <div className="font-mono" style={{ fontSize: "0.95rem", fontWeight: 700, color: "#fff" }}>
              6205 Deep-Groove Ball Bearing • 25×52×15 mm • 2RS
            </div>
          </div>

          <div style={{ display: "grid", gridTemplateColumns: "1fr 1.6fr", gap: "12px" }}>
            <div>
              <label style={{ display: "block", fontSize: "0.78rem", color: "var(--text-secondary)", marginBottom: "6px" }}>
                {t.lineDown.qtyLabel}
              </label>
              <input
                type="number"
                min={1}
                value={qty}
                onChange={(e) => setQty(Number(e.target.value))}
                style={{
                  width: "100%",
                  padding: "11px 12px",
                  borderRadius: "10px",
                  background: "rgba(255,255,255,0.05)",
                  border: "1px solid rgba(255,255,255,0.14)",
                  color: "#fff",
                }}
              />
            </div>
            <div>
              <label style={{ display: "block", fontSize: "0.78rem", color: "var(--text-secondary)", marginBottom: "6px" }}>
                {t.lineDown.machineLabel}
              </label>
              <select
                value={machine}
                onChange={(e) => setMachine(e.target.value)}
                style={{
                  width: "100%",
                  padding: "11px 12px",
                  borderRadius: "10px",
                  background: "#0d1324",
                  border: "1px solid rgba(255,255,255,0.14)",
                  color: "#fff",
                }}
              >
                {(user?.unit?.machines?.length ? user.unit.machines : ["Lathe Line 2", "CNC Milling #4"]).map((m) => (
                  <option key={m} value={m}>
                    {m}
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "6px" }}>
            <button type="button" onClick={() => setView("trigger")} className="btn-secondary">
              {t.lineDown.cancel}
            </button>
            <button type="submit" className="btn-primary">
              <span>{t.lineDown.findMatches}</span>
              <ArrowRight size={17} className="btn-arrow" />
            </button>
          </div>
        </form>
      </div>
    );
  }

  if (view === "matching") {
    return (
      <div
        className="glass-panel step-slide"
        style={{
          borderRadius: "24px",
          padding: "42px 28px",
          maxWidth: "560px",
          margin: "24px auto",
          textAlign: "center",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          gap: "18px",
        }}
      >
        <div style={{ position: "relative", width: "64px", height: "64px", display: "flex", alignItems: "center", justifyContent: "center" }}>
          <span
            className="radar-ring"
            style={{
              position: "absolute",
              inset: 0,
              borderRadius: "9999px",
              border: "2px solid #55B9EF",
            }}
          />
          <Radio size={26} color="#55B9EF" />
        </div>
        <div>
          <h2 className="font-display" style={{ fontSize: "1.3rem", color: "#fff" }}>
            {t.lineDown.understood}: 6205-2RS
          </h2>
          <p style={{ margin: "6px 0 0", fontSize: "0.86rem", color: "var(--text-secondary)" }}>
            Scanning shared cluster stock &amp; ranking by recovery speed...
          </p>
        </div>
        <div
          style={{
            width: "220px",
            height: "4px",
            borderRadius: "9999px",
            background: "rgba(255,255,255,0.08)",
            overflow: "hidden",
            position: "relative",
          }}
        >
          <div
            className="shimmer-bar"
            style={{
              width: "55%",
              height: "100%",
              borderRadius: "9999px",
              background: "linear-gradient(90deg, #F28C28, #55B9EF)",
            }}
          />
        </div>
      </div>
    );
  }

  // View === "matches" (Features 8 & 9)
  const holders = activeRequest?.holders || [];

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
        <div>
          <div style={{ fontSize: "0.72rem", fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--brand-accent)" }}>
            {t.lineDown.rankedEyebrow}
          </div>
          <h1 className="font-display" style={{ fontSize: "1.55rem", color: "#fff" }}>
            {t.lineDown.matchesFor} {activeRequest?.partKey?.code || "6205"} ({activeRequest?.quantity || 1} pc)
          </h1>
        </div>
        <button type="button" onClick={() => setView("describe")} className="btn-secondary" style={{ fontSize: "0.84rem" }}>
          {t.lineDown.editRequest}
        </button>
      </div>

      {/* Winner Banner if a holder replied Yes */}
      {waveState.winningHolder && (
        <div
          className="glass-panel"
          style={{
            borderRadius: "18px",
            padding: "18px 20px",
            background: "rgba(81, 189, 131, 0.12)",
            border: "1px solid rgba(81, 189, 131, 0.45)",
            display: "flex",
            flexWrap: "wrap",
            alignItems: "center",
            justifyContent: "space-between",
            gap: "14px",
          }}
        >
          <div>
            <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "#34d399", fontWeight: 700, fontSize: "0.84rem" }}>
              <ShieldCheck size={17} />
              <span>{t.lineDown.winnerBanner}</span>
            </div>
            <div className="font-display" style={{ fontSize: "1.18rem", color: "#fff", marginTop: "4px" }}>
              {waveState.winningHolder.unitName} • {waveState.winningHolder.partListed}
            </div>
            <div style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
              Terms:{" "}
              {waveState.winningHolder.defaultTerms.type === "lend"
                ? `Lend — Return within ${waveState.winningHolder.defaultTerms.returnDays} days (or ₹${waveState.winningHolder.defaultTerms.fallbackPrice})`
                : `Sell — ₹${waveState.winningHolder.defaultTerms.price}`}
            </div>
          </div>

          <button
            type="button"
            onClick={() => handleAcceptWinner(waveState.winningHolder)}
            className="btn-primary"
          >
            <Check size={17} />
            <span>{t.lineDown.acceptAndCode}</span>
          </button>
        </div>
      )}

      {/* Map + Ranked List Grid */}
      <div className="matches-grid" style={{ display: "grid", gap: "20px", alignItems: "start" }}>
        <div>
          <LeafletMap
            center={[user?.unit?.lat || 21.1102, user?.unit?.lng || 78.9939]}
            zoom={14}
            holders={holders}
            selectedHolderId={selectedHolderId}
            onSelectHolder={setSelectedHolderId}
            height="320px"
          />

          {/* Wave Controls */}
          <div className="glass-panel" style={{ borderRadius: "18px", padding: "16px", marginTop: "14px" }}>
            {!waveState.active ? (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                <div style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
                  {t.lineDown.alertTop} {checkedIds.length} {t.lineDown.holdersFirst}
                </div>
                <button
                  type="button"
                  onClick={() => launchWaveAlerts(checkedIds)}
                  className="btn-primary"
                >
                  <Radio size={16} />
                  <span>{t.lineDown.sendWave1}</span>
                </button>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                  <span style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, color: "#F6A75A" }}>
                    <Radio size={16} /> {t.lineDown.waveActive} {waveState.waveNumber}
                  </span>
                  {!waveState.winningHolder && (
                    <span className="font-mono" style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                      {t.lineDown.nextWaveIn} {formatSec(countdown)}
                    </span>
                  )}
                </div>

                {!waveState.winningHolder && authMode === "demo" && (
                  <button
                    type="button"
                    onClick={() => simulateHolderYes(selectedHolderId || holders[0]?.id)}
                    className="btn-secondary"
                    style={{ width: "100%", borderColor: "rgba(85, 185, 239,0.4)", color: "var(--brand-accent)" }}
                  >
                    <span>{t.lineDown.simYes}</span>
                  </button>
                )}
              </div>
            )}
          </div>
        </div>

        {/* Ranked Holder Cards */}
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {holders.map((h, idx) => {
            const isSelected = selectedHolderId === h.id;
            const alertStatus = waveState.statuses[h.id];
            const matchColor =
              h.matchType === "Exact" ? "#51BD83" : h.matchType === "Equivalent" ? "#55B9EF" : "#f59e0b";

            return (
              <div
                key={h.id}
                onClick={() => setSelectedHolderId(h.id)}
                className="glass-panel"
                style={{
                  borderRadius: "18px",
                  padding: "16px",
                  cursor: "pointer",
                  opacity: h.isOpen ? 1 : 0.48,
                  borderColor: isSelected ? "rgba(85, 185, 239, 0.5)" : "rgba(255,255,255,0.08)",
                }}
              >
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <span
                      style={{
                        width: "26px",
                        height: "26px",
                        borderRadius: "9999px",
                        background: matchColor,
                        color: "#0B1428",
                        fontWeight: 700,
                        fontSize: "0.8rem",
                        display: "inline-flex",
                        alignItems: "center",
                        justifyContent: "center",
                        flexShrink: 0,
                      }}
                    >
                      {idx + 1}
                    </span>
                    <div>
                      <div style={{ fontWeight: 700, color: "#fff", fontSize: "0.98rem" }}>{h.unitName}</div>
                      <div className="font-mono" style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                        {h.partListed} × {h.quantity}
                      </div>
                    </div>
                  </div>

                  <span style={{ fontSize: "0.76rem", fontWeight: 700, color: matchColor }}>{h.matchType}</span>
                </div>

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "12px",
                    marginTop: "10px",
                    fontSize: "0.78rem",
                    color: "var(--text-muted)",
                  }}
                >
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "4px", color: "#fff" }}>
                    <MapPin size={13} color="#F28C28" /> {h.travelMin} min ({h.distanceKm} km)
                  </span>
                  <span style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <Clock size={13} /> {h.updatedLabel}
                  </span>
                  <span>{h.replyBadge}</span>
                </div>

                {alertStatus && (
                  <div style={{ marginTop: "10px", display: "flex", justifyContent: "space-between", alignItems: "center" }}>
                    <span
                      style={{
                        fontSize: "0.75rem",
                        fontWeight: 700,
                        color: alertStatus === "Yes" ? "#51BD83" : "var(--brand-accent)",
                      }}
                    >
                      {t.lineDown.alertStatus}: {alertStatus}
                    </span>
                  </div>
                )}

                {!waveState.active && h.isOpen && (
                  <label
                    onClick={(e) => e.stopPropagation()}
                    style={{
                      display: "inline-flex",
                      alignItems: "center",
                      gap: "6px",
                      marginTop: "10px",
                      fontSize: "0.78rem",
                      color: "var(--text-secondary)",
                      cursor: "pointer",
                    }}
                  >
                    <input
                      type="checkbox"
                      checked={checkedIds.includes(h.id)}
                      onChange={() =>
                        setCheckedIds((prev) =>
                          prev.includes(h.id) ? prev.filter((x) => x !== h.id) : [...prev, h.id]
                        )
                      }
                    />
                    {t.lineDown.includeWave}
                  </label>
                )}
              </div>
            );
          })}
        </div>
      </div>

      <style>{`
        .matches-grid {
          grid-template-columns: 1fr;
        }
        @media (min-width: 960px) {
          .matches-grid {
            grid-template-columns: 1fr 1fr;
          }
        }
      `}</style>
    </div>
  );
}

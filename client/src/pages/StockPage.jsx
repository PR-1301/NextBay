import { useState } from "react";
import {
  AlertCircle,
  Camera,
  Check,
  FileSpreadsheet,
  Mic,
  Minus,
  Plus,
  ScanLine,
  Search,
  Share2,
  Upload,
  X,
} from "lucide-react";
import { useApp } from "../context/useApp";
import { SAMPLE_SCAN_ROWS } from "../data/mockData";
import { api, compressImageToJpegBase64 } from "../lib/api";

export function StockPage() {
  const { stock, setStock, saveScannedStock, syncClusterData, authMode, lang, t } = useApp();
  const [query, setQuery] = useState("");
  const [listening, setListening] = useState(false);

  // Scan Register Modal state
  const [scanOpen, setScanOpen] = useState(false);
  const [scanStep, setScanStep] = useState("upload"); // 'upload' | 'scanning' | 'review'
  const [scanRows, setScanRows] = useState(SAMPLE_SCAN_ROWS);
  const [editingId, setEditingId] = useState(null);
  const [scanError, setScanError] = useState("");
  const [saving, setSaving] = useState(false);

  const filteredStock = stock.filter(
    (item) =>
      item.cleanedName.toLowerCase().includes(query.toLowerCase()) ||
      item.rawText.toLowerCase().includes(query.toLowerCase()) ||
      (item.partKey?.code || "").toLowerCase().includes(query.toLowerCase())
  );

  const allShared = stock.length > 0 && stock.every((s) => s.shared);

  const toggleShareAll = () => {
    const next = !allShared;
    setStock((prev) => prev.map((item) => ({ ...item, shared: next })));
    if (authMode === "live") {
      api.shareAllStock(next).catch(() => {
        syncClusterData();
      });
    }
  };

  const toggleItemShare = (id) => {
    const target = stock.find((item) => item.id === id);
    const nextShared = target ? !target.shared : true;
    setStock((prev) =>
      prev.map((item) => (item.id === id ? { ...item, shared: !item.shared } : item))
    );
    if (authMode === "live") {
      api.updateStock(id, { shared: nextShared }).catch(() => {
        syncClusterData();
      });
    }
  };

  const adjustQty = (id, delta) => {
    const target = stock.find((item) => item.id === id);
    const nextQty = target ? Math.max(0, target.quantity + delta) : 0;
    setStock((prev) =>
      prev.map((item) =>
        item.id === id
          ? {
              ...item,
              quantity: Math.max(0, item.quantity + delta),
              lastUpdated: "Just now",
              daysAgo: 0,
            }
          : item
      )
    );
    if (authMode === "live") {
      api.updateStock(id, { quantity: nextQty }).catch(() => {
        syncClusterData();
      });
    }
  };

  const [voiceError, setVoiceError] = useState("");
  const SpeechRecognition =
    typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

  const triggerVoiceSearch = () => {
    if (!SpeechRecognition || listening) return;
    const rec = new SpeechRecognition();
    rec.lang = lang === "hi" ? "hi-IN" : "en-IN";
    rec.interimResults = false;
    rec.maxAlternatives = 1;
    rec.onresult = (e) => {
      const heard = e.results?.[0]?.[0]?.transcript?.trim();
      if (heard) setQuery(heard.replace(/[.?!।]+$/, ""));
    };
    rec.onerror = () => setVoiceError(t.flow.voiceError);
    rec.onend = () => setListening(false);
    setVoiceError("");
    setListening(true);
    try {
      rec.start();
    } catch {
      setListening(false);
      setVoiceError(t.flow.voiceError);
    }
  };

  const startSimulatedScan = () => {
    setScanStep("scanning");
    setScanRows(SAMPLE_SCAN_ROWS.map((r) => ({ ...r })));
    setTimeout(() => {
      setScanStep("review");
    }, 1500);
  };

  const mapApiRowToReview = (row, idx) => {
    const code = row.partKey?.code || "";
    const confidence = typeof row.confidence === "number" ? row.confidence : 0.9;
    return {
      id: `scan-${Date.now()}-${idx}`,
      rawText: row.rawText || row.cleanedName || "",
      cleanedName: row.cleanedName || row.rawText || "Spare Part",
      correctedCode: code,
      quantity: Number.isFinite(Number(row.quantity ?? 1)) ? Math.max(0, Number(row.quantity ?? 1)) : 1,
      unit: row.unit || "pcs",
      confidence,
      doubtful: confidence < 0.8,
      suggestions: code ? [code] : [],
      resolved: confidence >= 0.8,
      partKey: row.partKey || {
        category: "General",
        code,
        dimensions: "",
        variant: "",
        brand: "Generic",
      },
    };
  };

  const handlePhotoUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setScanError("");
    if (authMode !== "live") {
      startSimulatedScan();
      return;
    }
    setScanStep("scanning");
    try {
      const compressed = await compressImageToJpegBase64(file, 1600, 0.84);
      const res = await api.scanStock(compressed);
      const rows = (res.rows || []).map(mapApiRowToReview);
      if (rows.length === 0) {
        setScanError("No part rows detected in image.");
        setScanStep("upload");
        return;
      }
      setScanRows(rows);
      setScanStep("review");
    } catch (err) {
      setScanError(err?.message || "Image scan failed.");
      setScanStep("upload");
    }
  };

  const handleSpreadsheetUpload = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    setScanError("");
    setScanOpen(true);
    if (authMode !== "live") {
      startSimulatedScan();
      return;
    }
    setScanStep("scanning");
    try {
      const res = await api.importStockFile(file);
      const rows = (res.rows || []).map(mapApiRowToReview);
      if (rows.length === 0) {
        setScanError("Spreadsheet had no valid part rows.");
        setScanStep("upload");
        return;
      }
      setScanRows(rows);
      setScanStep("review");
    } catch (err) {
      setScanError(err?.message || "Spreadsheet import failed.");
      setScanStep("upload");
    }
  };

  const applyOneTapFix = (rowId, value) => {
    setScanRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
        if (r.qtyWarning) {
          return { ...r, quantity: Number(value), doubtful: false, resolved: true, qtyWarning: null };
        }
        return {
          ...r,
          correctedCode: value,
          cleanedName: r.cleanedName.replace(r.correctedCode, value),
          doubtful: false,
          resolved: true,
        };
      })
    );
  };

  const saveScannedRows = async () => {
    setSaving(true);
    setScanError("");
    try {
      const newItems = scanRows.map((row, idx) => ({
        id: `stk-scan-${Date.now()}-${idx}`,
        rawText: row.rawText,
        cleanedName: row.cleanedName,
        partKey: row.partKey ? { ...row.partKey, code: row.correctedCode } : {
          category: row.correctedCode.startsWith("B-")
            ? "V-Belt"
            : row.correctedCode.includes("×")
              ? "Oil Seal"
              : row.correctedCode.startsWith("LC")
                ? "Contactor"
                : "Bearing",
          code: row.correctedCode,
          dimensions: "Standard",
          variant: "Standard",
          brand: "Generic",
        },
        quantity: row.quantity,
        unit: row.unit,
        lastUpdated: "Just now",
        daysAgo: 0,
        shared: false, // Starts private by default
      }));
      await saveScannedStock(newItems);
      setScanOpen(false);
      setScanStep("upload");
    } catch (err) {
      setScanError(err?.message || "Failed to save scanned items.");
      setScanStep("upload");
    } finally {
      setSaving(false);
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      {/* Header Row */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          justifyContent: "space-between",
          gap: "14px",
        }}
      >
        <div>
          <h1 className="font-display" style={{ fontSize: "1.65rem", color: "var(--c-strong)" }}>
            {t.stock.title}
          </h1>
          <p style={{ margin: "4px 0 0", fontSize: "0.88rem", color: "var(--text-secondary)" }}>
            {t.stock.subtitle}
          </p>
        </div>

        <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
          <button type="button" onClick={toggleShareAll} className="btn-secondary">
            <Share2 size={16} color={allShared ? "#51BD83" : "currentColor"} />
            <span>{allShared ? t.stock.unshareAll : t.stock.shareAll}</span>
          </button>
          <label className="btn-secondary" style={{ cursor: "pointer" }}>
            <FileSpreadsheet size={16} color="#55B9EF" />
            <span>Import CSV / Excel</span>
            <input type="file" accept=".csv,.xlsx,.xls" hidden onChange={handleSpreadsheetUpload} />
          </label>
          <button
            type="button"
            onClick={() => {
              setScanError("");
              setScanStep("upload");
              setScanOpen(true);
            }}
            className="btn-primary"
          >
            <Camera size={16} />
            <span>{t.stock.scanBtn}</span>
          </button>
        </div>
      </div>

      {/* Search Bar */}
      <div style={{ position: "relative", display: "flex", gap: "10px" }}>
        <div style={{ position: "relative", flex: 1 }}>
          <Search
            size={16}
            color="var(--text-muted)"
            style={{ position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)" }}
          />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder={t.stock.searchPlaceholder}
            style={{
              width: "100%",
              padding: "12px 14px 12px 42px",
              borderRadius: "14px",
              background: "var(--c-field)",
              border: "1px solid rgba(var(--c-tint), 0.12)",
              color: "var(--c-strong)",
              fontSize: "0.94rem",
              outline: "none",
            }}
          />
        </div>
        {SpeechRecognition && (
        <button
          type="button"
          onClick={triggerVoiceSearch}
          className="btn-secondary"
          style={{
            padding: "0 16px",
            borderRadius: "14px",
            borderColor: listening ? "var(--brand-accent)" : "rgba(var(--c-tint), 0.12)",
            color: listening ? "var(--brand-accent)" : "var(--c-strong)",
          }}
          title="Speak part name"
        >
          <Mic size={18} />
        </button>
        )}
      </div>
      {(listening || voiceError) && (
        <div role="status" style={{ fontSize: "0.8rem", color: voiceError ? "#e06060" : "var(--text-secondary)" }}>
          {listening ? t.flow.listening : voiceError}
        </div>
      )}

      {/* Stock Cards */}
      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(290px, 1fr))", gap: "14px" }}>
        {filteredStock.map((item) => (
          <div
            key={item.id}
            className="glass-panel glass-panel-hover"
            style={{
              borderRadius: "18px",
              padding: "18px",
              display: "flex",
              flexDirection: "column",
              justifyContent: "space-between",
              gap: "14px",
              opacity: item.quantity === 0 ? 0.65 : 1,
            }}
          >
            <div>
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", gap: "10px" }}>
                <div>
                  <span
                    style={{
                      fontSize: "0.7rem",
                      fontWeight: 700,
                      textTransform: "uppercase",
                      letterSpacing: "0.1em",
                      color: "var(--c-accent-text)",
                    }}
                  >
                    {item.partKey.category}
                  </span>
                  <h3 className="font-display" style={{ fontSize: "1.05rem", color: "var(--c-strong)", marginTop: "2px" }}>
                    {item.cleanedName}
                  </h3>
                </div>

                {/* Share Switch */}
                <button
                  type="button"
                  onClick={() => toggleItemShare(item.id)}
                  aria-label="Toggle share"
                  style={{
                    display: "inline-flex",
                    alignItems: "center",
                    gap: "6px",
                    padding: "5px 10px",
                    borderRadius: "9999px",
                    border: item.shared
                      ? "1px solid rgba(81, 189, 131, 0.4)"
                      : "1px solid rgba(var(--c-tint), 0.14)",
                    background: item.shared ? "rgba(81, 189, 131, 0.14)" : "rgba(var(--c-tint), 0.04)",
                    color: item.shared ? "var(--c-ok-text)" : "var(--text-muted)",
                    fontSize: "0.74rem",
                    fontWeight: 700,
                    cursor: "pointer",
                    flexShrink: 0,
                  }}
                >
                  <span
                    style={{
                      width: "7px",
                      height: "7px",
                      borderRadius: "9999px",
                      background: item.shared ? "#51BD83" : "#64748b",
                    }}
                  />
                  {item.shared ? t.stock.sharedOn : t.stock.sharedOff}
                </button>
              </div>

              <div
                className="font-mono"
                style={{ fontSize: "0.76rem", color: "var(--text-muted)", marginTop: "6px" }}
              >
                {t.stock.registerLabel}: &ldquo;{item.rawText}&rdquo;
              </div>
              <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)", marginTop: "4px" }}>
                {item.partKey.dimensions} • {t.stock.updated} {item.lastUpdated}
              </div>
            </div>

            {/* Quantity Stepper */}
            <div
              style={{
                display: "flex",
                alignItems: "center",
                justifyContent: "space-between",
                paddingTop: "12px",
                borderTop: "1px solid rgba(var(--c-tint), 0.07)",
              }}
            >
              <span style={{ fontSize: "0.82rem", color: "var(--text-muted)" }}>
                {item.quantity === 0 ? t.stock.outOfStock : t.stock.availableBalance}
              </span>
              <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                <button
                  type="button"
                  onClick={() => adjustQty(item.id, -1)}
                  className="btn-secondary"
                  style={{ width: "30px", height: "30px", padding: 0, borderRadius: "8px" }}
                >
                  <Minus size={14} />
                </button>
                <span className="font-mono" style={{ minWidth: "46px", textAlign: "center", fontWeight: 700 }}>
                  {item.quantity} {item.unit}
                </span>
                <button
                  type="button"
                  onClick={() => adjustQty(item.id, 1)}
                  className="btn-secondary"
                  style={{ width: "30px", height: "30px", padding: 0, borderRadius: "8px" }}
                >
                  <Plus size={14} />
                </button>
              </div>
            </div>
          </div>
        ))}
      </div>

      {/* Scan Register Modal */}
      {scanOpen && (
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
          <div
            className="glass-panel modal-pop"
            style={{
              width: "100%",
              maxWidth: "680px",
              maxHeight: "min(92vh, 92dvh)",
              overflowY: "auto",
              borderRadius: "24px",
              padding: "clamp(18px, 3vw, 28px)",
            }}
          >
            <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "18px" }}>
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <ScanLine size={20} color="#55B9EF" />
                <h2 className="font-display" style={{ fontSize: "1.25rem", color: "var(--c-strong)" }}>
                  {t.stock.scanModalTitle}
                </h2>
              </div>
              <button
                type="button"
                onClick={() => setScanOpen(false)}
                className="btn-secondary"
                style={{ width: "34px", height: "34px", padding: 0, borderRadius: "9999px" }}
              >
                <X size={16} />
              </button>
            </div>

            {scanStep === "upload" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                {scanError && (
                  <div
                    role="alert"
                    style={{
                      display: "flex",
                      alignItems: "center",
                      gap: "8px",
                      padding: "10px 14px",
                      borderRadius: "12px",
                      background: "rgba(239, 90, 90, 0.14)",
                      border: "1px solid rgba(239, 90, 90, 0.35)",
                      color: "#fca5a5",
                      fontSize: "0.86rem",
                    }}
                  >
                    <AlertCircle size={16} />
                    <span>{scanError}</span>
                  </div>
                )}
                <div
                  style={{
                    border: "1.5px dashed rgba(85, 185, 239, 0.35)",
                    borderRadius: "18px",
                    padding: "36px 20px",
                    textAlign: "center",
                    background: "rgba(85, 185, 239, 0.04)",
                  }}
                >
                  <Upload size={28} color="#55B9EF" style={{ marginBottom: "10px" }} />
                  <div style={{ fontWeight: 600, color: "var(--c-strong)", marginBottom: "6px" }}>
                    {t.stock.scanUploadTitle}
                  </div>
                  <div style={{ fontSize: "0.84rem", color: "var(--text-muted)", marginBottom: "18px" }}>
                    {t.stock.scanUploadDesc}
                  </div>
                  <div style={{ display: "flex", justifyContent: "center", gap: "10px", flexWrap: "wrap" }}>
                    <label className="btn-secondary" style={{ cursor: "pointer" }}>
                      <Camera size={16} />
                      <span>{t.stock.choosePhoto}</span>
                      <input type="file" accept="image/*" hidden onChange={handlePhotoUpload} />
                    </label>
                    <label className="btn-secondary" style={{ cursor: "pointer" }}>
                      <FileSpreadsheet size={16} />
                      <span>Choose CSV / Excel</span>
                      <input type="file" accept=".csv,.xlsx,.xls" hidden onChange={handleSpreadsheetUpload} />
                    </label>
                    {authMode === "demo" && (
                      <button type="button" onClick={startSimulatedScan} className="btn-primary">
                        <span>{t.stock.useSample}</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>
            )}

            {scanStep === "scanning" && (
              <div
                style={{
                  position: "relative",
                  borderRadius: "18px",
                  overflow: "hidden",
                  border: "1px solid rgba(85, 185, 239, 0.3)",
                  background: "#0a1020",
                  padding: "32px 20px",
                  textAlign: "center",
                }}
              >
                <div
                  className="scan-beam"
                  style={{
                    position: "absolute",
                    left: 0,
                    right: 0,
                    top: 0,
                    height: "3px",
                    background: "linear-gradient(90deg, transparent, #55B9EF, transparent)",
                    boxShadow: "0 0 18px #55B9EF",
                  }}
                />
                <ScanLine size={32} color="#55B9EF" style={{ marginBottom: "10px" }} />
                <div className="font-display" style={{ fontSize: "1.1rem", color: "var(--c-strong)" }}>
                  {t.stock.scanningTitle}
                </div>
                <p style={{ fontSize: "0.84rem", color: "var(--text-muted)", margin: "6px 0 0" }}>
                  {t.stock.scanningDesc}
                </p>
              </div>
            )}

            {scanStep === "review" && (
              <div style={{ display: "flex", flexDirection: "column", gap: "14px" }}>
                <div style={{ fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                  {t.stock.reviewHint}
                </div>

                {scanRows.map((row) => (
                  <div
                    key={row.id}
                    style={{
                      padding: "14px",
                      borderRadius: "14px",
                      background: row.doubtful ? "rgba(245, 158, 11, 0.1)" : "rgba(var(--c-tint), 0.03)",
                      border: row.doubtful
                        ? "1px solid rgba(245, 158, 11, 0.45)"
                        : "1px solid rgba(var(--c-tint), 0.08)",
                    }}
                  >
                    <div style={{ display: "flex", justifyContent: "space-between", gap: "10px", flexWrap: "wrap" }}>
                      <div>
                        <div className="font-mono" style={{ fontSize: "0.75rem", color: "var(--text-muted)" }}>
                          Raw: {row.rawText}
                        </div>
                        {editingId === row.id ? (
                          <input
                            autoFocus
                            defaultValue={row.cleanedName}
                            onBlur={(e) => {
                              const val = e.target.value;
                              setScanRows((prev) =>
                                prev.map((r) =>
                                  r.id === row.id ? { ...r, cleanedName: val, doubtful: false } : r
                                )
                              );
                              setEditingId(null);
                            }}
                            style={{
                              marginTop: "4px",
                              padding: "6px 8px",
                              borderRadius: "8px",
                              background: "var(--c-field)",
                              border: "1px solid var(--brand-accent)",
                              color: "var(--c-strong)",
                            }}
                          />
                        ) : (
                          <div
                            onClick={() => setEditingId(row.id)}
                            style={{ fontWeight: 700, color: "var(--c-strong)", marginTop: "3px", cursor: "pointer" }}
                            title="Tap to edit manually"
                          >
                            {row.cleanedName} — {row.quantity} {row.unit}
                          </div>
                        )}
                      </div>

                      <span
                        style={{
                          fontSize: "0.74rem",
                          fontWeight: 700,
                          color: row.doubtful ? "#fbbf24" : "#51BD83",
                          display: "inline-flex",
                          alignItems: "center",
                          gap: "4px",
                        }}
                      >
                        {row.doubtful ? <AlertCircle size={14} /> : <Check size={14} />}
                        {row.doubtful ? t.stock.needsCheck : t.stock.verified}
                      </span>
                    </div>

                    {row.qtyWarning && (
                      <div style={{ fontSize: "0.78rem", color: "#fbbf24", marginTop: "6px" }}>
                        {row.qtyWarning} — tap actual quantity:
                      </div>
                    )}

                    {row.doubtful && (row.suggestions || []).length > 0 && (
                      <div style={{ display: "flex", gap: "8px", flexWrap: "wrap", marginTop: "10px" }}>
                        {(row.suggestions || []).map((sug) => (
                          <button
                            key={sug}
                            type="button"
                            onClick={() => applyOneTapFix(row.id, sug)}
                            style={{
                              padding: "6px 12px",
                              borderRadius: "8px",
                              border: "1px solid rgba(245, 158, 11, 0.5)",
                              background: "rgba(245, 158, 11, 0.16)",
                              color: "#fde68a",
                              fontWeight: 700,
                              fontSize: "0.8rem",
                              cursor: "pointer",
                            }}
                          >
                            {t.stock.useBtn} {sug}
                          </button>
                        ))}
                      </div>
                    )}
                  </div>
                ))}

                <div style={{ display: "flex", justifyContent: "flex-end", gap: "10px", marginTop: "6px" }}>
                  <button type="button" onClick={() => setScanOpen(false)} className="btn-secondary">
                    {t.stock.cancel}
                  </button>
                  <button type="button" onClick={saveScannedRows} disabled={saving} className="btn-primary">
                    <Check size={16} />
                    <span>{saving ? "Saving..." : t.stock.saveStock}</span>
                  </button>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
}

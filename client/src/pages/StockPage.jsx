import { useState } from "react";
import {
  AlertCircle,
  Camera,
  Check,
  FileSpreadsheet,
  Mic,
  Download,
  PackageOpen,
  Plus,
  Trash2,
  ScanLine,
  Search,
  Share2,
  Upload,
  X,
} from "lucide-react";
import { useApp } from "../context/useApp";
import { SAMPLE_SCAN_ROWS } from "../data/mockData";
import { api, compressImageToJpegBase64 } from "../lib/api";
import { relativeTime } from "../lib/format";
import { stockToCsv } from "../lib/csv";

export function StockPage() {
  const { stock, setStock, saveScannedStock, addStockItem, deleteStockItem, syncClusterData, authMode, lang, t } = useApp();
  const f = t.flow;
  const [newPart, setNewPart] = useState("");
  const [adding, setAdding] = useState(false);
  const [listError, setListError] = useState("");

  const handleAdd = async (e) => {
    e.preventDefault();
    const text = newPart.trim();
    if (!text || adding) return;
    setAdding(true);
    setListError("");
    try {
      await addStockItem(text);
      setNewPart("");
      setQuery("");
      setShareFilter("all");
    } catch (err) {
      setListError(err?.message || f.genericError);
    } finally {
      setAdding(false);
    }
  };

  const handleDelete = async (item) => {
    if (!window.confirm(f.confirmDeleteItem.replace("{name}", item.cleanedName))) return;
    setListError("");
    try {
      await deleteStockItem(item.id);
    } catch (err) {
      setListError(err?.message || f.genericError);
    }
  };
  const [query, setQuery] = useState("");
  const [shareFilter, setShareFilter] = useState("all"); // 'all' | 'shared' | 'private'

  const handleExport = () => {
    const url = URL.createObjectURL(new Blob([stockToCsv(stock)], { type: "text/csv;charset=utf-8" }));
    const link = document.createElement("a");
    link.href = url;
    link.download = "my-stock.csv";
    link.click();
    URL.revokeObjectURL(url);
  };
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
      (shareFilter === "all" || item.shared === (shareFilter === "shared")) &&
      (item.cleanedName.toLowerCase().includes(query.toLowerCase()) ||
        item.rawText.toLowerCase().includes(query.toLowerCase()) ||
        (item.partKey?.code || "").toLowerCase().includes(query.toLowerCase()))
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
        setScanError(f.noRowsImage);
        setScanStep("upload");
        return;
      }
      setScanRows(rows);
      setScanStep("review");
    } catch (err) {
      setScanError(err?.message || f.scanFailed);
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
        setScanError(f.noRowsSheet);
        setScanStep("upload");
        return;
      }
      setScanRows(rows);
      setScanStep("review");
    } catch (err) {
      setScanError(err?.message || f.importFailed);
      setScanStep("upload");
    }
  };

  const applyOneTapFix = (rowId, value) => {
    setScanRows((prev) =>
      prev.map((r) => {
        if (r.id !== rowId) return r;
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
        unit: row.unit,
        lastUpdated: "Just now",
        daysAgo: 0,
        shared: false, // Starts private by default
      }));
      await saveScannedStock(newItems);
      setScanOpen(false);
      setScanStep("upload");
    } catch (err) {
      setScanError(err?.message || f.saveFailed);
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
            <span>{f.importFile}</span>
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
          title={f.speakPart}
          aria-label={f.speakPart}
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

      <form onSubmit={handleAdd} className="stock-add">
        <input
          type="text"
          value={newPart}
          maxLength={200}
          onChange={(e) => setNewPart(e.target.value)}
          placeholder={f.addPartPlaceholder}
          aria-label={f.addPartLabel}
        />
        <button type="submit" className="btn-secondary" disabled={adding || !newPart.trim()}>
          <Plus size={16} />
          <span>{f.addPartBtn}</span>
        </button>
      </form>
      {stock.length > 0 && (
        <div className="stock-tools">
          <div className="stock-filter" role="group" aria-label={f.filterLabel}>
            {[
              ["all", f.filterAll, stock.length],
              ["shared", f.filterShared, stock.filter((s) => s.shared).length],
              ["private", f.filterPrivate, stock.filter((s) => !s.shared).length],
            ].map(([key, label, count]) => (
              <button key={key} type="button" aria-pressed={shareFilter === key} onClick={() => setShareFilter(key)}>
                {label} <b>{count}</b>
              </button>
            ))}
          </div>
          <button type="button" className="btn-secondary" onClick={handleExport}>
            <Download size={15} />
            <span>{f.exportCsv}</span>
          </button>
        </div>
      )}
      {listError && (
        <div role="alert" className="stock-error">
          {listError}
        </div>
      )}
      {filteredStock.length === 0 && (
        <div className="empty-state">
          <div className="glass-panel empty-card">
            <span className="empty-card__icon" aria-hidden="true">
              <PackageOpen size={28} />
            </span>
            <p>{stock.length === 0 ? f.noStock : f.noStockMatch}</p>
          </div>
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
                  aria-label={`${f.toggleShare}: ${item.cleanedName}`}
                  aria-pressed={item.shared}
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

              <div style={{ fontSize: "0.78rem", color: "var(--text-secondary)", marginTop: "4px" }}>
                {[item.partKey.dimensions, `${t.stock.updated} ${item.updatedAt ? relativeTime(item.updatedAt, lang) : item.lastUpdated}`].filter(Boolean).join(" • ")}
              </div>
            </div>
            <button type="button" className="stock-delete" onClick={() => handleDelete(item)} aria-label={`${f.deleteItem}: ${item.cleanedName}`}>
              <Trash2 size={14} />
              <span>{f.deleteItem}</span>
            </button>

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
                aria-label={t.stock.cancel}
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
                      <span>{f.chooseFile}</span>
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
                {scanError && (
                  <div role="alert" className="stock-error">
                    {scanError}
                  </div>
                )}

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
                          {row.partKey?.category}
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
                          <button
                            type="button"
                            className="stock-name-edit"
                            onClick={() => setEditingId(row.id)}
                            title={f.tapToEdit}
                          >
                            {row.cleanedName}
                          </button>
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
                      <button
                        type="button"
                        className="stock-delete"
                        onClick={() => setScanRows((prev) => prev.filter((r) => r.id !== row.id))}
                        aria-label={`${f.removeRow}: ${row.cleanedName}`}
                        title={f.removeRow}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>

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
                  <button type="button" onClick={saveScannedRows} disabled={saving || scanRows.length === 0} className="btn-primary">
                    <Check size={16} />
                    <span>{saving ? f.saving : t.stock.saveStock}</span>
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

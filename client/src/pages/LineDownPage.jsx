import { useCardMorph } from "../hooks/useCardMorph";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowRight, Camera, Check, Clock, ExternalLink, Info, MapPin, Mic, Radio, ShieldCheck, Wrench, SearchX } from "lucide-react";
import { LeafletMap } from "../components/LeafletMap";
import { NearMisses, PartQuestion, Reasons, TierTag } from "../components/MatchParts";
import { PartSearch } from "../components/PartSearch";
import { useApp } from "../context/useApp";
import { useNow } from "../hooks/useNow";
import { useSpeech } from "../hooks/useSpeech";
import { api, compressImageToJpegBase64 } from "../lib/api";
import { fmt } from "../lib/format";
import { buyLinks, identityText, replyText, TIER_COLORS } from "../lib/parts";

export function LineDownPage() {
  const {
    user,
    authMode,
    t,
    lang,
    activeRequest,
    startLineDown,
    cancelRequest,
    waveState,
    launchWaveAlerts,
    simulateHolderYes,
    acceptOffer,
  } = useApp();
  const navigate = useNavigate();
  const f = t.flow;
  const u = t.up;

  // null = follow the data: show the open request if there is one (also after a refresh).
  const [chosenView, setView] = useState(null); // 'trigger' | 'describe' | 'matching' | 'matches'
  const view =
    chosenView === "matches" || chosenView === null ? (activeRequest ? "matches" : "trigger") : chosenView;
  const [inputMode, setInputMode] = useState("type"); // 'type' | 'photo'
  const [queryText, setQueryText] = useState("");
  const [pickedPart, setPickedPart] = useState(null);
  const [qty, setQty] = useState(1);
  // Start with the machine named last time; only demo units come with a ready-made list.
  const machineKey = `nextbay-machine-${user?.unit?.id}`;
  const [machine, setMachine] = useState(() => {
    try {
      const saved = localStorage.getItem(machineKey);
      if (saved) return saved;
    } catch {
      /* storage unavailable */
    }
    return user?.isDemo ? user.unit.machines?.[0] || "" : "";
  });
  const [pickedHolderId, setSelectedHolderId] = useState(null);
  const [pickedIds, setPickedIds] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const [photoStatus, setPhotoStatus] = useState("");
  const [preview, setPreview] = useState({ key: "", text: "", question: null });
  // Answers to NextBay's questions about the part, and the text they belong to.
  const [answers, setAnswers] = useState({ query: "", attrs: {}, skipped: false });
  const waitKey = `nextbay-wait-${user?.unit?.id}`;
  const [usualWait, setUsualWait] = useState(() => {
    try {
      return localStorage.getItem(waitKey) || "";
    } catch {
      return "";
    }
  });
  const speech = useSpeech(lang, (text) => {
    setInputMode("type");
    setQueryText(text);
  });
  const now = useNow(1000);

  const holders = activeRequest?.holders || [];
  const selectedHolderId = pickedHolderId || holders[0]?.id || null;
  const checkedIds = pickedIds
    ? pickedIds.filter((id) => holders.some((h) => h.id === id))
    : holders.slice(0, 3).map((h) => h.id);
  const countdown = waveState.expiresAt ? Math.max(0, Math.round((waveState.expiresAt - now) / 1000)) : null;

  const trimmedQuery = queryText.trim();
  const attrs = answers.query === trimmedQuery ? answers.attrs : {};
  const attrsKey = JSON.stringify(attrs);
  const previewKey = `${trimmedQuery}|${attrsKey}`;
  useEffect(() => {
    if (!trimmedQuery || authMode !== "live") return;
    let stale = false;
    const timer = setTimeout(() => {
      api
        .previewPart(trimmedQuery, JSON.parse(attrsKey))
        .then((res) => {
          if (!stale) setPreview({ key: previewKey, text: identityText(res.understood) || res.cleanedName, question: res.question });
        })
        .catch(() => {
          if (!stale) setPreview({ key: previewKey, text: trimmedQuery, question: null });
        });
    }, 300);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [trimmedQuery, attrsKey, previewKey, authMode]);
  const previewText = !trimmedQuery
    ? f.understoodPending
    : authMode === "live" && preview.key === previewKey
      ? preview.text
      : trimmedQuery;
  const skipped = answers.query === trimmedQuery && answers.skipped;
  const question = trimmedQuery && preview.key === previewKey && !skipped ? preview.question : null;

  const formatSec = (s) => {
    const m = Math.floor(s / 60);
    const rem = s % 60;
    return `${String(m).padStart(2, "0")}:${String(rem).padStart(2, "0")}`;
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

  const handlePhoto = async (e) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (authMode !== "live") {
      setPhotoStatus(f.photoOffline);
      return;
    }
    setPhotoStatus(f.photoReading);
    try {
      const res = await api.readPartPhoto(await compressImageToJpegBase64(file));
      const text = res.text;
      if (!text) {
        setPhotoStatus(f.photoNoPart);
        return;
      }
      setQueryText(text);
      setPhotoStatus("");
      setInputMode("type");
    } catch (err) {
      setPhotoStatus(err?.message || f.photoNoPart);
    }
  };

  const handleConfirmPart = async (e) => {
    e.preventDefault();
    if (!trimmedQuery) {
      setInputMode("type");
      setError(f.understoodPending);
      return;
    }
    setError("");
    setView("matching");
    try {
      // A part picked from the suggestions carries its exact key, unless the text was edited since.
      const picked =
        pickedPart?.name === trimmedQuery
          ? {
              category: pickedPart.category || "General",
              code: pickedPart.code || "",
              dimensions: pickedPart.dimensions || "",
              variant: pickedPart.variant || "",
              brand: pickedPart.brand || "Generic",
            }
          : undefined;
      const partKey = Object.keys(attrs).length ? { ...(picked || {}), attrs } : picked;
      await startLineDown({
        rawQuery: trimmedQuery,
        partKey,
        quantity: qty,
        machine: machine.trim(),
        usualWaitMin: usualWait ? Number(usualWait) : null,
      });
      try {
        localStorage.setItem(machineKey, machine.trim());
        localStorage.setItem(waitKey, usualWait);
      } catch {
        /* storage unavailable */
      }
      setSelectedHolderId(null);
      setPickedIds(null);
      setView("matches");
    } catch (err) {
      setError(err?.message || f.genericError);
      setView("describe");
    }
  };

  const handleAccept = (response) =>
    run(async () => {
      await acceptOffer(response);
      navigate("/app/handover");
    });

  /** An answer given on the results screen runs the search again with that fact. */
  const answerOnResults = (more) =>
    run(async () => {
      const req = activeRequest;
      await startLineDown({
        rawQuery: req.rawQuery,
        partKey: { ...req.partKey, attrs: { ...(req.partKey?.attrs || {}), ...more } },
        quantity: req.quantity,
        machine: req.machine,
        usualWaitMin: req.usualWaitMin ?? null,
      });
      setPickedIds(null);
      setSelectedHolderId(null);
    });

  const handleCancelRequest = () => {
    if (!window.confirm(f.confirmCancelRequest)) return;
    run(async () => {
      await cancelRequest();
      setView(null);
    });
  };

  const describeTerms = (terms) => {
    if (terms?.type === "lend") {
      const price = terms.fallbackPrice ? fmt(u.ifKept, { price: terms.fallbackPrice }) : "";
      return fmt(f.termsLend, { days: terms.returnDays ?? 7 }) + price;
    }
    if (terms?.type === "sell") return terms.price ? `${f.termsSell}, ₹${terms.price}` : `${f.termsSell}. ${u.priceLater}`;
    return f.termsPending;
  };

  const errorBanner = error ? (
    <div
      role="alert"
      style={{
        padding: "10px 14px",
        borderRadius: "12px",
        background: "rgba(239, 90, 90, 0.14)",
        border: "1px solid rgba(239, 90, 90, 0.35)",
        color: "#e06060",
        fontSize: "0.86rem",
      }}
    >
      {error}
    </div>
  ) : null;

  const captureMorph = useCardMorph(view);

  if (view === "trigger") {
    return (
      <div className="ld-trigger">
        <div className="glass-panel ld-card" data-morph>
        <div>
          <h1 className="font-display" style={{ fontSize: "clamp(1.65rem, 3vw, 2.2rem)", color: "var(--c-strong)" }}>
            {t.lineDown.title}
          </h1>
          <p style={{ color: "var(--text-secondary)", maxWidth: "420px", margin: "8px auto 0" }}>
            {t.lineDown.subtitle}
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            captureMorph();
            setView("describe");
          }}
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
      </div>
    );
  }

  if (view === "describe") {
    return (
      <div className="glass-panel ld-describe" data-morph>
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
            <h2 className="font-display" style={{ fontSize: "1.35rem", color: "var(--c-strong)" }}>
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
            background: "rgba(var(--c-tint), 0.05)",
            border: "1px solid rgba(var(--c-tint), 0.1)",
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
            <div className="speak-row">
              <PartSearch
                value={queryText}
                onChange={setQueryText}
                onPick={(item) => {
                  setQueryText(item.name);
                  setPickedPart(item);
                }}
                placeholder={f.searchSpares}
              />
              {speech.supported && (
                <button type="button" className="btn-secondary" onClick={speech.listen} aria-label={f.speakPart} aria-pressed={speech.listening}>
                  <Mic size={17} />
                  <span>{u.speak}</span>
                </button>
              )}
              {(speech.listening || speech.failed) && (
                <small role="status">{speech.listening ? f.listening : f.voiceError}</small>
              )}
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
              <div style={{ fontSize: "0.9rem", fontWeight: 600, color: "var(--c-strong)" }}>
                {t.lineDown.photoTitle}
              </div>
              <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                {photoStatus || u.photoHint}
              </div>
              <input type="file" accept="image/*" hidden onChange={handlePhoto} />
            </label>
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
                color: "var(--c-accent-text)",
                marginBottom: "4px",
              }}
            >
              {u.understoodAs}
            </div>
            <div className="font-mono" style={{ fontSize: "0.95rem", fontWeight: 700, color: "var(--c-strong)" }}>
              {previewText}
            </div>
          </div>

          <PartQuestion
            question={question}
            onAnswer={(more) => setAnswers({ query: trimmedQuery, attrs: { ...attrs, ...more }, skipped: false })}
            onSkip={() => setAnswers({ query: trimmedQuery, attrs, skipped: true })}
          />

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
                  background: "rgba(var(--c-tint), 0.05)",
                  border: "1px solid rgba(var(--c-tint), 0.14)",
                  color: "var(--c-strong)",
                }}
              />
            </div>
            <div>
              <label style={{ display: "block", fontSize: "0.78rem", color: "var(--text-secondary)", marginBottom: "6px" }}>
                {t.lineDown.machineLabel}
              </label>
              <input
                type="text"
                value={machine}
                onChange={(e) => setMachine(e.target.value)}
                list="machine-names"
                maxLength={60}
                required
                placeholder={f.machinePlaceholder}
                aria-label={t.lineDown.machineLabel}
                style={{
                  width: "100%",
                  padding: "11px 12px",
                  borderRadius: "10px",
                  background: "var(--c-field)",
                  border: "1px solid rgba(var(--c-tint), 0.14)",
                  color: "var(--c-strong)",
                }}
              />
              <datalist id="machine-names">
                {(user?.unit?.machines || []).map((m) => (
                  <option key={m} value={m} />
                ))}
              </datalist>
            </div>
          </div>

          <label className="wait-field">
            <span>{u.usualWait}</span>
            <select value={usualWait} onChange={(e) => setUsualWait(e.target.value)}>
              {["", "240", "1440", "4320", "10080"].map((v) => (
                <option key={v} value={v}>
                  {u.waits[v]}
                </option>
              ))}
            </select>
            <small>{u.usualWaitHint}</small>
          </label>

          {errorBanner}

          <div style={{ display: "flex", gap: "10px", justifyContent: "flex-end", marginTop: "6px" }}>
            <button
              type="button"
              onClick={() => {
                captureMorph();
                setView(null);
              }}
              className="btn-secondary"
            >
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
          <h2 className="font-display" style={{ fontSize: "1.3rem", color: "var(--c-strong)" }}>
            {u.understoodAs}: {previewText}
          </h2>
          <p style={{ margin: "6px 0 0", fontSize: "0.86rem", color: "var(--text-secondary)" }}>
            {f.scanning}
          </p>
        </div>
        <div
          style={{
            width: "220px",
            height: "4px",
            borderRadius: "9999px",
            background: "rgba(var(--c-tint), 0.08)",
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

  // View === "matches"
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "20px" }}>
      <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "center", gap: "12px" }}>
        <div>
          <div style={{ fontSize: "0.72rem", fontWeight: 700, letterSpacing: "0.12em", textTransform: "uppercase", color: "var(--c-accent-text)" }}>
            {t.lineDown.rankedEyebrow}
          </div>
          <h1 className="font-display" style={{ fontSize: "1.55rem", color: "var(--c-strong)" }}>
            {t.lineDown.matchesFor} {activeRequest?.partKey?.code || activeRequest?.rawQuery} ({activeRequest?.quantity || 1} pc)
          </h1>
          {identityText(activeRequest?.understood) && (
            <p className="understood-line">
              {u.understoodAs}: <b>{identityText(activeRequest.understood)}</b>
            </p>
          )}
        </div>
        <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
          <button
            type="button"
            onClick={() => {
              setQueryText(activeRequest?.rawQuery || "");
              setQty(activeRequest?.quantity || 1);
              setView("describe");
            }}
            className="btn-secondary"
            style={{ fontSize: "0.84rem" }}
          >
            {t.lineDown.editRequest}
          </button>
          <button type="button" onClick={handleCancelRequest} disabled={busy} className="btn-secondary" style={{ fontSize: "0.84rem" }}>
            {f.cancelRequest}
          </button>
        </div>
      </div>

      {errorBanner}

      {/* Every Yes / Partial reply can be accepted */}
      {waveState.responses.length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
          <div style={{ display: "flex", alignItems: "center", gap: "8px", color: "var(--c-ok-text)", fontWeight: 700, fontSize: "0.84rem" }}>
            <ShieldCheck size={17} />
            <span>{f.repliesTitle}</span>
          </div>
          {waveState.responses.map((r) => (
            <div
              key={r.alertId}
              className="glass-panel"
              style={{
                borderRadius: "18px",
                padding: "16px 20px",
                background: "color-mix(in srgb, #51bd83 14%, var(--c-field))",
                border: "1px solid rgba(81, 189, 131, 0.45)",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "14px",
              }}
            >
              <div>
                <div className="font-display" style={{ fontSize: "1.1rem", color: "var(--c-strong)" }}>
                  {r.unitName}
                  {r.partListed ? ` • ${r.partListed}` : ""}
                </div>
                <div style={{ fontSize: "0.84rem", color: "var(--text-secondary)", marginTop: "3px" }}>
                  {r.status === "yes" ? f.repliedYes : f.repliedPartial}
                  {r.status === "partial" && r.terms?.quantity ? ` (${r.terms.quantity})` : ""}
                  {" · "}
                  {describeTerms(r.terms)}
                </div>
              </div>
              <button type="button" disabled={busy} onClick={() => handleAccept(r)} className="btn-primary">
                <Check size={17} />
                <span>{f.acceptOffer}</span>
              </button>
            </div>
          ))}
        </div>
      )}

      {activeRequest?.ownStockMatch && !waveState.active && (
        <div className="note-card is-warn">
          <Info size={17} aria-hidden="true" />
          <span>
            {t.lineDown.ownStockPrefix} <strong>{activeRequest.ownStockMatch.cleanedName}</strong>. {t.lineDown.ownStockSuffix}
          </span>
        </div>
      )}

      {!waveState.active && <PartQuestion question={activeRequest?.question} onAnswer={answerOnResults} disabled={busy} />}

      {waveState.stage === "exhausted" && waveState.responses.length === 0 && (
        <div className="note-card is-warn is-column" role="status">
          <b>{u.exhaustedTitle}</b>
          <span>{u.exhaustedBody}</span>
          <div className="note-card__links">
            {buyLinks(activeRequest?.rawQuery || "").map((l) => (
              <a key={l.site} href={l.url} target="_blank" rel="noreferrer" className="btn-secondary">
                <ExternalLink size={14} /> {fmt(u.buyNew, { site: l.site })}
              </a>
            ))}
          </div>
        </div>
      )}

      {holders.length === 0 && !waveState.active && (
        <div className="empty-card" style={{ padding: "18px" }}>
          <span className="empty-card__icon" aria-hidden="true">
            <SearchX size={28} />
          </span>
          <p>{u.askAnywayHelp}</p>
          <button type="button" className="btn-primary" disabled={busy} onClick={() => run(() => launchWaveAlerts())}>
            <Radio size={16} />
            <span>{u.askAnyway}</span>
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
          {holders.some((h) => !h.revealed) && authMode === "live" && <p className="map-note">{u.approxMap}</p>}

          {/* Wave Controls */}
          {(holders.length > 0 || waveState.active) && (
          <div className="glass-panel" style={{ borderRadius: "18px", padding: "16px", marginTop: "14px" }}>
            {!waveState.active ? (
              <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
                <div style={{ fontSize: "0.86rem", color: "var(--text-secondary)" }}>
                  {u.hiddenNames}
                </div>
                <button
                  type="button"
                  onClick={() => run(() => launchWaveAlerts(checkedIds))}
                  disabled={busy || checkedIds.length === 0}
                  className="btn-primary"
                >
                  <Radio size={16} />
                  <span>{fmt(u.askSelected, { n: checkedIds.length })}</span>
                </button>
              </div>
            ) : (
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", flexWrap: "wrap", gap: "8px" }}>
                  <span style={{ display: "flex", alignItems: "center", gap: "8px", fontWeight: 700, color: "#F6A75A" }}>
                    <Radio size={16} /> {fmt(u.asking, { n: waveState.asked })}
                  </span>
                  {!waveState.winningHolder && countdown !== null && (
                    <span className="font-mono" style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                      {t.lineDown.nextWaveIn} {formatSec(countdown)}
                    </span>
                  )}
                </div>

                {waveState.responses.length === 0 && (
                  <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                    {waveState.stage === "exhausted" ? u.exhaustedTitle : f.waitingReplies}
                    {waveState.askedUnlisted > 0 && ` ${fmt(u.askedUnlisted, { n: waveState.askedUnlisted })}`}
                  </div>
                )}
                {authMode === "live" && waveState.stage !== "exhausted" && !waveState.winningHolder && (
                  <div className="ask-more">
                    <button type="button" className="btn-secondary" disabled={busy} onClick={() => run(() => launchWaveAlerts())}>
                      {u.askMore}
                    </button>
                    <small>{u.askMoreHelp}</small>
                  </div>
                )}
                {!waveState.winningHolder && authMode === "demo" && (
                  <button
                    type="button"
                    onClick={() => simulateHolderYes(selectedHolderId || holders[0]?.id)}
                    className="btn-secondary"
                    style={{ width: "100%", borderColor: "rgba(85, 185, 239,0.4)", color: "var(--c-accent-text)" }}
                  >
                    <span>{t.lineDown.simYes}</span>
                  </button>
                )}
              </div>
            )}
          </div>
          )}
        </div>

        {/* Ranked Holder Cards */}
        <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
          {holders.map((h, idx) => {
            const isSelected = selectedHolderId === h.id;
            const alertStatus = waveState.statuses[h.id];
            const matchColor = TIER_COLORS[h.matchType] || "#8A96AD";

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
                  borderColor: isSelected ? "rgba(85, 185, 239, 0.5)" : "rgba(var(--c-tint), 0.08)",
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
                      <div style={{ fontWeight: 700, color: "var(--c-strong)", fontSize: "0.98rem" }}>{h.unitName}</div>
                      <div className="font-mono" style={{ fontSize: "0.8rem", color: "var(--text-secondary)" }}>
                        {h.partListed}
                      </div>
                    </div>
                  </div>

                  <TierTag tier={h.matchType} />
                </div>

                <Reasons reasons={h.reasons} link={h.link} />

                {h.rank && (
                  <div className="holder-eta" title={fmt(u.expectedHelp, { reply: h.rank.replyMin, collect: h.rank.collectMin })}>
                    <Clock size={14} aria-hidden="true" /> {fmt(u.expected, { n: h.rank.expectedMin })}
                  </div>
                )}

                <div
                  style={{
                    display: "flex",
                    flexWrap: "wrap",
                    gap: "12px",
                    marginTop: "8px",
                    fontSize: "0.78rem",
                    color: "var(--text-secondary)",
                  }}
                >
                  <span title={f.etaNote} style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}>
                    <MapPin size={13} color="#F28C28" /> {Number(h.distanceKm).toFixed(1)} km, ~{h.travelMin} min {f.etaEst}
                  </span>
                  <span>{replyText(h, u)}</span>
                  {h.trustBand && <span>{u.trust[h.trustBand]}</span>}
                  <span>{h.updatedLabel}</span>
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
                      {t.lineDown.alertStatus}: {t.dash.monitor.status[alertStatus] || alertStatus}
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
                        setPickedIds(
                          checkedIds.includes(h.id) ? checkedIds.filter((x) => x !== h.id) : [...checkedIds, h.id]
                        )
                      }
                    />
                    {t.lineDown.includeWave}
                  </label>
                )}
              </div>
            );
          })}
          {activeRequest?.farther > 0 && <p className="map-note">{fmt(u.farther, { n: activeRequest.farther, km: activeRequest.radiusKm })}</p>}
          <NearMisses items={activeRequest?.nearMisses} />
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

import { useState } from "react";
import { AlertCircle, CheckCircle2, Clock, FileText, Loader2, LogOut, RefreshCw, XCircle } from "lucide-react";
import { useNavigate } from "react-router-dom";
import { useApp } from "../context/useApp";
import { INDIA_STATES } from "../data/indiaStates";
import { api } from "../lib/api";
import { Brand, LangToggle, ThemeToggle } from "../site/SiteChrome";
import { useSiteTheme } from "../site/useSiteTheme";
import "../site/site.css";
import "./approval.css";

const MAX_DOC_BYTES = 5 * 1024 * 1024;
const DOC_TYPES = ["application/pdf", "image/jpeg", "image/png"];

/** Shown instead of the app until the company is approved. */
export function ApprovalGate() {
  const { user, t, logout, refreshApproval } = useApp();
  const a = t.approval;
  const navigate = useNavigate();
  const [theme, toggleTheme] = useSiteTheme();
  const unit = user.unit;
  const denied = unit.approvalStatus === "denied";

  const [busy, setBusy] = useState("");
  const [message, setMessage] = useState("");
  const [error, setError] = useState("");
  const [regType, setRegType] = useState(unit.regType || "gstin");
  const [regNumber, setRegNumber] = useState(unit.regNumber || "");
  const [email, setEmail] = useState(unit.email || "");
  const [company, setCompany] = useState({
    companyName: unit.companyName || "", addressLine: unit.addressLine || "", city: unit.city || "", state: unit.state || "", pincode: unit.pincode || "",
  });
  const [file, setFile] = useState(null);

  const run = async (name, fn) => {
    setBusy(name);
    setError("");
    setMessage("");
    try {
      await fn();
    } catch (err) {
      setError(err?.message || t.flow.genericError);
    } finally {
      setBusy("");
    }
  };

  const pickFile = (e, setter) => {
    const f = e.target.files?.[0] || null;
    if (f && (!DOC_TYPES.includes(f.type) || f.size > MAX_DOC_BYTES)) {
      setError(!DOC_TYPES.includes(f.type) ? a.documentBadType : a.documentTooBig);
      e.target.value = "";
      return setter(null);
    }
    setError("");
    setter(f);
  };

  const upload = () =>
    run("upload", async () => {
      await api.uploadVerificationDocument(file);
      setFile(null);
      setMessage(a.uploadDone);
      await refreshApproval();
    });

  const resubmit = (e) => {
    e.preventDefault();
    run("resubmit", async () => {
      await api.resubmitVerification({ regType, regNumber: regNumber.trim(), email: email.trim(), ...company, file });
      setFile(null);
      await refreshApproval();
    });
  };

  const text = (name, label, props) => (
    <label className="sx-field">
      <span className="sx-auth__label">{label}</span>
      <span className="sx-field__box sx-field__box--plain">
        <input required value={company[name]} onChange={(e) => setCompany((v) => ({ ...v, [name]: e.target.value }))} {...props} />
      </span>
    </label>
  );

  const date = unit.reapplyAfter ? new Date(unit.reapplyAfter).toLocaleDateString(undefined, { day: "numeric", month: "long", year: "numeric" }) : "";

  return (
    <div className="sx sx-gate" data-site-theme={theme}>
      <div className="sx-backdrop" aria-hidden="true" />
      <header className="sx-auth__bar">
        <span />
        <Brand compact onClick={() => navigate("/")} />
        <div className="sx-nav__actions">
          <LangToggle />
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
        </div>
      </header>

      <main className="sx-gate__main">
        <section className="sx-gate__card">
          <span className="sx-eyebrow">{a.gateEyebrow}</span>
          <div className={`sx-gate__icon ${denied ? "is-denied" : ""}`}>{denied ? <XCircle size={28} /> : <Clock size={28} />}</div>
          <h1 className="sx-auth__h1">{denied ? a.deniedTitle : a.pendingTitle}</h1>
          <p className="sx-auth__sub">{denied ? "" : a.pendingBody}</p>

          <dl className="sx-gate__facts">
            <div>
              <dt>{unit.companyName || unit.name}</dt>
              <dd>
                {a.statusLabel}: <b>{denied ? a.statusDenied : a.statusPending}</b>
              </dd>
            </div>
            {unit.regNumber && (
              <div>
                <dt>{a.regTypes[unit.regType] || a.regNumberLabel}</dt>
                <dd className="mono">{unit.regNumber}</dd>
              </div>
            )}
            <div>
              <dt>{a.detailsTitle}</dt>
              <dd>{unit.hasDocument ? a.docUploaded : a.docMissing}</dd>
            </div>
          </dl>

          {denied && unit.decisionReason && (
            <div className="sx-gate__reason">
              <b>{a.reasonLabel}</b>
              <p>{unit.decisionReason}</p>
            </div>
          )}

          {denied && unit.finalDenial && (
            <div className="sx-gate__note">
              <p>{a.deniedFinalBody}</p>
              <p>
                <b>{a.finalSupport}</b>
              </p>
            </div>
          )}

          {denied && !unit.finalDenial && !unit.canReapply && date && <div className="sx-gate__note">{a.reapplyOn.replace("{date}", date)}</div>}

          {error && (
            <div className="sx-auth__error" role="alert" style={{ marginTop: 12 }}>
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}
          {message && (
            <div className="sx-gate__ok" role="status">
              <CheckCircle2 size={16} />
              <span>{message}</span>
            </div>
          )}

          {!denied && !unit.hasDocument && (
            <div className="sx-gate__block">
              <label className="sx-auth__label">{a.documentLabel}</label>
              <input type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => pickFile(e, setFile)} />
              <button type="button" className="sx-btn sx-btn--primary" disabled={!file || busy === "upload"} onClick={upload}>
                {busy === "upload" ? <Loader2 size={16} className="spin-precision" /> : <FileText size={16} />}
                <span>{busy === "upload" ? a.uploading : a.uploadNow}</span>
              </button>
            </div>
          )}

          {denied && unit.canReapply && (
            <form className="sx-gate__block" onSubmit={resubmit}>
              <h2>{a.reapplyTitle}</h2>
              <p className="sx-gate__hint">
                {a.reapplyNow} {a.reapplyOnlyOnce}
              </p>
              {text("companyName", a.companyName, { maxLength: 120 })}
              {text("addressLine", a.addressLine, { minLength: 5, maxLength: 200 })}
              <div className="sx-auth__two">
                {text("city", a.cityLabel, { maxLength: 80 })}
                {text("pincode", a.pincodeLabel, { inputMode: "numeric", maxLength: 6, pattern: "[1-9][0-9]{5}", title: a.errPincode })}
              </div>
              <label className="sx-field">
                <span className="sx-auth__label">{a.stateLabel}</span>
                <span className="sx-field__box sx-field__box--plain">
                  <select required value={company.state} onChange={(e) => setCompany((v) => ({ ...v, state: e.target.value }))} className="sx-gate__select">
                    <option value="">{a.statePlaceholder}</option>
                    {INDIA_STATES.map((s) => (
                      <option key={s} value={s}>
                        {s}
                      </option>
                    ))}
                  </select>
                </span>
              </label>
              <div className="sx-auth__two">
                <label className="sx-field">
                  <span className="sx-auth__label">{a.regTypeLabel}</span>
                  <span className="sx-field__box sx-field__box--plain">
                    <select value={regType} onChange={(e) => setRegType(e.target.value)} className="sx-gate__select">
                      {Object.entries(a.regTypes).map(([id, label]) => (
                        <option key={id} value={id}>
                          {label}
                        </option>
                      ))}
                    </select>
                  </span>
                </label>
                <label className="sx-field">
                  <span className="sx-auth__label">{a.regNumberLabel}</span>
                  <span className="sx-field__box sx-field__box--plain">
                    <input required value={regNumber} onChange={(e) => setRegNumber(e.target.value)} placeholder={a.regPlaceholders[regType]} />
                  </span>
                </label>
              </div>
              <label className="sx-field">
                <span className="sx-auth__label">{a.emailLabel}</span>
                <span className="sx-field__box sx-field__box--plain">
                  <input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} />
                </span>
              </label>
              <label className="sx-auth__label">{a.documentLabel}</label>
              <input type="file" accept="application/pdf,image/jpeg,image/png" onChange={(e) => pickFile(e, setFile)} />
              <button type="submit" className="sx-btn sx-btn--primary" disabled={busy === "resubmit"}>
                {busy === "resubmit" && <Loader2 size={16} className="spin-precision" />}
                <span>{a.reapplySubmit}</span>
              </button>
            </form>
          )}

          <div className="sx-gate__actions">
            <button type="button" className="sx-btn sx-btn--ghost" disabled={busy === "check"} onClick={() => run("check", refreshApproval)}>
              {busy === "check" ? <Loader2 size={16} className="spin-precision" /> : <RefreshCw size={16} />}
              <span>{busy === "check" ? a.checking : a.checkStatus}</span>
            </button>
            <button
              type="button"
              className="sx-btn sx-btn--ghost"
              onClick={async () => {
                await logout();
                navigate("/login");
              }}
            >
              <LogOut size={16} />
              <span>{a.signOut}</span>
            </button>
          </div>
        </section>
      </main>
    </div>
  );
}

import { useCallback, useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, Check, CheckCircle2, ExternalLink, Loader2, LogOut, MapPin, Search, ShieldCheck, X, XCircle, AlertTriangle, MinusCircle } from "lucide-react";
import { LeafletMap } from "../components/LeafletMap";
import { api } from "../lib/api";
import { useApp } from "../context/useApp";
import { Brand, LangToggle, ThemeToggle } from "../site/SiteChrome";
import { useSiteTheme } from "../site/useSiteTheme";
import "../site/site.css";
import "./approval.css";

const TABS = ["pending", "approved", "denied", ""];

function StatusIcon({ status }) {
  if (status === "pass") return <CheckCircle2 size={16} className="is-pass" />;
  if (status === "fail") return <XCircle size={16} className="is-fail" />;
  if (status === "warn") return <AlertTriangle size={16} className="is-warn" />;
  return <MinusCircle size={16} className="is-skip" />;
}

/** Where the company is on the map. The admin can place it by hand. */
function CompanyLocation({ company: c, a, onSaved }) {
  const [open, setOpen] = useState(false);
  const [pin, setPin] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  const placed = c.lat != null && c.lng != null;
  const note = !placed ? a.locationMissing : { area: a.locationArea, admin: a.locationAdmin }[c.geoPrecision] || a.locationFound;

  const close = () => {
    setOpen(false);
    setPin(null);
    setError("");
  };
  const save = async () => {
    setBusy(true);
    setError("");
    try {
      await api.adminSetLocation(c.id, pin);
      await onSaved();
      close();
    } catch (err) {
      setError(err?.message || a.loadFailed);
    } finally {
      setBusy(false);
    }
  };

  return (
    <>
      <h3>{a.locationTitle}</h3>
      <p className={placed ? "adm-muted" : "adm-error"}>{note}</p>
      {open ? (
        <div className="adm-place">
          <p className="adm-muted">{a.locationHint}</p>
          <LeafletMap
            pickerMode
            center={placed ? [c.lat, c.lng] : [22.5, 79]}
            zoom={placed ? 14 : 4}
            height="320px"
            onPickLocation={(lat, lng) => setPin({ lat, lng })}
          />
          {error && <span className="adm-error" role="alert">{error}</span>}
          <div className="adm-row">
            <button type="button" className="sx-btn sx-btn--primary" disabled={!pin || busy} onClick={save}>
              {busy ? <Loader2 size={15} className="spin-precision" /> : <Check size={15} />}
              <span>{a.locationSave}</span>
            </button>
            <button type="button" className="sx-btn sx-btn--ghost" onClick={close}>
              {a.cancel}
            </button>
          </div>
        </div>
      ) : (
        <div className="adm-row">
          <button type="button" className="sx-btn sx-btn--ghost" onClick={() => setOpen(true)}>
            <MapPin size={15} />
            <span>{placed ? a.locationMove : a.locationSet}</span>
          </button>
        </div>
      )}
    </>
  );
}

function CompanyDetail({ id, a, onChanged }) {
  const [data, setData] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState("");
  const [denying, setDenying] = useState(false);
  const [reason, setReason] = useState("");

  const load = useCallback(async () => {
    try {
      setData(await api.adminCompany(id));
      setError("");
    } catch (err) {
      setError(err?.message || a.loadFailed);
    }
  }, [id, a.loadFailed]);

  useEffect(() => {
    let off = false;
    api
      .adminCompany(id)
      .then((res) => {
        if (!off) setData(res);
      })
      .catch((err) => {
        if (!off) setError(err?.message || a.loadFailed);
      });
    return () => {
      off = true;
    };
  }, [id, a.loadFailed]);

  const decide = async (kind) => {
    setBusy(kind);
    setError("");
    try {
      if (kind === "approve") await api.adminApprove(id);
      else await api.adminDeny(id, reason.trim());
      setDenying(false);
      setReason("");
      await load();
      onChanged();
    } catch (err) {
      setError(err?.message || a.loadFailed);
    } finally {
      setBusy("");
    }
  };

  if (!data) {
    return <div className="adm-detail adm-detail--empty">{error ? <span className="adm-error">{error}</span> : <Loader2 className="spin-precision" />}</div>;
  }
  const c = data.company;
  const checks = c.autoChecks?.checks || [];
  const label = { pass: a.checkPass, warn: a.checkWarn, fail: a.checkFail, skipped: a.checkSkipped };
  const isImage = data.documentUrl && /\.(png|jpe?g)(\?|$)/i.test(data.documentUrl.split("?")[0]);

  return (
    <div className="adm-detail">
      <div className="adm-detail__head">
        <div>
          <h2>{c.companyName}</h2>
          <p className="mono">{c.id}</p>
        </div>
        <span className={`adm-pill adm-pill--${c.approvalStatus}`}>{c.approvalStatus}</span>
      </div>

      <dl className="adm-facts">
        <div><dt>{a.regTypes[c.regType] || "—"}</dt><dd className="mono">{c.regNumber || "—"}</dd></div>
        <div><dt>{a.contact}</dt><dd>{c.contactName || "—"}<br />{c.email || "—"}<br />{c.phone || ""}</dd></div>
        <div><dt>{a.addressTitle}</dt><dd>{c.address || "—"}<br /><span className="adm-muted">{c.district ? `${c.district} · ` : ""}{c.geoPrecision || "—"}</span></dd></div>
        <div><dt>{a.unitType}</dt><dd>{c.unitType}{c.isDemo ? " (demo)" : ""}</dd></div>
        <div><dt>{a.submittedOn}</dt><dd>{c.submittedAt ? new Date(c.submittedAt).toLocaleString("en-IN") : "—"}</dd></div>
      </dl>

      <h3>{a.autoChecks}</h3>
      {checks.length === 0 ? (
        <p className="adm-muted">—</p>
      ) : (
        <ul className="adm-checks">
          {checks.map((ck) => (
            <li key={ck.key} title={label[ck.status]}>
              <StatusIcon status={ck.status} />
              <div>
                <b>{ck.label}</b>
                <span>{ck.detail}</span>
              </div>
            </li>
          ))}
        </ul>
      )}

      <CompanyLocation company={c} a={a} onSaved={load} />

      <h3>{a.documentTitle}</h3>
      {data.documentUrl ? (
        <div className="adm-doc">
          {isImage && <img src={data.documentUrl} alt="" />}
          <a href={data.documentUrl} target="_blank" rel="noreferrer noopener" className="sx-btn sx-btn--ghost">
            <ExternalLink size={15} />
            <span>{a.openDocument}</span>
          </a>
        </div>
      ) : (
        <p className="adm-muted">{a.noDocument}</p>
      )}

      {c.decisionReason && c.approvalStatus === "denied" && (
        <div className="sx-gate__reason">
          <b>{a.reasonLabel}</b>
          <p>{c.decisionReason}</p>
        </div>
      )}

      {error && (
        <div className="sx-auth__error" role="alert">
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {denying ? (
        <div className="adm-deny">
          <label className="sx-auth__label">{a.denyReason}</label>
          <textarea rows={3} maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} />
          <div className="adm-row">
            <button type="button" className="sx-btn sx-btn--primary adm-btn--danger" disabled={reason.trim().length < 3 || busy === "deny"} onClick={() => decide("deny")}>
              {busy === "deny" ? <Loader2 size={15} className="spin-precision" /> : <X size={15} />}
              <span>{a.confirmDeny}</span>
            </button>
            <button type="button" className="sx-btn sx-btn--ghost" onClick={() => setDenying(false)}>
              {a.cancel}
            </button>
          </div>
        </div>
      ) : (
        <div className="adm-row">
          {c.approvalStatus !== "approved" && (
            <button type="button" className="sx-btn sx-btn--primary" disabled={busy === "approve" || c.lat == null || c.lng == null} onClick={() => decide("approve")}>
              {busy === "approve" ? <Loader2 size={15} className="spin-precision" /> : <Check size={15} />}
              <span>{a.approve}</span>
            </button>
          )}
          {c.approvalStatus !== "denied" && (
            <button type="button" className="sx-btn sx-btn--ghost" onClick={() => setDenying(true)}>
              <X size={15} />
              <span>{a.deny}</span>
            </button>
          )}
        </div>
      )}

      {data.history.length > 0 && (
        <>
          <h3>{a.history}</h3>
          <ul className="adm-history">
            {data.history.map((h, i) => (
              <li key={i}>
                <b>{h.action.replaceAll("_", " ")}</b> <span>{h.actor || ""}</span> <time>{new Date(h.at).toLocaleString("en-IN")}</time>
                {h.reason && <em>{h.reason}</em>}
              </li>
            ))}
          </ul>
        </>
      )}
    </div>
  );
}

/** Hidden admin page (no link anywhere in the app). */
export function AdminPage() {
  const { t } = useApp();
  const a = t.approval;
  const navigate = useNavigate();
  const [theme, toggleTheme] = useSiteTheme();
  const [ready, setReady] = useState(false);
  const [status, setStatus] = useState("pending");
  const [q, setQ] = useState("");
  const [list, setList] = useState([]);
  const [counts, setCounts] = useState({ pending: 0, approved: 0, denied: 0 });
  const [selected, setSelected] = useState(null);
  const [error, setError] = useState("");

  const load = useCallback(async () => {
    try {
      const res = await api.adminCompanies({ status, q });
      setList(res.companies);
      setCounts(res.counts);
      setError("");
    } catch (err) {
      if (err?.status === 401) return navigate("/admin/login", { replace: true });
      setError(err?.message || a.loadFailed);
    }
  }, [status, q, navigate, a.loadFailed]);

  useEffect(() => {
    api
      .adminMe()
      .then(() => setReady(true))
      .catch(() => navigate("/admin/login", { replace: true }));
  }, [navigate]);

  useEffect(() => {
    if (!ready) return undefined;
    const timer = setTimeout(load, q ? 250 : 0);
    return () => clearTimeout(timer);
  }, [ready, load, q]);

  if (!ready) return null;
  const tabLabel = { pending: a.tabPending, approved: a.tabApproved, denied: a.tabDenied, "": a.tabAll };

  return (
    <div className="sx adm" data-site-theme={theme}>
      <div className="sx-backdrop" aria-hidden="true" />
      <header className="sx-auth__bar">
        <span className="adm-title"><ShieldCheck size={16} /> {a.adminTitle}</span>
        <Brand compact onClick={() => {}} />
        <div className="sx-nav__actions">
          <LangToggle />
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
          <button
            type="button"
            className="sx-chip-btn adm-signout"
            aria-label={a.adminSignOut}
            onClick={async () => {
              await api.adminLogout().catch(() => {});
              navigate("/admin/login", { replace: true });
            }}
          >
            <LogOut size={14} /> <span>{a.adminSignOut}</span>
          </button>
        </div>
      </header>

      <main className="adm-main">
        <section className="adm-list">
          <div className="adm-tabs" role="tablist">
            {TABS.map((tab) => (
              <button key={tab || "all"} type="button" role="tab" aria-selected={status === tab} className={status === tab ? "is-on" : ""} onClick={() => { setStatus(tab); setSelected(null); }}>
                {tabLabel[tab]}
                {tab && <span>{counts[tab] ?? 0}</span>}
              </button>
            ))}
          </div>
          <label className="adm-search">
            <Search size={15} />
            <input value={q} onChange={(e) => setQ(e.target.value)} placeholder={a.adminSearch} />
          </label>
          {error && <div className="adm-error">{error}</div>}
          <ul>
            {list.length === 0 && <li className="adm-muted">{a.nothingHere}</li>}
            {list.map((c) => (
              <li key={c.id}>
                <button type="button" className={selected === c.id ? "is-on" : ""} onClick={() => setSelected(c.id)}>
                  <b>{c.companyName}</b>
                  <span>{c.regType ? `${a.regTypes[c.regType]} · ${c.regNumber}` : c.unitType}</span>
                  <span className="adm-list__meta">
                    <i className={`adm-dot adm-dot--${c.autoChecks?.summary || "review"}`} />
                    {c.submittedAt ? new Date(c.submittedAt).toLocaleDateString("en-IN") : ""}
                    <span className={`adm-pill adm-pill--${c.approvalStatus}`}>{c.approvalStatus}</span>
                  </span>
                </button>
              </li>
            ))}
          </ul>
        </section>
        <section className="adm-pane">
          {selected ? <CompanyDetail key={selected} id={selected} a={a} onChanged={load} /> : <div className="adm-detail adm-detail--empty adm-muted">{a.selectCompany}</div>}
        </section>
      </main>
    </div>
  );
}

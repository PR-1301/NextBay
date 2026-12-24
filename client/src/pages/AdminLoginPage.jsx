import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { AlertCircle, Loader2, Lock, ShieldCheck, User } from "lucide-react";
import { api } from "../lib/api";
import { useApp } from "../context/useApp";
import { Brand } from "../site/SiteChrome";
import { useSiteTheme } from "../site/useSiteTheme";
import "../site/site.css";
import "./approval.css";

/** Hidden admin sign-in (reachable only by typing /admin/login). */
export function AdminLoginPage() {
  const { t } = useApp();
  const a = t.approval;
  const navigate = useNavigate();
  const [theme] = useSiteTheme();
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const submit = async (e) => {
    e.preventDefault();
    setLoading(true);
    setError("");
    try {
      await api.adminLogin({ username: username.trim(), password });
      navigate("/admin", { replace: true });
    } catch (err) {
      setError(err?.message || t.flow.genericError);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="sx sx-gate" data-site-theme={theme}>
      <div className="sx-backdrop" aria-hidden="true" />
      <header className="sx-auth__bar">
        <span />
        <Brand compact onClick={() => {}} />
        <span />
      </header>
      <main className="sx-gate__main">
        <section className="sx-gate__card sx-gate__card--narrow">
          <div className="sx-gate__icon"><ShieldCheck size={28} /></div>
          <h1 className="sx-auth__h1">{a.adminSignIn}</h1>
          {error && (
            <div className="sx-auth__error" role="alert" style={{ margin: "12px 0" }}>
              <AlertCircle size={16} />
              <span>{error}</span>
            </div>
          )}
          <form className="sx-auth__form" onSubmit={submit}>
            <label className="sx-field">
              <span className="sx-auth__label">{a.adminUsername}</span>
              <span className="sx-field__box">
                <User size={16} />
                <input required value={username} onChange={(e) => setUsername(e.target.value)} autoComplete="username" />
              </span>
            </label>
            <label className="sx-field">
              <span className="sx-auth__label">{a.adminPassword}</span>
              <span className="sx-field__box">
                <Lock size={16} />
                <input type="password" required value={password} onChange={(e) => setPassword(e.target.value)} autoComplete="current-password" />
              </span>
            </label>
            <button type="submit" disabled={loading} className="sx-btn sx-btn--primary sx-btn--lg sx-btn--block">
              {loading && <Loader2 size={17} className="spin-precision" />}
              <span>{a.adminLogin}</span>
            </button>
          </form>
        </section>
      </main>
    </div>
  );
}

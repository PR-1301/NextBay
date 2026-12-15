import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  ShieldCheck,
  Store,
  User,
} from "lucide-react";
import { useApp } from "../context/useApp";
import { DEMO_DEALERS } from "../data/mockData";
import { AuthShell } from "../site/AuthShell";
import { shutterNavigate } from "../site/transitions";

export function LoginPage() {
  const { t, login, loginAsDemo } = useApp();
  const navigate = useNavigate();
  const go = (to) => shutterNavigate(navigate, to);

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");
  const [dealerPickerOpen, setDealerPickerOpen] = useState(false);

  const handleLogin = async (e) => {
    e.preventDefault();
    const trimmedUser = username.trim();
    if (!trimmedUser || !password) {
      setError(t.auth.usernameInvalid);
      return;
    }

    setError("");
    setLoading(true);
    try {
      await login({ username: trimmedUser, password, rememberMe });
      go("/app");
    } catch (err) {
      setError(err?.message || "Login failed. Please check your username and password.");
    } finally {
      setLoading(false);
    }
  };

  const handleQuickPreset = async (presetRole, unitId = null) => {
    setError("");
    setLoading(true);
    try {
      await loginAsDemo(presetRole, null, unitId);
      go("/app");
    } catch (err) {
      setError(err?.message || "Demo login failed.");
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      steps={[t.site.stepAccount]}
      stepIndex={0}
      title={t.auth.loginTitle}
      subtitle={t.auth.loginSubtitle}
      footer={
        <>
          <div className="sx-auth__demo">
            <span className="sx-auth__label">{t.auth.quickDemo}</span>
            <div className="sx-auth__demo-grid">
              <button type="button" disabled={loading} className="sx-role" onClick={() => handleQuickPreset("factory", "unit-b")}>
                <Building2 size={18} className="sx-role__ico sx-role__ico--a" />
                <span>{t.auth.factoryDemo}</span>
                <ArrowRight size={15} />
              </button>
              <button
                type="button"
                disabled={loading}
                className={`sx-role ${dealerPickerOpen ? "is-open" : ""}`}
                aria-expanded={dealerPickerOpen}
                onClick={() => setDealerPickerOpen((v) => !v)}
              >
                <Store size={18} className="sx-role__ico sx-role__ico--c" />
                <span>{t.auth.dealerDemo}</span>
                <ArrowRight size={15} />
              </button>
            </div>

            {dealerPickerOpen && (
              <div className="sx-auth__dealer-list" role="group" aria-label="Select demo dealer">
                <span className="sx-auth__label">Select which dealer account to sign in as:</span>
                {DEMO_DEALERS.map((dealer) => (
                  <button
                    key={dealer.id}
                    type="button"
                    disabled={loading}
                    className="sx-role sx-role--dealer-opt"
                    onClick={() => handleQuickPreset("dealer", dealer.id)}
                  >
                    <Store size={16} className="sx-role__ico sx-role__ico--c" />
                    <span className="sx-role__meta">
                      <b>{dealer.name}</b>
                      <small>{dealer.clusterLabel} · {dealer.contactPerson}</small>
                    </span>
                    <ArrowRight size={14} />
                  </button>
                ))}
              </div>
            )}
          </div>
          <p className="sx-auth__switch">
            {t.auth.noAccount}{" "}
            <button type="button" onClick={() => go("/signup")}>
              {t.auth.goToSignup}
            </button>
          </p>
        </>
      }
    >
      <form className="sx-auth__form" onSubmit={handleLogin}>
        {error && (
          <div className="sx-auth__error" role="alert">
            <AlertCircle size={16} />
            <span>{error}</span>
          </div>
        )}

        <label className="sx-field">
          <span className="sx-auth__label">{t.auth.usernameLabel}</span>
          <span className="sx-field__box">
            <User size={16} />
            <input
              type="text"
              required
              value={username}
              onChange={(e) => setUsername(e.target.value)}
              placeholder={t.auth.usernamePlaceholder}
              autoComplete="username"
            />
          </span>
        </label>

        <label className="sx-field">
          <span className="sx-auth__label">{t.auth.passwordLabel}</span>
          <span className="sx-field__box">
            <Lock size={16} />
            <input
              type={showPassword ? "text" : "password"}
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder={t.auth.passwordPlaceholder}
              autoComplete="current-password"
            />
            <button
              type="button"
              className="sx-field__toggle"
              aria-label={showPassword ? "Hide password" : "Show password"}
              onClick={() => setShowPassword((v) => !v)}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </span>
        </label>

        <label className="sx-check">
          <input type="checkbox" checked={rememberMe} onChange={(e) => setRememberMe(e.target.checked)} />
          <span>{t.auth.rememberMe}</span>
        </label>

        <button type="submit" disabled={loading || !username.trim() || !password} className="sx-btn sx-btn--primary sx-btn--lg sx-btn--block">
          {loading ? <Loader2 size={17} className="spin-precision" /> : <ShieldCheck size={17} />}
          <span>{t.auth.signIn}</span>
          {!loading && <ArrowRight size={17} />}
        </button>
      </form>
    </AuthShell>
  );
}

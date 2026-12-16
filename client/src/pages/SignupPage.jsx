import { useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Lock,
  MapPin,
  Phone,
  Store,
  User,
} from "lucide-react";
import { LeafletMap } from "../components/LeafletMap";
import { useApp } from "../context/useApp";
import { AuthShell } from "../site/AuthShell";
import { shutterNavigate } from "../site/transitions";

const USERNAME_RE = /^[a-z0-9._-]+$/;

export function SignupPage() {
  const { t, signup } = useApp();
  const navigate = useNavigate();
  const go = (to) => shutterNavigate(navigate, to);

  const [step, setStep] = useState("account"); // 'account' | 'setup'
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);

  const [role, setRole] = useState("factory");
  const [unitName, setUnitName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [phone, setPhone] = useState("");
  const [coords, setCoords] = useState({ lat: 21.1102, lng: 78.9939 });

  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const handleAccountNext = (e) => {
    e.preventDefault();
    const normalized = username.trim().toLowerCase();
    if (normalized.length < 3 || !USERNAME_RE.test(normalized)) {
      setError(t.auth.usernameInvalid);
      return;
    }
    if (password.length < 6) {
      setError(t.auth.passwordTooShort);
      return;
    }
    if (password !== confirmPassword) {
      setError(t.auth.passwordMismatch);
      return;
    }
    setError("");
    setUsername(normalized);
    setStep("setup");
  };

  const handleCompleteSignup = async (e) => {
    e.preventDefault();
    setError("");
    setLoading(true);
    try {
      await signup({
        username: username.trim().toLowerCase(),
        password,
        companyName: unitName.trim(),
        unitName: unitName.trim(),
        unitType: role,
        contactName: contactPerson.trim(),
        phone: phone.trim(),
        address: `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)} • MIDC Cluster`,
        lat: coords.lat,
        lng: coords.lng,
        machines: role === "factory" ? ["Lathe Line 2", "CNC Milling #4", "Hydraulic Press A"] : [],
      });
      go("/app");
    } catch (err) {
      setError(err?.message || "Could not create account. Please try again.");
    } finally {
      setLoading(false);
    }
  };

  const stepIndex = step === "account" ? 0 : 1;

  return (
    <AuthShell
      steps={[t.site.stepAccount, t.site.stepSetup]}
      stepIndex={stepIndex}
      title={t.auth.signupTitle}
      subtitle={t.auth.signupSubtitle}
      wide={step === "setup"}
      footer={
        <p className="sx-auth__switch">
          {t.auth.hasAccount}{" "}
          <button type="button" onClick={() => go("/login")}>
            {t.auth.goToLogin}
          </button>
        </p>
      }
    >
      {error && (
        <div className="sx-auth__error" role="alert" style={{ marginBottom: 14 }}>
          <AlertCircle size={16} />
          <span>{error}</span>
        </div>
      )}

      {step === "account" && (
        <form className="sx-auth__form" onSubmit={handleAccountNext}>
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
                minLength={6}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder={t.auth.passwordPlaceholder}
                autoComplete="new-password"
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

          <label className="sx-field">
            <span className="sx-auth__label">{t.auth.confirmPasswordLabel}</span>
            <span className="sx-field__box">
              <Lock size={16} />
              <input
                type={showPassword ? "text" : "password"}
                required
                minLength={6}
                value={confirmPassword}
                onChange={(e) => setConfirmPassword(e.target.value)}
                placeholder={t.auth.confirmPasswordPlaceholder}
                autoComplete="new-password"
              />
            </span>
          </label>

          <button type="submit" className="sx-btn sx-btn--primary sx-btn--lg sx-btn--block">
            <span>{t.auth.continueSetup}</span>
            <ArrowRight size={17} />
          </button>
        </form>
      )}

      {step === "setup" && (
        <form onSubmit={handleCompleteSignup} className="sx-auth__form">
          <div className="sx-roles" role="radiogroup">
            {[
              { id: "factory", title: t.auth.roleFactory, desc: t.auth.roleFactoryDesc, icon: Building2, tone: "a" },
              { id: "dealer", title: t.auth.roleDealer, desc: t.auth.roleDealerDesc, icon: Store, tone: "c" },
            ].map((opt) => {
              const Icon = opt.icon;
              const active = role === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  role="radio"
                  aria-checked={active}
                  className={`sx-rolecard sx-rolecard--${opt.tone} ${active ? "is-on" : ""}`}
                  onClick={() => setRole(opt.id)}
                >
                  <span className="sx-rolecard__top">
                    <Icon size={20} />
                    <span className="sx-rolecard__tick">{active && <Check size={13} />}</span>
                  </span>
                  <b>{opt.title}</b>
                  <small>{opt.desc}</small>
                </button>
              );
            })}
          </div>

          <div className="sx-auth__two">
            <label className="sx-field">
              <span className="sx-auth__label">{t.auth.unitName}</span>
              <span className="sx-field__box sx-field__box--plain">
                <input required placeholder="e.g. Bharat Gears — Unit B" value={unitName} onChange={(e) => setUnitName(e.target.value)} />
              </span>
            </label>
            <label className="sx-field">
              <span className="sx-auth__label">{t.auth.contactPerson}</span>
              <span className="sx-field__box sx-field__box--plain">
                <input required placeholder="e.g. Rajesh Kulkarni" value={contactPerson} onChange={(e) => setContactPerson(e.target.value)} />
              </span>
            </label>
          </div>

          <label className="sx-field">
            <span className="sx-auth__label">{t.auth.phoneOptional}</span>
            <span className="sx-field__box">
              <Phone size={16} />
              <input type="tel" placeholder="+91 98230 44120" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
            </span>
          </label>

          <div className="sx-field">
            <span className="sx-auth__label sx-auth__label--row">
              <span>
                <MapPin size={14} /> {t.auth.locationPin}
              </span>
              <em className="mono">
                {coords.lat.toFixed(4)}, {coords.lng.toFixed(4)}
              </em>
            </span>
            <div className="sx-auth__map">
              <LeafletMap center={[coords.lat, coords.lng]} zoom={14} pickerMode onPickLocation={(lat, lng) => setCoords({ lat, lng })} />
            </div>
          </div>

          <button type="submit" disabled={loading} className="sx-btn sx-btn--primary sx-btn--lg sx-btn--block">
            {loading ? <Loader2 size={17} className="spin-precision" /> : null}
            <span>{t.auth.completeSetup}</span>
            {!loading && <ArrowRight size={17} />}
          </button>

          <button type="button" className="sx-auth__link" onClick={() => { setError(""); setStep("account"); }}>
            {t.auth.backToAccount}
          </button>
        </form>
      )}
    </AuthShell>
  );
}

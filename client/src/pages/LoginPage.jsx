import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Building2,
  Eye,
  EyeOff,
  Loader2,
  Store,
} from "lucide-react";
import { NagpurAuthLayout } from "../components/auth/NagpurAuthLayout";
import { useApp } from "../context/useApp";

export function LoginPage() {
  const { lang, t, loginAsDemo } = useApp();
  const navigate = useNavigate();
  const isHi = lang === "hi";

  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [rememberMe, setRememberMe] = useState(true);
  const [fieldErrors, setFieldErrors] = useState({});
  const [authError, setAuthError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    const errors = {};
    if (!username.trim()) {
      errors.username = isHi ? "कृपया अपना यूज़रनेम दर्ज करें।" : "Username is required.";
    }
    if (!password) {
      errors.password = isHi ? "कृपया अपना पासवर्ड दर्ज करें।" : "Password is required.";
    }
    setFieldErrors(errors);
    setAuthError("");
    if (Object.keys(errors).length > 0) return;

    const loginEndpoint = import.meta.env.VITE_AUTH_LOGIN_URL;
    if (!loginEndpoint) {
      setAuthError(
        isHi
          ? "बैकएंड पर यूज़रनेम/पासवर्ड लॉगिन अभी कॉन्फ़िगर नहीं है। ऐप देखने के लिए नीचे Factory Demo या Dealer Demo का उपयोग करें।"
          : "Username/password authentication is not enabled on the current backend. Use Factory Demo or Dealer Demo below to explore the app."
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(loginEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ username: username.trim(), password, rememberMe }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setAuthError(
          data.error ||
            (isHi ? "अमान्य यूज़रनेम या पासवर्ड।" : "Invalid username or password.")
        );
        return;
      }
      if (data.token && data.unit) {
        if (rememberMe) {
          localStorage.setItem("sparelink_token", data.token);
        }
        await loginAsDemo(data.unit.unitType || "factory", data.unit);
        navigate("/app");
      } else {
        setAuthError(
          isHi ? "प्रमाणीकरण प्रतिक्रिया अपूर्ण है।" : "Unexpected authentication response."
        );
      }
    } catch {
      setAuthError(
        isHi
          ? "प्रमाणीकरण सर्वर से कनेक्ट नहीं हो सका।"
          : "Unable to reach the authentication server."
      );
    } finally {
      setLoading(false);
    }
  };

  const handleQuickPreset = async (presetRole) => {
    setLoading(true);
    try {
      await loginAsDemo(presetRole);
      navigate("/app");
    } finally {
      setLoading(false);
    }
  };

  return (
    <NagpurAuthLayout mode="login">
      <h1 className="sl-auth-heading">
        {isHi ? "SpareLink में लॉग इन करें" : "Log in to SpareLink"}
      </h1>
      <p className="sl-auth-sub">
        {isHi
          ? "अपने औद्योगिक क्लस्टर नेटवर्क और इन्वेंट्री तक पहुँचें।"
          : "Access your industrial cluster network and spare inventory."}
      </p>

      <form onSubmit={handleSubmit} noValidate className="sl-auth-form">
        <div className="sl-auth-field">
          <label htmlFor="sl-login-username" className="sl-auth-label">
            {isHi ? "यूज़रनेम" : "Username"}
          </label>
          <div className="sl-auth-input-wrap">
            <input
              id="sl-login-username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (fieldErrors.username) setFieldErrors((p) => ({ ...p, username: "" }));
              }}
              placeholder={isHi ? "अपना यूज़रनेम दर्ज करें" : "Enter your username"}
              aria-invalid={Boolean(fieldErrors.username)}
              className="sl-auth-input"
            />
          </div>
          {fieldErrors.username && (
            <span className="sl-auth-error">{fieldErrors.username}</span>
          )}
        </div>

        <div className="sl-auth-field">
          <label htmlFor="sl-login-password" className="sl-auth-label">
            {isHi ? "पासवर्ड" : "Password"}
          </label>
          <div className="sl-auth-input-wrap">
            <input
              id="sl-login-password"
              type={showPassword ? "text" : "password"}
              autoComplete="current-password"
              value={password}
              onChange={(e) => {
                setPassword(e.target.value);
                if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: "" }));
              }}
              placeholder={isHi ? "अपना पासवर्ड दर्ज करें" : "Enter your password"}
              aria-invalid={Boolean(fieldErrors.password)}
              className="sl-auth-input sl-auth-input--with-toggle"
            />
            <button
              type="button"
              className="sl-auth-pw-toggle"
              onClick={() => setShowPassword((v) => !v)}
              aria-label={showPassword ? "Hide password" : "Show password"}
            >
              {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
            </button>
          </div>
          {fieldErrors.password && (
            <span className="sl-auth-error">{fieldErrors.password}</span>
          )}
        </div>

        <div className="sl-auth-row">
          <label className="sl-auth-check">
            <input
              type="checkbox"
              checked={rememberMe}
              onChange={(e) => setRememberMe(e.target.checked)}
            />
            <span>{isHi ? "मुझे याद रखें" : "Remember me"}</span>
          </label>
        </div>

        {authError && (
          <div className="sl-auth-banner-error" role="alert">
            {authError}
          </div>
        )}

        <button type="submit" disabled={loading} className="sl-auth-submit">
          {loading ? (
            <Loader2 size={16} className="spin-precision" />
          ) : (
            <ArrowRight size={16} />
          )}
          <span>{isHi ? "लॉग इन" : "LOG IN"}</span>
        </button>
      </form>

      <div className="sl-auth-divider">
        <span>{isHi ? "या डेमो के साथ जारी रखें" : "OR CONTINUE WITH DEMO"}</span>
      </div>

      <div className="sl-auth-demo-grid">
        <button
          type="button"
          onClick={() => handleQuickPreset("factory")}
          className="sl-auth-demo-btn"
        >
          <Building2 size={15} color="#E16F3D" />
          <span>{t.auth.factoryDemo}</span>
        </button>
        <button
          type="button"
          onClick={() => handleQuickPreset("dealer")}
          className="sl-auth-demo-btn"
        >
          <Store size={15} color="#55B9EF" />
          <span>{t.auth.dealerDemo}</span>
        </button>
      </div>

      <div className="sl-auth-footer">
        {isHi ? "खाता नहीं है?" : "Don't have an account?"}{" "}
        <Link to="/signup" className="sl-auth-link">
          {isHi ? "खाता बनाएं" : "Create an account"}
        </Link>
      </div>
    </NagpurAuthLayout>
  );
}

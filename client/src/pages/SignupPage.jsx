import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  Loader2,
  Store,
} from "lucide-react";
import { NagpurAuthLayout } from "../components/auth/NagpurAuthLayout";
import { useApp } from "../context/useApp";

export function SignupPage() {
  const { lang, t, loginAsDemo } = useApp();
  const navigate = useNavigate();
  const isHi = lang === "hi";

  const [role, setRole] = useState("factory");
  const [username, setUsername] = useState("");
  const [password, setPassword] = useState("");
  const [confirmPassword, setConfirmPassword] = useState("");
  const [showPassword, setShowPassword] = useState(false);
  const [showConfirm, setShowConfirm] = useState(false);
  const [unitName, setUnitName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [phone, setPhone] = useState("");
  const [fieldErrors, setFieldErrors] = useState({});
  const [signupError, setSignupError] = useState("");
  const [loading, setLoading] = useState(false);

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (loading) return;

    const errors = {};
    if (!username.trim() || username.trim().length < 3) {
      errors.username = isHi
        ? "कम से कम 3 अक्षरों का यूज़रनेम दर्ज करें।"
        : "Username must be at least 3 characters.";
    }
    if (!password || password.length < 6) {
      errors.password = isHi
        ? "पासवर्ड कम से कम 6 अक्षरों का होना चाहिए।"
        : "Password must be at least 6 characters.";
    }
    if (confirmPassword !== password) {
      errors.confirmPassword = isHi
        ? "दोनों पासवर्ड मेल नहीं खाते।"
        : "Passwords do not match.";
    }
    if (!unitName.trim()) {
      errors.unitName = isHi
        ? "यूनिट / कंपनी का नाम आवश्यक है।"
        : "Unit or company name is required.";
    }
    if (!contactPerson.trim()) {
      errors.contactPerson = isHi
        ? "संपर्क व्यक्ति का नाम आवश्यक है।"
        : "Contact person name is required.";
    }

    setFieldErrors(errors);
    setSignupError("");
    if (Object.keys(errors).length > 0) return;

    const signupEndpoint = import.meta.env.VITE_AUTH_SIGNUP_URL;
    if (!signupEndpoint) {
      setSignupError(
        isHi
          ? "बैकएंड पर यूज़रनेम/पासवर्ड पंजीकरण अभी सक्षम नहीं है। आप लॉगिन पेज से Factory Demo या Dealer Demo आज़मा सकते हैं।"
          : "Username/password account registration is not enabled on the current backend. You can explore the platform via Demo Login on the login page."
      );
      return;
    }

    setLoading(true);
    try {
      const res = await fetch(signupEndpoint, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          unitType: role,
          username: username.trim(),
          password,
          companyName: unitName.trim(),
          unitName: unitName.trim(),
          contactName: contactPerson.trim(),
          phone: phone.trim(),
        }),
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok) {
        setSignupError(
          data.error ||
            (isHi ? "खाता बनाने में त्रुटि हुई।" : "Unable to create account.")
        );
        return;
      }
      if (data.token && data.unit) {
        await loginAsDemo(data.unit.unitType || role, data.unit);
        navigate("/app");
      } else {
        setSignupError(
          isHi ? "पंजीकरण प्रतिक्रिया अपूर्ण है।" : "Unexpected registration response."
        );
      }
    } catch {
      setSignupError(
        isHi
          ? "पंजीकरण सर्वर से कनेक्ट नहीं हो सका।"
          : "Unable to reach the registration server."
      );
    } finally {
      setLoading(false);
    }
  };

  return (
    <NagpurAuthLayout wide mode="signup">
      <h1 className="sl-auth-heading">
        {isHi ? "अपना SpareLink खाता बनाएं" : "Create your SpareLink Account"}
      </h1>
      <p className="sl-auth-sub">
        {isHi
          ? "औद्योगिक नेटवर्क से जुड़ें और नजदीकी फैक्ट्रियों व डीलरों से संपर्क करें।"
          : "Join the industrial network and connect with nearby factories and dealers."}
      </p>

      <form onSubmit={handleSubmit} noValidate className="sl-auth-form">
        {/* Account Type */}
        <div className="sl-auth-field">
          <span className="sl-auth-label">
            {isHi ? "खाता प्रकार" : "Account Type"}
          </span>
          <div className="sl-auth-roles">
            {[
              {
                id: "factory",
                title: t.auth.roleFactory,
                desc: t.auth.roleFactoryDesc,
                icon: Building2,
                color: "#E16F3D",
              },
              {
                id: "dealer",
                title: t.auth.roleDealer,
                desc: t.auth.roleDealerDesc,
                icon: Store,
                color: "#55B9EF",
              },
            ].map((opt) => {
              const Icon = opt.icon;
              const active = role === opt.id;
              return (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => setRole(opt.id)}
                  className={`sl-auth-role-btn ${active ? "is-active" : ""}`}
                >
                  <div className="sl-auth-role-top">
                    <Icon size={16} color={opt.color} />
                    {active && <Check size={14} color={opt.color} />}
                  </div>
                  <div className="sl-auth-role-title">{opt.title}</div>
                  <div className="sl-auth-role-desc">{opt.desc}</div>
                </button>
              );
            })}
          </div>
        </div>

        {/* 2-Column Desktop Form Grid:
            Row 1: Username | Password
            Row 2: Confirm Password | Unit / Shop Name
            Row 3: Contact Person | Contact Phone */}
        <div className="sl-auth-grid-2">
          <div className="sl-auth-field">
            <label htmlFor="sl-signup-username" className="sl-auth-label">
              {isHi ? "यूज़रनेम" : "Username"}
            </label>
            <input
              id="sl-signup-username"
              type="text"
              autoComplete="username"
              value={username}
              onChange={(e) => {
                setUsername(e.target.value);
                if (fieldErrors.username) setFieldErrors((p) => ({ ...p, username: "" }));
              }}
              placeholder={isHi ? "एक यूज़रनेम चुनें" : "Choose a username"}
              aria-invalid={Boolean(fieldErrors.username)}
              className="sl-auth-input"
            />
            {fieldErrors.username && (
              <span className="sl-auth-error">{fieldErrors.username}</span>
            )}
          </div>

          <div className="sl-auth-field">
            <label htmlFor="sl-signup-password" className="sl-auth-label">
              {isHi ? "पासवर्ड" : "Password"}
            </label>
            <div className="sl-auth-input-wrap">
              <input
                id="sl-signup-password"
                type={showPassword ? "text" : "password"}
                autoComplete="new-password"
                value={password}
                onChange={(e) => {
                  setPassword(e.target.value);
                  if (fieldErrors.password) setFieldErrors((p) => ({ ...p, password: "" }));
                }}
                placeholder={isHi ? "पासवर्ड दर्ज करें" : "Create password"}
                aria-invalid={Boolean(fieldErrors.password)}
                className="sl-auth-input sl-auth-input--with-toggle"
              />
              <button
                type="button"
                className="sl-auth-pw-toggle"
                onClick={() => setShowPassword((v) => !v)}
                aria-label={showPassword ? "Hide password" : "Show password"}
              >
                {showPassword ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            {fieldErrors.password && (
              <span className="sl-auth-error">{fieldErrors.password}</span>
            )}
          </div>

          <div className="sl-auth-field">
            <label htmlFor="sl-signup-confirm" className="sl-auth-label">
              {isHi ? "पासवर्ड की पुष्टि करें" : "Confirm Password"}
            </label>
            <div className="sl-auth-input-wrap">
              <input
                id="sl-signup-confirm"
                type={showConfirm ? "text" : "password"}
                autoComplete="new-password"
                value={confirmPassword}
                onChange={(e) => {
                  setConfirmPassword(e.target.value);
                  if (fieldErrors.confirmPassword) {
                    setFieldErrors((p) => ({ ...p, confirmPassword: "" }));
                  }
                }}
                placeholder={isHi ? "पासवर्ड दोबारा दर्ज करें" : "Repeat password"}
                aria-invalid={Boolean(fieldErrors.confirmPassword)}
                className="sl-auth-input sl-auth-input--with-toggle"
              />
              <button
                type="button"
                className="sl-auth-pw-toggle"
                onClick={() => setShowConfirm((v) => !v)}
                aria-label={showConfirm ? "Hide confirm password" : "Show confirm password"}
              >
                {showConfirm ? <EyeOff size={15} /> : <Eye size={15} />}
              </button>
            </div>
            {fieldErrors.confirmPassword && (
              <span className="sl-auth-error">{fieldErrors.confirmPassword}</span>
            )}
          </div>

          <div className="sl-auth-field">
            <label htmlFor="sl-signup-unit" className="sl-auth-label">
              {t.auth.unitName}
            </label>
            <input
              id="sl-signup-unit"
              type="text"
              value={unitName}
              onChange={(e) => {
                setUnitName(e.target.value);
                if (fieldErrors.unitName) setFieldErrors((p) => ({ ...p, unitName: "" }));
              }}
              placeholder="e.g. Bharat Gears — Unit B"
              aria-invalid={Boolean(fieldErrors.unitName)}
              className="sl-auth-input"
            />
            {fieldErrors.unitName && (
              <span className="sl-auth-error">{fieldErrors.unitName}</span>
            )}
          </div>

          <div className="sl-auth-field">
            <label htmlFor="sl-signup-contact" className="sl-auth-label">
              {t.auth.contactPerson}
            </label>
            <input
              id="sl-signup-contact"
              type="text"
              value={contactPerson}
              onChange={(e) => {
                setContactPerson(e.target.value);
                if (fieldErrors.contactPerson) {
                  setFieldErrors((p) => ({ ...p, contactPerson: "" }));
                }
              }}
              placeholder="e.g. Rajesh Kulkarni"
              aria-invalid={Boolean(fieldErrors.contactPerson)}
              className="sl-auth-input"
            />
            {fieldErrors.contactPerson && (
              <span className="sl-auth-error">{fieldErrors.contactPerson}</span>
            )}
          </div>

          <div className="sl-auth-field">
            <label htmlFor="sl-signup-phone" className="sl-auth-label">
              {isHi ? "संपर्क फ़ोन (वैकल्पिक)" : "Contact Phone (Optional)"}
            </label>
            <input
              id="sl-signup-phone"
              type="tel"
              autoComplete="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98230 44120"
              className="sl-auth-input"
            />
          </div>
        </div>

        {signupError && (
          <div className="sl-auth-banner-error" role="alert">
            {signupError}
          </div>
        )}

        <button type="submit" disabled={loading} className="sl-auth-submit">
          {loading ? (
            <Loader2 size={16} className="spin-precision" />
          ) : (
            <ArrowRight size={16} />
          )}
          <span>{isHi ? "खाता बनाएं" : "CREATE ACCOUNT"}</span>
        </button>
      </form>

      <div className="sl-auth-footer">
        {isHi ? "पहले से खाता है?" : "Already have an account?"}{" "}
        <Link to="/login" className="sl-auth-link">
          {isHi ? "लॉग इन करें" : "Log in."}
        </Link>
      </div>
    </NagpurAuthLayout>
  );
}

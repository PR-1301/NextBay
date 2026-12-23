import { useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertCircle,
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Eye,
  EyeOff,
  FileText,
  Loader2,
  Lock,
  Mail,
  MapPin,
  Phone,
  Store,
  User,
} from "lucide-react";
import { useApp } from "../context/useApp";
import { INDIA_STATES } from "../data/indiaStates";
import { api } from "../lib/api";
import { isRegNumberValid } from "../lib/registration";
import { AuthShell } from "../site/AuthShell";
import { shutterNavigate } from "../site/transitions";
import "./approval.css";

const USERNAME_RE = /^[a-z0-9._-]+$/;
const EMAIL_RE = /^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/;
const MAX_DOC_BYTES = 5 * 1024 * 1024;
const DOC_TYPES = ["application/pdf", "image/jpeg", "image/png"];
const LAST_STEP = 3;

/** One labelled input with its own inline error, so a mistake never moves the page around. */
function Field({ id, label, error, hint, children }) {
  return (
    <div className={`sx-field ${error ? "has-error" : ""}`}>
      <label className="sx-auth__label" htmlFor={id}>
        {label}
      </label>
      {children}
      {error && (
        <small className="sx-field__err" id={`${id}-err`} role="alert">
          {error}
        </small>
      )}
      {hint && !error && <small className="sx-field__hint">{hint}</small>}
    </div>
  );
}

export function SignupPage() {
  const { t, signup } = useApp();
  const a = t.approval;
  const navigate = useNavigate();
  const go = (to) => shutterNavigate(navigate, to);
  const formRef = useRef(null);

  const [step, setStep] = useState(0);
  const [v, setV] = useState({
    username: "",
    password: "",
    confirmPassword: "",
    role: "factory",
    unitName: "",
    contactPerson: "",
    email: "",
    phone: "",
    regType: "gstin",
    regNumber: "",
    addressLine: "",
    city: "",
    stateName: "",
    pincode: "",
  });
  const [docFile, setDocFile] = useState(null);
  const [errors, setErrors] = useState({});
  const [showPassword, setShowPassword] = useState(false);
  const [loading, setLoading] = useState(false);
  const [serverError, setServerError] = useState("");

  const setField = (name) => (e) => {
    const value = typeof e === "string" ? e : e.target.value;
    setV((prev) => ({ ...prev, [name]: value }));
    setErrors((prev) => (prev[name] ? { ...prev, [name]: undefined } : prev));
    setServerError("");
  };

  const regError = () =>
    v.regType === "gstin" ? a.errRegGstin : v.regType === "udyam" ? a.errRegUdyam : a.errRegLicence;

  /** Problems on one step, as { field: message }. */
  const validateStep = (index) => {
    const e = {};
    if (index === 0) {
      const name = v.username.trim().toLowerCase();
      if (name.length < 3 || !USERNAME_RE.test(name)) e.username = t.auth.usernameInvalid;
      if (v.password.length < 6) e.password = t.auth.passwordTooShort;
      if (!v.confirmPassword) e.confirmPassword = a.errRequired;
      else if (v.password !== v.confirmPassword) e.confirmPassword = t.auth.passwordMismatch;
    }
    if (index === 1) {
      if (!v.unitName.trim()) e.unitName = a.errRequired;
      if (!v.contactPerson.trim()) e.contactPerson = a.errRequired;
      if (!EMAIL_RE.test(v.email.trim())) e.email = a.errEmail;
      const digits = v.phone.replace(/\D/g, "");
      if (v.phone.trim() && (digits.length < 8 || digits.length > 15)) e.phone = a.errPhone;
    }
    if (index === 2) {
      if (!isRegNumberValid(v.regType, v.regNumber)) e.regNumber = regError();
      if (docFile && !DOC_TYPES.includes(docFile.type)) e.document = a.documentBadType;
      if (docFile && docFile.size > MAX_DOC_BYTES) e.document = a.documentTooBig;
    }
    if (index === 3) {
      if (v.addressLine.trim().length < 5) e.addressLine = a.errAddress;
      if (!v.city.trim()) e.city = a.errRequired;
      if (!/^[1-9][0-9]{5}$/.test(v.pincode.trim())) e.pincode = a.errPincode;
      if (!v.stateName) e.stateName = a.errState;
    }
    return e;
  };

  const focusFirstError = (e) => {
    const first = Object.keys(e)[0];
    // wait for the error text to render, then move focus to the field
    setTimeout(() => formRef.current?.querySelector(`[name="${first}"]`)?.focus(), 0);
  };

  const goNext = (event) => {
    event.preventDefault();
    const e = validateStep(step);
    if (Object.keys(e).length > 0) {
      setErrors(e);
      focusFirstError(e);
      return;
    }
    setErrors({});
    setServerError("");
    if (step < LAST_STEP) {
      setStep(step + 1);
      return;
    }
    submit();
  };

  const goBack = () => {
    setErrors({});
    setServerError("");
    setStep((s) => Math.max(0, s - 1));
  };

  /** Which step a server message belongs to, so the person lands on the field to fix. */
  const stepForServerMessage = (message) => {
    const m = String(message || "").toLowerCase();
    if (/username|password/.test(m)) return 0;
    if (/email|company|contact/.test(m)) return 1;
    if (/gstin|udyam|licen|registration/.test(m)) return 2;
    if (/pincode|address|state|city|street/.test(m)) return 3;
    return LAST_STEP;
  };

  const submit = async () => {
    // Re-check everything: a person can only reach the last page through the earlier ones, but be sure.
    for (let i = 0; i <= LAST_STEP; i += 1) {
      const e = validateStep(i);
      if (Object.keys(e).length > 0) {
        setStep(i);
        setErrors(e);
        focusFirstError(e);
        return;
      }
    }
    setServerError("");
    setLoading(true);
    try {
      await signup({
        email: v.email.trim(),
        regType: v.regType,
        regNumber: v.regNumber.trim(),
        username: v.username.trim().toLowerCase(),
        password: v.password,
        companyName: v.unitName.trim(),
        unitName: v.unitName.trim(),
        unitType: v.role,
        contactName: v.contactPerson.trim(),
        phone: v.phone.trim(),
        addressLine: v.addressLine.trim(),
        city: v.city.trim(),
        state: v.stateName,
        pincode: v.pincode.trim(),
        machines: v.role === "factory" ? ["Lathe Line 2", "CNC Milling #4", "Hydraulic Press A"] : [],
      });
      if (docFile) {
        // The account exists now. If the upload fails, the waiting screen lets them retry.
        try {
          await api.uploadVerificationDocument(docFile);
        } catch {
          /* retry from the waiting screen */
        }
      }
      go("/app");
    } catch (err) {
      const message = err?.message || t.flow.genericError;
      setServerError(message);
      if (!err?.network) setStep(stepForServerMessage(message));
    } finally {
      setLoading(false);
    }
  };

  const pickDocument = (e) => {
    const file = e.target.files?.[0] || null;
    setDocFile(file);
    setErrors((prev) => ({ ...prev, document: undefined }));
  };

  const eyeToggle = (
    <button type="button" className="sx-field__toggle" aria-label={showPassword ? "Hide password" : "Show password"} onClick={() => setShowPassword((s) => !s)}>
      {showPassword ? <EyeOff size={16} /> : <Eye size={16} />}
    </button>
  );

  const fix = Object.values(errors).some(Boolean);

  return (
    <AuthShell
      steps={[t.site.stepAccount, a.stepBusiness, a.stepVerify, a.stepAddress]}
      stepIndex={step}
      title={t.auth.signupTitle}
      subtitle={a.stepHints[step]}
      footer={
        <p className="sx-auth__switch">
          {t.auth.hasAccount}{" "}
          <button type="button" onClick={() => go("/login")}>
            {t.auth.goToLogin}
          </button>
        </p>
      }
    >
      {serverError && (
        <div className="sx-auth__error" role="alert" style={{ marginBottom: 14 }}>
          <AlertCircle size={16} />
          <span>{serverError}</span>
        </div>
      )}

      <form ref={formRef} className="sx-auth__form" onSubmit={goNext} noValidate>
        {step === 0 && (
          <>
            <Field id="su-username" label={t.auth.usernameLabel} error={errors.username}>
              <span className="sx-field__box">
                <User size={16} />
                <input id="su-username" name="username" type="text" value={v.username} onChange={setField("username")} placeholder={t.auth.usernamePlaceholder} autoComplete="username" aria-invalid={Boolean(errors.username)} />
              </span>
            </Field>
            <Field id="su-password" label={t.auth.passwordLabel} error={errors.password}>
              <span className="sx-field__box">
                <Lock size={16} />
                <input id="su-password" name="password" type={showPassword ? "text" : "password"} value={v.password} onChange={setField("password")} placeholder={t.auth.passwordPlaceholder} autoComplete="new-password" aria-invalid={Boolean(errors.password)} />
                {eyeToggle}
              </span>
            </Field>
            <Field id="su-confirm" label={t.auth.confirmPasswordLabel} error={errors.confirmPassword}>
              <span className="sx-field__box">
                <Lock size={16} />
                <input id="su-confirm" name="confirmPassword" type={showPassword ? "text" : "password"} value={v.confirmPassword} onChange={setField("confirmPassword")} placeholder={t.auth.confirmPasswordPlaceholder} autoComplete="new-password" aria-invalid={Boolean(errors.confirmPassword)} />
              </span>
            </Field>
          </>
        )}

        {step === 1 && (
          <>
            <div className="sx-roles" role="radiogroup">
              {[
                { id: "factory", title: t.auth.roleFactory, desc: t.auth.roleFactoryDesc, icon: Building2, tone: "a" },
                { id: "dealer", title: t.auth.roleDealer, desc: t.auth.roleDealerDesc, icon: Store, tone: "c" },
              ].map((opt) => {
                const Icon = opt.icon;
                const active = v.role === opt.id;
                return (
                  <button key={opt.id} type="button" role="radio" aria-checked={active} className={`sx-rolecard sx-rolecard--${opt.tone} ${active ? "is-on" : ""}`} onClick={() => setField("role")(opt.id)}>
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
              <Field id="su-unit" label={t.auth.unitName} error={errors.unitName}>
                <span className="sx-field__box sx-field__box--plain">
                  <input id="su-unit" name="unitName" placeholder="e.g. Bharat Gears — Unit B" value={v.unitName} onChange={setField("unitName")} aria-invalid={Boolean(errors.unitName)} />
                </span>
              </Field>
              <Field id="su-contact" label={t.auth.contactPerson} error={errors.contactPerson}>
                <span className="sx-field__box sx-field__box--plain">
                  <input id="su-contact" name="contactPerson" placeholder="e.g. Rajesh Kulkarni" value={v.contactPerson} onChange={setField("contactPerson")} aria-invalid={Boolean(errors.contactPerson)} />
                </span>
              </Field>
            </div>
            <Field id="su-email" label={a.emailLabel} error={errors.email}>
              <span className="sx-field__box">
                <Mail size={16} />
                <input id="su-email" name="email" type="email" placeholder={a.emailPlaceholder} value={v.email} onChange={setField("email")} autoComplete="email" aria-invalid={Boolean(errors.email)} />
              </span>
            </Field>
            <Field id="su-phone" label={t.auth.phoneOptional} error={errors.phone}>
              <span className="sx-field__box">
                <Phone size={16} />
                <input id="su-phone" name="phone" type="tel" placeholder="+91 98230 44120" value={v.phone} onChange={setField("phone")} autoComplete="tel" aria-invalid={Boolean(errors.phone)} />
              </span>
            </Field>
          </>
        )}

        {step === 2 && (
          <>
            <div className="sx-auth__two">
              <Field id="su-regtype" label={a.regTypeLabel}>
                <span className="sx-field__box sx-field__box--plain">
                  <select id="su-regtype" name="regType" value={v.regType} onChange={setField("regType")} className="sx-gate__select">
                    {Object.entries(a.regTypes).map(([id, label]) => (
                      <option key={id} value={id}>
                        {label}
                      </option>
                    ))}
                  </select>
                </span>
              </Field>
              <Field id="su-regnumber" label={a.regNumberLabel} error={errors.regNumber}>
                <span className="sx-field__box sx-field__box--plain">
                  <input id="su-regnumber" name="regNumber" placeholder={a.regPlaceholders[v.regType]} value={v.regNumber} onChange={setField("regNumber")} autoCapitalize="characters" aria-invalid={Boolean(errors.regNumber)} />
                </span>
              </Field>
            </div>
            <Field id="su-doc" label={a.documentLabel} error={errors.document} hint={a.documentHelp}>
              <span className="sx-field__box sx-field__box--plain">
                <FileText size={16} />
                <input id="su-doc" name="document" type="file" accept="application/pdf,image/jpeg,image/png" onChange={pickDocument} style={{ width: "100%" }} />
              </span>
            </Field>
          </>
        )}

        {step === 3 && (
          <>
            <Field id="su-line" label={a.addressLine} error={errors.addressLine}>
              <span className="sx-field__box">
                <MapPin size={16} />
                <input id="su-line" name="addressLine" maxLength={200} placeholder={a.addressLinePlaceholder} value={v.addressLine} onChange={setField("addressLine")} autoComplete="street-address" aria-invalid={Boolean(errors.addressLine)} />
              </span>
            </Field>
            <div className="sx-auth__two">
              <Field id="su-city" label={a.cityLabel} error={errors.city}>
                <span className="sx-field__box sx-field__box--plain">
                  <input id="su-city" name="city" maxLength={80} value={v.city} onChange={setField("city")} autoComplete="address-level2" aria-invalid={Boolean(errors.city)} />
                </span>
              </Field>
              <Field id="su-pin" label={a.pincodeLabel} error={errors.pincode}>
                <span className="sx-field__box sx-field__box--plain">
                  <input id="su-pin" name="pincode" inputMode="numeric" maxLength={6} placeholder="400001" value={v.pincode} onChange={(e) => setField("pincode")(e.target.value.replace(/\D/g, ""))} autoComplete="postal-code" aria-invalid={Boolean(errors.pincode)} />
                </span>
              </Field>
            </div>
            <Field id="su-state" label={a.stateLabel} error={errors.stateName} hint={a.addressHelp}>
              <span className="sx-field__box sx-field__box--plain">
                <select id="su-state" name="stateName" value={v.stateName} onChange={setField("stateName")} className="sx-gate__select" aria-invalid={Boolean(errors.stateName)}>
                  <option value="">{a.statePlaceholder}</option>
                  {INDIA_STATES.map((s) => (
                    <option key={s} value={s}>
                      {s}
                    </option>
                  ))}
                </select>
              </span>
            </Field>
          </>
        )}

        {fix && <p className="sx-field__err sx-signup__fix">{a.errFixBelow}</p>}

        <div className="sx-signup__nav">
          {step > 0 && (
            <button type="button" className="sx-btn sx-btn--ghost sx-btn--lg" onClick={goBack} disabled={loading}>
              <ArrowLeft size={17} />
              <span>{a.back}</span>
            </button>
          )}
          <button type="submit" disabled={loading} className="sx-btn sx-btn--primary sx-btn--lg sx-signup__next">
            {loading ? <Loader2 size={17} className="spin-precision" /> : null}
            <span>{step === LAST_STEP ? t.auth.completeSetup : a.next}</span>
            {!loading && <ArrowRight size={17} />}
          </button>
        </div>
      </form>
    </AuthShell>
  );
}

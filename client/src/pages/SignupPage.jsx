import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Building2, Check, MapPin, Phone, ShieldCheck, Store } from "lucide-react";
import { LeafletMap } from "../components/LeafletMap";
import { useApp } from "../context/useApp";
import { AuthShell, OtpBoxes } from "../site/AuthShell";
import { shutterNavigate } from "../site/transitions";

export function SignupPage() {
  const { t, loginAsDemo } = useApp();
  const navigate = useNavigate();
  const go = (to) => shutterNavigate(navigate, to);

  const [step, setStep] = useState("phone"); // 'phone' | 'otp' | 'setup'
  const [phone, setPhone] = useState("+91 98230 44120");
  const [otp, setOtp] = useState("123456");
  const [role, setRole] = useState("factory");
  const [unitName, setUnitName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [coords, setCoords] = useState({ lat: 18.6298, lng: 73.8412 });

  const handleCompleteSignup = (e) => {
    e.preventDefault();
    loginAsDemo(role, {
      id: `unit-${Date.now()}`,
      name: unitName || (role === "factory" ? "Factory Unit" : "Industrial Dealer"),
      role,
      contactPerson: contactPerson || "Supervisor",
      phone,
      address: `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)} • MIDC Cluster`,
      lat: coords.lat,
      lng: coords.lng,
      credits: 100,
      trustScore: 80,
      machines: ["Lathe Line 2", "CNC Milling #4", "Hydraulic Press A"],
    });
    go("/app");
  };

  const stepIndex = step === "phone" ? 0 : step === "otp" ? 1 : 2;

  return (
    <AuthShell
      steps={[t.site.stepPhone, t.site.stepCode, t.site.stepSetup]}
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
      {step === "phone" && (
        <form
          className="sx-auth__form"
          onSubmit={(e) => {
            e.preventDefault();
            setStep("otp");
          }}
        >
          <label className="sx-field">
            <span className="sx-auth__label">{t.auth.phoneLabel}</span>
            <span className="sx-field__box">
              <Phone size={16} />
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
            </span>
          </label>
          <button type="submit" className="sx-btn sx-btn--primary sx-btn--lg sx-btn--block">
            <span>{t.auth.sendOtp}</span>
            <ArrowRight size={17} />
          </button>
        </form>
      )}

      {step === "otp" && (
        <form
          className="sx-auth__form"
          onSubmit={(e) => {
            e.preventDefault();
            if (otp.length >= 6) setStep("setup");
          }}
        >
          <div className="sx-field">
            <span className="sx-auth__label sx-auth__label--row">
              {t.auth.otpLabel}
              <em>{t.auth.otpHint}</em>
            </span>
            <OtpBoxes value={otp} onChange={setOtp} label={t.auth.otpLabel} />
            <small className="sx-auth__hint">{t.site.codeSentTo.replace("{phone}", phone)}</small>
          </div>
          <button type="submit" disabled={otp.length < 6} className="sx-btn sx-btn--primary sx-btn--lg sx-btn--block">
            <ShieldCheck size={17} />
            <span>{otp.length < 6 ? t.site.otpIncomplete : t.auth.verifyContinue}</span>
          </button>
          <button type="button" className="sx-auth__link" onClick={() => setStep("phone")}>
            {t.auth.changeNumber}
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

          <button type="submit" className="sx-btn sx-btn--primary sx-btn--lg sx-btn--block">
            <span>{t.auth.completeSetup}</span>
            <ArrowRight size={17} />
          </button>
        </form>
      )}
    </AuthShell>
  );
}

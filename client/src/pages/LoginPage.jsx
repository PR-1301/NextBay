import { useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowRight, Building2, Loader2, Phone, ShieldCheck, Store } from "lucide-react";
import { useApp } from "../context/useApp";
import { AuthShell, OtpBoxes } from "../site/AuthShell";
import { shutterNavigate } from "../site/transitions";

export function LoginPage() {
  const { t, loginAsDemo } = useApp();
  const navigate = useNavigate();
  const go = (to) => shutterNavigate(navigate, to);

  const [step, setStep] = useState("phone"); // 'phone' | 'otp'
  const [phone, setPhone] = useState("+91 98230 44120");
  const [otp, setOtp] = useState("123456");
  const [loading, setLoading] = useState(false);

  const handleSendOtp = () => {
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      setStep("otp");
    }, 550);
  };

  const handleVerifyLogin = (e) => {
    e.preventDefault();
    setLoading(true);
    setTimeout(() => {
      setLoading(false);
      loginAsDemo("factory");
      go("/app");
    }, 650);
  };

  const handleQuickPreset = (presetRole) => {
    loginAsDemo(presetRole);
    go("/app");
  };

  return (
    <AuthShell
      steps={[t.site.stepPhone, t.site.stepCode]}
      stepIndex={step === "phone" ? 0 : 1}
      title={t.auth.loginTitle}
      subtitle={t.auth.loginSubtitle}
      footer={
        <>
          <div className="sx-auth__demo">
            <span className="sx-auth__label">{t.auth.quickDemo}</span>
            <div className="sx-auth__demo-grid">
              <button type="button" className="sx-role" onClick={() => handleQuickPreset("factory")}>
                <Building2 size={18} className="sx-role__ico sx-role__ico--a" />
                <span>{t.auth.factoryDemo}</span>
                <ArrowRight size={15} />
              </button>
              <button type="button" className="sx-role" onClick={() => handleQuickPreset("dealer")}>
                <Store size={18} className="sx-role__ico sx-role__ico--c" />
                <span>{t.auth.dealerDemo}</span>
                <ArrowRight size={15} />
              </button>
            </div>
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
      {step === "phone" ? (
        <form
          className="sx-auth__form"
          onSubmit={(e) => {
            e.preventDefault();
            handleSendOtp();
          }}
        >
          <label className="sx-field">
            <span className="sx-auth__label">{t.auth.phoneLabel}</span>
            <span className="sx-field__box">
              <Phone size={16} />
              <input type="tel" value={phone} onChange={(e) => setPhone(e.target.value)} autoComplete="tel" />
            </span>
          </label>
          <button type="submit" disabled={loading} className="sx-btn sx-btn--primary sx-btn--lg sx-btn--block">
            {loading ? <Loader2 size={17} className="spin-precision" /> : null}
            <span>{t.auth.sendOtp}</span>
            {!loading && <ArrowRight size={17} />}
          </button>
        </form>
      ) : (
        <form onSubmit={handleVerifyLogin} className="sx-auth__form">
          <div className="sx-field">
            <span className="sx-auth__label sx-auth__label--row">
              {t.auth.otpLabel}
              <em>{t.auth.otpHint}</em>
            </span>
            <OtpBoxes value={otp} onChange={setOtp} label={t.auth.otpLabel} />
            <small className="sx-auth__hint">{t.site.codeSentTo.replace("{phone}", phone)}</small>
          </div>
          <button type="submit" disabled={otp.length < 6 || loading} className="sx-btn sx-btn--primary sx-btn--lg sx-btn--block">
            {loading ? <Loader2 size={17} className="spin-precision" /> : <ShieldCheck size={17} />}
            <span>{otp.length < 6 ? t.site.otpIncomplete : t.auth.verifyLogin}</span>
          </button>
          <button type="button" className="sx-auth__link" onClick={() => setStep("phone")}>
            {t.auth.changeNumber}
          </button>
        </form>
      )}
    </AuthShell>
  );
}

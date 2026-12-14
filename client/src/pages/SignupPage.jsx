import { useState } from "react";
import { Link, useNavigate } from "react-router-dom";
import {
  ArrowLeft,
  ArrowRight,
  Building2,
  Check,
  Globe,
  MapPin,
  Phone,
  ShieldCheck,
  Store,
} from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";
import { LeafletMap } from "../components/LeafletMap";
import { useApp } from "../context/useApp";
import { CLUSTER_LIST, CLUSTERS, DEFAULT_CLUSTER_ID } from "../lib/geo";

export function SignupPage() {
  const { lang, setLang, t, loginAsDemo, signupWithBackend } = useApp();
  const navigate = useNavigate();

  const [step, setStep] = useState("phone"); // 'phone' | 'otp' | 'setup'
  const [phone, setPhone] = useState("+91 98230 44120");
  const [otp, setOtp] = useState("123456");
  const [role, setRole] = useState("factory");
  const [signupClusterId, setSignupClusterId] = useState(DEFAULT_CLUSTER_ID);
  const [unitName, setUnitName] = useState("");
  const [contactPerson, setContactPerson] = useState("");
  const [coords, setCoords] = useState(CLUSTERS[DEFAULT_CLUSTER_ID].origin);
  const [submitting, setSubmitting] = useState(false);

  const handleCompleteSignup = async (e) => {
    e.preventDefault();
    setSubmitting(true);
    const clusterMeta = CLUSTERS[signupClusterId] || CLUSTERS[DEFAULT_CLUSTER_ID];
    const resolvedUnitName = unitName || (role === "factory" ? "Factory Unit" : "Industrial Dealer");
    const resolvedContact = contactPerson || "Supervisor";
    const resolvedAddress = `${coords.lat.toFixed(4)}, ${coords.lng.toFixed(4)} • ${clusterMeta.shortName}`;

    try {
      await signupWithBackend({
        companyName: resolvedUnitName,
        unitName: resolvedUnitName,
        unitType: role,
        contactName: resolvedContact,
        phone,
        address: resolvedAddress,
        clusterId: clusterMeta.id,
        lat: coords.lat,
        lng: coords.lng,
        machines: ["Lathe Line 2", "CNC Milling #4", "Hydraulic Press A"],
      });
      navigate("/app");
    } catch {
      await loginAsDemo(role, {
        id: `unit-${Date.now()}`,
        name: resolvedUnitName,
        role,
        clusterId: clusterMeta.id,
        contactPerson: resolvedContact,
        phone,
        address: resolvedAddress,
        lat: coords.lat,
        lng: coords.lng,
        credits: 100,
        trustScore: 80,
        machines: ["Lathe Line 2", "CNC Milling #4", "Hydraulic Press A"],
      });
      navigate("/app");
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      style={{
        minHeight: "100dvh",
        background: "var(--bg-dark)",
        display: "flex",
        flexDirection: "column",
        position: "relative",
        overflowX: "hidden",
      }}
    >
      <div
        aria-hidden="true"
        style={{ position: "fixed", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 0 }}
      >
        <div
          className="mesh-orb"
          style={{
            position: "absolute",
            top: "-15%",
            right: "15%",
            width: "500px",
            height: "500px",
            borderRadius: "9999px",
            background: "radial-gradient(circle, rgba(85, 185, 239,0.16) 0%, transparent 70%)",
            filter: "blur(95px)",
          }}
        />
        <div
          className="mesh-orb"
          style={{
            position: "absolute",
            bottom: "-15%",
            left: "10%",
            width: "520px",
            height: "520px",
            borderRadius: "9999px",
            background: "radial-gradient(circle, rgba(242, 140, 40,0.15) 0%, transparent 70%)",
            filter: "blur(100px)",
          }}
        />
      </div>

      {/* Top Bar */}
      <div
        className="container-max"
        style={{
          paddingTop: "20px",
          paddingBottom: "12px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          position: "relative",
          zIndex: 10,
        }}
      >
        <button
          type="button"
          onClick={() => navigate("/")}
          className="btn-secondary"
          style={{ padding: "8px 14px", borderRadius: "9999px", fontSize: "0.84rem" }}
        >
          <ArrowLeft size={15} />
          <span>{t.auth.back}</span>
        </button>

        <button
          type="button"
          onClick={() => setLang(lang === "en" ? "hi" : "en")}
          className="btn-secondary"
          style={{ padding: "8px 14px", borderRadius: "9999px", fontSize: "0.84rem" }}
        >
          <Globe size={15} />
          <span>{lang === "en" ? "हिंदी" : "English"}</span>
        </button>
      </div>

      {/* Centered Signup Card */}
      <div
        className="container-max"
        style={{
          flex: 1,
          display: "flex",
          alignItems: "center",
          justifyContent: "center",
          paddingTop: "16px",
          paddingBottom: "40px",
          position: "relative",
          zIndex: 10,
        }}
      >
        <div
          className="glass-panel"
          style={{
            width: "100%",
            maxWidth: step === "setup" ? "580px" : "450px",
            borderRadius: "24px",
            padding: "clamp(22px, 4vw, 34px)",
            transition: "max-width 0.35s ease",
          }}
        >
          <div style={{ display: "flex", alignItems: "center", gap: "12px", marginBottom: "22px" }}>
            <BrandLogo size={42} />
            <div>
              <h1 className="font-display" style={{ fontSize: "1.45rem", color: "#fff" }}>
                {t.auth.signupTitle}
              </h1>
              <p style={{ margin: 0, fontSize: "0.86rem", color: "var(--text-secondary)" }}>
                {t.auth.signupSubtitle}
              </p>
            </div>
          </div>

          {step === "phone" && (
            <div key="signup-phone" className="step-slide" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div>
                <label
                  style={{
                    display: "block",
                    fontSize: "0.8rem",
                    fontWeight: 600,
                    color: "var(--text-secondary)",
                    marginBottom: "8px",
                  }}
                >
                  {t.auth.phoneLabel}
                </label>
                <div style={{ position: "relative" }}>
                  <Phone
                    size={16}
                    color="var(--brand-accent)"
                    style={{ position: "absolute", left: "14px", top: "50%", transform: "translateY(-50%)" }}
                  />
                  <input
                    type="tel"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "13px 14px 13px 40px",
                      borderRadius: "12px",
                      background: "rgba(255,255,255,0.04)",
                      border: "1px solid rgba(255,255,255,0.14)",
                      color: "#fff",
                      fontSize: "1rem",
                      outline: "none",
                    }}
                  />
                </div>
              </div>

              <button type="button" onClick={() => setStep("otp")} className="btn-primary" style={{ width: "100%" }}>
                <span>{t.auth.sendOtp}</span>
                <ArrowRight size={17} className="btn-arrow" />
              </button>
            </div>
          )}

          {step === "otp" && (
            <div key="signup-otp" className="step-slide" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div>
                <div style={{ display: "flex", justifyContent: "space-between", marginBottom: "8px" }}>
                  <label style={{ fontSize: "0.8rem", fontWeight: 600, color: "var(--text-secondary)" }}>
                    {t.auth.otpLabel}
                  </label>
                  <span style={{ fontSize: "0.78rem", color: "var(--brand-accent)" }}>{t.auth.otpHint}</span>
                </div>
                <input
                  type="text"
                  maxLength={6}
                  value={otp}
                  onChange={(e) => setOtp(e.target.value)}
                  className="font-mono"
                  style={{
                    width: "100%",
                    padding: "14px",
                    borderRadius: "12px",
                    background: "rgba(255,255,255,0.05)",
                    border: "1px solid rgba(85, 185, 239, 0.35)",
                    color: "#fff",
                    fontSize: "1.45rem",
                    letterSpacing: "0.42em",
                    textAlign: "center",
                    outline: "none",
                  }}
                />
              </div>

              <button
                type="button"
                onClick={() => setStep("setup")}
                disabled={otp.length < 6}
                className="btn-primary"
                style={{ width: "100%" }}
              >
                <ShieldCheck size={17} />
                <span>{t.auth.verifyContinue}</span>
              </button>

              <button
                type="button"
                onClick={() => setStep("phone")}
                style={{
                  background: "transparent",
                  border: "none",
                  color: "var(--text-muted)",
                  fontSize: "0.84rem",
                  cursor: "pointer",
                }}
              >
                {t.auth.changeNumber}
              </button>
            </div>
          )}

          {step === "setup" && (
            <form key="signup-setup" onSubmit={handleCompleteSignup} className="step-slide" style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
              <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "12px" }}>
                {[
                  { id: "factory", title: t.auth.roleFactory, desc: t.auth.roleFactoryDesc, icon: Building2, color: "#F28C28" },
                  { id: "dealer", title: t.auth.roleDealer, desc: t.auth.roleDealerDesc, icon: Store, color: "#55B9EF" },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = role === opt.id;
                  return (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setRole(opt.id)}
                      style={{
                        textAlign: "left",
                        padding: "14px",
                        borderRadius: "14px",
                        cursor: "pointer",
                        background: active ? "rgba(255,255,255,0.08)" : "rgba(255,255,255,0.02)",
                        border: active ? `1.5px solid ${opt.color}` : "1px solid rgba(255,255,255,0.1)",
                        color: "#fff",
                        transition: "all 0.2s ease",
                      }}
                    >
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                        <Icon size={18} color={opt.color} />
                        {active && <Check size={15} color={opt.color} />}
                      </div>
                      <div style={{ fontWeight: 700, fontSize: "0.9rem", marginBottom: "4px" }}>{opt.title}</div>
                      <div style={{ fontSize: "0.76rem", color: "var(--text-muted)" }}>{opt.desc}</div>
                    </button>
                  );
                })}
              </div>

              <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))", gap: "12px" }}>
                <div>
                  <label style={{ display: "block", fontSize: "0.78rem", color: "var(--text-secondary)", marginBottom: "6px" }}>
                    {t.auth.unitName}
                  </label>
                  <input
                    required
                    placeholder="e.g. Bharat Gears — Unit B"
                    value={unitName}
                    onChange={(e) => setUnitName(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "11px 12px",
                      borderRadius: "10px",
                      background: "rgba(255,255,255,0.04)",
                      border: "1px solid rgba(255,255,255,0.14)",
                      color: "#fff",
                      outline: "none",
                    }}
                  />
                </div>
                <div>
                  <label style={{ display: "block", fontSize: "0.78rem", color: "var(--text-secondary)", marginBottom: "6px" }}>
                    {t.auth.contactPerson}
                  </label>
                  <input
                    required
                    placeholder="e.g. Rajesh Kulkarni"
                    value={contactPerson}
                    onChange={(e) => setContactPerson(e.target.value)}
                    style={{
                      width: "100%",
                      padding: "11px 12px",
                      borderRadius: "10px",
                      background: "rgba(255,255,255,0.04)",
                      border: "1px solid rgba(255,255,255,0.14)",
                      color: "#fff",
                      outline: "none",
                    }}
                  />
                </div>
              </div>

              <div>
                <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px", gap: "8px", flexWrap: "wrap" }}>
                  <span style={{ fontSize: "0.78rem", color: "var(--text-secondary)", display: "flex", alignItems: "center", gap: "6px" }}>
                    <MapPin size={14} color="#F28C28" /> {t.auth.locationPin}
                  </span>
                  <div style={{ display: "flex", gap: "6px", flexWrap: "wrap" }}>
                    {CLUSTER_LIST.map((c) => (
                      <button
                        key={c.id}
                        type="button"
                        onClick={() => {
                          setSignupClusterId(c.id);
                          setCoords(c.origin);
                        }}
                        style={{
                          padding: "4px 9px",
                          borderRadius: "8px",
                          fontSize: "0.72rem",
                          cursor: "pointer",
                          background: signupClusterId === c.id ? "rgba(242, 140, 40, 0.2)" : "rgba(255,255,255,0.04)",
                          border: signupClusterId === c.id ? "1px solid #F28C28" : "1px solid rgba(255,255,255,0.12)",
                          color: signupClusterId === c.id ? "#fff" : "var(--text-secondary)",
                        }}
                      >
                        {c.shortName}
                      </button>
                    ))}
                  </div>
                </div>
                <LeafletMap
                  center={[coords.lat, coords.lng]}
                  zoom={14}
                  pickerMode
                  height="180px"
                  onPickLocation={(lat, lng) => setCoords({ lat, lng })}
                />
              </div>

              <button type="submit" disabled={submitting} className="btn-primary" style={{ width: "100%" }}>
                <span>{submitting ? "Creating..." : t.auth.completeSetup}</span>
                <ArrowRight size={17} className="btn-arrow" />
              </button>
            </form>
          )}

          {/* Link to Login */}
          <div style={{ marginTop: "20px", textAlign: "center", fontSize: "0.86rem", color: "var(--text-secondary)" }}>
            {t.auth.hasAccount}{" "}
            <Link
              to="/login"
              style={{ color: "var(--brand-accent)", fontWeight: 700, textDecoration: "none" }}
            >
              {t.auth.goToLogin}
            </Link>
          </div>
        </div>
      </div>
    </div>
  );
}

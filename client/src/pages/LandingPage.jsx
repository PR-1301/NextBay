import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  Camera,
  Check,
  ChevronDown,
  Clock,
  Cpu,
  Globe,
  Handshake,
  Layers,
  Mail,
  MapPin,
  Menu,
  Phone,
  Radio,
  ShieldCheck,
  TrendingUp,
  Wrench,
  X,
} from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";
import { useApp } from "../context/useApp";
import { useCountUp } from "../hooks/useCountUp";
import { useScrollReveal } from "../hooks/useScrollReveal";

const SECTIONS = ["workflow", "matching", "impact", "faq"];

function RevealBlock({ children, delay = 0, variant = "reveal-fade-up", className = "" }) {
  const [ref, isVisible] = useScrollReveal(0.15);
  return (
    <div
      ref={ref}
      className={`${variant} ${isVisible ? "is-visible" : ""} ${className}`}
      style={{ transitionDelay: `${delay}ms` }}
    >
      {children}
    </div>
  );
}

function SpotlightCard({ children, className = "", style = {} }) {
  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      className={`glass-panel glass-panel-hover spotlight-card ${className}`}
      style={style}
    >
      {children}
    </div>
  );
}

export function LandingPage() {
  const { lang, setLang, t } = useApp();
  const navigate = useNavigate();

  const [activeSection, setActiveSection] = useState("workflow");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [exchangeMode, setExchangeMode] = useState("lend");
  const [openFaq, setOpenFaq] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0);
  const [simStep, setSimStep] = useState(0); // 0: Line Down, 1: Wave Radar, 2: Pickup Code
  const [simTicks, setSimTicks] = useState(494); // 08:14

  const [impactRef, impactVisible] = useScrollReveal(0.2);
  const solvedCount = useCountUp(47, impactVisible, 1200);
  const downtimeCount = useCountUp(18, impactVisible, 1100);
  const fillRateCount = useCountUp(89, impactVisible, 1300);

  const isAutoScrollingRef = useRef(false);
  const scrollTimerRef = useRef(null);

  // Auto-cycle hero animatic simulator
  useEffect(() => {
    const cycle = setInterval(() => {
      setSimStep((prev) => (prev + 1) % 3);
    }, 3600);
    const tick = setInterval(() => {
      setSimTicks((s) => s + 1);
    }, 1000);
    return () => {
      clearInterval(cycle);
      clearInterval(tick);
    };
  }, []);

  useEffect(() => {
    const handleScroll = () => {
      const doc = document.documentElement;
      const total = doc.scrollHeight - window.innerHeight;
      if (total > 0) {
        setScrollProgress(Math.min(1, Math.max(0, window.scrollY / total)));
      }

      if (isAutoScrollingRef.current) return;
      const offset = 140;
      for (let i = SECTIONS.length - 1; i >= 0; i--) {
        const el = document.getElementById(SECTIONS[i]);
        if (el && el.getBoundingClientRect().top <= offset) {
          setActiveSection(SECTIONS[i]);
          break;
        }
      }
    };

    const cancelAutoScroll = () => {
      isAutoScrollingRef.current = false;
      if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);
    };

    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("wheel", cancelAutoScroll, { passive: true });
    window.addEventListener("touchmove", cancelAutoScroll, { passive: true });

    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("wheel", cancelAutoScroll);
      window.removeEventListener("touchmove", cancelAutoScroll);
    };
  }, []);

  const scrollToSection = (id) => {
    setActiveSection(id);
    setMobileMenuOpen(false);
    isAutoScrollingRef.current = true;
    if (scrollTimerRef.current) clearTimeout(scrollTimerRef.current);

    const el = document.getElementById(id);
    if (el) {
      const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - 96);
      window.scrollTo({ top, behavior: "smooth" });
    }

    scrollTimerRef.current = setTimeout(() => {
      isAutoScrollingRef.current = false;
    }, 850);
  };

  const formatSimTime = (sec) => {
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `00:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;
  };

  const workflowMeta = [
    { icon: Camera, color: "#55B9EF" },
    { icon: AlertTriangle, color: "#EF5A5A" },
    { icon: Radio, color: "#F28C28" },
    { icon: ShieldCheck, color: "#51BD83" },
  ];

  const tierColors = ["#51BD83", "#55B9EF", "#f59e0b"];

  const marqueeItems = [
    { icon: Wrench, label: "6205-2RS BEARINGS" },
    { icon: Layers, label: "B-56 CLASSICAL V-BELTS" },
    { icon: Cpu, label: "LC1D18 CONTACTORS" },
    { icon: ShieldCheck, label: "25×40×7 OIL SEALS" },
    { icon: Radio, label: "WAVE-RANKED ALERTS" },
    { icon: MapPin, label: "MIDC CLUSTER DISPATCH" },
  ];

  return (
    <div style={{ minHeight: "100dvh", background: "var(--bg-dark)", overflowX: "hidden", position: "relative" }}>
      {/* Top Scroll-Linked Telemetry Progress Rail */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          height: "2.5px",
          zIndex: 60,
          background: "linear-gradient(90deg, #F28C28 0%, #55B9EF 60%, #51BD83 100%)",
          transformOrigin: "left center",
          transform: `scaleX(${scrollProgress})`,
          boxShadow: "0 0 12px rgba(85, 185, 239, 0.55)",
          pointerEvents: "none",
        }}
      />

      {/* Ambient Gradient Mesh + Blueprint Grid */}
      <div
        aria-hidden="true"
        style={{ position: "fixed", inset: 0, overflow: "hidden", pointerEvents: "none", zIndex: 0 }}
      >
        <div
          className="blueprint-grid"
          style={{
            position: "absolute",
            inset: 0,
            transform: `translateY(${Math.round(scrollProgress * -40)}px)`,
          }}
        />
        <div
          className="mesh-orb"
          style={{
            position: "absolute",
            top: "-12%",
            left: "8%",
            width: "560px",
            height: "560px",
            borderRadius: "9999px",
            background: "radial-gradient(circle, rgba(242, 140, 40,0.18) 0%, transparent 70%)",
            filter: "blur(100px)",
          }}
        />
        <div
          className="mesh-orb"
          style={{
            position: "absolute",
            top: "28%",
            right: "-6%",
            width: "600px",
            height: "600px",
            borderRadius: "9999px",
            background: "radial-gradient(circle, rgba(85, 185, 239,0.15) 0%, transparent 70%)",
            filter: "blur(110px)",
            animationDelay: "4s",
          }}
        />
      </div>

      {/* Top Horizon Frosted Mask */}
      <div className="top-horizon-mask" />

      {/* Floating Island Capsule Header */}
      <header
        style={{
          position: "fixed",
          top: "16px",
          left: "50%",
          transform: "translateX(-50%)",
          width: "min(1120px, calc(100% - 24px))",
          height: "66px",
          borderRadius: "9999px",
          zIndex: 50,
          padding: "0 14px 0 18px",
          display: "flex",
          alignItems: "center",
          justifyContent: "space-between",
          background: "rgba(10, 15, 30, 0.78)",
          backdropFilter: "blur(22px) saturate(180%)",
          WebkitBackdropFilter: "blur(22px) saturate(180%)",
          border: "1px solid rgba(255, 255, 255, 0.12)",
          boxShadow: "inset 0 1px 0 0 rgba(255, 255, 255, 0.24), 0 18px 40px -12px rgba(0,0,0,0.75)",
        }}
      >
        <div
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          style={{ display: "flex", alignItems: "center", gap: "10px", cursor: "pointer" }}
        >
          <BrandLogo size={38} />
          <div>
            <div
              className="font-display"
              style={{
                fontWeight: 800,
                fontSize: "1.05rem",
                letterSpacing: "0.04em",
                color: "#FFFFFF",
                lineHeight: 1.05,
              }}
            >
              SPARELINK
            </div>
            <div
              style={{
                fontSize: "0.58rem",
                letterSpacing: "0.14em",
                fontWeight: 700,
                color: "var(--brand-accent)",
              }}
            >
              {t.brandTagline}
            </div>
          </div>
        </div>

        <nav className="desktop-nav" style={{ display: "flex", gap: "2px", alignItems: "center" }}>
          {SECTIONS.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => scrollToSection(id)}
              className={`nav-tab-link ${activeSection === id ? "active" : ""}`}
            >
              <span className="nav-tab-text">{t.nav[id]}</span>
            </button>
          ))}
        </nav>

        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <button
            type="button"
            onClick={() => setLang(lang === "en" ? "hi" : "en")}
            className="btn-secondary"
            style={{ padding: "7px 11px", borderRadius: "9999px", fontSize: "0.78rem" }}
          >
            <Globe size={14} />
            <span>{lang === "en" ? "HI" : "EN"}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate("/login")}
            className="btn-secondary desktop-cta"
            style={{ padding: "8px 16px", borderRadius: "9999px", fontSize: "0.84rem" }}
          >
            <span>{t.nav.login}</span>
          </button>

          <button
            type="button"
            onClick={() => navigate("/signup")}
            className="btn-primary desktop-cta"
            style={{ padding: "8px 18px", borderRadius: "9999px", fontSize: "0.84rem" }}
          >
            <span>{t.nav.signup}</span>
            <ArrowRight size={15} className="btn-arrow" />
          </button>

          <button
            type="button"
            className="mobile-menu-btn btn-secondary"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle Menu"
            style={{ width: "40px", height: "40px", padding: 0, borderRadius: "9999px" }}
          >
            {mobileMenuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="glass-panel"
          style={{
            position: "fixed",
            top: "92px",
            left: "12px",
            right: "12px",
            zIndex: 49,
            borderRadius: "20px",
            padding: "14px",
            display: "flex",
            flexDirection: "column",
            gap: "6px",
          }}
        >
          {SECTIONS.map((sec) => {
            const active = activeSection === sec;
            return (
              <button
                key={sec}
                type="button"
                onClick={() => scrollToSection(sec)}
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  padding: "12px 14px",
                  borderRadius: "12px",
                  background: active ? "rgba(85, 185, 239, 0.12)" : "transparent",
                  border: active ? "1px solid rgba(85, 185, 239, 0.35)" : "1px solid transparent",
                  color: active ? "#fff" : "var(--text-secondary)",
                  fontWeight: 600,
                  fontSize: "0.95rem",
                  cursor: "pointer",
                }}
              >
                <span>{t.nav[sec]}</span>
                {active && (
                  <span
                    style={{
                      width: "18px",
                      height: "3px",
                      borderRadius: "9999px",
                      background: "var(--brand-accent)",
                      boxShadow: "0 0 8px var(--brand-accent-glow)",
                    }}
                  />
                )}
              </button>
            );
          })}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", marginTop: "6px" }}>
            <button type="button" onClick={() => navigate("/login")} className="btn-secondary">
              {t.nav.login}
            </button>
            <button type="button" onClick={() => navigate("/signup")} className="btn-primary">
              <span>{t.nav.signup}</span>
              <ArrowRight size={15} className="btn-arrow" />
            </button>
          </div>
        </div>
      )}

      {/* Hero Section */}
      <section
        className="container-max"
        style={{
          paddingTop: "136px",
          paddingBottom: "56px",
          position: "relative",
          zIndex: 10,
        }}
      >
        <div
          className="hero-grid"
          style={{
            display: "grid",
            gap: "42px",
            alignItems: "center",
          }}
        >
          <div>
            {/* Single Allowed Pill Badge on Page */}
            <div
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "8px",
                padding: "6px 14px",
                borderRadius: "9999px",
                background: "rgba(242, 140, 40, 0.12)",
                border: "1px solid rgba(242, 140, 40, 0.3)",
                color: "#F6A75A",
                fontSize: "0.75rem",
                fontWeight: 700,
                letterSpacing: "0.08em",
                textTransform: "uppercase",
                marginBottom: "20px",
              }}
            >
              <Radio size={13} />
              <span>{t.hero.badge}</span>
            </div>

            <h1
              className="font-display"
              style={{
                fontSize: "clamp(2.35rem, 5vw, 4.15rem)",
                lineHeight: 1.05,
                color: "#ffffff",
                marginBottom: "18px",
              }}
            >
              {t.hero.title}
            </h1>

            <p
              style={{
                fontSize: "1.08rem",
                color: "var(--text-secondary)",
                maxWidth: "540px",
                margin: "0 0 28px",
              }}
            >
              {t.hero.subtitle}
            </p>

            <div className="hero-actions" style={{ display: "flex", gap: "12px", flexWrap: "wrap", marginBottom: "38px" }}>
              <button
                type="button"
                onClick={() => navigate("/signup")}
                className="btn-primary"
                style={{ padding: "14px 26px", fontSize: "0.98rem" }}
              >
                <span>{t.hero.ctaPrimary}</span>
                <ArrowRight size={18} className="btn-arrow" />
              </button>
              <button
                type="button"
                onClick={() => navigate("/login")}
                className="btn-secondary"
                style={{ padding: "14px 22px", fontSize: "0.98rem" }}
              >
                <span>{t.hero.ctaLogin}</span>
              </button>
            </div>

            {/* 3-Part Credibility Metric Strip */}
            <div
              className="metric-strip"
              style={{
                display: "grid",
                gridTemplateColumns: "repeat(3, minmax(0, 1fr))",
                gap: "16px",
                paddingTop: "22px",
                borderTop: "1px solid rgba(255,255,255,0.09)",
                maxWidth: "520px",
              }}
            >
              {[
                { val: t.hero.stat1Value, lbl: t.hero.stat1Label },
                { val: t.hero.stat2Value, lbl: t.hero.stat2Label },
                { val: t.hero.stat3Value, lbl: t.hero.stat3Label },
              ].map((m, idx) => (
                <div
                  key={m.lbl}
                  style={{
                    paddingRight: "8px",
                    borderRight: idx < 2 ? "1px solid rgba(255,255,255,0.08)" : "none",
                  }}
                >
                  <div className="font-display" style={{ fontSize: "1.35rem", fontWeight: 700, color: "#fff" }}>
                    {m.val}
                  </div>
                  <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>{m.lbl}</div>
                </div>
              ))}
            </div>
          </div>

          {/* Interactive Animatic Dispatch Simulator */}
          <div className="float-slow" style={{ position: "relative" }}>
            <div
              className="glass-panel"
              style={{
                borderRadius: "24px",
                padding: "24px",
                position: "relative",
                borderColor: "rgba(85, 185, 239, 0.22)",
              }}
            >
              {/* Top Simulator Status Bar */}
              <div
                style={{
                  display: "flex",
                  alignItems: "center",
                  justifyContent: "space-between",
                  marginBottom: "16px",
                  paddingBottom: "14px",
                  borderBottom: "1px solid rgba(255,255,255,0.08)",
                }}
              >
                <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                  <span style={{ position: "relative", width: "12px", height: "12px", display: "inline-flex", alignItems: "center", justifyContent: "center" }}>
                    <span
                      className="radar-ring"
                      style={{
                        position: "absolute",
                        inset: 0,
                        borderRadius: "9999px",
                        border: `2px solid ${simStep === 2 ? "#51BD83" : "#EF5A5A"}`,
                      }}
                    />
                    <span
                      style={{
                        width: "8px",
                        height: "8px",
                        borderRadius: "9999px",
                        background: simStep === 2 ? "#51BD83" : "#EF5A5A",
                      }}
                    />
                  </span>
                  <span style={{ fontWeight: 700, fontSize: "0.9rem" }}>{t.hero.previewLineDown}</span>
                </div>
                <span className="font-mono" style={{ fontSize: "0.82rem", color: "var(--brand-accent)" }}>
                  {formatSimTime(simTicks)}
                </span>
              </div>

              {/* Interactive Stage Selector Tabs */}
              <div
                style={{
                  display: "grid",
                  gridTemplateColumns: "repeat(3, 1fr)",
                  gap: "6px",
                  marginBottom: "16px",
                }}
              >
                {["01 Alert", "02 Wave", "03 Code"].map((label, idx) => {
                  const active = simStep === idx;
                  return (
                    <button
                      key={label}
                      type="button"
                      onClick={() => setSimStep(idx)}
                      style={{
                        padding: "7px 8px",
                        borderRadius: "10px",
                        border: active ? "1px solid rgba(85, 185, 239,0.45)" : "1px solid rgba(255,255,255,0.07)",
                        background: active ? "rgba(85, 185, 239,0.12)" : "rgba(255,255,255,0.02)",
                        color: active ? "#fff" : "var(--text-muted)",
                        fontSize: "0.75rem",
                        fontWeight: 700,
                        cursor: "pointer",
                        transition: "all 0.25s ease",
                      }}
                    >
                      {label}
                    </button>
                  );
                })}
              </div>

              {/* Stage 1 & Persistent PartKey */}
              <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                <div
                  style={{
                    padding: "14px",
                    borderRadius: "14px",
                    background: simStep === 0 ? "rgba(242, 140, 40,0.12)" : "rgba(255,255,255,0.03)",
                    border: simStep === 0 ? "1px solid rgba(242, 140, 40,0.38)" : "1px solid rgba(255,255,255,0.07)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    transition: "all 0.35s ease",
                  }}
                >
                  <div>
                    <div style={{ fontSize: "0.72rem", color: "var(--text-muted)", textTransform: "uppercase", letterSpacing: "0.08em" }}>
                      {t.hero.previewPartLabel}
                    </div>
                    <div className="font-mono" style={{ fontWeight: 700, fontSize: "0.96rem", color: "#fff", marginTop: "2px" }}>
                      6205-2RS • 25×52×15 mm
                    </div>
                  </div>
                  <Wrench size={18} color="#F28C28" />
                </div>

                {/* Stage 2: Animated Radar Connection */}
                <div
                  style={{
                    padding: "14px",
                    borderRadius: "14px",
                    background: simStep === 1 ? "rgba(85, 185, 239, 0.14)" : "rgba(85, 185, 239, 0.05)",
                    border: simStep === 1 ? "1px solid rgba(85, 185, 239, 0.45)" : "1px solid rgba(85, 185, 239, 0.18)",
                    transition: "all 0.35s ease",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "8px" }}>
                    <span style={{ fontWeight: 700, fontSize: "0.92rem" }}>Apex Precision — Unit D</span>
                    <span style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--brand-accent)" }}>
                      {t.hero.previewHolderMeta}
                    </span>
                  </div>
                  <svg width="100%" height="18" viewBox="0 0 260 18" style={{ display: "block", marginBottom: "6px" }}>
                    <circle cx="8" cy="9" r="5" fill="#EF5A5A" />
                    <line x1="18" y1="9" x2="242" y2="9" stroke="#55B9EF" strokeWidth="2" className="svg-dash-flow" />
                    <circle cx="252" cy="9" r="5" fill="#51BD83" />
                  </svg>
                  <div style={{ fontSize: "0.82rem", color: "var(--text-secondary)" }}>
                    {t.hero.previewHolderTerms}
                  </div>
                </div>

                {/* Stage 3: Gate Verification */}
                <div
                  style={{
                    padding: "14px",
                    borderRadius: "14px",
                    background: simStep === 2 ? "rgba(81, 189, 131, 0.18)" : "rgba(81, 189, 131, 0.07)",
                    border: simStep === 2 ? "1px solid rgba(81, 189, 131, 0.5)" : "1px solid rgba(81, 189, 131, 0.22)",
                    display: "flex",
                    justifyContent: "space-between",
                    alignItems: "center",
                    transition: "all 0.35s ease",
                  }}
                >
                  <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                    <ShieldCheck size={18} color="#51BD83" />
                    <span style={{ fontSize: "0.86rem", fontWeight: 600 }}>{t.hero.previewCodeVerified}</span>
                  </div>
                  <span className="font-mono" style={{ fontSize: "1.1rem", fontWeight: 700, color: "#51BD83", letterSpacing: "0.16em" }}>
                    4829
                  </span>
                </div>
              </div>
            </div>
          </div>
        </div>
      </section>

      {/* Continuous Seamless Industrial Marquee Strip */}
      <div
        style={{
          position: "relative",
          zIndex: 10,
          borderTop: "1px solid rgba(255,255,255,0.06)",
          borderBottom: "1px solid rgba(255,255,255,0.06)",
          background: "rgba(10, 15, 30, 0.45)",
          padding: "16px 0",
          overflow: "hidden",
          WebkitMaskImage: "linear-gradient(90deg, transparent 0%, black 12%, black 88%, transparent 100%)",
          maskImage: "linear-gradient(90deg, transparent 0%, black 12%, black 88%, transparent 100%)",
        }}
      >
        <div className="marquee-track">
          {[...marqueeItems, ...marqueeItems].map((item, idx) => {
            const Icon = item.icon;
            return (
              <div
                key={`${item.label}-${idx}`}
                style={{
                  display: "inline-flex",
                  alignItems: "center",
                  gap: "10px",
                  padding: "0 28px",
                  fontSize: "0.78rem",
                  fontWeight: 700,
                  letterSpacing: "0.14em",
                  color: "var(--text-secondary)",
                  whiteSpace: "nowrap",
                }}
              >
                <Icon size={15} color="#F28C28" />
                <span>{item.label}</span>
              </div>
            );
          })}
        </div>
      </div>

      {/* Workflow Section */}
      <section
        id="workflow"
        className="container-max"
        style={{ paddingTop: "80px", paddingBottom: "72px", scrollMarginTop: "96px", position: "relative", zIndex: 10 }}
      >
        <RevealBlock>
          <div style={{ marginBottom: "38px" }}>
            <div
              style={{
                fontSize: "0.68rem",
                letterSpacing: "0.16em",
                textTransform: "uppercase",
                fontWeight: 700,
                color: "var(--brand-accent)",
                marginBottom: "8px",
              }}
            >
              {t.workflow.eyebrow}
            </div>
            <h2 className="font-display" style={{ fontSize: "clamp(1.75rem, 3.2vw, 2.5rem)", color: "#fff", marginBottom: "10px" }}>
              {t.workflow.heading}
            </h2>
            <p style={{ color: "var(--text-secondary)", margin: 0, maxWidth: "560px" }}>
              {t.workflow.subheading}
            </p>
          </div>
        </RevealBlock>

        <div
          style={{
            display: "grid",
            gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))",
            gap: "18px",
          }}
        >
          {t.workflow.cards.map((card, i) => {
            const Icon = workflowMeta[i].icon;
            const color = workflowMeta[i].color;
            return (
              <RevealBlock key={card.title} delay={i * 90}>
                <SpotlightCard style={{ borderRadius: "20px", padding: "24px", height: "100%" }}>
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "18px" }}>
                    <div
                      style={{
                        width: "44px",
                        height: "44px",
                        borderRadius: "12px",
                        background: "rgba(255,255,255,0.05)",
                        border: "1px solid rgba(255,255,255,0.1)",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "center",
                      }}
                    >
                      <Icon size={20} color={color} strokeWidth={1.8} />
                    </div>
                    <span className="font-mono" style={{ fontSize: "0.78rem", color: "var(--text-dim)", fontWeight: 700 }}>
                      0{i + 1}
                    </span>
                  </div>
                  <h3 className="font-display" style={{ fontSize: "1.15rem", color: "#fff", marginBottom: "8px" }}>
                    {card.title}
                  </h3>
                  <p style={{ fontSize: "0.9rem", color: "var(--text-secondary)", margin: 0 }}>{card.desc}</p>
                </SpotlightCard>
              </RevealBlock>
            );
          })}
        </div>
      </section>

      {/* Matching & Exchange Modes Section (Left + Right Scroll Reveal) */}
      <section
        id="matching"
        className="container-max"
        style={{ paddingTop: "72px", paddingBottom: "72px", scrollMarginTop: "96px", position: "relative", zIndex: 10 }}
      >
        <div
          className="glass-panel"
          style={{
            borderRadius: "24px",
            padding: "clamp(22px, 4vw, 40px)",
            display: "grid",
            gap: "32px",
            gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
            alignItems: "center",
            overflow: "hidden",
          }}
        >
          <RevealBlock variant="reveal-left">
            <div>
              <div
                style={{
                  fontSize: "0.68rem",
                  letterSpacing: "0.16em",
                  textTransform: "uppercase",
                  fontWeight: 700,
                  color: "var(--brand-primary)",
                  marginBottom: "8px",
                }}
              >
                {t.matchingSection.eyebrow}
              </div>
              <h2 className="font-display" style={{ fontSize: "clamp(1.65rem, 3vw, 2.25rem)", color: "#fff", marginBottom: "12px" }}>
                {t.matchingSection.heading}
              </h2>
              <p style={{ color: "var(--text-secondary)", margin: "0 0 22px" }}>
                {t.matchingSection.subheading}
              </p>

              <div
                style={{
                  display: "inline-flex",
                  padding: "4px",
                  borderRadius: "12px",
                  background: "rgba(255,255,255,0.05)",
                  border: "1px solid rgba(255,255,255,0.1)",
                  marginBottom: "18px",
                }}
              >
                {[
                  { id: "lend", label: t.matchingSection.lendTab },
                  { id: "sell", label: t.matchingSection.sellTab },
                ].map((tab) => (
                  <button
                    key={tab.id}
                    type="button"
                    onClick={() => setExchangeMode(tab.id)}
                    style={{
                      padding: "8px 16px",
                      borderRadius: "9px",
                      border: "none",
                      cursor: "pointer",
                      fontWeight: 600,
                      fontSize: "0.85rem",
                      background: exchangeMode === tab.id ? "var(--brand-primary)" : "transparent",
                      color: exchangeMode === tab.id ? "#0B1428" : "var(--text-secondary)",
                      transition: "all 0.2s ease",
                    }}
                  >
                    {tab.label}
                  </button>
                ))}
              </div>

              <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                {(exchangeMode === "lend"
                  ? t.matchingSection.lendBullets
                  : t.matchingSection.sellBullets
                ).map((item) => (
                  <div key={item} style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "0.9rem" }}>
                    <Check size={16} color="#51BD83" />
                    <span style={{ color: "var(--text-secondary)" }}>{item}</span>
                  </div>
                ))}
              </div>
            </div>
          </RevealBlock>

          <RevealBlock variant="reveal-right" delay={120}>
            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {t.matchingSection.tiers.map((tier, idx) => (
                <div
                  key={tier.label}
                  className="glass-panel-hover"
                  style={{
                    padding: "14px 16px",
                    borderRadius: "14px",
                    background: "rgba(255,255,255,0.03)",
                    border: "1px solid rgba(255,255,255,0.08)",
                    display: "flex",
                    alignItems: "center",
                    justifyContent: "space-between",
                    gap: "12px",
                  }}
                >
                  <div>
                    <div className="font-mono" style={{ fontWeight: 700, fontSize: "0.92rem", color: "#fff" }}>
                      {tier.part}
                    </div>
                    <div style={{ fontSize: "0.8rem", color: "var(--text-muted)" }}>{tier.note}</div>
                  </div>
                  <span
                    style={{
                      fontSize: "0.75rem",
                      fontWeight: 700,
                      color: tierColors[idx],
                      whiteSpace: "nowrap",
                    }}
                  >
                    {tier.label}
                  </span>
                </div>
              ))}
            </div>
          </RevealBlock>
        </div>
      </section>

      {/* Impact Section with Animated Count-Up */}
      <section
        id="impact"
        ref={impactRef}
        className="container-max"
        style={{ paddingTop: "72px", paddingBottom: "72px", scrollMarginTop: "96px", position: "relative", zIndex: 10 }}
      >
        <RevealBlock>
          <div style={{ marginBottom: "32px" }}>
            <div
              style={{
                fontSize: "0.68rem",
                letterSpacing: "0.16em",
                textTransform: "uppercase",
                fontWeight: 700,
                color: "var(--brand-accent)",
                marginBottom: "8px",
              }}
            >
              {t.impactSection.eyebrow}
            </div>
            <h2 className="font-display" style={{ fontSize: "clamp(1.75rem, 3.2vw, 2.5rem)", color: "#fff", marginBottom: "10px" }}>
              {t.impactSection.heading}
            </h2>
            <p style={{ color: "var(--text-secondary)", margin: 0 }}>
              {t.impactSection.subheading}
            </p>
          </div>
        </RevealBlock>

        <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))", gap: "18px" }}>
          {[
            { icon: TrendingUp, val: `${solvedCount}`, label: t.impactSection.stat1, color: "#51BD83" },
            { icon: Clock, val: `${downtimeCount} ${lang === "hi" ? "मिनट" : "min"}`, label: t.impactSection.stat2, color: "#55B9EF" },
            { icon: Handshake, val: `${fillRateCount}%`, label: t.impactSection.stat3, color: "#F28C28" },
          ].map((stat, i) => {
            const Icon = stat.icon;
            return (
              <RevealBlock key={stat.label} variant="reveal-scale" delay={i * 90}>
                <SpotlightCard style={{ borderRadius: "20px", padding: "24px" }}>
                  <Icon size={20} color={stat.color} style={{ marginBottom: "14px" }} />
                  <div className="font-display" style={{ fontSize: "2.15rem", fontWeight: 700, color: "#fff" }}>
                    {stat.val}
                  </div>
                  <div style={{ fontSize: "0.88rem", color: "var(--text-secondary)" }}>{stat.label}</div>
                </SpotlightCard>
              </RevealBlock>
            );
          })}
        </div>
      </section>

      {/* FAQ + Terminal Runway */}
      <section
        id="faq"
        className="container-max"
        style={{
          minHeight: "calc(100dvh - 110px)",
          display: "flex",
          flexDirection: "column",
          justifyContent: "center",
          paddingTop: "56px",
          paddingBottom: "84px",
          scrollMarginTop: "96px",
          position: "relative",
          zIndex: 10,
        }}
      >
        <RevealBlock>
          <div style={{ maxWidth: "760px", margin: "0 auto", width: "100%" }}>
            <div style={{ marginBottom: "28px", textAlign: "center" }}>
              <div
                style={{
                  fontSize: "0.68rem",
                  letterSpacing: "0.16em",
                  textTransform: "uppercase",
                  fontWeight: 700,
                  color: "var(--brand-accent)",
                  marginBottom: "8px",
                }}
              >
                {t.faqSection.eyebrow}
              </div>
              <h2 className="font-display" style={{ fontSize: "clamp(1.75rem, 3.2vw, 2.4rem)", color: "#fff" }}>
                {t.faqSection.heading}
              </h2>
            </div>

            <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
              {t.faqSection.items.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="glass-panel" style={{ borderRadius: "16px", overflow: "hidden" }}>
                    <button
                      type="button"
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                      style={{
                        width: "100%",
                        padding: "18px 20px",
                        background: "transparent",
                        border: "none",
                        color: "#fff",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "12px",
                        cursor: "pointer",
                        textAlign: "left",
                        fontWeight: 600,
                        fontSize: "0.96rem",
                      }}
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        size={18}
                        style={{
                          flexShrink: 0,
                          transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
                          transition: "transform 0.3s ease",
                          color: "var(--brand-accent)",
                        }}
                      />
                    </button>
                    <div className="accordion-content" data-open={isOpen ? "true" : "false"}>
                      <div className="accordion-inner">
                        <p style={{ margin: "0 20px 18px", fontSize: "0.9rem", color: "var(--text-secondary)" }}>
                          {item.a}
                        </p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </RevealBlock>
      </section>

      {/* Atmospheric 4-Column Terminal Footer */}
      <footer
        style={{
          background: "linear-gradient(180deg, var(--bg-dark) 0%, #03040a 100%)",
          borderTop: "1px solid rgba(242, 140, 40, 0.14)",
          padding: "64px 0 32px",
          position: "relative",
          zIndex: 10,
        }}
      >
        <div className="container-max">
          <div
            style={{
              display: "grid",
              gridTemplateColumns: "repeat(auto-fit, minmax(220px, 1fr))",
              gap: "36px",
              marginBottom: "44px",
            }}
          >
            <div>
              <div style={{ display: "flex", alignItems: "center", gap: "10px", marginBottom: "14px" }}>
                <BrandLogo size={34} />
                <span className="font-display" style={{ fontWeight: 700, fontSize: "1.1rem", color: "#fff" }}>
                  SPARELINK
                </span>
              </div>
              <p style={{ fontSize: "0.86rem", color: "var(--text-secondary)", margin: "0 0 12px" }}>
                {t.footer.mission}
              </p>
              <div style={{ fontSize: "0.78rem", color: "var(--text-muted)" }}>
                {t.footer.footprint}
              </div>
            </div>

            <div>
              <div
                style={{
                  fontSize: "0.82rem",
                  fontWeight: 700,
                  color: "#fff",
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  marginBottom: "14px",
                }}
              >
                {t.footer.explore}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "9px" }}>
                {SECTIONS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => scrollToSection(sec)}
                    style={{
                      background: "transparent",
                      border: "none",
                      padding: 0,
                      textAlign: "left",
                      color: "var(--text-secondary)",
                      cursor: "pointer",
                      fontSize: "0.86rem",
                    }}
                  >
                    {t.nav[sec]}
                  </button>
                ))}
              </div>
            </div>

            <div>
              <div
                style={{
                  fontSize: "0.82rem",
                  fontWeight: 700,
                  color: "#fff",
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  marginBottom: "14px",
                }}
              >
                {t.footer.desk}
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: "10px", fontSize: "0.85rem", color: "var(--text-secondary)" }}>
                <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <Phone size={15} color="#F28C28" strokeWidth={1.6} /> +91 20 2712 8840
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <Mail size={15} color="#F28C28" strokeWidth={1.6} /> desk@sparelink.in
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <Clock size={15} color="#F28C28" strokeWidth={1.6} /> {t.footer.hours}
                </span>
                <span style={{ display: "flex", alignItems: "center", gap: "8px" }}>
                  <MapPin size={15} color="#F28C28" strokeWidth={1.6} /> {t.footer.location}
                </span>
              </div>
            </div>

            <div>
              <div
                style={{
                  fontSize: "0.82rem",
                  fontWeight: 700,
                  color: "#fff",
                  letterSpacing: "0.08em",
                  textTransform: "uppercase",
                  marginBottom: "14px",
                }}
              >
                {t.footer.readyTitle}
              </div>
              <p style={{ fontSize: "0.86rem", color: "var(--text-secondary)", margin: "0 0 14px" }}>
                {t.footer.readyDesc}
              </p>
              <div style={{ display: "flex", gap: "8px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => navigate("/login")}
                  className="btn-secondary"
                  style={{ padding: "9px 14px", fontSize: "0.82rem" }}
                >
                  {t.nav.login}
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/signup")}
                  className="btn-primary"
                  style={{ padding: "9px 14px", fontSize: "0.82rem" }}
                >
                  <span>{t.nav.signup}</span>
                  <ArrowRight size={14} className="btn-arrow" />
                </button>
              </div>
            </div>
          </div>

          <div
            style={{
              borderTop: "1px solid rgba(255,255,255,0.06)",
              paddingTop: "24px",
              display: "flex",
              flexWrap: "wrap",
              justifyContent: "space-between",
              gap: "12px",
              fontSize: "0.8rem",
              color: "var(--text-dim)",
            }}
          >
            <span>© {new Date().getFullYear()} {t.footer.copyright}</span>
            <div style={{ display: "flex", gap: "18px" }}>
              {t.footer.links.map((lnk) => (
                <span key={lnk}>{lnk}</span>
              ))}
            </div>
          </div>
        </div>
      </footer>

      <style>{`
        .hero-grid {
          grid-template-columns: 1fr;
        }
        .desktop-nav,
        .desktop-cta {
          display: none !important;
        }
        .mobile-menu-btn {
          display: inline-flex !important;
        }
        @media (min-width: 768px) {
          .hero-grid {
            grid-template-columns: 1.15fr 0.85fr;
          }
          .desktop-nav,
          .desktop-cta {
            display: inline-flex !important;
          }
          .mobile-menu-btn {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
}

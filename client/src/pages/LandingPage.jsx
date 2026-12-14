import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  Activity,
  ArrowRight,
  Camera,
  Check,
  ChevronDown,
  Cpu,
  Globe,
  Layers,
  Lock,
  Menu,
  Moon,
  Radio,
  ShieldCheck,
  Sun,
  Wrench,
  X,
} from "lucide-react";
import { BrandLogo } from "../components/BrandLogo";
import { PublicCityStage } from "../components/city/PublicCityStage";
import { WardMap2D } from "../components/city/WardMap2D";
import { useApp } from "../context/useApp";
import { useCountUp } from "../hooks/useCountUp";
import { useScrollReveal } from "../hooks/useScrollReveal";

const SECTIONS = ["workflow", "matching", "impact", "faq"];
const EMPTY_UNITS = [];

function RevealBlock({ children, delay = 0, variant = "reveal-fade-up", className = "" }) {
  const [ref, isVisible] = useScrollReveal(0.12, true);
  return (
    <div
      ref={ref}
      className={`${variant} ${isVisible ? "is-visible" : ""} ${className}`}
      style={{ transitionDelay: isVisible ? `${delay}ms` : "0ms" }}
    >
      {children}
    </div>
  );
}

function SpotlightPanel({ children, className = "", style = {} }) {
  const handleMouseMove = (e) => {
    const rect = e.currentTarget.getBoundingClientRect();
    e.currentTarget.style.setProperty("--spot-x", `${e.clientX - rect.left}px`);
    e.currentTarget.style.setProperty("--spot-y", `${e.clientY - rect.top}px`);
  };

  return (
    <div
      onMouseMove={handleMouseMove}
      className={`float-panel spotlight-card ${className}`}
      style={style}
    >
      {children}
    </div>
  );
}

function AnimatedProgressRow({ label, percent, valueText, color, active, delay = 0 }) {
  const count = useCountUp(percent, active, 1100);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: "8px" }}>
      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "baseline", gap: "12px" }}>
        <span style={{ fontSize: "0.86rem", fontWeight: 600, color: "var(--j-ink)" }}>{label}</span>
        <span className="mono" style={{ fontSize: "0.82rem", fontWeight: 700, color }}>
          {valueText || `${count}%`}
        </span>
      </div>
      <div className="progress-track">
        <div
          className="progress-fill"
          style={{
            width: `${percent}%`,
            background: color,
            transform: active ? "scaleX(1)" : "scaleX(0)",
            transitionDelay: active ? `${delay}ms` : "0ms",
          }}
        />
      </div>
    </div>
  );
}

export function LandingPage() {
  const { lang, setLang, theme, toggleTheme, introDone, t, clusterId } = useApp();
  const navigate = useNavigate();

  const [activeSection, setActiveSection] = useState("workflow");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [exchangeMode, setExchangeMode] = useState("lend");
  const [openFaq, setOpenFaq] = useState(0);
  const [scrollProgress, setScrollProgress] = useState(0);
  const langRef = useRef(null);

  useEffect(() => {
    if (!langOpen) return;
    const onDown = (e) => {
      if (langRef.current && !langRef.current.contains(e.target)) setLangOpen(false);
    };
    const onKey = (e) => e.key === "Escape" && setLangOpen(false);
    document.addEventListener("pointerdown", onDown);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("pointerdown", onDown);
      document.removeEventListener("keydown", onKey);
    };
  }, [langOpen]);

  const [telemetryRef, telemetryVisible] = useScrollReveal(0.15, true);
  const [impactRef, impactVisible] = useScrollReveal(0.15, true);
  const telemetryActive = introDone && telemetryVisible;

  const medianMinCount = useCountUp(18, telemetryActive, 1100);
  const fillPctCount = useCountUp(89, telemetryActive, 1250);

  const isAutoScrollingRef = useRef(false);
  const scrollTimerRef = useRef(null);

  useEffect(() => {
    const root = document.documentElement;
    let raf = 0;

    const handleScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const k = Math.min(1, Math.max(0, window.scrollY / (window.innerHeight * 0.55)));
        root.style.setProperty("--ov-scroll", k.toFixed(3));

        const doc = document.documentElement;
        const total = doc.scrollHeight - window.innerHeight;
        if (total > 0) {
          setScrollProgress(Math.min(1, Math.max(0, window.scrollY / total)));
        }
      });

      if (isAutoScrollingRef.current) return;
      const offset = 150;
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

    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    window.addEventListener("wheel", cancelAutoScroll, { passive: true });
    window.addEventListener("touchmove", cancelAutoScroll, { passive: true });

    return () => {
      window.removeEventListener("scroll", handleScroll);
      window.removeEventListener("wheel", cancelAutoScroll);
      window.removeEventListener("touchmove", cancelAutoScroll);
      cancelAnimationFrame(raf);
      root.style.setProperty("--ov-scroll", "0");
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

  const workflowMeta = [
    { icon: Camera, color: "#2864C5" },
    { icon: Radio, color: "#EF5A5A" },
    { icon: Activity, color: "#F28C28" },
    { icon: ShieldCheck, color: "#23B8A4" },
  ];

  const tierColors = ["#23B8A4", "#2864C5", "#F28C28"];

  const marqueeItems = [
    { icon: Wrench, label: "6205-2RS BEARINGS" },
    { icon: Layers, label: "B-56 CLASSICAL V-BELTS" },
    { icon: Cpu, label: "LC1D18 CONTACTORS" },
    { icon: ShieldCheck, label: "25×40×7 OIL SEALS" },
    { icon: Radio, label: "WAVE-RANKED ALERTS" },
    { icon: Lock, label: "ZERO PUBLIC LOCATION LEAKAGE" },
  ];

  return (
    <div className="overview" style={{ minHeight: "100dvh", position: "relative", overflowX: "hidden" }}>
      {/* Top Scroll-Linked Telemetry Progress Rail */}
      <div
        aria-hidden="true"
        style={{
          position: "fixed",
          top: 0,
          left: 0,
          right: 0,
          height: "2.5px",
          zIndex: 95,
          background: "linear-gradient(90deg, var(--j-orange) 0%, var(--j-royal) 55%, var(--j-teal) 100%)",
          transformOrigin: "left center",
          transform: `scaleX(${scrollProgress})`,
          pointerEvents: "none",
        }}
      />

      {/* ================================================================
          NAVBAR: Appears first (0ms after introDone) with enlarging scale
         ================================================================ */}
      <header className={`topnav topnav-choreo ${introDone ? "is-ready" : ""}`}>
        <button
          type="button"
          className="topnav__brand"
          onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
        >
          <BrandLogo size={34} />
          <span className="topnav__wordmark">
            SPARELINK
            <small>{t.brandTagline}</small>
          </span>
        </button>

        <nav className="topnav__links landing-desktop-nav" aria-label="Primary">
          {SECTIONS.map((id) => (
            <button
              key={id}
              type="button"
              onClick={() => scrollToSection(id)}
              className={`topnav__link ${activeSection === id ? "is-active" : ""}`}
              style={{ background: activeSection === id ? "var(--j-panel-2)" : "transparent", border: 0, cursor: "pointer" }}
            >
              <span>{t.nav[id]}</span>
            </button>
          ))}
        </nav>

        <div className="topnav__actions">
          <button
            type="button"
            className={`theme-switch ${theme === "dark" ? "is-dark" : ""}`}
            onClick={toggleTheme}
            aria-label={theme === "light" ? "Dark mode" : "Light mode"}
            title={theme === "light" ? "Dark mode" : "Light mode"}
          >
            <span className="theme-switch__knob">
              {theme === "light" ? <Sun size={13} /> : <Moon size={13} />}
            </span>
          </button>

          {/* Custom Language Dropdown */}
          <div className="menu-anchor" ref={langRef}>
            <button
              type="button"
              onClick={() => setLangOpen((v) => !v)}
              aria-expanded={langOpen}
              aria-haspopup="menu"
              style={{
                display: "inline-flex",
                alignItems: "center",
                gap: "6px",
                height: "36px",
                padding: "0 11px",
                borderRadius: "999px",
                border: "1px solid var(--j-line)",
                background: "var(--j-panel-2)",
                color: "var(--j-ink)",
                fontSize: "0.78rem",
                fontWeight: 700,
                cursor: "pointer",
                transition: "background 0.2s, border-color 0.2s",
              }}
            >
              <Globe size={14} color="var(--j-royal)" />
              <span>{lang === "en" ? "EN" : "हिंदी"}</span>
              <ChevronDown
                size={13}
                style={{
                  transform: langOpen ? "rotate(180deg)" : "rotate(0deg)",
                  transition: "transform 0.2s ease",
                  color: "var(--j-ink-3)",
                }}
              />
            </button>

            {langOpen && (
              <div
                className="menu"
                role="menu"
                style={{ minWidth: "160px", padding: "6px", right: 0 }}
              >
                {[
                  { code: "en", label: "English", tag: "EN" },
                  { code: "hi", label: "हिंदी (Hindi)", tag: "HI" },
                ].map((opt) => {
                  const selected = lang === opt.code;
                  return (
                    <button
                      key={opt.code}
                      type="button"
                      role="menuitemradio"
                      aria-checked={selected}
                      onClick={() => {
                        setLang(opt.code);
                        setLangOpen(false);
                      }}
                      style={{
                        width: "100%",
                        display: "flex",
                        alignItems: "center",
                        justifyContent: "space-between",
                        gap: "10px",
                        padding: "9px 11px",
                        borderRadius: "10px",
                        border: 0,
                        background: selected ? "var(--j-hover)" : "transparent",
                        color: selected ? "var(--j-ink)" : "var(--j-ink-2)",
                        fontSize: "0.84rem",
                        fontWeight: selected ? 700 : 500,
                        cursor: "pointer",
                        textAlign: "left",
                      }}
                    >
                      <span>{opt.label}</span>
                      {selected ? (
                        <Check size={14} color="var(--j-orange-ink)" />
                      ) : (
                        <span className="mono" style={{ fontSize: "0.72rem", color: "var(--j-ink-3)" }}>
                          {opt.tag}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            )}
          </div>

          <button
            type="button"
            onClick={() => navigate("/login")}
            className="btn-pill btn-pill--ghost btn-pill--sm landing-desktop-cta"
          >
            {t.nav.login}
          </button>

          <button
            type="button"
            onClick={() => navigate("/signup")}
            className="btn-pill btn-pill--primary btn-pill--sm landing-desktop-cta"
          >
            <span>{t.nav.signup}</span>
            <ArrowRight size={14} />
          </button>

          <button
            type="button"
            className="nav-icon-btn landing-mobile-btn"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle Menu"
          >
            {mobileMenuOpen ? <X size={17} /> : <Menu size={17} />}
          </button>
        </div>
      </header>

      {/* Mobile Drawer */}
      {mobileMenuOpen && (
        <div
          className="float-panel modal-pop"
          style={{
            position: "fixed",
            top: "82px",
            left: "12px",
            right: "12px",
            zIndex: 55,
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
                  padding: "11px 14px",
                  borderRadius: "12px",
                  background: active ? "var(--j-hover)" : "transparent",
                  border: active ? "1px solid var(--j-line-2)" : "1px solid transparent",
                  color: active ? "var(--j-ink)" : "var(--j-ink-2)",
                  fontWeight: 600,
                  fontSize: "0.92rem",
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
                      background: "var(--j-orange-ink)",
                    }}
                  />
                )}
              </button>
            );
          })}
          <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: "8px", marginTop: "6px" }}>
            <button type="button" onClick={() => navigate("/login")} className="btn-pill btn-pill--ghost">
              {t.nav.login}
            </button>
            <button type="button" onClick={() => navigate("/signup")} className="btn-pill btn-pill--primary">
              <span>{t.nav.signup}</span>
              <ArrowRight size={15} />
            </button>
          </div>
        </div>
      )}

      {/* ================================================================
          STAGE: Non-interactive 3D City Backdrop + Centered Editorial Hero
         ================================================================ */}
      <PublicCityStage />

      <section
        aria-labelledby="landing-title"
        style={{
          position: "relative",
          zIndex: 10,
          minHeight: "100dvh",
          maxWidth: "1080px",
          margin: "0 auto",
          padding: "118px clamp(18px, 4vw, 40px) 40px",
          display: "flex",
          flexDirection: "column",
          alignItems: "center",
          justifyContent: "center",
          textAlign: "center",
          gap: "38px",
          pointerEvents: "none",
        }}
      >
        <div style={{ maxWidth: "740px", pointerEvents: "auto" }}>
          <div
            className={`eyebrow eyebrow--plain hero-choreo-item ${introDone ? "is-ready" : ""}`}
            style={{ animationDelay: "520ms", justifyContent: "center" }}
          >
            {t.hero.badge}
          </div>

          <h1
            id="landing-title"
            className={`display-1 hero-choreo-item ${introDone ? "is-ready" : ""}`}
            style={{ animationDelay: "720ms" }}
          >
            {t.hero.title.split(",")[0]}
            <span className="hl">{t.hero.title.includes(",") ? t.hero.title.split(",")[1] : ""}</span>
          </h1>

          <p
            className={`lede hero-choreo-item ${introDone ? "is-ready" : ""}`}
            style={{ animationDelay: "920ms", margin: "0 auto 28px" }}
          >
            {t.hero.subtitle}
          </p>

          <div
            className={`stage__ctas hero-choreo-item ${introDone ? "is-ready" : ""}`}
            style={{ animationDelay: "1120ms", justifyContent: "center" }}
          >
            <button
              type="button"
              className="btn-pill btn-pill--primary"
              onClick={() => navigate("/signup")}
            >
              <span>{t.hero.ctaPrimary}</span>
              <ArrowRight size={16} />
            </button>
            <button
              type="button"
              className="btn-pill btn-pill--ghost"
              onClick={() => navigate("/login")}
            >
              <span>{t.hero.ctaLogin}</span>
            </button>
          </div>
        </div>

        {/* Centered Architectural Telemetry Strip */}
        <div
          ref={telemetryRef}
          className={`float-panel hero-choreo-item ${introDone ? "is-ready" : ""}`}
          style={{
            animationDelay: "1340ms",
            pointerEvents: "auto",
            borderRadius: "18px",
            padding: "16px 26px",
            display: "grid",
            gridTemplateColumns: "repeat(3, auto)",
            gap: "24px",
            alignItems: "center",
            textAlign: "left",
          }}
        >
          <div>
            <div className="font-display" style={{ fontSize: "1.45rem", fontWeight: 800, color: "var(--j-ink)", lineHeight: 1 }}>
              {medianMinCount} <span style={{ fontSize: "0.85rem", fontWeight: 600, color: "var(--j-ink-2)" }}>{lang === "hi" ? "मिनट" : "min"}</span>
            </div>
            <div style={{ fontSize: "0.74rem", color: "var(--j-ink-3)", marginTop: "4px" }}>
              {t.hero.stat1Label}
            </div>
          </div>

          <div style={{ borderLeft: "1px solid var(--j-line)", paddingLeft: "22px" }}>
            <div className="font-display" style={{ fontSize: "1.45rem", fontWeight: 800, color: "var(--j-teal)", lineHeight: 1 }}>
              {fillPctCount}%
            </div>
            <div style={{ fontSize: "0.74rem", color: "var(--j-ink-3)", marginTop: "4px" }}>
              {t.impactSection.stat3}
            </div>
          </div>

          <div style={{ borderLeft: "1px solid var(--j-line)", paddingLeft: "22px" }}>
            <div className="font-display" style={{ fontSize: "1.45rem", fontWeight: 800, color: "var(--j-orange-ink)", lineHeight: 1 }}>
              4-Digit
            </div>
            <div style={{ fontSize: "0.74rem", color: "var(--j-ink-3)", marginTop: "4px" }}>
              {t.hero.stat3Label}
            </div>
          </div>
        </div>
      </section>

      {/* ================================================================
          SHEET: Content Sections washing over the 3D city on scroll
         ================================================================ */}
      <div className="sheet" style={{ position: "relative", zIndex: 20 }}>
        {/* Seamless Industrial Marquee */}
        <div
          style={{
            borderTop: "1px solid var(--j-line)",
            borderBottom: "1px solid var(--j-line)",
            background: "var(--j-panel-2)",
            padding: "14px 0",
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
                    fontSize: "0.76rem",
                    fontWeight: 700,
                    letterSpacing: "0.14em",
                    color: "var(--j-ink-2)",
                    whiteSpace: "nowrap",
                  }}
                >
                  <Icon size={15} color="var(--j-orange-ink)" />
                  <span>{item.label}</span>
                </div>
              );
            })}
          </div>
        </div>

        <div className="sheet__inner" style={{ paddingTop: "64px", paddingBottom: "72px" }}>
          {/* Workflow Section */}
          <section id="workflow" style={{ scrollMarginTop: "96px", marginBottom: "76px" }}>
            <RevealBlock>
              <div style={{ marginBottom: "32px" }}>
                <div className="eyebrow">{t.workflow.eyebrow}</div>
                <h2 className="display-2">{t.workflow.heading}</h2>
                <p className="lede">{t.workflow.subheading}</p>
              </div>
            </RevealBlock>

            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: "18px" }}>
              {t.workflow.cards.map((card, i) => {
                const Icon = workflowMeta[i].icon;
                const color = workflowMeta[i].color;
                return (
                  <RevealBlock key={card.title} delay={i * 90}>
                    <SpotlightPanel style={{ borderRadius: "20px", padding: "24px", height: "100%" }}>
                      <div style={{ display: "flex", justifyContent: "space-between", alignItems: "flex-start", marginBottom: "18px" }}>
                        <div
                          style={{
                            width: "44px",
                            height: "44px",
                            borderRadius: "12px",
                            background: "var(--j-panel-2)",
                            border: "1px solid var(--j-line)",
                            display: "flex",
                            alignItems: "center",
                            justifyContent: "center",
                          }}
                        >
                          <Icon size={20} color={color} strokeWidth={1.8} />
                        </div>
                        <span className="mono" style={{ fontSize: "0.78rem", color: "var(--j-ink-3)", fontWeight: 700 }}>
                          0{i + 1}
                        </span>
                      </div>
                      <h3 className="font-display" style={{ fontSize: "1.15rem", color: "var(--j-ink)", marginBottom: "8px" }}>
                        {card.title}
                      </h3>
                      <p style={{ fontSize: "0.9rem", color: "var(--j-ink-2)", margin: 0 }}>{card.desc}</p>
                    </SpotlightPanel>
                  </RevealBlock>
                );
              })}
            </div>
          </section>

          {/* Matching & Anonymized Topology Section */}
          <section id="matching" style={{ scrollMarginTop: "96px", marginBottom: "76px" }}>
            <div
              className="float-panel float-panel--lg"
              style={{
                borderRadius: "24px",
                padding: "clamp(22px, 4vw, 38px)",
                display: "grid",
                gap: "32px",
                gridTemplateColumns: "repeat(auto-fit, minmax(290px, 1fr))",
                alignItems: "center",
                overflow: "hidden",
              }}
            >
              <RevealBlock variant="reveal-left">
                <div>
                  <div className="eyebrow">{t.matchingSection.eyebrow}</div>
                  <h2 className="display-2">{t.matchingSection.heading}</h2>
                  <p className="lede">{t.matchingSection.subheading}</p>

                  <div
                    style={{
                      display: "inline-flex",
                      padding: "4px",
                      borderRadius: "12px",
                      background: "var(--j-panel-2)",
                      border: "1px solid var(--j-line)",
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
                          fontWeight: 700,
                          fontSize: "0.84rem",
                          background: exchangeMode === tab.id ? "var(--j-orange)" : "transparent",
                          color: exchangeMode === tab.id ? "#ffffff" : "var(--j-ink-2)",
                          transition: "all 0.2s ease",
                        }}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "10px", marginBottom: "22px" }}>
                    {(exchangeMode === "lend"
                      ? t.matchingSection.lendBullets
                      : t.matchingSection.sellBullets
                    ).map((item) => (
                      <div key={item} style={{ display: "flex", alignItems: "center", gap: "10px", fontSize: "0.9rem" }}>
                        <Check size={16} color="var(--j-teal)" />
                        <span style={{ color: "var(--j-ink-2)" }}>{item}</span>
                      </div>
                    ))}
                  </div>

                  <div style={{ display: "flex", flexDirection: "column", gap: "10px" }}>
                    {t.matchingSection.tiers.map((tier, idx) => (
                      <div
                        key={tier.label}
                        style={{
                          padding: "12px 14px",
                          borderRadius: "12px",
                          background: "var(--j-panel-2)",
                          border: "1px solid var(--j-line)",
                          display: "flex",
                          alignItems: "center",
                          justifyContent: "space-between",
                          gap: "12px",
                        }}
                      >
                        <div>
                          <div className="mono" style={{ fontWeight: 700, fontSize: "0.88rem", color: "var(--j-ink)" }}>
                            {tier.part}
                          </div>
                          <div style={{ fontSize: "0.78rem", color: "var(--j-ink-3)" }}>{tier.note}</div>
                        </div>
                        <span style={{ fontSize: "0.74rem", fontWeight: 700, color: tierColors[idx], whiteSpace: "nowrap" }}>
                          {tier.label}
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              </RevealBlock>

              {/* Privacy-First Abstract Ward Map (Zero Factory Pins!) */}
              <RevealBlock variant="reveal-right" delay={120}>
                <div
                  style={{
                    borderRadius: "18px",
                    padding: "16px",
                    background: "var(--j-panel-2)",
                    border: "1px solid var(--j-line)",
                  }}
                >
                  <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: "10px" }}>
                    <span style={{ display: "inline-flex", alignItems: "center", gap: "6px", fontSize: "0.8rem", fontWeight: 700, color: "var(--j-ink)" }}>
                      <Lock size={14} color="var(--j-teal)" />
                      {lang === "hi" ? "प्राइवेसी-फर्स्ट क्लस्टर मैप" : "Privacy-First Cluster Topology"}
                    </span>
                    <span style={{ fontSize: "0.72rem", color: "var(--j-ink-3)" }}>
                      {lang === "hi" ? "कोई यूनिट लोकेशन सार्वजनिक नहीं" : "0 public unit pins"}
                    </span>
                  </div>
                  <div style={{ borderRadius: "14px", overflow: "hidden", border: "1px solid var(--j-line)" }}>
                    <WardMap2D
                      clusterId={clusterId}
                      units={EMPTY_UNITS}
                      variant={theme === "dark" ? "blueprint" : "paper"}
                      decorative
                    />
                  </div>
                  <p style={{ fontSize: "0.78rem", color: "var(--j-ink-3)", margin: "10px 0 0" }}>
                    {lang === "hi"
                      ? "फैक्ट्री के पते और संपर्क केवल तभी साझा होते हैं जब दोनों पक्ष हैंडओवर स्वीकार करते हैं।"
                      : "Factory coordinates, stock counts, and phone numbers stay hidden until an emergency match is accepted."}
                  </p>
                </div>
              </RevealBlock>
            </div>
          </section>

          {/* Impact Section with Animated Progress Bars (re-triggers on up/down scroll) */}
          <section id="impact" ref={impactRef} style={{ scrollMarginTop: "96px", marginBottom: "76px" }}>
            <RevealBlock>
              <div
                className="float-panel"
                style={{
                  borderRadius: "24px",
                  padding: "clamp(22px, 4vw, 36px)",
                  display: "grid",
                  gap: "28px",
                  gridTemplateColumns: "repeat(auto-fit, minmax(280px, 1fr))",
                  alignItems: "center",
                }}
              >
                <div>
                  <div className="eyebrow">{t.impactSection.eyebrow}</div>
                  <h2 className="display-2" style={{ marginBottom: "10px" }}>{t.impactSection.heading}</h2>
                  <p className="lede" style={{ marginBottom: "22px" }}>{t.impactSection.subheading}</p>
                  <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                    <button type="button" onClick={() => navigate("/signup")} className="btn-pill btn-pill--primary">
                      <span>{t.nav.signup}</span>
                      <ArrowRight size={16} />
                    </button>
                    <button type="button" onClick={() => navigate("/login")} className="btn-pill btn-pill--ghost">
                      <span>{t.nav.login}</span>
                    </button>
                  </div>
                </div>

                {/* Animated Progress Bars starting from 0 -> target */}
                <div style={{ display: "flex", flexDirection: "column", gap: "16px" }}>
                  <AnimatedProgressRow
                    label={lang === "hi" ? "क्लस्टर के भीतर पूर्ति दर" : "Cluster Fill Rate"}
                    percent={89}
                    color="var(--j-teal)"
                    active={impactVisible}
                    delay={0}
                  />
                  <AnimatedProgressRow
                    label={lang === "hi" ? "5 मिनट के भीतर होल्डर प्रतिक्रिया" : "Wave 1 Reply Under 5 Min"}
                    percent={92}
                    color="var(--j-royal)"
                    active={impactVisible}
                    delay={140}
                  />
                  <AnimatedProgressRow
                    label={lang === "hi" ? "कोड-सत्यापित सुरक्षित हैंडओवर" : "Code-Verified Gate Handovers"}
                    percent={100}
                    color="var(--j-orange)"
                    active={impactVisible}
                    delay={280}
                  />
                </div>
              </div>
            </RevealBlock>
          </section>

          {/* FAQ Section */}
          <section id="faq" style={{ scrollMarginTop: "96px" }}>
            <RevealBlock>
              <div style={{ maxWidth: "760px", margin: "0 auto", width: "100%" }}>
                <div style={{ marginBottom: "28px", textAlign: "center" }}>
                  <div className="eyebrow eyebrow--plain" style={{ justifyContent: "center" }}>{t.faqSection.eyebrow}</div>
                  <h2 className="display-2">{t.faqSection.heading}</h2>
                </div>

                <div style={{ display: "flex", flexDirection: "column", gap: "12px" }}>
                  {t.faqSection.items.map((item, idx) => {
                    const isOpen = openFaq === idx;
                    return (
                      <div key={item.q} className="float-panel" style={{ borderRadius: "16px", overflow: "hidden" }}>
                        <button
                          type="button"
                          onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                          style={{
                            width: "100%",
                            padding: "18px 20px",
                            background: "transparent",
                            border: "none",
                            color: "var(--j-ink)",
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
                              color: "var(--j-royal)",
                            }}
                          />
                        </button>
                        <div className="accordion-content" data-open={isOpen ? "true" : "false"}>
                          <div className="accordion-inner">
                            <p style={{ margin: "0 20px 18px", fontSize: "0.9rem", color: "var(--j-ink-2)" }}>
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
        </div>

        {/* Architectural 2-Band Industrial Footer */}
        <footer
          style={{
            background: "var(--j-paper)",
            borderTop: "1px solid var(--j-line)",
            padding: "48px 0 28px",
          }}
        >
          <div className="container-max">
            {/* Top Band: Grounded Shop-Floor Statement + Direct Actions */}
            <div
              style={{
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "24px",
                paddingBottom: "32px",
                borderBottom: "1px solid var(--j-line)",
              }}
            >
              <div style={{ maxWidth: "560px" }}>
                <div className="eyebrow" style={{ marginBottom: "8px" }}>
                  {lang === "hi" ? "रात्रि शिफ्ट के लिए निर्मित" : "BUILT FOR THE NIGHT SHIFT"}
                </div>
                <p
                  className="font-display"
                  style={{
                    fontSize: "clamp(1.25rem, 2.2vw, 1.65rem)",
                    fontWeight: 700,
                    color: "var(--j-ink)",
                    lineHeight: 1.25,
                    margin: 0,
                  }}
                >
                  {lang === "hi"
                    ? "जब ₹400 का बेयरिंग पूरी उत्पादन लाइन रोक दे, तब हर मिनट मायने रखता है।"
                    : "When a ₹400 bearing stalls a full production line, every saved minute counts."}
                </p>
              </div>

              <div style={{ display: "flex", gap: "10px", flexWrap: "wrap" }}>
                <button
                  type="button"
                  onClick={() => navigate("/login")}
                  className="btn-pill btn-pill--ghost"
                >
                  {t.nav.login}
                </button>
                <button
                  type="button"
                  onClick={() => navigate("/signup")}
                  className="btn-pill btn-pill--primary"
                >
                  <span>{t.nav.signup}</span>
                  <ArrowRight size={15} />
                </button>
              </div>
            </div>

            {/* Bottom Band: Compact Identity, Section Anchors & Cluster Note */}
            <div
              style={{
                paddingTop: "22px",
                display: "flex",
                flexWrap: "wrap",
                alignItems: "center",
                justifyContent: "space-between",
                gap: "16px",
              }}
            >
              <div style={{ display: "flex", alignItems: "center", gap: "10px" }}>
                <BrandLogo size={28} />
                <span className="font-display" style={{ fontWeight: 700, fontSize: "0.95rem", color: "var(--j-ink)" }}>
                  SPARELINK
                </span>
                <span style={{ color: "var(--j-ink-3)", fontSize: "0.8rem" }}>
                  • {t.footer.location}
                </span>
              </div>

              <div style={{ display: "flex", gap: "18px", flexWrap: "wrap" }}>
                {SECTIONS.map((sec) => (
                  <button
                    key={sec}
                    type="button"
                    onClick={() => scrollToSection(sec)}
                    style={{
                      background: "transparent",
                      border: "none",
                      padding: 0,
                      color: "var(--j-ink-2)",
                      cursor: "pointer",
                      fontSize: "0.82rem",
                      fontWeight: 600,
                    }}
                  >
                    {t.nav[sec]}
                  </button>
                ))}
              </div>

              <span style={{ fontSize: "0.78rem", color: "var(--j-ink-3)" }}>
                © {new Date().getFullYear()} {t.footer.copyright}
              </span>
            </div>
          </div>
        </footer>
      </div>

      <style>{`
        .landing-desktop-nav,
        .landing-desktop-cta {
          display: none !important;
        }
        .landing-mobile-btn {
          display: grid !important;
        }
        @media (min-width: 768px) {
          .landing-desktop-nav {
            display: flex !important;
          }
          .landing-desktop-cta {
            display: inline-flex !important;
          }
          .landing-mobile-btn {
            display: none !important;
          }
        }
      `}</style>
    </div>
  );
}

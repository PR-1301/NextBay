import { useEffect, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { useNavigate } from "react-router-dom";
import {
  ArrowRight,
  ChevronDown,
  Globe,
  Menu,
  Moon,
  Sun,
  X,
} from "lucide-react";
import dealerCounterImg from "../assets/dealer-counter.jpg";
import factorySparesImg from "../assets/factory-spares.jpg";
import industrialFloorImg from "../assets/industrial-floor.jpg";
import sparelinkLogo from "../assets/sparelink-logo.png";
import { IndustrialMap } from "../components/landing/IndustrialMap";
import { PrivacyNetworkDiagram } from "../components/landing/PrivacyNetworkDiagram";
import { useApp } from "../context/useApp";
import { useCountUp } from "../hooks/useCountUp";
import { useScrollReveal } from "../hooks/useScrollReveal";
import "../styles/landing.css";

const SECTIONS = ["workflow", "matching", "impact", "faq"];

export function LandingPage() {
  const { lang, setLang, theme, toggleTheme, clusterStats, introDone, t } = useApp();
  const navigate = useNavigate();

  const [activeSection, setActiveSection] = useState("");
  const [scrolled, setScrolled] = useState(false);
  const [pastHero, setPastHero] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);
  const langRef = useRef(null);

  // Replayable scroll-reveal refs (repeat = true) for every landing section
  const [problemRef, problemVisible] = useScrollReveal(0.14, true);
  const [timelineRef, timelineVisible] = useScrollReveal(0.14, true);
  const [lendRef, lendVisible] = useScrollReveal(0.14, true);
  const [sellRef, sellVisible] = useScrollReveal(0.14, true);
  const [matchingRef, matchingVisible] = useScrollReveal(0.14, true);
  const [privacyRef, privacyVisible] = useScrollReveal(0.14, true);
  const [impactRef, impactVisible] = useScrollReveal(0.18, true);
  const [faqRef, faqVisible] = useScrollReveal(0.14, true);
  const [ctaRef, ctaVisible] = useScrollReveal(0.16, true);

  const animatedBreakdowns = useCountUp(clusterStats.breakdownsSolved, impactVisible, 950);
  const animatedDowntime = useCountUp(clusterStats.medianDowntimeMin, impactVisible, 950);
  const animatedFillRate = useCountUp(clusterStats.clusterFillRate, impactVisible, 950);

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

  // Sticky header transparency & shadow state
  useEffect(() => {
    const onScroll = () => {
      const y = window.scrollY;
      setScrolled(y > 18);
      setPastHero(y > 540);
      if (y < 220) {
        setActiveSection("");
      }
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  // Active navigation highlighting via IntersectionObserver
  useEffect(() => {
    const visibleRatios = new Map();
    const observer = new IntersectionObserver(
      (entries) => {
        entries.forEach((entry) => {
          visibleRatios.set(entry.target.id, entry.isIntersecting ? entry.intersectionRatio : 0);
        });
        let bestId = "";
        let bestRatio = 0;
        for (const id of SECTIONS) {
          const r = visibleRatios.get(id) || 0;
          if (r > bestRatio) {
            bestRatio = r;
            bestId = id;
          }
        }
        if (bestId) {
          setActiveSection(bestId);
        }
      },
      {
        rootMargin: "-25% 0px -50% 0px",
        threshold: [0, 0.15, 0.35, 0.6],
      }
    );

    SECTIONS.forEach((id) => {
      const el = document.getElementById(id);
      if (el) observer.observe(el);
    });

    return () => observer.disconnect();
  }, []);

  const scrollToSection = (id) => {
    setActiveSection(id);
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - 72);
      window.scrollTo({ top, behavior: "smooth" });
    }
  };

  const isHi = lang === "hi";

  const workflowSteps = isHi
    ? [
        {
          num: "01",
          title: "स्पेयर इन्वेंट्री रजिस्टर करें।",
          desc: "पेपर स्टॉक रजिस्टर स्कैन करें या पार्ट कोड जोड़ें। हर आइटम डिफ़ॉल्ट रूप से निजी रहता है।",
        },
        {
          num: "02",
          title: "प्रोडक्शन ब्रेकडाउन रिपोर्ट करें।",
          desc: "लाइन डाउन टाइमर शुरू करें और आवश्यक पार्ट कोड, मात्रा या मशीन प्लेट अपलोड करें।",
          emphasis: true,
        },
        {
          num: "03",
          title: "नजदीकी होल्डर्स को वेव अलर्ट।",
          desc: "दूरी और सटीक मिलान के आधार पर वेव अलर्ट जाते हैं; पहला 'हाँ' पार्ट लॉक कर देता है।",
        },
        {
          num: "04",
          title: "पिकअप सत्यापित करें और सेटल करें।",
          desc: "गेट पर 4-अंकीय कोड से हैंडओवर पूरा करें और तय दिनों में लौटाएं या भुगतान करें।",
        },
      ]
    : [
        {
          num: "01",
          title: "Register spare inventory.",
          desc: "Scan paper stock registers or enter part codes. Every item stays private until you switch Share on.",
        },
        {
          num: "02",
          title: "Report a production breakdown.",
          desc: "Start the line-down clock and enter the required part code, quantity, or stamped nameplate photo.",
          emphasis: true,
        },
        {
          num: "03",
          title: "Nearby holders receive wave alerts.",
          desc: "Ranked by distance and spec fit, Wave 1 alerts the fastest nearby holders; the first Yes locks the part.",
        },
        {
          num: "04",
          title: "Verify pickup and settle.",
          desc: "Confirm gate handover with a unique 4-digit pickup code, then return in kind or settle the agreed price.",
        },
      ];

  const matchingRows = isHi
    ? [
        {
          tier: "EXACT",
          tierColor: "var(--sl-tier-exact)",
          part: "SKF 6205-2RS",
          dims: "25 × 52 × 15 mm",
          seal: "2RS रबर सील",
          fit: "समान विनिर्देश — सीधा OEM मिलान।",
        },
        {
          tier: "EQUIVALENT",
          tierColor: "var(--sl-tier-equiv)",
          part: "FAG 6205-2RS",
          dims: "25 × 52 × 15 mm",
          seal: "2RS रबर सील",
          fit: "समान विनिर्देश, अलग ब्रांड — ड्रॉप-इन रिप्लेसमेंट।",
        },
        {
          tier: "POSSIBLE SUBSTITUTE",
          tierColor: "var(--sl-tier-sub)",
          part: "SKF 6205-ZZ",
          dims: "25 × 52 × 15 mm",
          seal: "ZZ मेटल शील्ड",
          fit: "सुपरवाइजर द्वारा फिट की पुष्टि आवश्यक।",
        },
      ]
    : [
        {
          tier: "EXACT",
          tierColor: "var(--sl-tier-exact)",
          part: "SKF 6205-2RS",
          dims: "25 × 52 × 15 mm",
          seal: "2RS Rubber Seal",
          fit: "Identical specifications — direct OEM match.",
        },
        {
          tier: "EQUIVALENT",
          tierColor: "var(--sl-tier-equiv)",
          part: "FAG 6205-2RS",
          dims: "25 × 52 × 15 mm",
          seal: "2RS Rubber Seal",
          fit: "Same specification, different brand — drop-in replacement.",
        },
        {
          tier: "POSSIBLE SUBSTITUTE",
          tierColor: "var(--sl-tier-sub)",
          part: "SKF 6205-ZZ",
          dims: "25 × 52 × 15 mm",
          seal: "ZZ Metal Shield",
          fit: "Requires fit confirmation — supervisor check before dispatch.",
        },
      ];

  const headerNode = (
    <div className="sl-landing sl-header-portal" data-sl-theme={theme}>
      {/* ====================================================================
          SECTION 01 — NAVIGATION
         ==================================================================== */}
      <header
        className={`sl-header ${introDone ? "is-header-ready" : ""} ${scrolled ? "is-scrolled" : ""} ${pastHero ? "is-past-hero" : ""}`}
      >
        <div className="sl-container sl-header__inner">
          <button
            type="button"
            className="sl-brand"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          >
            <span className="sl-brand__mark sl-brand__mark--logo" aria-hidden="true">
              <img src={sparelinkLogo} alt="" className="sl-brand__logo-img" />
            </span>
            <span className="sl-brand__text">
              <span className="sl-brand__name">SPARELINK</span>
              <span className="sl-brand__sub">{t.brandTagline}</span>
            </span>
          </button>

          <nav className="sl-nav" aria-label="Primary">
            {SECTIONS.map((id, idx) => (
              <button
                key={id}
                type="button"
                onClick={() => scrollToSection(id)}
                className={`sl-nav-link ${activeSection === id ? "is-active" : ""}`}
                style={{ "--nav-delay": `${90 + idx * 50}ms` }}
              >
                {t.nav[id]}
              </button>
            ))}
          </nav>

          <div className="sl-header__actions">
            <button
              type="button"
              className="sl-icon-btn"
              onClick={toggleTheme}
              aria-label={theme === "light" ? "Toggle app theme preference" : "Toggle app theme preference"}
              title={theme === "light" ? "Dark mode" : "Light mode"}
            >
              {theme === "light" ? <Moon size={14} /> : <Sun size={14} />}
            </button>

            <div style={{ position: "relative" }} ref={langRef}>
              <button
                type="button"
                className="sl-icon-btn"
                onClick={() => setLangOpen((v) => !v)}
                aria-expanded={langOpen}
                aria-haspopup="menu"
              >
                <Globe size={13} />
                <span>{lang === "en" ? "EN" : "HI"}</span>
              </button>

              {langOpen && (
                <div role="menu" className="sl-lang-menu">
                  {[
                    { code: "en", label: "English" },
                    { code: "hi", label: "हिंदी (Hindi)" },
                  ].map((opt) => (
                    <button
                      key={opt.code}
                      type="button"
                      role="menuitemradio"
                      aria-checked={lang === opt.code}
                      onClick={() => {
                        setLang(opt.code);
                        setLangOpen(false);
                      }}
                      style={{
                        width: "100%",
                        textAlign: "left",
                        padding: "8px 10px",
                        border: 0,
                        background: lang === opt.code ? "var(--sl-bg-alt)" : "transparent",
                        color: "var(--sl-ink)",
                        fontSize: "0.82rem",
                        fontWeight: lang === opt.code ? 700 : 500,
                        cursor: "pointer",
                      }}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              )}
            </div>

            <button
              type="button"
              onClick={() => navigate("/login")}
              className="sl-btn sl-btn--ghost sl-btn--sm sl-desktop-only"
            >
              {t.nav.login}
            </button>
            <button
              type="button"
              onClick={() => navigate("/signup")}
              className="sl-btn sl-btn--primary sl-btn--sm sl-desktop-only"
            >
              <span>{t.nav.signup}</span>
              <ArrowRight size={14} />
            </button>

            <button
              type="button"
              className="sl-icon-btn sl-mobile-only"
              onClick={() => setMobileMenuOpen((v) => !v)}
              aria-label="Toggle navigation menu"
              aria-expanded={mobileMenuOpen}
            >
              {mobileMenuOpen ? <X size={16} /> : <Menu size={16} />}
            </button>
          </div>
        </div>

        {mobileMenuOpen && (
          <div className="sl-drawer">
            <div className="sl-drawer__links">
              {SECTIONS.map((sec) => (
                <button
                  key={sec}
                  type="button"
                  className="sl-drawer__link"
                  onClick={() => scrollToSection(sec)}
                >
                  <span>{t.nav[sec]}</span>
                  <ArrowRight size={15} />
                </button>
              ))}
            </div>
            <div className="sl-drawer__ctas">
              <button type="button" onClick={() => navigate("/login")} className="sl-btn sl-btn--ghost">
                {t.nav.login}
              </button>
              <button type="button" onClick={() => navigate("/signup")} className="sl-btn sl-btn--primary">
                {t.nav.signup}
              </button>
            </div>
          </div>
        )}
      </header>
    </div>
  );

  return (
    <div className="sl-landing" data-sl-theme={theme}>
      {typeof document !== "undefined" ? createPortal(headerNode, document.body) : headerNode}

      <main>
        {/* ==================================================================
            SECTION 02 — HERO: FULL-BLEED CINEMATIC GEOGRAPHICAL MAP
           ================================================================== */}
        <section
          className={`sl-hero ${introDone ? "is-hero-ready" : ""}`}
          aria-labelledby="sl-hero-title"
        >
          <div className="sl-hero__map-bg">
            <IndustrialMap lang={lang} ready={introDone} />
          </div>

          <div className="sl-hero__scrim" aria-hidden="true" />

          <div className="sl-hero__corner-meta" aria-hidden="true">
            <span className="sl-mono sl-hero__corner-primary">
              {isHi
                ? "भोसरी MIDC · भौगोलिक नेटवर्क"
                : "BHOSARI MIDC · GEOGRAPHICAL NETWORK"}
            </span>
            <span className="sl-mono sl-hero__corner-secondary">
              {isHi
                ? "उदाहरण डेमो · लाइव इन्वेंट्री नहीं"
                : "ILLUSTRATIVE DEMO · NOT LIVE INVENTORY"}
            </span>
          </div>

          <div className="sl-container sl-hero__inner">
            <div className="sl-hero__content">
              <div className="sl-eyebrow sl-eyebrow--on-dark">
                {isHi ? "MIDC क्लस्टर नेटवर्क // भोसरी" : "MIDC CLUSTER NETWORK // BHOSARI"}
              </div>
              <h1 id="sl-hero-title" className="sl-hero__title">
                {isHi ? (
                  <>
                    <span className="sl-hero-line" style={{ "--line-delay": "300ms" }}>
                      जब प्रोडक्शन लाइन रुके,
                    </span>{" "}
                    <span className="sl-hero-line" style={{ "--line-delay": "390ms" }}>
                      तो आपका अगला स्पेयर पार्ट
                    </span>{" "}
                    <span className="sl-hero-line" style={{ "--line-delay": "480ms" }}>
                      बगल में हो सकता है।
                    </span>
                  </>
                ) : (
                  <>
                    <span className="sl-hero-line" style={{ "--line-delay": "300ms" }}>
                      When a production line stops,
                    </span>{" "}
                    <span className="sl-hero-line" style={{ "--line-delay": "390ms" }}>
                      your next spare part
                    </span>{" "}
                    <span className="sl-hero-line" style={{ "--line-delay": "480ms" }}>
                      could be next door.
                    </span>
                  </>
                )}
              </h1>
              <p className="sl-hero__subtitle">
                {isHi
                  ? "नजदीकी फैक्ट्रियों और डीलरों से सत्यापित स्पेयर पार्ट्स उधार लें या खरीदें। रिप्लेसमेंट के लिए दिनों तक इंतजार किए बिना उत्पादन फिर से शुरू करें।"
                  : "Borrow or buy verified spare parts from nearby factories and dealers. Hand over with a pickup code and settle cleanly."}
              </p>

              <div className="sl-hero__ctas">
                <button
                  type="button"
                  className="sl-btn sl-btn--accent"
                  onClick={() => navigate("/signup")}
                >
                  <span>{t.hero.ctaPrimary}</span>
                  <ArrowRight size={16} />
                </button>
                <button
                  type="button"
                  className="sl-btn sl-btn--hero-ghost"
                  onClick={() => navigate("/login")}
                >
                  {t.hero.ctaLogin}
                </button>
              </div>

              <div className="sl-hero__indicators">
                <div>
                  <div className="sl-hero__ind-val">3-TIER</div>
                  <div className="sl-hero__ind-lbl">
                    {isHi ? "स्पेक सत्यापन" : "Specification verification"}
                  </div>
                </div>
                <div>
                  <div className="sl-hero__ind-val">WAVE 1–3</div>
                  <div className="sl-hero__ind-lbl">
                    {isHi ? "दूरी-आधारित अलर्ट" : "Distance-ranked alerts"}
                  </div>
                </div>
                <div>
                  <div className="sl-hero__ind-val">4-DIGIT</div>
                  <div className="sl-hero__ind-lbl">
                    {isHi ? "गेट हैंडओवर कोड" : "Gate handover code"}
                  </div>
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ==================================================================
            SECTION 03 — THE DOWNTIME GAP
           ================================================================== */}
        <section
          ref={problemRef}
          className={`sl-section sl-section--ivory sl-reveal-group ${problemVisible ? "is-inview" : ""}`}
          aria-labelledby="sl-problem-title"
        >
          <div className="sl-container sl-split">
            <div className="sl-photo-wrap sl-reveal-scale" style={{ "--stagger": "120ms" }}>
              <img
                src={industrialFloorImg}
                alt="CNC lathe and precision metalworking line on a manufacturing floor"
                loading="lazy"
              />
              <div className="sl-photo-cap">
                <span>FIG 01 // UNPLANNED LINE STOPPAGE</span>
                <span>CNC TURNING BAY</span>
              </div>
            </div>

            <div>
              <div className="sl-eyebrow sl-reveal" style={{ "--stagger": "0ms" }}>
                {isHi ? "समस्या और समाधान" : "THE DOWNTIME GAP"}
              </div>
              <h2 id="sl-problem-title" className="sl-h2 sl-reveal" style={{ "--stagger": "80ms" }}>
                {isHi
                  ? "₹400 का एक बेयरिंग पूरी प्रोडक्शन लाइन को 48 घंटे तक रोक सकता है।"
                  : "A single ₹400 bearing can stall an entire production line for 48 hours."}
              </h2>
              <p className="sl-lede sl-reveal" style={{ marginBottom: "18px", "--stagger": "160ms" }}>
                {isHi
                  ? "जब रात की शिफ्ट में कोई शाफ्ट सील, वी-बेल्ट या कॉन्टैक्टर खराब होता है, तो सप्लायर की डिलीवरी का इंतजार करने से शिफ्ट और ऑर्डर दोनों का नुकसान होता है—जबकि वही पार्ट 1.5 किमी दूर किसी दूसरी फैक्ट्री के स्टोर रूम में रखा हो सकता है।"
                  : "When a bearing, V-belt, or contactor fails mid-shift, waiting on regional distributor dispatch costs hours of lost output—even when the exact spare is sitting on a shelf two plots away."}
              </p>
              <p className="sl-lede sl-reveal" style={{ "--stagger": "240ms" }}>
                {isHi
                  ? "SpareLink औद्योगिक क्लस्टरों को एक निजी, सत्यापित एक्सचेंज में जोड़ता है ताकि टीमें मिनटों में नजदीकी स्टॉक खोज सकें, उधार ले सकें या खरीद सकें।"
                  : "SpareLink connects factories and industrial dealers inside the same cluster into a private, code-verified exchange—so maintenance teams locate, lock, and pick up critical spares in minutes."}
              </p>
            </div>
          </div>
        </section>

        {/* ==================================================================
            SECTION 04 — END-TO-END WORKFLOW
           ================================================================== */}
        <section
          id="workflow"
          ref={timelineRef}
          className={`sl-section sl-section--ivory-alt sl-reveal-group ${timelineVisible ? "is-inview" : ""}`}
          style={{ scrollMarginTop: "76px" }}
        >
          <div className="sl-container">
            <div className="sl-eyebrow sl-reveal" style={{ "--stagger": "0ms" }}>{t.workflow.eyebrow}</div>
            <h2 className="sl-h2 sl-reveal" style={{ "--stagger": "80ms" }}>{t.workflow.heading}</h2>
            <p className="sl-lede sl-reveal" style={{ "--stagger": "150ms" }}>{t.workflow.subheading}</p>

            <div
              className={`sl-timeline ${timelineVisible ? "is-visible" : ""}`}
            >
              {workflowSteps.map((step, idx) => (
                <div
                  key={step.num}
                  className={`sl-timeline__step ${step.emphasis ? "is-emphasis" : ""}`}
                  style={{ "--step-delay": `${idx * 180}ms` }}
                >
                  <div className="sl-timeline__marker">{step.num}</div>
                  <h3 className="sl-timeline__title">{step.title}</h3>
                  <p className="sl-timeline__desc">{step.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ==================================================================
            SECTION 05 — EXCHANGE MODES
            Mode 1: Graphite Navy (#141D26) | Mode 2: Warm Ivory (#F2F0E8)
           ================================================================== */}
        <section
          ref={lendRef}
          className={`sl-section sl-section--navy sl-reveal-group ${lendVisible ? "is-inview" : ""}`}
          aria-labelledby="sl-lend-title"
        >
          <div className="sl-container sl-split">
            <div className="sl-photo-wrap sl-reveal-scale" style={{ "--stagger": "140ms" }}>
              <img
                src={factorySparesImg}
                alt="Factory maintenance storeroom shelf with steel bearings and V-belts"
                loading="lazy"
              />
              <div className="sl-photo-cap">
                <span>FIG 02 // FACTORY STORE</span>
                <span>PEER-TO-PEER LEND</span>
              </div>
            </div>

            <div>
              <div className="sl-eyebrow sl-eyebrow--on-dark sl-reveal" style={{ "--stagger": "0ms" }}>
                FACTORY NETWORK — LEND
              </div>
              <h2 id="sl-lend-title" className="sl-h2 sl-reveal" style={{ "--stagger": "80ms" }}>
                {isHi
                  ? "नजदीकी फैक्ट्री से उधार लें और तय दिनों में लौटाएं।"
                  : "Return agreements, backed by cluster credits."}
              </h2>
              <p className="sl-lede sl-reveal" style={{ "--stagger": "160ms" }}>
                {isHi
                  ? "पीयर यूनिट्स आपात स्थिति में अपना अतिरिक्त स्पेयर उधार देती हैं। उधारकर्ता तय दिनों के भीतर वही सीलबंद पार्ट लौटाता है या रखे जाने पर तय शुल्क का भुगतान करता है।"
                  : "Peer plants lend shelf spares during line-down emergencies. Borrowers return an identical sealed unit within agreed days—or settle the agreed price plus a small lending fee if kept."}
              </p>
              <ul className="sl-mode-list">
                {t.matchingSection.lendBullets.map((b, i) => (
                  <li key={b} className="sl-reveal" style={{ "--stagger": `${220 + i * 80}ms` }}>
                    <span className="sl-mono" style={{ fontSize: "0.75rem", color: "var(--sl-orange)", fontWeight: 700 }}>
                      0{i + 1}
                    </span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        </section>

        <section
          ref={sellRef}
          className={`sl-section sl-section--ivory sl-reveal-group ${sellVisible ? "is-inview" : ""}`}
          aria-labelledby="sl-sell-title"
        >
          <div className="sl-container sl-split">
            <div>
              <div className="sl-eyebrow sl-reveal" style={{ "--stagger": "0ms" }}>DEALER NETWORK — SELL</div>
              <h2 id="sl-sell-title" className="sl-h2 sl-reveal" style={{ "--stagger": "80ms" }}>
                {isHi
                  ? "सीधे काउंटर मूल्य पर तत्काल खरीद और डिस्पैच।"
                  : "Direct counter pricing for zero-wait dispatch."}
              </h2>
              <p className="sl-lede sl-reveal" style={{ "--stagger": "160ms" }}>
                {isHi
                  ? "जब उधार उपलब्ध न हो या स्थायी प्रतिस्थापन की आवश्यकता हो, तो क्लस्टर के डीलर सीधे काउंटर मूल्य उद्धृत करते हैं और हैंडओवर कोड के साथ स्टॉक स्वचालित रूप से अपडेट होता है।"
                  : "When lending stock is unavailable or a permanent replacement is needed, verified cluster dealers quote direct counter pricing for immediate pickup—with stock adjusting automatically on handover."}
              </p>
              <ul className="sl-mode-list">
                {t.matchingSection.sellBullets.map((b, i) => (
                  <li key={b} className="sl-reveal" style={{ "--stagger": `${220 + i * 80}ms` }}>
                    <span className="sl-mono" style={{ fontSize: "0.75rem", color: "var(--sl-ink)", fontWeight: 700 }}>
                      0{i + 1}
                    </span>
                    <span>{b}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="sl-photo-wrap sl-reveal-scale" style={{ "--stagger": "140ms" }}>
              <img
                src={dealerCounterImg}
                alt="Industrial spare-parts dealer counter with boxed bearings and vernier caliper"
                loading="lazy"
              />
              <div className="sl-photo-cap">
                <span>FIG 03 // DEALER COUNTER</span>
                <span>DIRECT PURCHASE</span>
              </div>
            </div>
          </div>
        </section>

        {/* ==================================================================
            SECTION 06 — INTELLIGENT PART MATCHING
           ================================================================== */}
        <section
          id="matching"
          ref={matchingRef}
          className={`sl-section sl-section--ivory-alt sl-reveal-group ${matchingVisible ? "is-inview" : ""}`}
          style={{ scrollMarginTop: "76px" }}
        >
          <div className="sl-container">
            <div className="sl-eyebrow sl-reveal" style={{ "--stagger": "0ms" }}>
              {isHi ? "बुद्धिमान पार्ट मिलान" : "INTELLIGENT PART MATCHING"}
            </div>
            <h2 className="sl-h2 sl-reveal" style={{ "--stagger": "80ms" }}>
              {isHi
                ? "हर अनुरोध को तीन इंजीनियरिंग स्तरों में रैंक किया जाता है।"
                : "Every request is classified across three engineering tiers."}
            </h2>
            <p className="sl-lede sl-reveal" style={{ "--stagger": "160ms" }}>
              {isHi
                ? "अलग-अलग ब्रांड नाम या हाथ से लिखे रजिस्टर कोड होने पर भी आयाम और सील प्रकार के आधार पर सटीक मिलान।"
                : "Standardized PartKeys normalize handwritten registers and cross-brand catalogs by bore, outer diameter, width, and seal type."}
            </p>

            <div className="sl-spec-table-wrap sl-reveal" style={{ "--stagger": "220ms" }}>
              <table className="sl-spec-table">
                <thead>
                  <tr>
                    <th>{isHi ? "मिलान स्तर" : "Match Tier"}</th>
                    <th>{isHi ? "उदाहरण पार्ट" : "Example Part"}</th>
                    <th>{isHi ? "आयाम" : "Dimensions"}</th>
                    <th>{isHi ? "सील / प्रकार" : "Seal / Variant"}</th>
                    <th>{isHi ? "इंजीनियरिंग नोट" : "Engineering Guidance"}</th>
                  </tr>
                </thead>
                <tbody>
                  {matchingRows.map((row, idx) => (
                    <tr key={row.tier} className="sl-reveal-row" style={{ "--stagger": `${280 + idx * 100}ms` }}>
                      <td>
                        <span className="sl-tier-tag" style={{ color: row.tierColor }}>
                          {row.tier}
                        </span>
                      </td>
                      <td className="sl-mono" style={{ fontWeight: 700, color: "var(--sl-ink)" }}>
                        {row.part}
                      </td>
                      <td className="sl-mono">{row.dims}</td>
                      <td>{row.seal}</td>
                      <td>{row.fit}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>
        </section>

        {/* ==================================================================
            SECTION 07 — PRIVACY-FIRST ARCHITECTURE
           ================================================================== */}
        <section
          ref={privacyRef}
          className={`sl-section sl-section--navy sl-reveal-group ${privacyVisible ? "is-inview" : ""}`}
          aria-labelledby="sl-privacy-title"
        >
          <div className="sl-container sl-split">
            <div>
              <div className="sl-eyebrow sl-eyebrow--on-dark sl-reveal" style={{ "--stagger": "0ms" }}>
                {isHi ? "प्राइवेसी-फर्स्ट नेटवर्क" : "PRIVACY-FIRST ARCHITECTURE"}
              </div>
              <h2 id="sl-privacy-title" className="sl-h2 sl-reveal" style={{ "--stagger": "80ms" }}>
                {isHi
                  ? "फैक्ट्री निर्देशांक, इन्वेंट्री और फोन नंबर तब तक निजी रहते हैं जब तक मैच स्वीकार न हो।"
                  : "Coordinates, inventory, and phone numbers stay private until a match is accepted."}
              </h2>
              <p className="sl-lede sl-reveal" style={{ marginBottom: "16px", "--stagger": "160ms" }}>
                {isHi
                  ? "प्रत्येक स्कैन किया गया स्टॉक आइटम डिफ़ॉल्ट रूप से निजी होता है। क्लस्टर मानचित्र पर कोई सार्वजनिक फैक्ट्री पिन नहीं दिखता।"
                  : "Every registered stock item starts private. Other units never see your full spare-parts register, stock counts, or exact factory pin on a public map."}
              </p>
              <p className="sl-lede sl-reveal" style={{ "--stagger": "240ms" }}>
                {isHi
                  ? "केवल जब दोनों पक्ष किसी आपातकालीन अनुरोध को स्वीकार करते हैं, तभी गेट का पता, संपर्क नंबर और 4-अंकीय हैंडओवर कोड साझा होता है।"
                  : "Only when a holder confirms availability and the requester accepts the offer do both parties exchange gate details and a one-time 4-digit pickup code."}
              </p>
            </div>

            <div className="sl-reveal-scale" style={{ "--stagger": "180ms" }}>
              <PrivacyNetworkDiagram lang={lang} />
            </div>
          </div>
        </section>

        {/* ==================================================================
            SECTION 08 — MEASURED IMPACT
           ================================================================== */}
        <section
          id="impact"
          ref={impactRef}
          className={`sl-section sl-section--ivory sl-reveal-group ${impactVisible ? "is-inview" : ""}`}
          style={{ scrollMarginTop: "76px" }}
        >
          <div className="sl-container">
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-end", gap: "16px" }}>
              <div>
                <div className="sl-eyebrow sl-reveal" style={{ "--stagger": "0ms" }}>{t.impactSection.eyebrow}</div>
                <h2 className="sl-h2 sl-reveal" style={{ "--stagger": "80ms" }}>{t.impactSection.heading}</h2>
                <p className="sl-lede sl-reveal" style={{ "--stagger": "150ms" }}>{t.impactSection.subheading}</p>
              </div>
              <span
                className="sl-mono sl-reveal"
                style={{
                  fontSize: "0.7rem",
                  letterSpacing: "0.1em",
                  color: "var(--sl-ink-3)",
                  border: "1px solid var(--sl-divider)",
                  padding: "6px 10px",
                  "--stagger": "180ms",
                }}
              >
                {isHi ? "उदाहरण क्लस्टर डेटा (डेमो)" : "ILLUSTRATIVE CLUSTER METRICS // DEMO DATA"}
              </span>
            </div>

            <div className="sl-impact-grid">
              <div className="sl-impact-cell sl-reveal" style={{ "--stagger": "160ms" }}>
                <div className="sl-impact-num">{animatedBreakdowns}</div>
                <div style={{ fontWeight: 700, marginTop: "10px", fontSize: "1rem" }}>
                  {t.impactSection.stat1}
                </div>
                <div className="sl-mono" style={{ fontSize: "0.74rem", color: "var(--sl-ink-3)", marginTop: "4px" }}>
                  {isHi ? "भोसरी क्लस्टर उदाहरण" : "Bhosari cluster simulation"}
                </div>
              </div>

              <div className="sl-impact-cell sl-reveal" style={{ "--stagger": "260ms" }}>
                <div className="sl-impact-num" style={{ color: "var(--sl-orange-ink)" }}>
                  {animatedDowntime}
                  <span style={{ fontSize: "0.42em", marginLeft: "6px", fontWeight: 700 }}>
                    {isHi ? "मिनट" : "MIN"}
                  </span>
                </div>
                <div style={{ fontWeight: 700, marginTop: "10px", fontSize: "1rem" }}>
                  {t.impactSection.stat2}
                </div>
                <div className="sl-mono" style={{ fontSize: "0.74rem", color: "var(--sl-ink-3)", marginTop: "4px" }}>
                  {isHi ? "अनुरोध से गेट पिकअप तक" : "Request to verified gate handover"}
                </div>
              </div>

              <div className="sl-impact-cell sl-reveal" style={{ "--stagger": "360ms" }}>
                <div className="sl-impact-num">{animatedFillRate}%</div>
                <div style={{ fontWeight: 700, marginTop: "10px", fontSize: "1rem" }}>
                  {t.impactSection.stat3}
                </div>
                <div className="sl-mono" style={{ fontSize: "0.74rem", color: "var(--sl-ink-3)", marginTop: "4px" }}>
                  {isHi ? "बाहरी शिपिंग के बिना पूर्ति" : "Resolved within 3.5 km radius"}
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* ==================================================================
            SECTION 09 — FAQ
           ================================================================== */}
        <section
          id="faq"
          ref={faqRef}
          className={`sl-section sl-section--ivory-alt sl-reveal-group ${faqVisible ? "is-inview" : ""}`}
          style={{ scrollMarginTop: "76px" }}
        >
          <div className="sl-container" style={{ maxWidth: "880px" }}>
            <div className="sl-eyebrow sl-reveal" style={{ "--stagger": "0ms" }}>{t.faqSection.eyebrow}</div>
            <h2 className="sl-h2 sl-reveal" style={{ marginBottom: "32px", "--stagger": "80ms" }}>
              {t.faqSection.heading}
            </h2>

            <div className="sl-faq-list">
              {t.faqSection.items.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div
                    key={item.q}
                    className="sl-faq-item sl-reveal"
                    style={{ "--stagger": `${140 + idx * 70}ms` }}
                  >
                    <button
                      type="button"
                      className="sl-faq-trigger"
                      aria-expanded={isOpen}
                      onClick={() => setOpenFaq(isOpen ? -1 : idx)}
                    >
                      <span>{item.q}</span>
                      <ChevronDown
                        size={18}
                        style={{
                          flexShrink: 0,
                          transform: isOpen ? "rotate(180deg)" : "rotate(0deg)",
                          transition: "transform 0.25s cubic-bezier(0.22, 1, 0.36, 1)",
                          color: isOpen ? "var(--sl-orange-ink)" : "var(--sl-ink-3)",
                        }}
                      />
                    </button>
                    <div className="sl-faq-body" data-open={isOpen ? "true" : "false"}>
                      <div className="sl-faq-body__inner">
                        <p className="sl-faq-answer">{item.a}</p>
                      </div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>
        </section>

        {/* ==================================================================
            SECTION 10 — FINAL CTA AND FOOTER
           ================================================================== */}
        <section
          ref={ctaRef}
          className={`sl-final-cta sl-reveal-group ${ctaVisible ? "is-inview" : ""}`}
          aria-labelledby="sl-final-cta-title"
        >
          <div className="sl-container" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "28px" }}>
            <div>
              <div className="sl-eyebrow sl-reveal" style={{ "--stagger": "0ms" }}>
                {isHi ? "रात्रि शिफ्ट के लिए निर्मित" : "BUILT FOR CONTINUOUS OPERATIONS"}
              </div>
              <h2 id="sl-final-cta-title" className="sl-h2 sl-reveal" style={{ fontSize: "clamp(2rem, 3.8vw, 3.2rem)", marginBottom: 0, "--stagger": "90ms" }}>
                {isHi ? "फैक्ट्रियों को साथ मिलकर चलाते रहें।" : "Keep factories moving. Together."}
              </h2>
            </div>

            <div className="sl-reveal" style={{ display: "flex", flexWrap: "wrap", gap: "12px", "--stagger": "180ms" }}>
              <button
                type="button"
                className="sl-btn sl-btn--accent"
                onClick={() => navigate("/signup")}
              >
                <span>{t.hero.ctaPrimary}</span>
                <ArrowRight size={16} />
              </button>
              <button
                type="button"
                className="sl-btn sl-btn--ghost"
                onClick={() => navigate("/login")}
              >
                {t.nav.login}
              </button>
            </div>
          </div>
        </section>
      </main>

      <footer className="sl-footer">
        <div className="sl-container sl-footer__inner">
          <div style={{ display: "flex", alignItems: "center", gap: "12px", flexWrap: "wrap" }}>
            <span className="sl-display" style={{ fontWeight: 700, letterSpacing: "0.06em" }}>
              SPARELINK
            </span>
            <span className="sl-mono" style={{ fontSize: "0.74rem", color: "var(--sl-sage)" }}>
              · {t.footer.location}
            </span>
          </div>

          <div style={{ display: "flex", gap: "22px", flexWrap: "wrap" }}>
            {SECTIONS.map((sec) => (
              <button
                key={sec}
                type="button"
                onClick={() => scrollToSection(sec)}
                style={{
                  background: "transparent",
                  border: 0,
                  padding: 0,
                  color: "rgba(242, 240, 232, 0.82)",
                  fontSize: "0.84rem",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {t.nav[sec]}
              </button>
            ))}
          </div>

          <div style={{ fontSize: "0.78rem", color: "var(--sl-sage)" }}>
            © {new Date().getFullYear()} {t.footer.copyright}
          </div>
        </div>
      </footer>
    </div>
  );
}

import { useEffect, useRef, useState } from "react";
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
import { HeroClusterDiagram } from "../components/landing/HeroClusterDiagram";
import { PrivacyNetworkDiagram } from "../components/landing/PrivacyNetworkDiagram";
import { useApp } from "../context/useApp";
import "../styles/landing.css";

const SECTIONS = ["workflow", "matching", "impact", "faq"];

export function LandingPage() {
  const { lang, setLang, theme, toggleTheme, clusterStats, t } = useApp();
  const navigate = useNavigate();

  const [activeSection, setActiveSection] = useState("");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [langOpen, setLangOpen] = useState(false);
  const [openFaq, setOpenFaq] = useState(0);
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

  useEffect(() => {
    const handleScroll = () => {
      const offset = 140;
      let found = "";
      for (let i = SECTIONS.length - 1; i >= 0; i--) {
        const el = document.getElementById(SECTIONS[i]);
        if (el && el.getBoundingClientRect().top <= offset) {
          found = SECTIONS[i];
          break;
        }
      }
      setActiveSection(found);
    };
    handleScroll();
    window.addEventListener("scroll", handleScroll, { passive: true });
    return () => window.removeEventListener("scroll", handleScroll);
  }, []);

  const scrollToSection = (id) => {
    setActiveSection(id);
    setMobileMenuOpen(false);
    const el = document.getElementById(id);
    if (el) {
      const top = Math.max(0, el.getBoundingClientRect().top + window.scrollY - 76);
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
          tierColor: "#364D35",
          part: "SKF 6205-2RS",
          dims: "25 × 52 × 15 mm",
          seal: "2RS रबर सील",
          fit: "समान विनिर्देश — सीधा फिट।",
        },
        {
          tier: "EQUIVALENT",
          tierColor: "#151C24",
          part: "FAG 6205-2RS",
          dims: "25 × 52 × 15 mm",
          seal: "2RS रबर सील",
          fit: "समान विनिर्देश, अलग ब्रांड — ड्रॉप-इन रिप्लेसमेंट।",
        },
        {
          tier: "POSSIBLE SUBSTITUTE",
          tierColor: "#B34D1F",
          part: "SKF 6205-ZZ",
          dims: "25 × 52 × 15 mm",
          seal: "ZZ मेटल शील्ड",
          fit: "सुपरवाइजर द्वारा फिट की पुष्टि आवश्यक।",
        },
      ]
    : [
        {
          tier: "EXACT",
          tierColor: "var(--sl-sage-ink)",
          part: "SKF 6205-2RS",
          dims: "25 × 52 × 15 mm",
          seal: "2RS Rubber Seal",
          fit: "Identical specifications — direct OEM match.",
        },
        {
          tier: "EQUIVALENT",
          tierColor: "var(--sl-ink)",
          part: "FAG 6205-2RS",
          dims: "25 × 52 × 15 mm",
          seal: "2RS Rubber Seal",
          fit: "Same specification, different brand — drop-in replacement.",
        },
        {
          tier: "POSSIBLE SUBSTITUTE",
          tierColor: "var(--sl-accent-ink)",
          part: "SKF 6205-ZZ",
          dims: "25 × 52 × 15 mm",
          seal: "ZZ Metal Shield",
          fit: "Requires fit confirmation — supervisor check before dispatch.",
        },
      ];

  return (
    <div className="sl-landing" data-sl-theme={theme}>
      {/* ====================================================================
          1. NAVIGATION
         ==================================================================== */}
      <header className="sl-header">
        <div className="sl-container sl-header__inner">
          <button
            type="button"
            className="sl-brand"
            onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })}
          >
            <span className="sl-brand__mark" aria-hidden="true">
              <svg width="18" height="18" viewBox="0 0 24 24" fill="none">
                <path
                  d="M9 15L15 9M10 6H18V14M14 18H6V10"
                  stroke="currentColor"
                  strokeWidth="2.2"
                  strokeLinecap="square"
                />
              </svg>
            </span>
            <span className="sl-brand__text">
              <span className="sl-brand__name">SPARELINK</span>
              <span className="sl-brand__sub">{t.brandTagline}</span>
            </span>
          </button>

          <nav className="sl-nav" aria-label="Primary">
            {SECTIONS.map((id) => (
              <button
                key={id}
                type="button"
                onClick={() => scrollToSection(id)}
                className={`sl-nav-link ${activeSection === id ? "is-active" : ""}`}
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
              aria-label={theme === "light" ? "Switch to dark mode" : "Switch to light mode"}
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
                <div
                  role="menu"
                  style={{
                    position: "absolute",
                    right: 0,
                    top: "calc(100% + 6px)",
                    minWidth: "148px",
                    backgroundColor: "var(--sl-surface)",
                    border: "1px solid var(--sl-line-strong)",
                    padding: "4px",
                    zIndex: 80,
                  }}
                >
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

      <main>
        {/* ==================================================================
            2. HERO — INDUSTRIAL NETWORK
           ================================================================== */}
        <section className="sl-hero" aria-labelledby="sl-hero-title">
          <div className="sl-container sl-hero__grid">
            <div>
              <div className="sl-eyebrow">
                {isHi ? "MIDC क्लस्टर नेटवर्क // भोसरी" : "MIDC CLUSTER NETWORK // BHOSARI"}
              </div>
              <h1 id="sl-hero-title" className="sl-hero__title">
                {isHi
                  ? "जब प्रोडक्शन लाइन रुके, तो आपका अगला स्पेयर पार्ट बगल में हो सकता है।"
                  : "When a production line stops, your next spare part could be next door."}
              </h1>
              <p className="sl-hero__subtitle">
                {isHi
                  ? "नजदीकी फैक्ट्रियों और डीलरों से सत्यापित स्पेयर पार्ट्स उधार लें या खरीदें। रिप्लेसमेंट के लिए दिनों तक इंतजार किए बिना उत्पादन फिर से शुरू करें।"
                  : "Borrow or buy verified spare parts from nearby factories and dealers. Get production moving without waiting days for replacements."}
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
                  className="sl-btn sl-btn--ghost"
                  onClick={() => navigate("/login")}
                >
                  {t.hero.ctaLogin}
                </button>
              </div>

              <div className="sl-hero__meta">
                <div>
                  <div className="sl-hero__meta-val">3-TIER</div>
                  <div className="sl-hero__meta-lbl">
                    {isHi ? "स्पेक मिलान" : "Spec verification"}
                  </div>
                </div>
                <div>
                  <div className="sl-hero__meta-val">WAVE 1–3</div>
                  <div className="sl-hero__meta-lbl">
                    {isHi ? "दूरी-आधारित अलर्ट" : "Distance-ranked alerts"}
                  </div>
                </div>
                <div>
                  <div className="sl-hero__meta-val">4-DIGIT</div>
                  <div className="sl-hero__meta-lbl">
                    {isHi ? "गेट हैंडओवर कोड" : "Gate handover code"}
                  </div>
                </div>
              </div>
            </div>

            <div>
              <HeroClusterDiagram lang={lang} />
            </div>
          </div>
        </section>

        {/* ==================================================================
            3. PROBLEM AND SOLUTION
           ================================================================== */}
        <section className="sl-section sl-section--alt" aria-labelledby="sl-problem-title">
          <div className="sl-container sl-split">
            <div className="sl-photo-frame">
              <img
                src={industrialFloorImg}
                alt="CNC lathe and precision metalworking line on a manufacturing floor"
                loading="lazy"
              />
              <div className="sl-photo-caption">
                <span>FIG 01 // UNPLANNED LINE STOPPAGE</span>
                <span>CNC TURNING BAY</span>
              </div>
            </div>

            <div>
              <div className="sl-eyebrow">
                {isHi ? "समस्या और समाधान" : "THE DOWNTIME GAP"}
              </div>
              <h2 id="sl-problem-title" className="sl-h2">
                {isHi
                  ? "₹400 का एक बेयरिंग पूरी प्रोडक्शन लाइन को 48 घंटे तक रोक सकता है।"
                  : "A single ₹400 bearing can stall an entire production line for 48 hours."}
              </h2>
              <p className="sl-lede" style={{ marginBottom: "18px" }}>
                {isHi
                  ? "जब रात की शिफ्ट में कोई शाफ्ट सील, वी-बेल्ट या कॉन्टैक्टर खराब होता है, तो सप्लायर की डिलीवरी का इंतजार करने से शिफ्ट और ऑर्डर दोनों का नुकसान होता है—जबकि वही पार्ट 1.5 किमी दूर किसी दूसरी फैक्ट्री के स्टोर रूम में रखा हो सकता है।"
                  : "When a bearing, V-belt, or contactor fails mid-shift, waiting on regional distributor dispatch costs hours of lost output—even when the exact spare is sitting on a shelf two plots away."}
              </p>
              <p className="sl-lede">
                {isHi
                  ? "SpareLink औद्योगिक क्लस्टरों को एक निजी, सत्यापित एक्सचेंज में जोड़ता है ताकि टीमें मिनटों में नजदीकी स्टॉक खोज सकें, उधार ले सकें या खरीद सकें।"
                  : "SpareLink connects factories and industrial dealers inside the same cluster into a private, code-verified exchange—so maintenance teams locate, lock, and pick up critical spares in minutes."}
              </p>
            </div>
          </div>
        </section>

        {/* ==================================================================
            4. HOW IT WORKS
           ================================================================== */}
        <section id="workflow" className="sl-section" style={{ scrollMarginTop: "76px" }}>
          <div className="sl-container">
            <div className="sl-eyebrow">{t.workflow.eyebrow}</div>
            <h2 className="sl-h2">{t.workflow.heading}</h2>
            <p className="sl-lede">{t.workflow.subheading}</p>

            <div className="sl-timeline">
              {workflowSteps.map((step) => (
                <div key={step.num} className="sl-timeline__step">
                  <div className="sl-timeline__marker">{step.num}</div>
                  <h3 className="sl-timeline__title">{step.title}</h3>
                  <p className="sl-timeline__desc">{step.desc}</p>
                </div>
              ))}
            </div>
          </div>
        </section>

        {/* ==================================================================
            5. EXCHANGE MODES
           ================================================================== */}
        <section className="sl-section sl-section--alt" aria-labelledby="sl-modes-title">
          <div className="sl-container">
            <div style={{ marginBottom: "28px" }}>
              <div className="sl-eyebrow">{t.matchingSection.eyebrow}</div>
              <h2 id="sl-modes-title" className="sl-h2">
                {t.matchingSection.heading}
              </h2>
            </div>

            {/* Mode 1: Factory Network — Lend */}
            <div className="sl-mode-row">
              <div className="sl-photo-frame">
                <img
                  src={factorySparesImg}
                  alt="Factory maintenance storeroom shelf with steel bearings and V-belts"
                  loading="lazy"
                />
                <div className="sl-photo-caption">
                  <span>FIG 02 // FACTORY STORE</span>
                  <span>PEER-TO-PEER LEND</span>
                </div>
              </div>

              <div>
                <div className="sl-mono" style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--sl-accent-ink)", letterSpacing: "0.12em", marginBottom: "10px" }}>
                  FACTORY NETWORK — LEND
                </div>
                <h3 className="sl-h2" style={{ fontSize: "clamp(1.45rem, 2.4vw, 2rem)" }}>
                  {isHi ? "नजदीकी फैक्ट्री से उधार लें और तय दिनों में लौटाएं।" : "Return agreements, backed by cluster credits."}
                </h3>
                <p className="sl-lede">
                  {isHi
                    ? "पीयर यूनिट्स आपात स्थिति में अपना अतिरिक्त स्पेयर उधार देती हैं। उधारकर्ता तय दिनों के भीतर वही सीलबंद पार्ट लौटाता है या रखे जाने पर तय शुल्क का भुगतान करता है।"
                    : "Peer plants lend shelf spares during line-down emergencies. Borrowers return an identical sealed unit within the agreed window—or settle the pre-agreed fallback price plus a small lending fee."}
                </p>
                <ul className="sl-mode-list">
                  {t.matchingSection.lendBullets.map((b, i) => (
                    <li key={b}>
                      <span className="sl-mono" style={{ fontSize: "0.72rem", color: "var(--sl-accent-ink)", fontWeight: 700 }}>
                        0{i + 1}
                      </span>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>

            {/* Mode 2: Dealer Network — Sell */}
            <div className="sl-mode-row sl-mode-row--reverse">
              <div className="sl-photo-frame sl-mode-row__media">
                <img
                  src={dealerCounterImg}
                  alt="Industrial spare-parts dealer counter with boxed bearings and vernier caliper"
                  loading="lazy"
                />
                <div className="sl-photo-caption">
                  <span>FIG 03 // DEALER COUNTER</span>
                  <span>DIRECT PURCHASE</span>
                </div>
              </div>

              <div>
                <div className="sl-mono" style={{ fontSize: "0.75rem", fontWeight: 700, color: "var(--sl-ink-3)", letterSpacing: "0.12em", marginBottom: "10px" }}>
                  DEALER NETWORK — SELL
                </div>
                <h3 className="sl-h2" style={{ fontSize: "clamp(1.45rem, 2.4vw, 2rem)" }}>
                  {isHi ? "सीधे काउंटर मूल्य पर तत्काल खरीद और डिस्पैच।" : "Direct counter pricing for zero-wait dispatch."}
                </h3>
                <p className="sl-lede">
                  {isHi
                    ? "जब उधार उपलब्ध न हो या स्थायी प्रतिस्थापन की आवश्यकता हो, तो क्लस्टर के डीलर सीधे काउंटर मूल्य उद्धृत करते हैं और हैंडओवर कोड के साथ स्टॉक स्वचालित रूप से अपडेट होता है।"
                    : "When lending stock is unavailable or a permanent replacement is needed, verified cluster dealers quote direct counter pricing for immediate gate pickup—with stock updated automatically on handover."}
                </p>
                <ul className="sl-mode-list">
                  {t.matchingSection.sellBullets.map((b, i) => (
                    <li key={b}>
                      <span className="sl-mono" style={{ fontSize: "0.72rem", color: "var(--sl-ink)", fontWeight: 700 }}>
                        0{i + 1}
                      </span>
                      <span>{b}</span>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          </div>
        </section>

        {/* ==================================================================
            6. INTELLIGENT PART MATCHING
           ================================================================== */}
        <section id="matching" className="sl-section" style={{ scrollMarginTop: "76px" }}>
          <div className="sl-container">
            <div className="sl-eyebrow">
              {isHi ? "बुद्धिमान पार्ट मिलान" : "INTELLIGENT PART MATCHING"}
            </div>
            <h2 className="sl-h2">
              {isHi
                ? "हर अनुरोध को तीन इंजीनियरिंग स्तरों में रैंक किया जाता है।"
                : "Every request is classified across three engineering tiers."}
            </h2>
            <p className="sl-lede">
              {isHi
                ? "अलग-अलग ब्रांड नाम या हाथ से लिखे रजिस्टर कोड होने पर भी आयाम और सील प्रकार के आधार पर सटीक मिलान।"
                : "Standardized PartKeys normalize handwritten registers and cross-brand catalogs by bore, outer diameter, width, and seal type."}
            </p>

            <div className="sl-spec-table-wrap">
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
                  {matchingRows.map((row) => (
                    <tr key={row.tier}>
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
            7. PRIVACY-FIRST NETWORK
           ================================================================== */}
        <section className="sl-section sl-section--alt" aria-labelledby="sl-privacy-title">
          <div className="sl-container sl-split">
            <div>
              <div className="sl-eyebrow">
                {isHi ? "प्राइवेसी-फर्स्ट नेटवर्क" : "PRIVACY-FIRST ARCHITECTURE"}
              </div>
              <h2 id="sl-privacy-title" className="sl-h2">
                {isHi
                  ? "फैक्ट्री निर्देशांक, इन्वेंट्री और फोन नंबर तब तक निजी रहते हैं जब तक मैच स्वीकार न हो।"
                  : "Coordinates, inventory, and phone numbers stay private until a match is accepted."}
              </h2>
              <p className="sl-lede" style={{ marginBottom: "16px" }}>
                {isHi
                  ? "प्रत्येक स्कैन किया गया स्टॉक आइटम डिफ़ॉल्ट रूप से निजी होता है। क्लस्टर मानचित्र पर कोई सार्वजनिक फैक्ट्री पिन नहीं दिखता।"
                  : "Every registered stock item starts private. Other units never see your full spare-parts register or your exact factory pin on a public map."}
              </p>
              <p className="sl-lede">
                {isHi
                  ? "केवल जब दोनों पक्ष किसी आपातकालीन अनुरोध को स्वीकार करते हैं, तभी गेट का पता, संपर्क नंबर और 4-अंकीय हैंडओवर कोड साझा होता है।"
                  : "Only when a holder confirms availability and the requester accepts the offer do both parties exchange gate details and a one-time 4-digit pickup code."}
              </p>
            </div>

            <div>
              <PrivacyNetworkDiagram lang={lang} />
            </div>
          </div>
        </section>

        {/* ==================================================================
            8. IMPACT
           ================================================================== */}
        <section id="impact" className="sl-section" style={{ scrollMarginTop: "76px" }}>
          <div className="sl-container">
            <div style={{ display: "flex", flexWrap: "wrap", justifyContent: "space-between", alignItems: "flex-end", gap: "16px" }}>
              <div>
                <div className="sl-eyebrow">{t.impactSection.eyebrow}</div>
                <h2 className="sl-h2">{t.impactSection.heading}</h2>
                <p className="sl-lede">{t.impactSection.subheading}</p>
              </div>
              <span
                className="sl-mono"
                style={{
                  fontSize: "0.7rem",
                  letterSpacing: "0.1em",
                  color: "var(--sl-ink-3)",
                  border: "1px solid var(--sl-line-strong)",
                  padding: "6px 10px",
                }}
              >
                {isHi ? "उदाहरण क्लस्टर डेटा (डेमो)" : "ILLUSTRATIVE CLUSTER METRICS // DEMO DATA"}
              </span>
            </div>

            <div className="sl-impact-grid">
              <div className="sl-impact-cell">
                <div className="sl-impact-num">{clusterStats.breakdownsSolved}</div>
                <div style={{ fontWeight: 700, marginTop: "10px", fontSize: "1rem" }}>
                  {t.impactSection.stat1}
                </div>
                <div className="sl-mono" style={{ fontSize: "0.74rem", color: "var(--sl-ink-3)", marginTop: "4px" }}>
                  {isHi ? "भोसरी क्लस्टर उदाहरण" : "Bhosari cluster simulation"}
                </div>
              </div>

              <div className="sl-impact-cell">
                <div className="sl-impact-num" style={{ color: "var(--sl-accent-ink)" }}>
                  {clusterStats.medianDowntimeMin}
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

              <div className="sl-impact-cell">
                <div className="sl-impact-num">{clusterStats.clusterFillRate}%</div>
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
            9. FAQ
           ================================================================== */}
        <section id="faq" className="sl-section sl-section--alt" style={{ scrollMarginTop: "76px" }}>
          <div className="sl-container" style={{ maxWidth: "880px" }}>
            <div className="sl-eyebrow">{t.faqSection.eyebrow}</div>
            <h2 className="sl-h2" style={{ marginBottom: "32px" }}>
              {t.faqSection.heading}
            </h2>

            <div className="sl-faq-list">
              {t.faqSection.items.map((item, idx) => {
                const isOpen = openFaq === idx;
                return (
                  <div key={item.q} className="sl-faq-item">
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
                          transition: "transform 0.2s ease",
                          color: isOpen ? "var(--sl-accent-ink)" : "var(--sl-ink-3)",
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
            10. FINAL CTA AND FOOTER
           ================================================================== */}
        <section className="sl-final-cta" aria-labelledby="sl-final-cta-title">
          <div className="sl-container" style={{ display: "flex", flexWrap: "wrap", alignItems: "center", justifyContent: "space-between", gap: "28px" }}>
            <div>
              <div className="sl-mono" style={{ fontSize: "0.72rem", letterSpacing: "0.14em", color: "var(--sl-sage)", marginBottom: "10px" }}>
                {isHi ? "रात्रि शिफ्ट के लिए निर्मित" : "BUILT FOR CONTINUOUS OPERATIONS"}
              </div>
              <h2 id="sl-final-cta-title" className="sl-h2" style={{ marginBottom: 0 }}>
                {isHi ? "फैक्ट्रियों को साथ मिलकर चलाते रहें।" : "Keep factories moving. Together."}
              </h2>
            </div>

            <div style={{ display: "flex", flexWrap: "wrap", gap: "12px" }}>
              <button
                type="button"
                className="sl-btn sl-btn--primary"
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
            <span className="sl-display" style={{ fontWeight: 800, letterSpacing: "0.06em" }}>
              SPARELINK
            </span>
            <span className="sl-mono" style={{ fontSize: "0.74rem", color: "var(--sl-ink-3)" }}>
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
                  color: "var(--sl-ink-2)",
                  fontSize: "0.84rem",
                  fontWeight: 600,
                  cursor: "pointer",
                }}
              >
                {t.nav[sec]}
              </button>
            ))}
          </div>

          <div style={{ fontSize: "0.78rem", color: "var(--sl-ink-3)" }}>
            © {new Date().getFullYear()} {t.footer.copyright}
          </div>
        </div>
      </footer>
    </div>
  );
}

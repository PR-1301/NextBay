import { useEffect, useLayoutEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Camera,
  Check,
  ChevronDown,
  MapPin,
  Menu,
  Radio,
  ShieldCheck,
  Wrench,
  X,
} from "lucide-react";
import { useApp } from "../context/useApp";
import { useCountUp } from "../hooks/useCountUp";
import { useScrollReveal } from "../hooks/useScrollReveal";
import { useLandingMotion } from "../hooks/useLandingMotion";
import { fmt } from "../lib/format";
import { Bearing3D } from "../site/Bearing3D";
import { Brand, LangToggle, ThemeToggle } from "../site/SiteChrome";
import { shutterNavigate } from "../site/transitions";
import { useSiteTheme } from "../site/useSiteTheme";
import "../site/site.css";

const SECTIONS = ["workflow", "matching", "impact", "faq"];

function Reveal({ children, delay = 0, className = "", as: Tag = "div" }) {
  const [ref, visible] = useScrollReveal(0.15);
  return (
    <Tag ref={ref} className={`sx-reveal ${visible ? "is-in" : ""} ${className}`} style={{ "--d": `${delay}ms` }}>
      {children}
    </Tag>
  );
}

function SectionHead({ eyebrow, title, sub, align = "left" }) {
  return (
    <Reveal className={`sx-head sx-head--${align}`}>
      <span className="sx-eyebrow">{eyebrow}</span>
      <h2 className="sx-h2">
        <span className="sx-draft">{title}</span>
      </h2>
      {sub && <p className="sx-lede">{sub}</p>}
    </Reveal>
  );
}

/** Section links with a highlight that slides to the active one. */
function NavLinks({ active, onSelect, labels }) {
  const ref = useRef(null);
  useLayoutEffect(() => {
    const nav = ref.current;
    const place = () => {
      const on = nav.querySelector(".is-on");
      if (!on) return;
      nav.style.setProperty("--ind-x", `${on.offsetLeft}px`);
      nav.style.setProperty("--ind-w", `${on.offsetWidth}px`);
    };
    place();
    const ro = new ResizeObserver(place);
    nav.querySelectorAll("button").forEach((b) => ro.observe(b));
    return () => ro.disconnect();
  }, [active, labels]);
  return (
    <nav ref={ref} className="sx-nav__links" aria-label="Sections">
      <i className="sx-nav__ind" aria-hidden="true" />
      {SECTIONS.map((id) => (
        <button key={id} type="button" className={active === id ? "is-on" : ""} onClick={() => onSelect(id)}>
          {labels[id]}
        </button>
      ))}
    </nav>
  );
}

function useScrollFraction(ref, span = 0.8) {
  const [p, setP] = useState(0);
  useEffect(() => {
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const el = ref.current;
        if (!el) return;
        const r = el.getBoundingClientRect();
        setP(Math.max(0, Math.min(1, -r.top / (r.height * span))));
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
    };
  }, [ref, span]);
  return p;
}

function Ring({ value, max, color, label }) {
  const r = 52;
  const c = 2 * Math.PI * r;
  return (
    <svg viewBox="0 0 128 128" className="sx-ring" role="img" aria-label={label}>
      <circle cx="64" cy="64" r={r} className="sx-ring__track" />
      <circle
        cx="64"
        cy="64"
        r={r}
        className="sx-ring__arc"
        stroke={color}
        strokeDasharray={c}
        strokeDashoffset={c * (1 - Math.min(1, value / max))}
        transform="rotate(-90 64 64)"
      />
    </svg>
  );
}

/** From server/benchmark/run.js (162 pairs written by the team). Rerun it before changing these. */
const BENCHMARK = { fitsFound: 62, fits: 64, wrongOffered: 0, wrongs: 77, falseExact: 0, exacts: 40 };

export function LandingPage() {
  const { t } = useApp();
  const s = t.site;
  const navigate = useNavigate();
  const [theme, toggleTheme] = useSiteTheme();
  useLandingMotion();

  const [activeSection, setActiveSection] = useState("workflow");
  const [menuOpen, setMenuOpen] = useState(false);
  const [exchangeMode, setExchangeMode] = useState("lend");
  const [openFaq, setOpenFaq] = useState(0);
  const [progress, setProgress] = useState(0);
  const [activeStep, setActiveStep] = useState(0);
  const [simTicks, setSimTicks] = useState(494);

  const heroRef = useRef(null);
  // starts fully exploded at the top of the page and assembles as you scroll
  const explode = 1 - useScrollFraction(heroRef, 0.45);
  const flowRef = useRef(null);
  const flowP = useScrollFraction(flowRef, 0.85);

  const [impactRef, impactVisible] = useScrollReveal(0.25);
  const fitsFound = useCountUp(BENCHMARK.fitsFound, impactVisible, 1200);

  const go = (to) => shutterNavigate(navigate, to);

  useEffect(() => {
    const id = setInterval(() => setSimTicks((x) => x + 1), 1000);
    return () => clearInterval(id);
  }, []);

  useEffect(() => {
    const onScroll = () => {
      const doc = document.documentElement;
      const total = doc.scrollHeight - window.innerHeight;
      setProgress(total > 0 ? Math.min(1, window.scrollY / total) : 0);
      for (let i = SECTIONS.length - 1; i >= 0; i--) {
        const el = document.getElementById(SECTIONS[i]);
        if (el && el.getBoundingClientRect().top <= 140) {
          setActiveSection(SECTIONS[i]);
          break;
        }
      }
      const steps = document.querySelectorAll(".sx-step");
      let current = 0;
      steps.forEach((el, i) => {
        if (el.getBoundingClientRect().top < window.innerHeight * 0.55) current = i;
      });
      setActiveStep(current);
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  const scrollTo = (id) => {
    setMenuOpen(false);
    const el = document.getElementById(id);
    if (el) window.scrollTo({ top: el.getBoundingClientRect().top + window.scrollY - 88, behavior: "smooth" });
  };

  const simStage = activeStep <= 1 ? 0 : activeStep === 2 ? 1 : 2;
  const simTime = `00:${String(Math.floor(simTicks / 60)).padStart(2, "0")}:${String(simTicks % 60).padStart(2, "0")}`;
  const workflowIcons = [Camera, AlertTriangle, Radio, ShieldCheck];
  const tierColors = ["var(--s-green)", "var(--s-cyan)", "var(--s-accent)"];
  const marquee = ["6205-2RS BEARINGS", "B-56 CLASSICAL V-BELTS", "LC1D18 CONTACTORS", "25×40×7 OIL SEALS", "WAVE-RANKED ALERTS", "ACROSS INDIA"];

  return (
    <div className="sx" data-site-theme={theme}>
      <a className="sx-skip" href="#main">
        {s.skip}
      </a>
      <div className="sx-progress" style={{ transform: `scaleX(${progress})` }} aria-hidden="true" />
      <div className="sx-backdrop" aria-hidden="true" />

      {/* ------------------------------------------------ nav */}
      <header className={`sx-nav ${progress > 0.004 ? "is-scrolled" : ""}`}>
        <Brand onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} />
        <NavLinks active={activeSection} onSelect={scrollTo} labels={t.nav} />
        <div className="sx-nav__actions">
          <LangToggle />
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
          <button type="button" className="sx-btn sx-nav__login sx-hide-sm" onClick={() => go("/login")}>
            {t.nav.login}
          </button>
          <button type="button" className="sx-btn sx-btn--primary sx-hide-sm" onClick={() => go("/signup")}>
            {t.nav.signup} <ArrowRight size={16} />
          </button>
          <button type="button" className="sx-chip-btn sx-nav__burger" onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen} aria-label={menuOpen ? s.close : s.menu}>
            {menuOpen ? <X size={18} /> : <Menu size={18} />}
          </button>
        </div>
      </header>
      {menuOpen && (
        <div className="sx-sheet" role="dialog" aria-label={s.menu}>
          {SECTIONS.map((id, i) => (
            <button key={id} type="button" style={{ "--d": `${i * 50}ms` }} onClick={() => scrollTo(id)}>
              {t.nav[id]} <ArrowUpRight size={18} />
            </button>
          ))}
          <div className="sx-sheet__cta">
            <button type="button" className="sx-btn sx-btn--ghost" onClick={() => go("/login")}>
              {t.nav.login}
            </button>
            <button type="button" className="sx-btn sx-btn--primary" onClick={() => go("/signup")}>
              {t.nav.signup} <ArrowRight size={16} />
            </button>
          </div>
        </div>
      )}

      <main id="main">
        {/* ------------------------------------------------ hero */}
        <section className="sx-hero" ref={heroRef}>
          <div className="sx-hero__copy">
            <span className="sx-kicker">
              <span className="sx-pulse" /> {s.heroKicker}
            </span>
            <h1 className="sx-h1x">
              <span className="sx-line" style={{ "--d": "80ms" }}>
                {s.heroTitleA}
              </span>{" "}
              <em className="sx-line" style={{ "--d": "220ms" }}>
                {s.heroTitleB}
              </em>
            </h1>
            <p className="sx-lede sx-lede--hero">{t.hero.subtitle}</p>
            <div className="sx-ctas">
              <button type="button" className="sx-btn sx-btn--primary sx-btn--lg" onClick={() => go("/signup")}>
                {t.hero.ctaPrimary} <ArrowRight size={18} />
              </button>
              <button type="button" className="sx-btn sx-btn--ghost sx-btn--lg" onClick={() => go("/demo")}>
                {t.up.demo.cta}
              </button>
            </div>
            <dl className="sx-spec">
              <dt className="sx-spec__title">{s.specTitle}</dt>
              {[
                [t.hero.stat1Value, t.hero.stat1Label],
                [t.hero.stat2Value, t.hero.stat2Label],
                [t.hero.stat3Value, t.hero.stat3Label],
              ].map(([v, l]) => (
                <div key={l}>
                  <dd>{v}</dd>
                  <dt>{l}</dt>
                </div>
              ))}
            </dl>
          </div>

          <div className="sx-hero__stage">
            <div className="sx-stage-rings" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <Bearing3D
              theme={theme}
              explode={explode}
              callouts={[
                { part: "seal", label: s.callouts.seal, side: "right", minExplode: 0.45 },
                { part: "outer", label: s.callouts.outer, side: "right", minExplode: 0.2 },
                { part: "cage", label: s.callouts.cage, side: "right", minExplode: 0.6 },
                { part: "ball", label: s.callouts.ball, side: "left", minExplode: 0.35 },
                { part: "bore", label: s.callouts.bore, side: "left", minExplode: 0.2 },
              ]}
            />
            <div className="sx-stage-caption">
              <span className="mono">{s.bearingCaption}</span>
              <span className="sx-scrollhint">
                <ChevronDown size={14} /> {s.scroll}
              </span>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------ conveyor */}
        <div className="sx-conveyor" aria-hidden="true">
          <div className="sx-conveyor__belt">
            {[...marquee, ...marquee].map((m, i) => (
              <span key={i} className="sx-crate">
                <Wrench size={13} /> {m}
              </span>
            ))}
          </div>
        </div>

        {/* ------------------------------------------------ workflow */}
        <section id="workflow" className="sx-section" ref={flowRef}>
          <SectionHead eyebrow={t.workflow.eyebrow} title={t.workflow.heading} sub={t.workflow.subheading} />
          <div className="sx-flow">
            <ol className="sx-steps">
              <span className="sx-steps__rail" aria-hidden="true">
                <span style={{ transform: `scaleY(${Math.min(1, flowP * 1.15)})` }} />
              </span>
              {t.workflow.cards.map((c, i) => {
                const Icon = workflowIcons[i];
                return (
                  <li key={c.title} className={`sx-step ${i <= activeStep ? "is-on" : ""}`}>
                    <span className="sx-step__num">{String(i + 1).padStart(2, "0")}</span>
                    <article className="sx-job">
                      <div className="sx-job__stub" aria-hidden="true">
                        <span className="sx-job__icon">
                          <Icon size={18} />
                        </span>
                        <span className="sx-job__vert mono">{s.jobCard}</span>
                      </div>
                      <div className="sx-job__body">
                        <span className="sx-job__ghost" aria-hidden="true">
                          {String(i + 1).padStart(2, "0")}
                        </span>
                        <header className="sx-job__meta mono">
                          <span>
                            {s.jobStep} {String(i + 1).padStart(2, "0")} / {String(t.workflow.cards.length).padStart(2, "0")}
                          </span>
                          <span className="sx-job__state">{i < activeStep ? s.jobDone : i === activeStep ? s.jobNow : s.jobNext}</span>
                        </header>
                        <h3>{c.title}</h3>
                        <p>{c.desc}</p>
                        <span className="sx-job__bar" aria-hidden="true">
                          {t.workflow.cards.map((_, k) => (
                            <i key={k} className={k <= i ? "is-on" : ""} />
                          ))}
                        </span>
                      </div>
                    </article>
                  </li>
                );
              })}
            </ol>

            <div className="sx-sim-wrap">
              <div className="sx-sim">
                <header className="sx-sim__head">
                  <span>
                    <span className={`sx-sim__dot ${simStage === 2 ? "is-ok" : ""}`} /> {t.hero.previewLineDown}
                  </span>
                  <span className="mono sx-sim__time">{simTime}</span>
                </header>
                <div className="sx-sim__tabs" role="presentation">
                  {["01 Alert", "02 Wave", "03 Code"].map((l, i) => (
                    <span key={l} className={simStage === i ? "is-on" : simStage > i ? "is-done" : ""}>
                      {l}
                    </span>
                  ))}
                </div>
                <div className="sx-sim__part">
                  <small>{t.hero.previewPartLabel}</small>
                  <b className="mono">6205-2RS · 25×52×15 mm</b>
                  <Wrench size={18} />
                </div>
                <div className={`sx-sim__holder ${simStage >= 1 ? "is-on" : ""}`}>
                  <div className="sx-sim__holder-head">
                    <b>Apex Precision — Unit D</b>
                    <small>{t.hero.previewHolderMeta}</small>
                  </div>
                  <div className="sx-sim__wire">
                    <span className="sx-sim__end sx-sim__end--a" />
                    <span className="sx-sim__pulse" />
                    <span className="sx-sim__end sx-sim__end--b" />
                  </div>
                  <small>{t.hero.previewHolderTerms}</small>
                </div>
                <div className={`sx-sim__code ${simStage === 2 ? "is-on" : ""}`}>
                  <ShieldCheck size={18} /> {t.hero.previewCodeVerified}
                  <span className="mono">4 8 2 9</span>
                </div>
                <p className="sx-sim__note">
                  {s.simTitle} · {s.simNote}
                </p>
              </div>
            </div>
          </div>
        </section>

        {/* ------------------------------------------------ matching */}
        <section id="matching" className="sx-section">
          <div className="sx-match">
            <div>
              <SectionHead eyebrow={t.matchingSection.eyebrow} title={t.matchingSection.heading} sub={t.matchingSection.subheading} />
              <Reveal delay={120}>
                <div className="sx-seg" role="tablist">
                  {[
                    ["lend", t.matchingSection.lendTab],
                    ["sell", t.matchingSection.sellTab],
                  ].map(([k, l]) => (
                    <button key={k} type="button" role="tab" aria-selected={exchangeMode === k} className={exchangeMode === k ? "is-on" : ""} onClick={() => setExchangeMode(k)}>
                      {l}
                    </button>
                  ))}
                  <span className="sx-seg__glider" style={{ transform: `translateX(${exchangeMode === "lend" ? 0 : 100}%)` }} />
                </div>
                <ul key={exchangeMode} className="sx-ticks">
                  {(exchangeMode === "lend" ? t.matchingSection.lendBullets : t.matchingSection.sellBullets).map((b, i) => (
                    <li key={b} style={{ "--d": `${i * 70}ms` }}>
                      <Check size={16} /> {b}
                    </li>
                  ))}
                </ul>
              </Reveal>
            </div>
            <Reveal delay={160} className="sx-ladder">
              <header>
                <b>{s.ladderTitle}</b>
                <small>{s.ladderNote}</small>
              </header>
              {t.matchingSection.tiers.map((tier, i) => (
                <div key={tier.part} className="sx-rung" style={{ "--c": tierColors[i], "--d": `${i * 110}ms` }}>
                  <span className="sx-rung__meter" aria-hidden="true">
                    {[0, 1, 2].map((k) => (
                      <i key={k} className={k < 3 - i ? "is-on" : ""} />
                    ))}
                  </span>
                  <div className="sx-rung__body">
                    <b className="mono">{tier.part}</b>
                    <small>{tier.note}</small>
                  </div>
                  <span className="sx-rung__tag">
                    {tier.label}
                    <small>{s.ladderRank[i]}</small>
                  </span>
                </div>
              ))}
            </Reveal>
          </div>
        </section>

        {/* ------------------------------------------------ impact */}
        <section id="impact" className="sx-section" ref={impactRef}>
          <SectionHead eyebrow={t.impactSection.eyebrow} title={t.impactSection.heading} sub={t.impactSection.subheading} align="center" />
          <div className="sx-gauges">
            {[
              { value: fitsFound, max: BENCHMARK.fits, color: "var(--s-green)", label: t.impactSection.stat1, note: t.impactSection.stat1Note },
              { value: BENCHMARK.wrongOffered, max: BENCHMARK.wrongs, color: "var(--s-accent)", label: t.impactSection.stat2, note: t.impactSection.stat2Note },
              { value: BENCHMARK.falseExact, max: BENCHMARK.exacts, color: "var(--s-accent)", label: t.impactSection.stat3, note: t.impactSection.stat3Note },
            ].map((g, i) => (
              <Reveal key={g.label} className="sx-gauge" delay={i * 120}>
                <div className="sx-gauge__dial">
                  <Ring value={g.value} max={g.max} color={g.color} label={`${g.label}: ${g.value} / ${g.max}`} />
                  <span className="sx-gauge__value">
                    {g.value}
                    <small>{fmt(t.impactSection.of, { n: g.max })}</small>
                  </span>
                </div>
                <b>{g.label}</b>
                <small>{g.note}</small>
              </Reveal>
            ))}
          </div>
          <p className="sx-footnote">{s.impactNote}</p>
        </section>

        {/* ------------------------------------------------ faq */}
        <section id="faq" className="sx-section sx-section--narrow">
          <SectionHead eyebrow={t.faqSection.eyebrow} title={t.faqSection.heading} align="center" />
          <div className="sx-faq">
            {t.faqSection.items.map((item, i) => {
              const open = openFaq === i;
              return (
                <Reveal key={item.q} delay={i * 70} className={`sx-faq__item ${open ? "is-open" : ""}`}>
                  <button type="button" aria-expanded={open} onClick={() => setOpenFaq(open ? -1 : i)}>
                    <span className="mono">{String(i + 1).padStart(2, "0")}</span>
                    {item.q}
                    <ChevronDown size={18} />
                  </button>
                  <div className="sx-faq__a">
                    <p>{item.a}</p>
                  </div>
                </Reveal>
              );
            })}
          </div>
        </section>

        {/* ------------------------------------------------ CTA */}
        <section className="sx-section">
          <Reveal className="sx-cta">
            <div className="sx-cta__grid" aria-hidden="true" />
            <h2 className="sx-h2">{s.ctaTitle}</h2>
            <p className="sx-lede">{s.ctaBody}</p>
            <div className="sx-ctas sx-ctas--center">
              <button type="button" className="sx-btn sx-btn--primary sx-btn--lg" onClick={() => go("/signup")}>
                {t.hero.ctaPrimary} <ArrowRight size={18} />
              </button>
              <button type="button" className="sx-btn sx-btn--ghost sx-btn--lg" onClick={() => go("/login")}>
                {t.hero.ctaLogin}
              </button>
            </div>
          </Reveal>
        </section>
      </main>

      {/* ------------------------------------------------ footer */}
      <footer className="sx-footer">
        <div className="sx-footer__grid">
          <div>
            <Brand onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} compact />
            <p>{t.footer.mission}</p>
            <span className="sx-kicker sx-kicker--sm">
              <MapPin size={13} /> {t.footer.footprint}
            </span>
          </div>
          <div>
            <h4>{t.footer.explore}</h4>
            {SECTIONS.map((id) => (
              <button key={id} type="button" onClick={() => scrollTo(id)}>
                {t.nav[id]}
              </button>
            ))}
          </div>
          <div className="sx-footer__ready">
            <h4>{t.footer.readyTitle}</h4>
            <p>{t.footer.readyDesc}</p>
            <button type="button" className="sx-btn sx-btn--primary" onClick={() => go("/demo")}>
              {t.up.demo.cta} <ArrowRight size={16} />
            </button>
          </div>
        </div>
        <div className="sx-footer__bar">
          <span>
            © {new Date().getFullYear()} {t.footer.copyright}
          </span>
        </div>
      </footer>
    </div>
  );
}

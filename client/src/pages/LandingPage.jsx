import { useEffect, useRef, useState } from "react";
import { useNavigate } from "react-router-dom";
import {
  AlertTriangle,
  ArrowRight,
  ArrowUpRight,
  Camera,
  Check,
  ChevronDown,
  Clock,
  Gauge,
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
import { useApp } from "../context/useApp";
import { useCountUp } from "../hooks/useCountUp";
import { useScrollReveal } from "../hooks/useScrollReveal";
import { NagpurNetworkMap } from "../landing/NagpurNetworkMap";
import { Bearing3D } from "../site/Bearing3D";
import { Brand, LangToggle, ThemeToggle } from "../site/SiteChrome";
import { shutterNavigate } from "../site/transitions";
import { useSiteTheme } from "../site/useSiteTheme";
import "../site/site.css";

const SECTIONS = ["network", "workflow", "matching", "impact", "faq"];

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

/** A small terminal that replays one request: part typed, wave sent, pickup code issued. */
function DispatchConsole({ parts, s }) {
  const [i, setI] = useState(0);
  useEffect(() => {
    const id = setInterval(() => setI((v) => (v + 1) % parts.length), 4600);
    return () => clearInterval(id);
  }, [parts.length]);
  const part = parts[i];
  return (
    <div className="sx-console">
      <div className="sx-console__bar" aria-hidden="true">
        <i />
        <i />
        <i />
        <span className="mono">sparelink · dispatch</span>
        <span className="sx-console__demo mono">{s.simNote}</span>
      </div>
      <p className="sr-only">
        {s.consolePrompt} {part}. {s.consoleWave}. {s.consoleYes}.
      </p>
      <ol key={i} className="sx-console__body mono" aria-hidden="true">
        <li className="sx-console__row sx-console__row--cmd" style={{ "--n": part.length + s.consolePrompt.length + 1 }}>
          <b>$</b>
          <span className="sx-console__type">
            {s.consolePrompt} <em>{part}</em>
          </span>
        </li>
        <li className="sx-console__row" style={{ "--t": "1.3s" }}>
          <b className="is-wave">→</b> {s.consoleWave}
          <span className="sx-console__dots">
            <i />
            <i />
            <i />
          </span>
        </li>
        <li className="sx-console__row" style={{ "--t": "2.5s" }}>
          <b className="is-ok">✓</b> {s.consoleYes}
        </li>
      </ol>
    </div>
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

export function LandingPage() {
  const { t } = useApp();
  const s = t.site;
  const navigate = useNavigate();
  const [theme, toggleTheme] = useSiteTheme();

  const [activeSection, setActiveSection] = useState("network");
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
  const solved = useCountUp(47, impactVisible, 1200);
  const downtime = useCountUp(18, impactVisible, 1100);
  const fill = useCountUp(89, impactVisible, 1300);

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
  const marquee = ["6205-2RS BEARINGS", "B-56 CLASSICAL V-BELTS", "LC1D18 CONTACTORS", "25×40×7 OIL SEALS", "WAVE-RANKED ALERTS", "MIDC HINGNA · BUTIBORI · KALMESHWAR"];

  return (
    <div className="sx" data-site-theme={theme}>
      <a className="sx-skip" href="#main">
        {s.skip}
      </a>
      <div className="sx-progress" style={{ transform: `scaleX(${progress})` }} aria-hidden="true" />
      <div className="sx-backdrop" aria-hidden="true" />

      {/* ------------------------------------------------ nav */}
      <header className="sx-nav">
        <Brand onClick={() => window.scrollTo({ top: 0, behavior: "smooth" })} />
        <nav className="sx-nav__links" aria-label="Sections">
          {SECTIONS.map((id) => (
            <button key={id} type="button" className={activeSection === id ? "is-on" : ""} onClick={() => scrollTo(id)}>
              {t.nav[id]}
            </button>
          ))}
        </nav>
        <div className="sx-nav__actions">
          <LangToggle />
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
          <button type="button" className="sx-btn sx-btn--ghost sx-hide-sm" onClick={() => go("/login")}>
            {t.nav.login}
          </button>
          <button type="button" className="sx-btn sx-btn--primary sx-hide-sm" onClick={() => go("/signup")}>
            {t.nav.signup} <ArrowRight size={16} />
          </button>
          <button type="button" className="sx-chip-btn sx-show-sm" onClick={() => setMenuOpen((v) => !v)} aria-expanded={menuOpen} aria-label={menuOpen ? s.close : s.menu}>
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
            <DispatchConsole parts={s.rotator} s={s} />
            <p className="sx-lede sx-lede--hero">{t.hero.subtitle}</p>
            <div className="sx-ctas">
              <button type="button" className="sx-btn sx-btn--primary sx-btn--lg" onClick={() => go("/signup")}>
                {t.hero.ctaPrimary} <ArrowRight size={18} />
              </button>
              <button type="button" className="sx-btn sx-btn--ghost sx-btn--lg" onClick={() => go("/login")}>
                {t.hero.ctaLogin}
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

        {/* ------------------------------------------------ network map */}
        <div className="sx-map-wrap">
          <NagpurNetworkMap siteTheme={theme} onToggleTheme={toggleTheme} />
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
            <Reveal className="sx-gauge" delay={0}>
              <div className="sx-gauge__dial">
                <Ring value={impactVisible ? 47 : 0} max={60} color="var(--s-green)" label={t.impactSection.stat1} />
                <span className="sx-gauge__value">
                  <TrendingUp size={18} />
                  {solved}
                </span>
              </div>
              <b>{t.impactSection.stat1}</b>
            </Reveal>
            <Reveal className="sx-gauge" delay={120}>
              <div className="sx-gauge__dial">
                <Ring value={impactVisible ? 18 : 0} max={60} color="var(--s-cyan)" label={t.impactSection.stat2} />
                <span className="sx-gauge__value">
                  <Clock size={18} />
                  {downtime}
                  <small>min</small>
                </span>
              </div>
              <b>{t.impactSection.stat2}</b>
              <small>{s.gaugeOf}</small>
            </Reveal>
            <Reveal className="sx-gauge" delay={240}>
              <div className="sx-gauge__dial">
                <Ring value={impactVisible ? 89 : 0} max={100} color="var(--s-accent)" label={t.impactSection.stat3} />
                <span className="sx-gauge__value">
                  <Gauge size={18} />
                  {fill}
                  <small>%</small>
                </span>
              </div>
              <b>{t.impactSection.stat3}</b>
            </Reveal>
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
          <div>
            <h4>{t.footer.desk}</h4>
            <p>
              <Phone size={14} /> {t.footer.hours}
            </p>
            <p>
              <MapPin size={14} /> {t.footer.location}
            </p>
            <p>
              <Mail size={14} /> desk@sparelink.in
            </p>
          </div>
          <div className="sx-footer__ready">
            <h4>{t.footer.readyTitle}</h4>
            <p>{t.footer.readyDesc}</p>
            <button type="button" className="sx-btn sx-btn--primary" onClick={() => go("/login")}>
              {t.nav.login} <ArrowRight size={16} />
            </button>
          </div>
        </div>
        <div className="sx-footer__bar">
          <span>
            © {new Date().getFullYear()} {t.footer.copyright}
          </span>
          <span className="sx-footer__links">
            {t.footer.links.map((l) => (
              <span key={l}>{l}</span>
            ))}
          </span>
        </div>
      </footer>
    </div>
  );
}

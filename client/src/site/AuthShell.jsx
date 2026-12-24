import { useRef } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Check, ShieldCheck } from "lucide-react";
import { useApp } from "../context/useApp";
import { Bearing3D } from "./Bearing3D";
import { Brand, LangToggle, ThemeToggle } from "./SiteChrome";
import { shutterNavigate } from "./transitions";
import { useSiteTheme } from "./useSiteTheme";
import "./site.css";

/** Split layout shared by Login and Signup: 3D part showcase + form card. */
export function AuthShell({ steps, stepIndex, title, subtitle, wide = false, children, footer }) {
  const { t } = useApp();
  const s = t.site;
  const navigate = useNavigate();
  const [theme, toggleTheme] = useSiteTheme();
  const go = (to) => shutterNavigate(navigate, to);

  return (
    <div className="sx sx-auth" data-site-theme={theme}>
      <div className="sx-backdrop" aria-hidden="true" />
      <header className="sx-auth__bar">
        <button type="button" className="sx-chip-btn" onClick={() => go("/")}>
          <ArrowLeft size={15} /> {t.auth.back}
        </button>
        <Brand onClick={() => go("/")} compact />
        <div className="sx-nav__actions">
          <LangToggle />
          <ThemeToggle theme={theme} onToggle={toggleTheme} />
        </div>
      </header>

      <main className="sx-auth__main">
        <aside className="sx-auth__show">
          <span className="sx-eyebrow">{s.authEyebrow}</span>
          <h2 className="sx-auth__title">
            {s.authTitle} <em>{s.authHl}</em>
          </h2>
          <p className="sx-lede">{s.authBody}</p>
          <div className="sx-auth__stage">
            <div className="sx-stage-rings" aria-hidden="true">
              <span />
              <span />
              <span />
            </div>
            <Bearing3D theme={theme} explode={0.55} callouts={[]} />
            <span className="sx-auth__caption mono">{s.bearingCaption}</span>
          </div>
          <ul className="sx-auth__points">
            {s.authPoints.map((p, i) => (
              <li key={p} style={{ "--d": `${300 + i * 120}ms` }}>
                <span>{String(i + 1).padStart(2, "0")}</span>
                {p}
              </li>
            ))}
          </ul>
        </aside>

        <section className={`sx-auth__card ${wide ? "is-wide" : ""}`}>
          <ol className="sx-stepper" aria-label="Progress">
            {steps.map((label, i) => (
              <li key={label} className={i < stepIndex ? "is-done" : i === stepIndex ? "is-on" : ""} aria-current={i === stepIndex ? "step" : undefined} aria-label={label}>
                <span>{i < stepIndex ? <Check size={13} /> : i + 1}</span>
                <b className="sx-stepper__label">{label}</b>
              </li>
            ))}
          </ol>
          <h1 className="sx-auth__h1">{title}</h1>
          <p className="sx-auth__sub">{subtitle}</p>
          <div key={stepIndex} className="sx-auth__step">
            {children}
          </div>
          {footer}
          <p className="sx-auth__secure">
            <ShieldCheck size={13} /> {s.secure}
          </p>
        </section>
      </main>
    </div>
  );
}

/** Six separate digit boxes backed by one string value. Paste fills all boxes. */
export function OtpBoxes({ value, onChange, label }) {
  const refs = useRef([]);
  const digits = Array.from({ length: 6 }, (_, i) => value[i] || "");
  const setAt = (i, d) => {
    const arr = digits.slice();
    arr[i] = d;
    onChange(arr.join("").slice(0, 6));
  };
  return (
    <div className="sx-otp" role="group" aria-label={label}>
      {digits.map((d, i) => (
        <input
          key={i}
          ref={(el) => (refs.current[i] = el)}
          inputMode="numeric"
          autoComplete={i === 0 ? "one-time-code" : "off"}
          maxLength={1}
          value={d}
          aria-label={`${label} ${i + 1}`}
          className={d ? "is-filled" : ""}
          style={{ "--d": `${i * 45}ms` }}
          onFocus={(e) => e.target.select()}
          onChange={(e) => {
            const v = e.target.value.replace(/\D/g, "");
            if (!v) return setAt(i, "");
            if (v.length > 1) {
              onChange((digits.slice(0, i).join("") + v).slice(0, 6));
              refs.current[Math.min(5, i + v.length)]?.focus();
              return;
            }
            setAt(i, v);
            refs.current[i + 1]?.focus();
          }}
          onKeyDown={(e) => {
            if (e.key === "Backspace" && !d && i > 0) {
              e.preventDefault();
              const arr = digits.slice();
              arr[i - 1] = "";
              onChange(arr.join(""));
              refs.current[i - 1]?.focus();
            } else if (e.key === "ArrowLeft" && i > 0) refs.current[i - 1]?.focus();
            else if (e.key === "ArrowRight" && i < 5) refs.current[i + 1]?.focus();
          }}
          onPaste={(e) => {
            const v = e.clipboardData.getData("text").replace(/\D/g, "").slice(0, 6);
            if (!v) return;
            e.preventDefault();
            onChange(v);
            refs.current[Math.min(5, v.length)]?.focus();
          }}
        />
      ))}
    </div>
  );
}

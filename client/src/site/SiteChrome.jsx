import { Globe, Moon, Sun } from "lucide-react";
import { useApp } from "../context/useApp";
import { BrandLogo } from "../components/BrandLogo";

export function Brand({ onClick, compact = false }) {
  const { t } = useApp();
  return (
    <button type="button" className="sx-brand" onClick={onClick} aria-label="SpareLink">
      <BrandLogo size={compact ? 32 : 36} />
      <span>
        SpareLink
        <small>{t.brandTagline}</small>
      </span>
    </button>
  );
}

export function ThemeToggle({ theme, onToggle }) {
  const { t } = useApp();
  const dark = theme === "dark";
  const label = dark ? t.site.themeLight : t.site.themeDark;
  return (
    <button type="button" className={`sx-theme ${dark ? "is-dark" : "is-light"}`} onClick={onToggle} aria-label={label} title={label}>
      <span className="sx-theme__track">
        <Sun size={14} className="sx-theme__sun" />
        <Moon size={14} className="sx-theme__moon" />
        <span className="sx-theme__knob" />
      </span>
    </button>
  );
}

export function LangToggle() {
  const { lang, setLang } = useApp();
  return (
    <button type="button" className="sx-chip-btn" onClick={() => setLang(lang === "en" ? "hi" : "en")} aria-label="Language">
      <Globe size={15} /> {lang === "en" ? "हिं" : "EN"}
    </button>
  );
}

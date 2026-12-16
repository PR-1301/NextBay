import { ChevronDown, Globe } from "lucide-react";
import { useApp } from "../context/useApp";

const LANGUAGES = [
  { code: "en", label: "English" },
  { code: "hi", label: "हिंदी" },
];

export function LangSelect({ className = "" }) {
  const { lang, setLang, t } = useApp();
  return (
    <label className={`lang-select ${className}`}>
      <Globe size={15} aria-hidden="true" />
      <select value={lang} onChange={(e) => setLang(e.target.value)} aria-label={t.dash.nav.language}>
        {LANGUAGES.map((l) => (
          <option key={l.code} value={l.code}>
            {l.label}
          </option>
        ))}
      </select>
      <ChevronDown size={14} aria-hidden="true" />
    </label>
  );
}

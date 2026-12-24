import { useEffect, useRef, useState } from "react";

const Recognition = typeof window !== "undefined" ? window.SpeechRecognition || window.webkitSpeechRecognition : null;

/** Browser speech input. "supported" is false where the browser has none, so the button can be hidden. */
export function useSpeech(lang, onText) {
  const [listening, setListening] = useState(false);
  const [failed, setFailed] = useState(false);
  const rec = useRef(null);
  useEffect(() => () => rec.current?.abort(), []);

  const listen = () => {
    if (!Recognition || listening) return;
    const r = new Recognition();
    rec.current = r;
    r.lang = lang === "hi" ? "hi-IN" : "en-IN";
    r.interimResults = false;
    r.maxAlternatives = 1;
    r.onresult = (e) => {
      const heard = e.results?.[0]?.[0]?.transcript?.trim();
      if (heard) onText(heard.replace(/[.?!।]+$/, ""));
    };
    r.onerror = (e) => e.error !== "aborted" && setFailed(true);
    r.onend = () => setListening(false);
    setFailed(false);
    setListening(true);
    try {
      r.start();
    } catch {
      setListening(false);
      setFailed(true);
    }
  };
  return { supported: Boolean(Recognition), listening, failed, listen };
}

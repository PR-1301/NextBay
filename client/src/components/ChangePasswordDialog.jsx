import { useEffect, useState } from "react";
import { createPortal } from "react-dom";
import { X } from "lucide-react";
import { useApp } from "../context/useApp";
import { api } from "../lib/api";

export function ChangePasswordDialog({ onClose }) {
  const { t } = useApp();
  const f = t.flow;
  const [current, setCurrent] = useState("");
  const [next, setNext] = useState("");
  const [again, setAgain] = useState("");
  const [error, setError] = useState("");
  const [done, setDone] = useState(false);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    const onKey = (e) => e.key === "Escape" && onClose();
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [onClose]);

  const submit = async (e) => {
    e.preventDefault();
    if (busy) return;
    if (next.length < 6) return setError(f.passwordShort);
    if (next !== again) return setError(f.passwordMismatch);
    setError("");
    setBusy(true);
    try {
      await api.changePassword({ currentPassword: current, newPassword: next });
      setDone(true);
    } catch (err) {
      setError(err?.message || f.genericError);
    } finally {
      setBusy(false);
    }
  };

  const field = (label, value, onChange, autoComplete, autoFocus) => (
    <label className="pw-field">
      <span>{label}</span>
      <input
        type="password"
        value={value}
        onChange={(e) => onChange(e.target.value)}
        autoComplete={autoComplete}
        autoFocus={autoFocus}
        maxLength={128}
        required
      />
    </label>
  );

  // Drawn on <body>: the sidebar and menus would otherwise clip it.
  return createPortal(
    <div className="pw-overlay">
      <div className="pw-card modal-pop" role="dialog" aria-modal="true" aria-labelledby="pw-title">
        <div className="pw-head">
          <h2 id="pw-title" className="font-display">
            {f.changePassword}
          </h2>
          <button type="button" className="pw-close" onClick={onClose} aria-label={f.closeDialog}>
            <X size={16} />
          </button>
        </div>
        {done ? (
          <>
            <p role="status">{f.passwordChanged}</p>
            <button type="button" className="btn-primary" onClick={onClose} autoFocus>
              {f.closeDialog}
            </button>
          </>
        ) : (
          <form onSubmit={submit}>
            {field(f.currentPassword, current, setCurrent, "current-password", true)}
            {field(f.newPassword, next, setNext, "new-password")}
            {field(f.repeatPassword, again, setAgain, "new-password")}
            {error && (
              <div role="alert" className="stock-error">
                {error}
              </div>
            )}
            <button type="submit" className="btn-primary" disabled={busy}>
              {busy ? f.saving : f.savePassword}
            </button>
          </form>
        )}
      </div>
    </div>,
    document.body
  );
}

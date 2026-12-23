import { useState } from "react";
import { AlertTriangle, Check } from "lucide-react";
import { useApp } from "../context/useApp";

/** Raising a problem with a loan and settling it: one side suggests, the other accepts. */
export function DisputeBox({ loan, busy, onRaise, onPropose, onAccept }) {
  const { t } = useApp();
  const u = t.up.dispute;
  const [open, setOpen] = useState(false);
  const [text, setText] = useState("");
  const d = loan.dispute;
  const settled = d?.status === "resolved";
  const raising = !d || settled;

  const submit = async (e) => {
    e.preventDefault();
    const value = text.trim();
    if (!value) return;
    if (await (raising ? onRaise(value) : onPropose(value))) {
      setText("");
      setOpen(false);
    }
  };

  const form = open && (
    <form className="dispute__form" onSubmit={submit}>
      <label>
        {raising ? u.ask : u.suggest}
        <textarea rows={2} maxLength={500} value={text} onChange={(e) => setText(e.target.value)} placeholder={raising ? "" : u.suggestPlaceholder} autoFocus />
      </label>
      <div className="dispute__row">
        <button type="submit" className="btn-primary" disabled={busy || !text.trim()}>
          {raising ? u.send : u.suggest}
        </button>
        <button type="button" className="btn-secondary" onClick={() => setOpen(false)}>
          {u.cancel}
        </button>
      </div>
    </form>
  );

  if (raising) {
    return (
      <div className="dispute">
        {settled && (
          <p className="dispute__done">
            <Check size={14} aria-hidden="true" /> {u.settled}: {d.resolution}
          </p>
        )}
        {loan.status !== "Settled" &&
          (form || (
            <button type="button" className="btn-secondary dispute__open" disabled={busy} onClick={() => setOpen(true)}>
              <AlertTriangle size={14} /> {t.loans.dispute}
            </button>
          ))}
      </div>
    );
  }

  return (
    <div className="dispute is-open">
      <b>
        <AlertTriangle size={14} aria-hidden="true" /> {u.title}
      </b>
      <p>
        {d.reason} <small>{d.raisedByMe ? u.by : u.byOther}</small>
      </p>
      {d.status === "proposed" && (
        <p>
          <b>{u.proposal}:</b> {d.resolution}
          {d.proposedByMe && <small> {u.waiting}</small>}
        </p>
      )}
      {loan.status !== "Settled" &&
        (form || (
          <div className="dispute__row">
            {d.status === "proposed" && !d.proposedByMe && (
              <button type="button" className="btn-primary" disabled={busy} onClick={onAccept}>
                {u.accept}
              </button>
            )}
            <button type="button" className="btn-secondary" disabled={busy} onClick={() => setOpen(true)}>
              {d.status === "proposed" ? u.other : u.suggest}
            </button>
          </div>
        ))}
    </div>
  );
}

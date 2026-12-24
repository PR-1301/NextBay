import { AlertTriangle, Check, HelpCircle, X } from "lucide-react";
import { useApp } from "../context/useApp";
import { fmt } from "../lib/format";
import { reasonText, TIER_COLORS } from "../lib/parts";

const ICONS = { reject: X, substitute: AlertTriangle, check: HelpCircle };

export function TierTag({ tier }) {
  const { t } = useApp();
  return (
    <span className="tier-tag" style={{ "--c": TIER_COLORS[tier] || "#8A96AD" }} title={t.up.tierHelp[tier]}>
      {t.up.tiers[tier] || tier}
    </span>
  );
}

/** Why a part fits, or what is different. Differences come first. */
export function Reasons({ reasons = [], link = null, forSupplier = false }) {
  const { t } = useApp();
  const u = t.up;
  const rank = { reject: 0, check: 1, substitute: 2, equivalent: 3 };
  const list = [...reasons].sort((a, b) => (rank[a.effect] ?? 4) - (rank[b.effect] ?? 4));
  return (
    <ul className="reasons">
      {list.map((r) => {
        const Icon = ICONS[r.effect] || Check;
        return (
          <li key={r.attr} className={`reasons__item is-${r.effect || "ok"}`}>
            <Icon size={13} aria-hidden="true" />
            <span>
              {reasonText(r, u, forSupplier)}
              {r.source && r.effect && (
                <>
                  {" "}
                  <a href={r.source} target="_blank" rel="noreferrer" onClick={(e) => e.stopPropagation()}>
                    {u.source}
                  </a>
                </>
              )}
            </span>
          </li>
        );
      })}
      {link?.confirmed > 0 && <li className="reasons__item is-ok"><Check size={13} aria-hidden="true" /><span>{fmt(u.linkConfirmed, { n: link.confirmed })}</span></li>}
      {link?.notFit > 0 && <li className="reasons__item is-reject"><X size={13} aria-hidden="true" /><span>{fmt(u.linkNotFit, { n: link.notFit })}</span></li>}
    </ul>
  );
}

/** The one question whose answer rules out wrong parts. */
export function PartQuestion({ question, onAnswer, onSkip, disabled }) {
  const { t } = useApp();
  const u = t.up;
  if (!question) return null;
  return (
    <div className="part-question" role="group" aria-label={u.questions[question.attr]}>
      <b>{u.questions[question.attr] || question.attr}</b>
      {question.options.length > 0 && (
        <>
          <small>{u.questionWhy}</small>
          <div className="part-question__chips">
            {question.options.map((o) => (
              <button key={o.label} type="button" disabled={disabled} onClick={() => onAnswer(o.attrs)}>
                {o.label}
              </button>
            ))}
            {onSkip && (
              <button type="button" className="is-quiet" disabled={disabled} onClick={onSkip}>
                {u.notSure}
              </button>
            )}
          </div>
        </>
      )}
    </div>
  );
}

/** Similar parts that were refused, with the reason. */
export function NearMisses({ items = [] }) {
  const { t } = useApp();
  if (!items.length) return null;
  return (
    <div className="near-miss">
      <b>
        <X size={14} aria-hidden="true" /> {t.up.nearMissTitle}
      </b>
      {items.map((n, i) => (
        <div key={i}>
          <span className="font-mono">{n.partListed}</span>
          <Reasons reasons={n.reasons.filter((r) => r.effect === "reject")} />
        </div>
      ))}
    </div>
  );
}

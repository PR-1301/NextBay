import { useNavigate } from "react-router-dom";
import { ArrowRight, Bell, Boxes, CheckCircle2, CircleDot, Handshake } from "lucide-react";
import { useApp } from "../../context/useApp";
import { fmt, formatINR } from "../../lib/format";

const TONES = {
  danger: "#EF5A5A",
  warning: "#F28C28",
  success: "#51BD83",
  info: "#55B9EF",
  accent: "#2864C5",
  teal: "#23B8A4",
};

function PanelHead({ icon: Icon, title, count, to, cta }) {
  const navigate = useNavigate();
  return (
    <header className="panel-head">
      <h3>
        <Icon size={16} />
        {title}
        {count != null && <span className="count-badge">{count}</span>}
      </h3>
      {to && (
        <button type="button" className="link-btn" onClick={() => navigate(to)}>
          {cta} <ArrowRight size={13} />
        </button>
      )}
    </header>
  );
}

export function AlertsPanel({ alerts, compact = false }) {
  const { t } = useApp();
  const navigate = useNavigate();
  const d = t.dash;
  return (
    <section className="float-panel ops-panel">
      <PanelHead icon={Bell} title={d.ops.alerts} count={alerts.length} />
      {alerts.length === 0 && (
        <div className="ops-empty">
          <span>
            <CheckCircle2 size={24} />
          </span>
          <p>{d.ops.empty}</p>
        </div>
      )}
      <ul className="alert-list">
        {alerts.slice(0, compact ? 3 : 6).map((a) => (
          <li key={a.id}>
            <button type="button" onClick={() => a.to && navigate(a.to)} style={{ "--c": TONES[a.tone] }}>
              <span className="alert-list__bar" />
              <span className="alert-list__body">
                <b>{a.title}</b>
                <small>
                  {a.meta}
                  {a.sub ? ` · ${a.sub}` : ""}
                </small>
              </span>
              <ArrowRight size={14} className="alert-list__go" />
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}

export function ActivityPanel({ activity, limit = 6 }) {
  const { t } = useApp();
  return (
    <section className="float-panel ops-panel">
      <PanelHead icon={CircleDot} title={t.dash.ops.activity} />
      {activity.length === 0 && (
        <div className="ops-empty" aria-hidden="true">
          <span>
            <CircleDot size={24} />
          </span>
        </div>
      )}
      <ol className="timeline">
        {activity.slice(0, limit).map((a) => (
          <li key={a.id} style={{ "--c": TONES[a.tone] || TONES.info }}>
            <span className="timeline__dot" />
            <span className="timeline__text">{a.text}</span>
            <span className="timeline__when">{a.when}</span>
          </li>
        ))}
      </ol>
    </section>
  );
}

export function StockHealthPanel() {
  const { t, stock } = useApp();
  const d = t.dash;
  const max = Math.max(1, ...stock.map((s) => s.quantity));
  return (
    <section className="float-panel ops-panel">
      <PanelHead icon={Boxes} title={d.ops.stock} to="/app/stock" cta={d.ops.viewAll} />
      {stock.length === 0 && (
        <div className="ops-empty" aria-hidden="true">
          <span>
            <Boxes size={24} />
          </span>
        </div>
      )}
      <ul className="bar-list">
        {stock.map((s, i) => {
          const stale = s.daysAgo > 7;
          return (
            <li key={s.id}>
              <div className="bar-list__label">
                <span>
                  <b>{s.partKey.code}</b> {s.partKey.category} · <strong className="bar-list__qty">{s.quantity}</strong>
                </span>
                <span className="bar-list__meta">
                  <span className={`tag ${s.shared ? "tag--on" : ""}`}>{s.shared ? d.ops.shared : d.ops.private}</span>
                  <span className={stale ? "is-stale" : ""}>{fmt(d.ops.daysAgo, { d: s.daysAgo })}</span>
                </span>
              </div>
              <div className="bar-list__track">
                <span
                  className="bar-list__fill"
                  style={{
                    width: `${(s.quantity / max) * 100}%`,
                    background: s.quantity <= 2 ? "#F28C28" : s.shared ? "#23B8A4" : "#2864C5",
                    animationDelay: `${i * 80}ms`,
                  }}
                />
              </div>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

export function LoansPanel({ kpis }) {
  const { t, loans } = useApp();
  const d = t.dash;
  const byStatus = ["Overdue", "Due soon", "Open", "Settled"].map((st) => ({
    st,
    n: loans.filter((l) => l.status === st).length,
    color: { Overdue: "#EF5A5A", "Due soon": "#F28C28", Open: "#55B9EF", Settled: "#51BD83" }[st],
  }));
  const total = Math.max(1, loans.length);
  return (
    <section className="float-panel ops-panel">
      <PanelHead icon={Handshake} title={d.ops.loans} to="/app/loans" cta={d.ops.viewAll} />
      <div className="loan-summary">
        <div>
          <div className="loan-summary__big">{formatINR(kpis.exposure)}</div>
          <div className="muted small">{d.ops.exposure}</div>
        </div>
        <div className="loan-summary__split">
          <span>
            <b>{kpis.borrowed}</b> {d.ops.borrowed}
          </span>
          <span>
            <b>{kpis.lent}</b> {d.ops.lent}
          </span>
        </div>
      </div>
      <div className="stack-bar" role="img" aria-label={byStatus.map((s) => `${s.st}: ${s.n}`).join(", ")}>
        {byStatus.map((s) =>
          s.n ? <span key={s.st} style={{ flex: s.n / total, background: s.color }} title={`${s.st}: ${s.n}`} /> : null
        )}
      </div>
      <ul className="stack-legend">
        {byStatus.map((s) => (
          <li key={s.st}>
            <span style={{ background: s.color }} />
            {s.st} <b>{s.n}</b>
          </li>
        ))}
      </ul>
    </section>
  );
}

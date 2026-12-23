import { CountUp } from "../components/CountUp";
import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { ArrowLeft, Boxes, Gauge, Map as MapIcon, Radio, Rss, Wallet } from "lucide-react";
import { useCity } from "../components/city/cityContext";
import { WardMap2D } from "../components/city/WardMap2D";
import { useClusterData } from "../components/dashboard/useClusterData";
import { LiveClock } from "../components/dashboard/widgets";
import { useApp } from "../context/useApp";
import { formatINR } from "../lib/format";
import { MATCH_COLORS } from "../lib/geo";
import { useCountUp } from "../hooks/useCountUp";

function Kpi({ label, value, suffix = "", color }) {
  const v = useCountUp(value ?? 0, true, 1000);
  return (
    <div className="mon-kpi" style={{ "--c": color }}>
      <span className="mon-kpi__label">{label}</span>
      <span className="mon-kpi__value">
        {value == null ? "—" : v}
        <small>{value == null ? "" : suffix}</small>
      </span>
      <span className="mon-kpi__bar" />
    </div>
  );
}

function useElapsed(since) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!since) return;
    const id = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(id);
  }, [since]);
  if (!since) return null;
  const s = Math.max(0, Math.floor((now - since) / 1000));
  return `${String(Math.floor(s / 60)).padStart(2, "0")}:${String(s % 60).padStart(2, "0")}`;
}

export function MonitorPage() {
  const { t, theme, holders, stock, loans, activeRequest, waveState, activeHandover } = useApp();
  const city = useCity();
  const navigate = useNavigate();
  const { activity, kpis } = useClusterData();
  const d = t.dash;
  const m = d.monitor;
  const r = t.up.monitor;
  const [sel, setSel] = useState(null);
  const elapsed = useElapsed(activeHandover?.status === "line_running" ? null : activeRequest?.startedAt);

  const stockByCategory = Object.entries(
    stock.reduce((acc, s) => ({ ...acc, [s.partKey.category]: (acc[s.partKey.category] || 0) + 1 }), {})
  );
  const stockMax = Math.max(1, ...stockByCategory.map(([, n]) => n));
  const loanGroups = ["Overdue", "Due soon", "Open", "Settled"].map((st) => ({
    st,
    value: loans.filter((l) => l.status === st).reduce((s, l) => s + l.agreedPrice * (l.quantity || 1), 0),
    color: { Overdue: "#EF5A5A", "Due soon": "#F28C28", Open: "#55B9EF", Settled: "#51BD83" }[st],
  }));
  const loanMax = Math.max(1, ...loanGroups.map((g) => g.value));

  return (
    <div className="monitor">
      <div className="monitor__grid-bg" aria-hidden="true" />
      <div className="monitor__inner">
        <header className="mon-head">
          <div>
            <button type="button" className="mon-back" onClick={() => navigate("/app/overview")}>
              <ArrowLeft size={14} /> {m.back}
            </button>
            <div className="eyebrow eyebrow--light">{m.eyebrow}</div>
            <h1 className="mon-title">{m.title}</h1>
          </div>
          <div className="mon-clock">
            <span className="mon-live">
              <span className="status-dot is-on" /> {m.live}
            </span>
            <LiveClock className="live-clock--xl" />
            <span className="mono mon-clock__tz">{activeRequest ? `IST · ${t.lineDown.button}` : "IST"}</span>
          </div>
        </header>

        <div className="mon-kpis">
          <Kpi label={m.unitsOnMap} value={kpis.unitsOnMap} color="#55B9EF" />
          <Kpi label={m.wardsCovered} value={kpis.wardsCovered} color="#A69AE8" />
          <Kpi label={r.matched} value={kpis.totalHolders} color="#51BD83" />
          <Kpi label={m.pending} value={kpis.pendingRequests} color="#F28C28" />
          <Kpi label={d.stats.solved} value={kpis.breakdownsSolved} color="#23B8A4" />
          <Kpi label={d.stats.fill} value={kpis.breakdownsSolved > 0 ? kpis.clusterFillRate : null} suffix="%" color="#2864C5" />
        </div>

        <div className="mon-main">
          <section className="mon-panel mon-panel--map">
            <header className="mon-panel__head">
              <h2>
                <MapIcon size={15} /> {m.map}
              </h2>
              <span className="mono small">{d.hero.network}</span>
            </header>
            <WardMap2D
              units={city.units}
              variant={theme === "dark" ? "blueprint" : "paper"}
              showDispatch
              showControls
              selectedWardId={sel?.type === "ward" ? sel.id : null}
              selectedUnitId={sel?.type === "unit" ? sel.id : null}
              onSelect={setSel}
            />
          </section>

          <section className="mon-panel">
            <header className="mon-panel__head">
              <h2>
                <Radio size={15} /> {m.wave}
              </h2>
              {waveState?.active && <span className="mon-chip">W{waveState.waveNumber}</span>}
            </header>
            {activeRequest ? (
              <div className="mon-wave">
                <div className="mon-wave__req">
                  <span className="mono">{activeRequest.rawQuery}</span>
                  <span>
                    {[`× ${activeRequest.quantity}`, activeRequest.machine].filter(Boolean).join(" · ")}
                  </span>
                </div>
                {elapsed && (
                  <div className="mon-wave__clock">
                    <small>{m.downFor}</small>
                    <b className="mono">{elapsed}</b>
                  </div>
                )}
              </div>
            ) : (
              <p className="mon-muted">{m.waveIdle}</p>
            )}
            <ul className="mon-holders">
              {holders.map((h) => {
                const st = waveState?.statuses?.[h.id] || "idle";
                return (
                  <li key={h.id} className={`is-${st}`}>
                    <span className="mon-holders__dot" style={{ background: h.isOpen ? MATCH_COLORS[h.matchType] : MATCH_COLORS.closed }} />
                    <span className="mon-holders__name">
                      {h.unitName}
                      <small>
                        {h.distanceKm} km · {h.travelMin} min · {t.up.tiers[h.matchType] || h.matchType}
                      </small>
                    </span>
                    <span className={`wave-pill wave-pill--${st}`}>{m.status[st] || st}</span>
                  </li>
                );
              })}
            </ul>
          </section>
        </div>

        <div className="mon-charts">
          <section className="mon-panel">
            <header className="mon-panel__head">
              <h2>
                <Gauge size={15} /> {r.ranking}
              </h2>
            </header>
            <p className="mon-muted small">{holders.length ? r.rankingSub : r.none}</p>
            {holders.length > 0 && (
              <div className="rank-table">
                <table>
                  <thead>
                    <tr>
                      {Object.entries(r.cols).map(([k, label]) => (
                        <th key={k} scope="col">
                          {label}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {holders.map((h) => (
                      <tr key={h.id}>
                        <th scope="row">{h.unitName}</th>
                        <td>{h.rank ? `${h.rank.replyMin} min` : "—"}</td>
                        <td>{h.rank ? `${h.rank.collectMin} min` : "—"}</td>
                        <td>{h.rank ? `${Math.round(h.rank.chanceYes * 100)}%` : "—"}</td>
                        <td>{t.up.tiers[h.matchType] || h.matchType}</td>
                        <td>
                          <b>{h.rank ? `${h.rank.expectedMin} min` : "—"}</b>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </section>

          <section className="mon-panel">
            <header className="mon-panel__head">
              <h2>
                <Boxes size={15} /> {m.stockLevels}
              </h2>
            </header>
            <div className="col-chart" role="img" aria-label={stockByCategory.map(([cat, n]) => `${cat}: ${n}`).join(", ")}>
              {stockByCategory.map(([cat, n], i) => (
                <div key={cat} className="col-chart__col">
                  <span className="col-chart__val mono"><CountUp value={n} /></span>
                  <span
                    className="col-chart__bar"
                    style={{ "--h": `${(n / stockMax) * 100}%`, "--c": "#23B8A4", animationDelay: `${i * 90}ms` }}
                  />
                  <span className="col-chart__label mono">{cat}</span>
                </div>
              ))}
            </div>
          </section>

          <section className="mon-panel">
            <header className="mon-panel__head">
              <h2>
                <Wallet size={15} /> {m.loanExposure}
              </h2>
            </header>
            <div className="hbar-chart">
              {loanGroups.map((g, i) => (
                <div key={g.st} className="hbar-chart__row">
                  <span className="hbar-chart__label">{t.flow.loanStatus[g.st]}</span>
                  <span className="hbar-chart__track">
                    <span className="hbar-chart__fill" style={{ "--w": `${(g.value / loanMax) * 100}%`, "--c": g.color, animationDelay: `${i * 90}ms` }} />
                  </span>
                  <span className="hbar-chart__val mono"><CountUp value={g.value} format={formatINR} /></span>
                </div>
              ))}
            </div>
          </section>

          <section className="mon-panel">
            <header className="mon-panel__head">
              <h2>
                <Rss size={15} /> {m.feed}
              </h2>
            </header>
            <ol className="mon-feed" tabIndex={0} aria-label={m.feed}>
              {activity.map((a) => (
                <li key={a.id} className={`tone-${a.tone}`}>
                  <span className="mon-feed__text">{a.text}</span>
                  <span className="mon-feed__when mono">{a.when}</span>
                </li>
              ))}
            </ol>
          </section>
        </div>
      </div>
    </div>
  );
}

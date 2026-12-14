import { useNavigate } from "react-router-dom";
import {
  Activity,
  AlertTriangle,
  ArrowRight,
  Boxes,
  Clock3,
  MapPin,
  Radio,
  ShieldCheck,
  Target,
} from "lucide-react";
import { useCity } from "../components/city/cityContext";
import { ClusterMapLibre } from "../components/dashboard/ClusterMapLibre";
import { LocationPanel } from "../components/dashboard/LocationPanel";
import { ActivityPanel, AlertsPanel, LoansPanel, StockHealthPanel } from "../components/dashboard/OpsPanels";
import { useClusterData } from "../components/dashboard/useClusterData";
import { LiveClock, RingGauge, StatCard } from "../components/dashboard/widgets";
import { useApp } from "../context/useApp";
import { getClusterSeed } from "../data/mockData";
import { fmt, plural } from "../lib/format";
import { MATCH_COLORS } from "../lib/geo";

export function OverviewPage() {
  const { t, activeRequest, waveState, clusterId, authMode } = useApp();
  const city = useCity();
  const navigate = useNavigate();
  const { isFactory, alerts, activity, kpis } = useClusterData();
  const d = t.dash;
  const clusterGeo = city.clusterGeo;
  const isBhosari = clusterId === "midc-bhosari";
  const clusterHolders = activeRequest?.holders?.length
    ? activeRequest.holders
    : isBhosari
      ? []
      : getClusterSeed(clusterId).holders;

  const waveEntries = Object.entries(waveState?.statuses || {});

  const legend = [
    [MATCH_COLORS.self, d.legend.self],
    [MATCH_COLORS.Exact, d.legend.exact],
    [MATCH_COLORS.Equivalent, d.legend.equivalent],
    ["#f59e0b", d.legend.substitute],
    [MATCH_COLORS.dealer, d.legend.dealer],
    [MATCH_COLORS.closed, d.legend.closed],
  ];

  const selectedUnitId = city.selection?.type === "unit" ? city.selection.id : null;

  return (
    <div className="ov-page">
      {/* A. Overview Heading */}
      <header className="ov-head">
        <div className="ov-head__copy">
          <div className="ov-head__eyebrow">
            <MapPin size={13} />
            <span>{clusterGeo.name}</span>
            <span className="ov-head__sep">·</span>
            <span>
              {plural(kpis.unitsOnMap, d.map.unitOne, d.map.units)} ·{" "}
              {plural(kpis.wardsCovered, d.map.wardOne, d.map.wards)}
            </span>
          </div>
          <h1 className="ov-head__title">Your industrial network</h1>
          <p className="ov-head__sub">
            {isBhosari && authMode !== "live"
              ? "Previewing Bhosari MIDC boundaries. No verified live supplier records are loaded for this cluster yet."
              : isFactory
                ? d.hero.bodyFactory
                : d.hero.bodyDealer}
          </p>
        </div>
        <div className="ov-head__actions">
          <button
            type="button"
            className="btn-pill btn-pill--primary"
            onClick={() => navigate(isFactory ? "/app/line-down" : "/app/requests")}
          >
            {isFactory ? <AlertTriangle size={15} /> : <Radio size={15} />}
            <span>{isFactory ? d.hero.ctaFactory : d.hero.ctaDealer}</span>
            {!isFactory && kpis.pendingRequests > 0 && (
              <span className="btn-pill__count">{kpis.pendingRequests}</span>
            )}
          </button>
          <button
            type="button"
            className="btn-pill btn-pill--ghost"
            onClick={() => navigate("/app/monitor")}
          >
            <Activity size={15} />
            <span>{d.hero.ctaMonitor}</span>
          </button>
        </div>
      </header>

      {/* B. KPI Summary Strip */}
      <section className="ov-kpis" aria-label="Cluster KPIs">
        <StatCard
          icon={Target}
          label={d.stats.solved}
          value={kpis.breakdownsSolved}
          sub={d.stats.solvedSub}
          accent="#F28C28"
          delay={0}
        />
        <StatCard
          icon={Clock3}
          label={d.stats.downtime}
          value={kpis.medianDowntimeMin}
          suffix={d.stats.min}
          sub={d.stats.downtimeSub}
          accent="#2864C5"
          delay={40}
        />
        <StatCard
          icon={Activity}
          label={d.stats.fill}
          value={kpis.clusterFillRate}
          suffix="%"
          sub={d.stats.fillSub}
          accent="#23B8A4"
          chart={<RingGauge value={kpis.clusterFillRate} color="#23B8A4" />}
          delay={80}
        />
        <StatCard
          icon={ShieldCheck}
          label={d.nav.trust || "Trust Score"}
          value={kpis.trust}
          suffix="/100"
          sub={`${kpis.credits} ${d.nav.credits}`}
          accent="#51BD83"
          chart={<RingGauge value={kpis.trust} color="#51BD83" />}
          delay={120}
        />
        <StatCard
          icon={Boxes}
          label={d.stats.stock}
          value={kpis.sharedItems}
          suffix={`/${kpis.totalItems}`}
          sub={fmt(d.stats.stockSub, { shared: kpis.sharedItems, total: kpis.totalItems })}
          accent="#A69AE8"
          delay={160}
        />
      </section>

      {/* C. Main Geographical Map + Matched Holders */}
      <section className="ov-map-grid" aria-label="Cluster map and matched holders">
        <div className="ops-card ov-map-card">
          <div className="ov-map-card__bar">
            <div className="ov-map-card__meta">
              <strong>{clusterGeo.name}</strong>
              <span>
                {clusterGeo.authority} · {clusterGeo.city} · Live MapLibre GIS
              </span>
            </div>
          </div>

          <div className="ov-map-card__canvas">
            <ClusterMapLibre
              clusterId={clusterId}
              clusterGeo={clusterGeo}
              units={city.units}
              selectedUnitId={selectedUnitId}
              onSelectUnit={(unitId) => city.setSelection({ type: "unit", id: unitId })}
            />
          </div>

          <div className="ov-map-card__foot">
            <ul className="legend" aria-label={d.legend.title}>
              {legend.map(([c, label]) => (
                <li key={label}>
                  <span style={{ background: c }} />
                  {label}
                </li>
              ))}
            </ul>
            <a
              className="source-note"
              href="https://gis.midcindia.org/MIDCGISPortal/"
              target="_blank"
              rel="noreferrer"
            >
              MIDC GIS Portal · OpenFreeMap
            </a>
          </div>
        </div>

        <aside className="ov-holders-col">
          <LocationPanel />
        </aside>
      </section>

      {/* D. Lower Operational Modules */}
      <section className="ov-ops-section" aria-label="Operations">
        <div className="ov-ops-top">
          {/* Live Request Status */}
          <div className="ops-card live-request">
            <div className="live-request__head">
              <span className={`status-dot ${activeRequest ? "is-alert" : "is-on"}`} />
              <b>{d.big.activeTitle}</b>
              {waveState?.active && (
                <span className="tag tag--on">{fmt(d.big.wave, { n: waveState.waveNumber })}</span>
              )}
            </div>
            {activeRequest ? (
              <>
                <p className="live-request__part mono">
                  {activeRequest.rawQuery} × {activeRequest.quantity} · {activeRequest.machine}
                </p>
                {waveEntries.length > 0 && (
                  <ul className="wave-row">
                    {waveEntries.map(([id, st]) => {
                      const h = clusterHolders.find((x) => x.id === id);
                      return (
                        <li key={id} className={`wave-pill wave-pill--${st}`} title={h?.unitName}>
                          {h?.unitName.split(" ")[0]} · {d.monitor.status[st] || st}
                        </li>
                      );
                    })}
                  </ul>
                )}
                {waveState?.winningHolder && (
                  <p className="small">{fmt(d.big.winner, { unit: waveState.winningHolder.unitName })}</p>
                )}
                <button
                  type="button"
                  className="btn-pill btn-pill--dark btn-pill--sm"
                  onClick={() => navigate("/app/line-down")}
                >
                  {d.big.track} <ArrowRight size={14} />
                </button>
              </>
            ) : (
              <div className="live-request__empty">
                <p className="muted small">{isFactory ? d.big.noActive : d.big.noActiveDealer}</p>
                <button
                  type="button"
                  className="btn-pill btn-pill--primary btn-pill--sm"
                  onClick={() => navigate(isFactory ? "/app/line-down" : "/app/requests")}
                >
                  {isFactory ? d.hero.ctaFactory : d.hero.ctaDealer} <ArrowRight size={14} />
                </button>
              </div>
            )}
          </div>

          {/* Control Room Link Card */}
          <div className="ops-card control-teaser">
            <div className="control-teaser__head">
              <div>
                <span className="eyebrow eyebrow--plain">{d.live.eyebrow}</span>
                <h3>{clusterGeo.shortName} Control Room</h3>
              </div>
              <LiveClock />
            </div>
            <p className="muted small">{d.live.body}</p>
            <button
              type="button"
              className="btn-pill btn-pill--ghost btn-pill--sm"
              onClick={() => navigate("/app/monitor")}
            >
              <Activity size={14} />
              <span>{d.live.open}</span>
              <ArrowRight size={14} />
            </button>
          </div>
        </div>

        <div className="ops-grid">
          <div className="ops-grid__col">
            <AlertsPanel alerts={alerts} />
            <LoansPanel kpis={kpis} />
          </div>
          <ActivityPanel activity={activity} limit={7} />
          <StockHealthPanel />
        </div>
      </section>
    </div>
  );
}

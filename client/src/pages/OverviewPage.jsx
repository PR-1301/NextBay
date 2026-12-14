import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Activity, AlertTriangle, ArrowRight, Award, Boxes, Clock3, Radio, Target } from "lucide-react";
import { useCity } from "../components/city/cityContext";
import { WardMap2D } from "../components/city/WardMap2D";
import { LocationPanel } from "../components/dashboard/LocationPanel";
import { MapDock } from "../components/dashboard/MapDock";
import { ActivityPanel, AlertsPanel, LoansPanel, StockHealthPanel } from "../components/dashboard/OpsPanels";
import { useClusterData } from "../components/dashboard/useClusterData";
import { LiveClock, MiniBars, RingGauge, SectionHeading, StatCard } from "../components/dashboard/widgets";
import { useApp } from "../context/useApp";
import { getClusterSeed } from "../data/mockData";
import { fmt, plural } from "../lib/format";
import { MAP_LAYERS } from "../lib/geo";

export function OverviewPage() {
  const { t, stock, activeRequest, waveState, clusterId } = useApp();
  const city = useCity();
  const navigate = useNavigate();
  const { isFactory, alerts, activity, kpis } = useClusterData();
  const d = t.dash;
  const [mapLayer, setMapLayer] = useState("network");
  const clusterGeo = city.clusterGeo;
  const clusterHolders = activeRequest?.holders?.length
    ? activeRequest.holders
    : getClusterSeed(clusterId).holders;

  // Wash the city out as content scrolls over it (drives --ov-scroll for the veil).
  useEffect(() => {
    const root = document.documentElement;
    let raf = 0;
    const onScroll = () => {
      cancelAnimationFrame(raf);
      raf = requestAnimationFrame(() => {
        const k = Math.min(1, Math.max(0, window.scrollY / (window.innerHeight * 0.55)));
        root.style.setProperty("--ov-scroll", k.toFixed(3));
      });
    };
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => {
      window.removeEventListener("scroll", onScroll);
      cancelAnimationFrame(raf);
      root.style.setProperty("--ov-scroll", "0");
    };
  }, []);

  const selectAndShow = (sel) => {
    city.setSelection(sel);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const waveEntries = Object.entries(waveState?.statuses || {});
  const layerLabels = { network: d.map.layerNetwork, stock: d.map.layerStock, response: d.map.layerResponse };

  return (
    <div className="overview">
      {/* ------------------------------------------------ STAGE: city is the hero */}
      <section className="stage" aria-labelledby="overview-title">
        <div className="stage__copy">
          <div className="eyebrow">{fmt(d.hero.eyebrow, { cluster: clusterGeo.name })}</div>
          <h1 id="overview-title" className="display-1">
            {fmt(d.hero.titleA, { units: kpis.unitsOnMap, wards: kpis.wardsCovered })}
            <span className="hl">{d.hero.titleB}</span>
          </h1>
          <p className="lede">{isFactory ? d.hero.bodyFactory : d.hero.bodyDealer}</p>
          <div className="stage__ctas">
            <button
              type="button"
              className="btn-pill btn-pill--primary"
              onClick={() => navigate(isFactory ? "/app/line-down" : "/app/requests")}
            >
              {isFactory ? <AlertTriangle size={16} /> : <Radio size={16} />}
              {isFactory ? d.hero.ctaFactory : d.hero.ctaDealer}
              {!isFactory && kpis.pendingRequests > 0 && <span className="btn-pill__count">{kpis.pendingRequests}</span>}
            </button>
            <button type="button" className="btn-pill btn-pill--ghost" onClick={() => navigate("/app/monitor")}>
              <Activity size={16} />
              {d.hero.ctaMonitor}
            </button>
          </div>
        </div>

        <aside className="stage__side">
          <LocationPanel />
        </aside>

        <div className="stage__dock">
          <MapDock />
        </div>

        <div className="stage__stats">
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
            delay={80}
          />
          <StatCard
            icon={Activity}
            label={d.stats.fill}
            value={kpis.clusterFillRate}
            suffix="%"
            sub={d.stats.fillSub}
            accent="#23B8A4"
            chart={<RingGauge value={kpis.clusterFillRate} color="#23B8A4" />}
            delay={160}
          />
          <StatCard
            icon={Award}
            label={d.stats.credits}
            value={kpis.credits}
            sub={fmt(d.stats.creditsSub, { score: kpis.trust })}
            accent="#A69AE8"
            chart={<RingGauge value={kpis.trust} color="#A69AE8" />}
            delay={240}
          />
          <StatCard
            icon={Boxes}
            label={d.stats.stock}
            value={kpis.sharedItems}
            suffix={`/${kpis.totalItems}`}
            sub={fmt(d.stats.stockSub, { shared: kpis.sharedItems, total: kpis.totalItems })}
            accent="#51BD83"
            chart={
              <MiniBars
                values={stock.map((s) => s.quantity)}
                colors={stock.map((s) => (s.shared ? "#51BD83" : "#9AA6BC"))}
                title={stock.map((s) => `${s.partKey.code}: ${s.quantity}`).join(", ")}
              />
            }
            delay={320}
          />
        </div>
      </section>

      {/* ------------------------------------------------ MAP: regions + locations */}
      <section className="sheet" id="map">
        <div className="sheet__inner">
          <div className="map-panel float-panel float-panel--lg">
            <div className="map-panel__map">
              <div className="tabs" role="tablist" aria-label={d.map.eyebrow}>
                {MAP_LAYERS.map((l) => (
                  <button
                    key={l}
                    role="tab"
                    type="button"
                    aria-selected={mapLayer === l}
                    className={mapLayer === l ? "is-on" : ""}
                    onClick={() => setMapLayer(l)}
                  >
                    {layerLabels[l]}
                  </button>
                ))}
              </div>
              <WardMap2D
                clusterId={clusterId}
                units={city.units}
                layer={mapLayer}
                variant="paper"
                selectedWardId={city.selection?.type === "ward" ? city.selection.id : city.units.find((u) => u.id === city.selection?.id)?.ward?.id}
                selectedUnitId={city.selection?.type === "unit" ? city.selection.id : null}
                onSelect={(sel) => city.setSelection(sel)}
                showControls
              />
              <div className="map-panel__foot mono">{d.map.clickHint}</div>
            </div>
            <div className="map-panel__side">
              <SectionHeading
                eyebrow={d.map.eyebrow}
                title={d.map.title}
                highlight={d.map.titleB}
                body={fmt(d.map.body, { cluster: clusterGeo.shortName, authority: clusterGeo.authority })}
              />
              <h4 className="map-panel__listtitle">{d.map.listTitle}</h4>
              <ul className="loc-list">
                {city.units.map((u) => (
                  <li key={u.id}>
                    <button type="button" onClick={() => selectAndShow({ type: "unit", id: u.id })}>
                      <span className="loc-list__icon" style={{ background: u.color }} />
                      <span className="loc-list__name">{u.name}</span>
                      <span className="loc-list__where">
                        {u.ward ? `${d.ward} ${u.ward.num}` : ""}
                        {u.holder ? ` · ${u.holder.distanceKm} km` : ""}
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
              <p className="source-note">
                <a href={clusterGeo.geoSource.url} target="_blank" rel="noreferrer">
                  {clusterGeo.geoSource.label} · {d.map.source}
                </a>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ BIG NUMBER + live request */}
      <section className="sheet sheet--open">
        <div className="sheet__inner bignum">
          <div className="bignum__figure" aria-hidden="true">
            {kpis.breakdownsSolved}
          </div>
          <div className="bignum__copy">
            <h2 className="display-2">
              {d.big.title} <span className="hl">{d.big.titleB}</span>
            </h2>
            <p className="lede">{fmt(d.big.body, { min: kpis.medianDowntimeMin, fill: kpis.clusterFillRate })}</p>
            <div className="live-request float-panel">
              <div className="live-request__head">
                <span className={`status-dot ${activeRequest ? "is-alert" : "is-on"}`} />
                <b>{d.big.activeTitle}</b>
                {waveState?.active && <span className="tag tag--on">{fmt(d.big.wave, { n: waveState.waveNumber })}</span>}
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
                  {waveState?.winningHolder && <p className="small">{fmt(d.big.winner, { unit: waveState.winningHolder.unitName })}</p>}
                  <button type="button" className="btn-pill btn-pill--dark" onClick={() => navigate("/app/line-down")}>
                    {d.big.track} <ArrowRight size={15} />
                  </button>
                </>
              ) : (
                <>
                  <p className="muted">{isFactory ? d.big.noActive : d.big.noActiveDealer}</p>
                  <button
                    type="button"
                    className="btn-pill btn-pill--primary"
                    onClick={() => navigate(isFactory ? "/app/line-down" : "/app/requests")}
                  >
                    {isFactory ? d.hero.ctaFactory : d.hero.ctaDealer} <ArrowRight size={15} />
                  </button>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ OPERATIONS */}
      <section className="sheet">
        <div className="sheet__inner ops-grid">
          <div className="ops-grid__col">
            <AlertsPanel alerts={alerts} />
            <LoansPanel kpis={kpis} />
          </div>
          <ActivityPanel activity={activity} limit={7} />
          <StockHealthPanel />
        </div>
      </section>

      {/* ------------------------------------------------ LIVE BLUEPRINT teaser */}
      <section className="sheet">
        <div className="sheet__inner">
          <div className="blueprint-teaser">
            <div className="blueprint-teaser__copy">
              <div className="eyebrow eyebrow--light">{d.live.eyebrow}</div>
              <h2 className="display-2">
                {clusterGeo.shortName}, <span className="hl">{d.live.titleB}</span>
              </h2>
              <p className="lede">{d.live.body}</p>
              <button type="button" className="btn-pill btn-pill--primary" onClick={() => navigate("/app/monitor")}>
                {d.live.open} <ArrowRight size={15} />
              </button>
            </div>
            <div className="blueprint-teaser__map">
              <WardMap2D clusterId={clusterId} units={city.units} variant="blueprint" decorative showDispatch />
              <div className="blueprint-teaser__clock">
                <small className="mono">{d.live.ist}</small>
                <LiveClock />
                <span className="mono small">
                  <span className="status-dot is-on" /> {plural(kpis.unitsOnMap, d.map.unitOne, d.map.units)} ·{" "}
                  {plural(kpis.wardsCovered, d.map.wardOne, d.map.wards)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </section>
    </div>
  );
}

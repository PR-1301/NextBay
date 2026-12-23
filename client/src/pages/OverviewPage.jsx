import { useEffect, useState } from "react";
import { useNavigate } from "react-router-dom";
import { Activity, AlertTriangle, ArrowRight, Award, Boxes, CheckCircle2, Clock3, Factory, Layers, MapPin, Radio, Target } from "lucide-react";
import { useCity } from "../components/city/cityContext";
import { WardMap2D } from "../components/city/WardMap2D";
import { LocationPanel } from "../components/dashboard/LocationPanel";
import { MapDock } from "../components/dashboard/MapDock";
import { ActivityPanel, AlertsPanel, LoansPanel, StockHealthPanel } from "../components/dashboard/OpsPanels";
import { useClusterData } from "../components/dashboard/useClusterData";
import { KpiTile, SectionHeading } from "../components/dashboard/widgets";
import { useApp } from "../context/useApp";
import "../styles/overview-v2.css";
import { fmt, plural } from "../lib/format";
import { GEO_SOURCE, MAP_LAYERS, WARDS } from "../lib/geo";

export function OverviewPage() {
  const { holders, authMode, t, activeRequest, waveState } = useApp();
  const city = useCity();
  const navigate = useNavigate();
  const { isFactory, alerts, activity, kpis } = useClusterData();
  const d = t.dash;
  const [mapLayer, setMapLayer] = useState("network");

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

  // Cards below the fold rise in as they scroll into view; pointer position drives their hover glow.
  useEffect(() => {
    const root = document.querySelector(".overview");
    if (!root) return;
    const items = root.querySelectorAll("[data-reveal], .bento > *");
    const io = new IntersectionObserver(
      (entries) =>
        entries.forEach((e) => {
          if (!e.isIntersecting) return;
          e.target.classList.add("is-in");
          io.unobserve(e.target);
        }),
      { threshold: 0.08 }
    );
    items.forEach((el) => io.observe(el));
    const onMove = (e) => {
      const card = e.target.closest?.(".bento > *, .kpi");
      if (!card) return;
      const r = card.getBoundingClientRect();
      card.style.setProperty("--mx", `${e.clientX - r.left}px`);
      card.style.setProperty("--my", `${e.clientY - r.top}px`);
    };
    root.addEventListener("pointermove", onMove, { passive: true });
    return () => {
      io.disconnect();
      root.removeEventListener("pointermove", onMove);
    };
  }, []);

  const selectAndShow = (sel) => {
    city.setSelection(sel);
    window.scrollTo({ top: 0, behavior: "smooth" });
  };

  const waveEntries = Object.entries(waveState?.statuses || {});
  // most urgent first: overdue loans and open breakdowns, then due-soon items
  const toneRank = { danger: 0, warning: 1 };
  const sortedAlerts = [...alerts].sort((x, y) => (toneRank[x.tone] ?? 2) - (toneRank[y.tone] ?? 2));
  const sel = city.selection;
  const viewingLabel =
    sel?.type === "unit"
      ? city.units.find((u) => u.id === sel.id)?.name || d.hero.whole
      : sel?.type === "ward"
        ? `${d.ward} ${WARDS.find((w) => w.id === sel.id)?.num ?? ""}`
        : d.hero.whole;
  const layerLabels = { network: d.map.layerNetwork, stock: d.map.layerStock, response: d.map.layerResponse };

  return (
    <div className="overview">
      {/* ------------------------------------------------ STAGE: city is the hero */}
      <section className="stage" aria-labelledby="overview-title">
        <div className="stage__copy hero-card">
          <div className="hero-card__eyebrow">
            <span className="live-dot" aria-hidden="true" />
            {d.hero.network}
            {authMode === "demo" && <span className="demo-tag" title={d.hero.demoNote}>{d.hero.demo}</span>}
          </div>
          <h1 id="overview-title" className="hero-card__title">
            {d.hero.titleB}
          </h1>
          <ul className="hero-card__chips">
            <li className={city.selection ? "is-sel" : ""} key={viewingLabel}>
              <MapPin size={13} aria-hidden="true" />
              <span>{city.selection ? viewingLabel : d.hero.homeName}</span>
            </li>
            <li>
              <Factory size={13} aria-hidden="true" />
              {plural(kpis.unitsOnMap, d.map.unitOne, d.map.units)}
            </li>
            <li>
              <Layers size={13} aria-hidden="true" />
              {plural(kpis.wardsCovered, d.map.wardOne, d.map.wards)}
            </li>
          </ul>
          <div className="hero-card__ctas">
            <button type="button" className="hero-btn hero-btn--go" onClick={() => navigate(isFactory ? "/app/line-down" : "/app/requests")}>
              {isFactory ? <AlertTriangle size={15} /> : <Radio size={15} />}
              {isFactory ? d.hero.ctaFactory : d.hero.ctaDealer}
              {!isFactory && kpis.pendingRequests > 0 && <span className="btn-pill__count">{kpis.pendingRequests}</span>}
            </button>
            <button type="button" className="hero-btn" onClick={() => navigate("/app/monitor")}>
              <Activity size={15} />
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

        <div className="stage__stats kpis">
          <KpiTile icon={Target} label={d.stats.solved} value={kpis.breakdownsSolved} accent="#F28C28" index={0} hint={d.stats.solvedSub} />
          <KpiTile icon={Clock3} label={d.stats.downtime} value={kpis.breakdownsSolved > 0 ? kpis.medianDowntimeMin : null} suffix={d.stats.min} accent="#2864C5" index={1} hint={d.stats.downtimeSub} />
          <KpiTile icon={Activity} label={d.stats.fill} value={kpis.breakdownsSolved > 0 ? kpis.clusterFillRate : null} suffix="%" accent="#23B8A4" index={2} hint={d.stats.fillSub} progress={kpis.clusterFillRate} />
          <KpiTile icon={Award} label={d.stats.credits} value={kpis.credits} accent="#8F7FE6" index={3} hint={fmt(d.stats.creditsSub, { score: kpis.trust })} progress={kpis.trust} />
          <KpiTile
            icon={Boxes}
            label={d.stats.stock}
            value={kpis.sharedItems}
            suffix={`/${kpis.totalItems}`}
            accent="#3FA873"
            index={4}
            hint={fmt(d.stats.stockSub, { shared: kpis.sharedItems, total: kpis.totalItems })}
            progress={kpis.totalItems ? (kpis.sharedItems / kpis.totalItems) * 100 : 0}
          />
        </div>
      </section>

      {/* ------------------------------------------------ MAP: regions + locations */}
      <section className="sheet" id="map">
        <div className="sheet__inner">
          <div className="map-panel float-panel float-panel--lg" data-reveal>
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
              <SectionHeading eyebrow={d.map.eyebrow} title={d.map.title} highlight={d.map.titleB} />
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
                <a href={GEO_SOURCE.url} target="_blank" rel="noreferrer">
                  {d.map.source}
                </a>
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* ------------------------------------------------ OPERATIONS: one bento grid */}
      <section className="sheet sheet--ops">
        <div className="sheet__inner bento">
          <section className={`float-panel live-card${activeRequest ? " is-alert" : ""}`} data-reveal>
            <div className="live-card__radar" aria-hidden="true">
              <i />
              <i />
              <i />
              <span>{activeRequest ? <AlertTriangle size={24} /> : <CheckCircle2 size={26} />}</span>
            </div>
            <div className="live-card__head">
              <b>{d.big.activeTitle}</b>
              {waveState?.active && <span className="tag tag--on">{fmt(d.big.wave, { n: waveState.waveNumber })}</span>}
            </div>
            {activeRequest ? (
              <>
                <p className="live-card__part mono">
                  {activeRequest.rawQuery} × {activeRequest.quantity}
                  <small>{activeRequest.machine}</small>
                </p>
                {waveEntries.length > 0 && (
                  <ul className="wave-row">
                    {waveEntries.map(([id, st]) => {
                      const h = holders.find((x) => x.id === id);
                      return (
                        <li key={id} className={`wave-pill wave-pill--${st}`} title={h?.unitName}>
                          {h?.unitName.split(" ")[0]} · {d.monitor.status[st] || st}
                        </li>
                      );
                    })}
                  </ul>
                )}
                {waveState?.winningHolder && <p className="small">{fmt(d.big.winner, { unit: waveState.winningHolder.unitName })}</p>}
                <button type="button" className="btn-pill btn-pill--primary" onClick={() => navigate("/app/line-down")}>
                  {d.big.track} <ArrowRight size={15} />
                </button>
              </>
            ) : (
              <>
                <p className="muted">{isFactory ? d.big.noActive : d.big.noActiveDealer}</p>
                <button type="button" className="btn-pill btn-pill--primary" onClick={() => navigate(isFactory ? "/app/line-down" : "/app/requests")}>
                  {isFactory ? d.hero.ctaFactory : d.hero.ctaDealer} <ArrowRight size={15} />
                </button>
              </>
            )}
          </section>
          <AlertsPanel alerts={sortedAlerts} />
          <LoansPanel kpis={kpis} />
          <ActivityPanel activity={activity} limit={5} />
          <StockHealthPanel />
        </div>
      </section>
    </div>
  );
}

import { ArrowLeft, ArrowUpRight, Clock, MapPin, Navigation, Package, X } from "lucide-react";
import { useApp } from "../../context/useApp";
import { getClusterSeed } from "../../data/mockData";
import { fmt, formatINR } from "../../lib/format";
import { MATCH_COLORS } from "../../lib/geo";
import { useCity } from "../city/cityContext";

function kindLabel(u, d) {
  if (u.kind === "self") return d.panel.selfUnit;
  if (u.role === "dealer") return d.panel.dealerUnit;
  if (u.kind === "holder") return d.panel.holderUnit;
  return d.panel.factoryUnit;
}

function HolderFacts({ h, d, status }) {
  const terms =
    h.defaultTerms.type === "lend"
      ? fmt(d.panel.lend, { days: h.defaultTerms.returnDays })
      : fmt(d.panel.sell, { price: formatINR(h.defaultTerms.price) });
  return (
    <dl className="facts">
      <div>
        <dt>{d.panel.listed}</dt>
        <dd>
          {h.partListed} <span className="chip" style={{ "--c": MATCH_COLORS[h.matchType] }}>{h.matchType}</span>
        </dd>
      </div>
      <div>
        <dt>{d.panel.qty}</dt>
        <dd className="num">{h.quantity}</dd>
      </div>
      <div>
        <dt>{d.panel.terms}</dt>
        <dd>{terms}</dd>
      </div>
      <div>
        <dt>{d.panel.reply}</dt>
        <dd>
          <span className={`status-dot ${h.isOpen ? "is-on" : "is-off"}`} />
          {h.replyBadge}
        </dd>
      </div>
      <div>
        <dt>{d.panel.updated}</dt>
        <dd>{h.updatedLabel}</dd>
      </div>
      {status && (
        <div>
          <dt>{d.panel.waveStatus}</dt>
          <dd>
            <span className={`wave-pill wave-pill--${status}`}>{d.monitor.status[status] || status}</span>
          </dd>
        </div>
      )}
    </dl>
  );
}

export function LocationPanel() {
  const { t, activeRequest } = useApp();
  const d = t.dash;
  const city = useCity();
  const { selection, setSelection, units, clusterId, clusterGeo } = city;
  const wards = clusterGeo?.wards || [];
  const isBhosari = clusterId === "midc-bhosari";
  const holders = activeRequest?.holders?.length
    ? activeRequest.holders
    : isBhosari
      ? []
      : getClusterSeed(clusterId).holders;

  // --- unit selected
  if (selection?.type === "unit") {
    const u = units.find((x) => x.id === selection.id);
    if (u) {
      const h = u.holder;
      return (
        <section className="ops-card matched-panel" aria-live="polite">
          <header className="matched-panel__head">
            <button
              type="button"
              className="link-btn"
              onClick={() => setSelection(null, { fly: false })}
            >
              <ArrowLeft size={14} />
              <span>All holders</span>
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setSelection(null, { fly: false })}
              aria-label={d.panel.close}
            >
              <X size={16} />
            </button>
          </header>

          <div className="matched-panel__detail">
            <span className="kicker" style={{ "--c": u.color }}>
              <span className="kicker__dot" />
              {kindLabel(u, d)}
            </span>
            <h3 className="matched-panel__title">{u.name}</h3>
            {u.aliases.length > 0 && (
              <p className="muted small">
                {d.panel.alsoListedAs}: {u.aliases.join(", ")}
              </p>
            )}
            <p className="location-panel__addr">
              <MapPin size={14} />
              <span>{u.address || clusterGeo?.name}</span>
              {u.ward && (
                <button
                  type="button"
                  className="link-btn"
                  onClick={() => setSelection({ type: "ward", id: u.ward.id })}
                >
                  {d.ward} {u.ward.num} · {d.zone} {u.ward.zone}
                </button>
              )}
            </p>
            {h && (
              <p className="location-panel__distance">
                <Navigation size={14} />
                {fmt(d.panel.distance, { km: h.distanceKm, min: h.travelMin })}
              </p>
            )}
            {h && <HolderFacts h={h} d={d} status={u.waveStatus} />}
          </div>
        </section>
      );
    }
  }

  // --- ward selected
  if (selection?.type === "ward") {
    const w = wards.find((x) => x.id === selection.id);
    if (w) {
      const here = units.filter((u) => u.ward?.id === w.id);
      return (
        <section className="ops-card matched-panel" aria-live="polite">
          <header className="matched-panel__head">
            <button
              type="button"
              className="link-btn"
              onClick={() => setSelection(null, { fly: false })}
            >
              <ArrowLeft size={14} />
              <span>All holders</span>
            </button>
            <button
              type="button"
              className="icon-btn"
              onClick={() => setSelection(null, { fly: false })}
              aria-label={d.panel.close}
            >
              <X size={16} />
            </button>
          </header>

          <div className="matched-panel__detail">
            <span className="kicker" style={{ "--c": w.zoneColor }}>
              <span className="kicker__dot" />
              {fmt(d.panel.zoneLine, { authority: clusterGeo?.authority || "MIDC", zone: w.zone })}
            </span>
            <h3 className="matched-panel__title">{fmt(d.panel.wardTitle, { num: w.num })}</h3>
            <p className="eyebrow eyebrow--plain">{d.panel.inWard}</p>
            {here.length === 0 && <p className="muted small">{d.panel.noneInWard}</p>}
            <ul className="unit-list">
              {here.map((u) => (
                <li key={u.id}>
                  <button type="button" onClick={() => setSelection({ type: "unit", id: u.id })}>
                    <span className="unit-list__dot" style={{ background: u.color }} />
                    <span className="unit-list__name">
                      {u.name}
                      <small>{u.holder ? `${u.holder.partListed} · ${u.holder.quantity} pcs` : kindLabel(u, d)}</small>
                    </span>
                    <ArrowUpRight size={14} />
                  </button>
                </li>
              ))}
            </ul>
          </div>
        </section>
      );
    }
  }

  // --- default: matched holders list
  const byId = Object.fromEntries(units.map((u) => [u.holder?.id || u.id, u]));
  return (
    <section className="ops-card matched-panel">
      <header className="matched-panel__head">
        <div className="matched-panel__titlegroup">
          <span className="kicker" style={{ "--c": "#F28C28" }}>
            <Package size={13} />
            {d.panel.nearby}
          </span>
          <span className="count-badge">{holders.length}</span>
        </div>
      </header>
      <p className="muted small matched-panel__sub">{d.panel.nearbySub}</p>

      {holders.length === 0 ? (
        <div className="matched-panel__empty">
          <strong>No verified holders in {clusterGeo?.shortName}</strong>
          <p className="muted small">
            Live supplier inventory and matched holders will appear here once units in this cluster publish shared stock.
          </p>
        </div>
      ) : (
        <ul className="matched-list">
          {holders.map((h, i) => {
            const u = byId[h.id] || byId[h.unitId];
            const isSelected = selection?.type === "unit" && u && selection.id === u.id;
            const matchTone =
              h.matchType === "Exact"
                ? "exact"
                : h.matchType === "Equivalent"
                  ? "equivalent"
                  : "substitute";
            return (
              <li key={h.id}>
                <button
                  type="button"
                  className={`matched-item ${isSelected ? "is-selected" : ""}`}
                  onClick={() => u && setSelection({ type: "unit", id: u.id })}
                >
                  <div className="matched-item__top">
                    <span
                      className="unit-list__rank"
                      style={{ "--c": h.isOpen ? MATCH_COLORS[h.matchType] : MATCH_COLORS.closed }}
                    >
                      {i + 1}
                    </span>
                    <div className="matched-item__main">
                      <strong>{h.unitName}</strong>
                      <span className="matched-item__spec">
                        {h.partListed}
                        {h.unitId ? ` · ${h.unitId}` : ""}
                      </span>
                    </div>
                    <span className={`match-badge match-badge--${matchTone}`}>
                      {h.matchType}
                    </span>
                  </div>
                  <div className="matched-item__meta">
                    <span>
                      <span className={`status-dot ${h.isOpen ? "is-on" : "is-off"}`} />
                      {h.isOpen ? `${h.quantity} pcs available` : "Closed"}
                    </span>
                    {h.distanceKm != null && (
                      <span>
                        <Clock size={12} />
                        {h.distanceKm} km · {h.travelMin} min
                      </span>
                    )}
                  </div>
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </section>
  );
}

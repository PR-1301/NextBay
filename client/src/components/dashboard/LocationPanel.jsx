import { ArrowUpRight, Clock, MapPin, Navigation, Package, Phone, X } from "lucide-react";
import { useApp } from "../../context/useApp";
import { fmt, formatINR } from "../../lib/format";
import { MATCH_COLORS, WARDS } from "../../lib/geo";
import { useCity } from "../city/cityContext";

function kindLabel(u, d) {
  if (u.kind === "self") return d.panel.selfUnit;
  if (u.role === "dealer") return d.panel.dealerUnit;
  if (u.kind === "holder") return d.panel.holderUnit;
  return d.panel.factoryUnit;
}

function termsText(h, d, pending) {
  if (!h.defaultTerms) return pending;
  return h.defaultTerms.type === "lend"
    ? fmt(d.panel.lend, { days: h.defaultTerms.returnDays })
    : fmt(d.panel.sell, { price: formatINR(h.defaultTerms.price) });
}

function HolderFacts({ h, d, status, pending }) {
  const terms = termsText(h, d, pending);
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
  const { t, holders, authMode } = useApp();
  const d = t.dash;
  const city = useCity();
  const { selection, setSelection, units } = city;

  // --- unit selected
  if (selection?.type === "unit") {
    const u = units.find((x) => x.id === selection.id);
    if (u) {
      const h = u.holder;
      return (
        <section className="float-panel location-panel" aria-live="polite">
          <header className="location-panel__head">
            <span className="kicker" style={{ "--c": u.color }}>
              <span className="kicker__dot" />
              {kindLabel(u, d)}
            </span>
            <button type="button" className="icon-btn" onClick={() => setSelection(null, { fly: false })} aria-label={d.panel.close}>
              <X size={16} />
            </button>
          </header>
          <h3 className="location-panel__title">{u.name}</h3>
          {u.aliases.length > 0 && (
            <p className="muted small">
              {d.panel.alsoListedAs}: {u.aliases.join(", ")}
            </p>
          )}
          <p className="location-panel__addr">
            <MapPin size={14} />
            {u.address}
            {u.ward && (
              <button type="button" className="link-btn" onClick={() => setSelection({ type: "ward", id: u.ward.id })}>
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
          {h && <HolderFacts h={h} d={d} status={u.waveStatus} pending={t.flow.termsPending} />}
          <div className="location-panel__actions">
            <button type="button" className="btn-pill btn-pill--ghost" onClick={() => setSelection({ type: "unit", id: u.id })}>
              <Navigation size={14} /> {d.panel.fly}
            </button>
          </div>
        </section>
      );
    }
  }

  // --- ward selected
  if (selection?.type === "ward") {
    const w = WARDS.find((x) => x.id === selection.id);
    if (w) {
      const here = units.filter((u) => u.ward?.id === w.id);
      return (
        <section className="float-panel location-panel" aria-live="polite">
          <header className="location-panel__head">
            <span className="kicker" style={{ "--c": w.zoneColor }}>
              <span className="kicker__dot" />
              {fmt(d.panel.zoneLine, { zone: w.zone })}
            </span>
            <button type="button" className="icon-btn" onClick={() => setSelection(null, { fly: false })} aria-label={d.panel.close}>
              <X size={16} />
            </button>
          </header>
          <h3 className="location-panel__title">{fmt(d.panel.wardTitle, { num: w.num })}</h3>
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
        </section>
      );
    }
  }

  // --- default: matched holders (nothing to show until a part has been matched)
  if (holders.length === 0) return null;
  const byId = Object.fromEntries(units.map((u) => [u.holder?.id, u]));
  return (
    <section className="float-panel location-panel holders">
      <header className="location-panel__head">
        <span className="kicker" style={{ "--c": "#F28C28" }}>
          <Package size={13} />
          {d.panel.nearby}
        </span>
        {authMode === "demo" && <span className="demo-tag">{d.hero.demo}</span>}
      </header>
      <p className="muted small">{d.panel.nearbySub}</p>
      <ol className="holder-list">
        {holders.map((h, i) => {
          const u = byId[h.id];
          const color = h.isOpen ? MATCH_COLORS[h.matchType] : MATCH_COLORS.closed;
          const status = u?.waveStatus;
          const terms = termsText(h, d, t.flow.termsPending);
          const active = selection?.type === "unit" && u && selection.id === u.id;
          return (
            <li key={h.id} className={`holder ${h.isOpen ? "" : "is-closed"} ${active ? "is-active" : ""}`} style={{ "--c": color }}>
              <button
                type="button"
                className="holder__main"
                onClick={() => u && setSelection({ type: "unit", id: u.id })}
                onMouseEnter={() => u && city.api?.highlight?.(u.id)}
                onMouseLeave={() => city.api?.highlight?.(null)}
              >
                <span className="holder__rank mono">{String(i + 1).padStart(2, "0")}</span>
                <span className="holder__body">
                  <span className="holder__name">{h.unitName}</span>
                  <span className="holder__part mono">{h.partListed}</span>
                  <span className="holder__why">
                    <i className="holder__match">{h.matchType}</i>
                    {d.panel.why[h.matchType] || ""}
                  </span>
                </span>
                <span className="holder__dist">
                  <b className="mono">{h.distanceKm}</b>
                  <small>km</small>
                  <small className="mono">
                    <Clock size={10} /> {h.travelMin}′
                  </small>
                </span>
              </button>
              <div className="holder__facts">
                <span className={`holder__avail ${h.isOpen ? "is-open" : ""}`}>
                  <span className={`status-dot ${h.isOpen ? "is-on" : "is-off"}`} />
                  {fmt(d.panel.inStock, { n: h.quantity })} · {h.isOpen ? d.panel.openNow : d.panel.closedNow}
                </span>
                <span>{terms}</span>
                <span>
                  {status ? (
                    <span className={`wave-pill wave-pill--${status}`}>{d.monitor.status[status] || status}</span>
                  ) : (
                    h.replyBadge
                  )}
                </span>
              </div>
              <div className="holder__actions">
                <button type="button" onClick={() => u && setSelection({ type: "unit", id: u.id })} disabled={!u}>
                  <Navigation size={13} /> {d.panel.locate}
                </button>
                {h.phone && (
                  <a href={`tel:${h.phone.replace(/\s/g, "")}`}>
                    <Phone size={13} /> {d.panel.call}
                  </a>
                )}
              </div>
            </li>
          );
        })}
      </ol>
    </section>
  );
}

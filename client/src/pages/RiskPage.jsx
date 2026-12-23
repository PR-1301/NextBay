import { useEffect, useMemo, useState } from "react";
import { PackageX, Plus, Trash2 } from "lucide-react";
import { LeafletMap } from "../components/LeafletMap";
import { useApp } from "../context/useApp";
import { api } from "../lib/api";
import { fmt } from "../lib/format";

const LEVELS = ["none", "one", "unclear", "ok", "shelf"];
const LEVEL_COLORS = { none: "#EF5A5A", one: "#F28C28", unclear: "#f59e0b", ok: "#51BD83", shelf: "#55B9EF" };
const TIER_BY_NUMBER = { 1: "Exact", 2: "Equivalent", 3: "Substitute", 4: "Check first" };

/** Which critical parts have no backup nearby, counted from what companies share today. */
export function RiskPage() {
  const { user, t, authMode } = useApp();
  const r = t.up.risk;
  const f = t.flow;
  const [data, setData] = useState(null);
  const [name, setName] = useState("");
  const [machine, setMachine] = useState("");
  const [pickedId, setPickedId] = useState(null);
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (authMode !== "live") return;
    let stale = false;
    api.getRisk().then(
      (res) => !stale && setData(res),
      (err) => !stale && setError(err.message)
    );
    return () => {
      stale = true;
    };
  }, [authMode]);

  const change = async (action) => {
    setBusy(true);
    setError("");
    try {
      await action();
      setData(await api.getRisk());
      return true;
    } catch (err) {
      setError(err?.message || f.genericError);
      return false;
    } finally {
      setBusy(false);
    }
  };

  const add = async (e) => {
    e.preventDefault();
    if (await change(() => api.addCriticalPart({ name: name.trim(), machine: machine.trim() }))) {
      setName("");
      setMachine("");
    }
  };

  const parts = useMemo(
    () => [...(data?.parts || [])].sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level)),
    [data]
  );
  const picked = parts.find((p) => p.id === pickedId) || parts.find((p) => p.points.length) || null;
  const points = (picked?.points || []).map((p, i) => ({
    id: `${picked.id}-${i}`,
    lat: p.lat,
    lng: p.lng,
    isOpen: true,
    matchType: TIER_BY_NUMBER[p.tier],
    unitName: t.up.unit[p.unitType] || p.unitType,
  }));
  const isDealer = user?.role === "dealer";

  const gaps = data && (
    <section className="glass-panel risk-card">
      <h2>{r.gapsTitle}</h2>
      <p className="risk-sub">{r.gapsBody}</p>
      {data.gaps.length === 0 && <p className="risk-sub">{r.gapsNone}</p>}
      <ul className="risk-gaps">
        {data.gaps.map((g) => (
          <li key={g.part}>
            <b className="font-mono">{g.part}</b>
            <span>{g.companies ? fmt(r.companies, { n: g.companies }) : r.few}</span>
            <span style={{ color: g.holders ? LEVEL_COLORS.one : LEVEL_COLORS.none }}>{g.holders ? fmt(r.holders, { n: g.holders }) : r.levels.none}</span>
          </li>
        ))}
      </ul>
    </section>
  );

  return (
    <div className="risk">
      <header>
        <h1 className="font-display">{r.title}</h1>
        <p className="risk-sub">{r.subtitle}</p>
      </header>

      {authMode !== "live" ? (
        <p className="note-card">{f.offlineBanner}</p>
      ) : (
        <>
          <form className="glass-panel risk-form" onSubmit={add}>
            <label>
              {r.part}
              <input required maxLength={150} value={name} onChange={(e) => setName(e.target.value)} placeholder={r.partPlaceholder} />
            </label>
            <label>
              {r.machine}
              <input maxLength={100} value={machine} onChange={(e) => setMachine(e.target.value)} />
            </label>
            <button type="submit" className="btn-primary" disabled={busy || !name.trim()}>
              <Plus size={16} /> {r.add}
            </button>
          </form>

          {error && (
            <p role="alert" className="form-error">
              {error}
            </p>
          )}

          {data && (
            <div className="risk-grid">
              {isDealer && gaps}
              <section className="glass-panel risk-card">
                {parts.length === 0 && (
                  <div className="empty-card">
                    <span className="empty-card__icon" aria-hidden="true">
                      <PackageX size={26} />
                    </span>
                    <p>{r.empty}</p>
                  </div>
                )}
                <ul className="risk-list">
                  {parts.map((p) => (
                    <li key={p.id} className={picked?.id === p.id ? "is-on" : ""} style={{ "--c": LEVEL_COLORS[p.level] }}>
                      <button type="button" className="risk-list__main" onClick={() => setPickedId(p.id)} aria-pressed={picked?.id === p.id}>
                        <span className="risk-list__name">
                          <b>{p.name}</b>
                          {p.machine && <small>{p.machine}</small>}
                        </span>
                        <span className="risk-list__level">{r.levels[p.level]}</span>
                        <small className="risk-list__advice">
                          {fmt(r.advice[p.level], { n: p.holders })}
                          {p.nearestKm != null && ` ${fmt(r.nearest, { km: p.nearestKm })}.`}
                        </small>
                      </button>
                      <button
                        type="button"
                        className="risk-list__remove"
                        disabled={busy}
                        aria-label={`${r.remove}: ${p.name}`}
                        title={r.remove}
                        onClick={() => change(() => api.removeCriticalPart(p.id))}
                      >
                        <Trash2 size={15} />
                      </button>
                    </li>
                  ))}
                </ul>
                <p className="risk-sub">{fmt(r.within, { km: data.radiusKm })}</p>
              </section>

              {picked && (
                <section className="glass-panel risk-card">
                  <h2>{picked.name}</h2>
                  <LeafletMap center={[user.unit.lat, user.unit.lng]} zoom={12} holders={points} height="340px" />
                  <p className="map-note">{t.up.approxMap}</p>
                </section>
              )}
              {!isDealer && gaps}
            </div>
          )}
        </>
      )}
    </div>
  );
}

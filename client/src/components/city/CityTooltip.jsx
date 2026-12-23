import { useApp } from "../../context/useApp";
import { plural } from "../../lib/format";

/**
 * Hover tooltip for the 3D city. The element is always mounted (id="city-tooltip")
 * so the engine can position it directly on pointer move without React re-renders.
 */
export function CityTooltip({ hover, units, wards }) {
  const { t } = useApp();
  const d = t.dash;
  let body = null;

  if (hover?.type === "unit") {
    const u = units.find((x) => x.id === hover.id);
    if (u) {
      body = (
        <>
          <span className="city-tip__dot" style={{ background: u.color }} />
          <div>
            <b>{u.name}</b>
            <small>
              {u.ward ? `${d.ward} ${u.ward.num} · ${d.zone} ${u.ward.zone}` : ""}
              {u.holder ? ` · ${t.up.tiers[u.holder.matchType] || u.holder.matchType} · ${u.holder.distanceKm} km` : ""}
            </small>
          </div>
        </>
      );
    }
  } else if (hover?.type === "ward" || hover?.type === "building") {
    const w = wards.find((x) => x.id === hover.wardId || x.id === hover.id);
    if (w) {
      const count = units.filter((u) => u.ward?.id === w.id).length;
      body = (
        <>
          <span className="city-tip__dot" style={{ background: w.zoneColor }} />
          <div>
            <b>
              {d.ward} {w.num} · {d.zone} {w.zone}
            </b>
            <small>{plural(count, d.map.unitOne, d.map.units)}</small>
          </div>
        </>
      );
    }
  }

  return (
    <div id="city-tooltip" className={`city-tip ${body ? "is-visible" : ""}`} role="tooltip" aria-hidden={!body}>
      {body}
    </div>
  );
}

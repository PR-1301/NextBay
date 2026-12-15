import { CLUSTERS, NAGPUR_CENTER, curvedLine } from "../lib/nagpur";

/**
 * WebGL-free fallback: a schematic (not to cartographic scale) of the clusters,
 * demo units and their links. Fully keyboard-accessible.
 */
export function SchematicMap({ units = [], links = [], selection, onSelect }) {
  const pts = [NAGPUR_CENTER, ...CLUSTERS.map((c) => c.center), ...units.map((u) => u.pos)];
  const lngs = pts.map((p) => p[0]);
  const lats = pts.map((p) => p[1]);
  const pad = 0.03;
  const minX = Math.min(...lngs) - pad;
  const maxX = Math.max(...lngs) + pad;
  const minY = Math.min(...lats) - pad;
  const maxY = Math.max(...lats) + pad;
  const W = 1000;
  const k = Math.cos((21.1 * Math.PI) / 180);
  const H = (W * (maxY - minY)) / ((maxX - minX) * k);
  const xy = ([lng, lat]) => [((lng - minX) / (maxX - minX)) * W, ((maxY - lat) / (maxY - minY)) * H];
  const byId = new Map(units.map((u) => [u.id, u]));
  const kmPx = W / ((maxX - minX) * 111.32 * k);

  return (
    <svg className="schematic" viewBox={`0 0 ${W} ${H}`} role="img" aria-label="Schematic map of Nagpur industrial clusters">
      <defs>
        <pattern id="sch-grid" width="40" height="40" patternUnits="userSpaceOnUse">
          <path d="M40 0H0V40" fill="none" stroke="rgba(148,163,184,0.08)" />
        </pattern>
      </defs>
      <rect width={W} height={H} fill="url(#sch-grid)" />
      {CLUSTERS.map((c) => {
        const [x, y] = xy(c.center);
        const active = units.some((u) => u.cluster?.id === c.id);
        return (
          <g
            key={c.id}
            className={`schematic__cluster ${active ? "is-active" : ""}`}
            tabIndex={0}
            role="button"
            aria-label={c.name}
            onClick={() => onSelect?.({ type: "cluster", id: c.id })}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect?.({ type: "cluster", id: c.id })}
          >
            <circle cx={x} cy={y} r={c.radiusKm * kmPx} />
            <text x={x} y={y - c.radiusKm * kmPx - 8} textAnchor="middle">
              {c.name}
            </text>
          </g>
        );
      })}
      {(() => {
        const [x, y] = xy(NAGPUR_CENTER);
        return (
          <g className="schematic__city">
            <circle cx={x} cy={y} r={4} />
            <text x={x + 8} y={y + 4}>
              Nagpur (Zero Mile)
            </text>
          </g>
        );
      })()}
      {links.map((l, i) => {
        const a = byId.get(l.from);
        const b = byId.get(l.to);
        if (!a || !b) return null;
        const d = curvedLine(a.pos, b.pos, i % 2 ? -0.2 : 0.2, 24)
          .map((p, j) => `${j ? "L" : "M"}${xy(p).map((v) => v.toFixed(1)).join(",")}`)
          .join("");
        return <path key={l.id} d={d} className="schematic__link" stroke={l.color} />;
      })}
      {units.map((u) => {
        const [x, y] = xy(u.pos);
        const sel = selection?.type === "unit" && selection.id === u.id;
        return (
          <g
            key={u.id}
            className={`schematic__unit ${sel ? "is-selected" : ""}`}
            transform={`translate(${x},${y})`}
            tabIndex={0}
            role="button"
            aria-label={u.name}
            onClick={() => onSelect?.({ type: "unit", id: u.id })}
            onKeyDown={(e) => (e.key === "Enter" || e.key === " ") && onSelect?.({ type: "unit", id: u.id })}
          >
            <circle r={sel ? 10 : 7} fill={u.color} />
          </g>
        );
      })}
    </svg>
  );
}

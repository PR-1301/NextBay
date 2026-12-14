import { Layers, Minus, Plus } from "lucide-react";
import { useApp } from "../../context/useApp";
import { CLUSTER_LIST, MATCH_COLORS } from "../../lib/geo";
import { useCity } from "../city/cityContext";

const PRESETS = ["overview", "network", "street", "plan"];

export function MapDock() {
  const { t, clusterId, setClusterId } = useApp();
  const d = t.dash;
  const { api, layer, setLayer, status, zoomHint, setSelection } = useCity();
  const disabled = status !== "ready";

  const legend = [
    [MATCH_COLORS.self, d.legend.self],
    [MATCH_COLORS.Exact, d.legend.exact],
    [MATCH_COLORS.Equivalent, d.legend.equivalent],
    [MATCH_COLORS["Possible substitute"], d.legend.substitute],
    [MATCH_COLORS.dealer, d.legend.dealer],
    [MATCH_COLORS.closed, d.legend.closed],
  ];

  return (
    <div className="map-dock">
      <div className="map-dock__row">
        <div className="seg" role="group" aria-label={d.controls.cluster || "Cluster"}>
          {CLUSTER_LIST.map((c) => (
            <button
              key={c.id}
              type="button"
              className={clusterId === c.id ? "is-on" : ""}
              aria-pressed={clusterId === c.id}
              onClick={() => {
                setSelection(null, { fly: false });
                setClusterId(c.id);
              }}
            >
              {c.shortName}
            </button>
          ))}
        </div>
        <div className="seg" role="group" aria-label={d.controls.viewpoints}>
          {PRESETS.map((p) => (
            <button key={p} type="button" disabled={disabled} onClick={() => api.preset(p)}>
              {d.controls[p]}
            </button>
          ))}
        </div>
        <div className="seg seg--icons" role="group" aria-label={d.controls.zoomIn}>
          <button type="button" disabled={disabled} onClick={api.zoomIn} aria-label={d.controls.zoomIn}>
            <Plus size={15} />
          </button>
          <button type="button" disabled={disabled} onClick={api.zoomOut} aria-label={d.controls.zoomOut}>
            <Minus size={15} />
          </button>
        </div>
        <button
          type="button"
          className={`seg-toggle ${layer === "zones" ? "is-on" : ""}`}
          disabled={disabled}
          aria-pressed={layer === "zones"}
          onClick={() => setLayer(layer === "zones" ? "plain" : "zones")}
        >
          <Layers size={14} />
          {d.controls.layer}
        </button>
      </div>
      <ul className="legend" aria-label={d.legend.title}>
        {legend.map(([c, label]) => (
          <li key={label}>
            <span style={{ background: c }} />
            {label}
          </li>
        ))}
      </ul>
      <p className={`map-dock__hint ${zoomHint ? "is-flash" : ""}`}>
        <span className="only-pointer">{zoomHint ? d.controls.zoomHint : d.controls.hint}</span>
        <span className="only-touch">{d.controls.hintTouch}</span>
      </p>
      {(status === "unsupported" || status === "error") && <p className="map-dock__hint">{d.controls.fallback}</p>}
    </div>
  );
}

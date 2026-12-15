import { Crosshair, Globe2, LayoutGrid, Layers, Minus, Plus, Share2 } from "lucide-react";
import { useState } from "react";
import { useApp } from "../../context/useApp";
import { useCity } from "../city/cityContext";

const PRESETS = [
  ["overview", Globe2],
  ["network", Share2],
  ["street", Crosshair],
  ["plan", LayoutGrid],
];

/** Vertical control rail on the side of the city: viewpoints, zoom and the zone tint. */
export function MapDock() {
  const { t } = useApp();
  const d = t.dash;
  const { api, layer, setLayer, status, zoomHint } = useCity();
  const disabled = status !== "ready";
  const [active, setActive] = useState("overview");

  return (
    <div className="map-rail">
      <div className="map-rail__group" role="group" aria-label={d.controls.viewpoints}>
        <span className="map-rail__title">{d.controls.viewpoints}</span>
        {PRESETS.map(([p, Icon]) => (
          <button
            key={p}
            type="button"
            disabled={disabled}
            className={active === p ? "is-on" : ""}
            aria-pressed={active === p}
            onClick={() => {
              setActive(p);
              api.preset(p);
            }}
            title={d.controls[p]}
          >
            <Icon size={16} />
            <span>{d.controls[p]}</span>
          </button>
        ))}
      </div>
      <div className="map-rail__group map-rail__group--row" role="group" aria-label={`${d.controls.zoomIn} / ${d.controls.zoomOut}`}>
        <button type="button" disabled={disabled} onClick={api.zoomIn} aria-label={d.controls.zoomIn} title={d.controls.zoomIn}>
          <Plus size={16} />
        </button>
        <button type="button" disabled={disabled} onClick={api.zoomOut} aria-label={d.controls.zoomOut} title={d.controls.zoomOut}>
          <Minus size={16} />
        </button>
      </div>
      <div className="map-rail__group">
        <button
          type="button"
          className={layer === "zones" ? "is-on" : ""}
          disabled={disabled}
          aria-pressed={layer === "zones"}
          onClick={() => setLayer(layer === "zones" ? "plain" : "zones")}
          title={d.controls.layer}
        >
          <Layers size={16} />
          <span>{d.controls.layer}</span>
        </button>
      </div>
      <p className={`map-rail__hint ${zoomHint ? "is-flash" : ""}`}>
        <span className="only-pointer">{zoomHint ? d.controls.zoomHint : d.controls.hint}</span>
        <span className="only-touch">{d.controls.hintTouch}</span>
      </p>
      {(status === "unsupported" || status === "error") && <p className="map-rail__hint">{d.controls.fallback}</p>}
    </div>
  );
}

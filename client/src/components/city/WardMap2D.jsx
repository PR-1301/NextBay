import { useEffect, useMemo, useRef, useState } from "react";
import { Minus, Plus, RotateCcw } from "lucide-react";
import { useApp } from "../../context/useApp";
import { DEFAULT_CLUSTER_ID, getClusterGeo, unitsByWard } from "../../lib/geo";
import { plural } from "../../lib/format";

const PAD = 24;
function fullBoundsFor(worldBounds) {
  return {
    x: worldBounds.minX - PAD,
    y: -worldBounds.maxY - PAD,
    w: worldBounds.maxX - worldBounds.minX + PAD * 2,
    h: worldBounds.maxY - worldBounds.minY + PAD * 2,
  };
}

const replyMinutes = (h) => {
  if (!h?.isOpen) return null;
  const m = /(\d+)\s*min/.exec(h.replyBadge || "");
  return m ? Number(m[1]) : null;
};

const STATUS_COLORS = { Sent: "#55B9EF", Seen: "#A69AE8", Yes: "#51BD83", No: "#8A96AD", Partial: "#F28C28" };

/** Fill for a ward under the active analysis layer. Uses only unit/holder data in the app. */
function layerStyle(layer, ward, wardUnits, variant) {
  const neutral = variant === "blueprint" ? "#1B2B4D" : "#E3E7EE";
  if (layer === "stock") {
    const qty = wardUnits.reduce((s, u) => s + (u.holder?.isOpen ? u.holder.quantity : 0), 0);
    if (!qty) return { fill: neutral, opacity: variant === "blueprint" ? 0.5 : 0.9, value: null };
    const k = Math.min(1, qty / 12);
    return { fill: "#F28C28", opacity: 0.35 + k * 0.55, value: qty };
  }
  if (layer === "response") {
    const mins = wardUnits.map((u) => replyMinutes(u.holder)).filter((m) => m != null);
    const closed = wardUnits.some((u) => u.holder && !u.holder.isOpen);
    if (!mins.length) return { fill: closed ? "#8A96AD" : neutral, opacity: closed ? 0.55 : variant === "blueprint" ? 0.5 : 0.9, value: null };
    const best = Math.min(...mins);
    const fill = best <= 2 ? "#51BD83" : best <= 4 ? "#23B8A4" : "#A69AE8";
    return { fill, opacity: 0.78, value: best };
  }
  // network
  return {
    fill: ward.color,
    opacity: wardUnits.length ? (variant === "blueprint" ? 0.42 : 0.85) : variant === "blueprint" ? 0.14 : 0.42,
    value: wardUnits.length || null,
  };
}

export function WardMap2D({
  clusterId = DEFAULT_CLUSTER_ID,
  units = [],
  variant = "paper",
  layer = "network",
  selectedWardId = null,
  selectedUnitId = null,
  onSelect,
  decorative = false,
  showDispatch = false,
  showControls = false,
  className = "",
}) {
  const { t } = useApp();
  const d = t.dash;
  const clusterGeo = useMemo(() => getClusterGeo(clusterId), [clusterId]);
  const wards = clusterGeo.wards;
  const FULL = useMemo(() => fullBoundsFor(clusterGeo.worldBounds), [clusterGeo]);
  const wrapRef = useRef(null);
  const svgRef = useRef(null);
  const [viewState, setViewState] = useState(() => ({ clusterId, box: FULL }));
  const view = viewState.clusterId === clusterId ? viewState.box : FULL;
  const setView = (updater) => {
    setViewState((prev) => {
      const cur = prev.clusterId === clusterId ? prev.box : FULL;
      const next = typeof updater === "function" ? updater(cur) : updater;
      return { clusterId, box: next };
    });
  };
  const [pxWidth, setPxWidth] = useState(800);
  const [hover, setHover] = useState(null); // {type, id, x, y}
  const drag = useRef(null);
  const [dragging, setDragging] = useState(false);

  const byWard = useMemo(() => unitsByWard(units), [units]);
  const self = units.find((u) => u.kind === "self");

  useEffect(() => {
    const el = wrapRef.current;
    if (!el) return;
    const ro = new ResizeObserver(([e]) => setPxWidth(e.contentRect.width || 800));
    ro.observe(el);
    return () => ro.disconnect();
  }, []);

  // keep aspect of container: fit FULL inside current view box aspect
  const scale = FULL.w / view.w; // 1 = whole cluster
  const worldPerPx = view.w / Math.max(1, pxWidth);
  const fs = (px) => px * worldPerPx;

  const zoom = (factor, cx = view.x + view.w / 2, cy = view.y + view.h / 2) => {
    setView((v) => {
      const w = Math.min(FULL.w, Math.max(FULL.w / 6, v.w * factor));
      const h = (w / v.w) * v.h;
      const nx = cx - ((cx - v.x) / v.w) * w;
      const ny = cy - ((cy - v.y) / v.h) * h;
      return clampView({ x: nx, y: ny, w, h });
    });
  };

  const clampView = (v) => ({
    ...v,
    x: Math.min(FULL.x + FULL.w - v.w, Math.max(FULL.x, v.x)),
    y: Math.min(FULL.y + FULL.h - v.h, Math.max(FULL.y, v.y)),
  });

  const toWorld = (clientX, clientY) => {
    const r = svgRef.current.getBoundingClientRect();
    return [view.x + ((clientX - r.left) / r.width) * view.w, view.y + ((clientY - r.top) / r.height) * view.h];
  };

  const onPointerDown = (e) => {
    if (decorative || scale <= 1.01) return;
    drag.current = { x: e.clientX, y: e.clientY, view, moved: false };
    setDragging(true);
    e.currentTarget.setPointerCapture?.(e.pointerId);
  };
  const onPointerMove = (e) => {
    const r = wrapRef.current.getBoundingClientRect();
    if (hover) setHover((h) => h && { ...h, x: e.clientX - r.left, y: e.clientY - r.top });
    if (!drag.current) return;
    const dxPx = e.clientX - drag.current.x;
    const dyPx = e.clientY - drag.current.y;
    if (Math.abs(dxPx) + Math.abs(dyPx) > 3) drag.current.moved = true;
    const sr = svgRef.current.getBoundingClientRect();
    const v = drag.current.view;
    setView(clampView({ ...v, x: v.x - (dxPx / sr.width) * v.w, y: v.y - (dyPx / sr.height) * v.h }));
  };
  const onPointerUp = () => {
    setDragging(false);
    setTimeout(() => (drag.current = null), 0);
  };
  const onWheel = (e) => {
    if (decorative || !(e.ctrlKey || e.metaKey)) return;
    e.preventDefault();
    const [cx, cy] = toWorld(e.clientX, e.clientY);
    zoom(e.deltaY > 0 ? 1.15 : 1 / 1.15, cx, cy);
  };

  // native non-passive wheel listener (React's is passive)
  useEffect(() => {
    const el = svgRef.current;
    if (!el) return;
    const h = (e) => onWheel(e);
    el.addEventListener("wheel", h, { passive: false });
    return () => el.removeEventListener("wheel", h);
  });

  // Pan/zoom to selected unit when selection changes from outside (e.g. Matched Holders list)
  useEffect(() => {
    if (decorative || !selectedUnitId) return;
    const u = units.find((item) => item.id === selectedUnitId);
    if (!u) return;
    setView((cur) => {
      const targetW = Math.min(cur.w, FULL.w * 0.58);
      const targetH = (targetW / FULL.w) * FULL.h;
      const nx = u.x - targetW / 2;
      const ny = -u.y - targetH / 2;
      return {
        x: Math.min(FULL.x + FULL.w - targetW, Math.max(FULL.x, nx)),
        y: Math.min(FULL.y + FULL.h - targetH, Math.max(FULL.y, ny)),
        w: targetW,
        h: targetH,
      };
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [selectedUnitId, decorative]);

  const select = (sel) => {
    if (drag.current?.moved || decorative) return;
    onSelect?.(sel);
  };

  const hovered = (type, id, e) => {
    if (decorative) return;
    const r = wrapRef.current.getBoundingClientRect();
    setHover({ type, id, x: e.clientX - r.left, y: e.clientY - r.top });
  };

  const showWardLabels = scale >= 1.35 || pxWidth > 900;
  const showUnitNames = scale >= 2.1;
  const blueprint = variant === "blueprint";
  const hoverWard = hover?.type === "ward" ? wards.find((w) => w.id === hover.id) : null;
  const hoverUnit = hover?.type === "unit" ? units.find((u) => u.id === hover.id) : null;

  return (
    <div
      ref={wrapRef}
      className={`wardmap wardmap--${variant} ${decorative ? "is-decorative" : ""} ${className}`}
      onPointerMove={onPointerMove}
      onPointerLeave={() => setHover(null)}
    >
      <svg
        ref={svgRef}
        viewBox={`${view.x} ${view.y} ${view.w} ${view.h}`}
        preserveAspectRatio="xMidYMid meet"
        role={decorative ? "presentation" : "img"}
        aria-label={decorative ? undefined : d.map.title + " " + d.map.titleB}
        onPointerDown={onPointerDown}
        onPointerUp={onPointerUp}
        style={{ cursor: dragging ? "grabbing" : scale > 1.01 && !decorative ? "grab" : "default" }}
      >
        {blueprint && (
          <defs>
            <pattern id="bp-grid" width="20" height="20" patternUnits="userSpaceOnUse">
              <path d="M 20 0 L 0 0 0 20" fill="none" stroke="rgba(85,185,239,0.09)" strokeWidth={fs(1)} />
            </pattern>
          </defs>
        )}
        {blueprint && <rect x={FULL.x - 400} y={FULL.y - 400} width={FULL.w + 800} height={FULL.h + 800} fill="url(#bp-grid)" />}

        {wards.map((w) => {
          const wu = byWard[w.id] || [];
          const st = layerStyle(layer, w, wu, variant);
          const active = selectedWardId === w.id || (hover?.type === "ward" && hover.id === w.id);
          return (
            <path
              key={w.id}
              d={`M${w.projected.map(([x, y]) => `${x.toFixed(1)},${(-y).toFixed(1)}`).join("L")}Z`}
              className={`wardmap__ward ${active ? "is-active" : ""}`}
              fill={st.fill}
              fillOpacity={active ? Math.min(1, st.opacity + 0.15) : st.opacity}
              stroke={blueprint ? (active ? "#55B9EF" : "rgba(85,185,239,0.55)") : active ? "#101C35" : "#FFFFFF"}
              strokeWidth={active ? 2.2 : 1.2}
              vectorEffect="non-scaling-stroke"
              tabIndex={decorative ? -1 : 0}
              role={decorative ? undefined : "button"}
              aria-label={decorative ? undefined : `${d.ward} ${w.num}, ${d.zone} ${w.zone}`}
              onPointerEnter={(e) => hovered("ward", w.id, e)}
              onPointerLeave={() => setHover(null)}
              onClick={() => select({ type: "ward", id: w.id })}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  select({ type: "ward", id: w.id });
                }
              }}
            />
          );
        })}

        {/* ward labels — appear as you zoom in (always for wards with units) */}
        {wards.map((w) => {
          const has = (byWard[w.id] || []).length > 0;
          if (!showWardLabels && !has && selectedWardId !== w.id) return null;
          return (
            <text
              key={`l-${w.id}`}
              x={w.centroid[0]}
              y={-w.centroid[1]}
              className="wardmap__wardlabel"
              fontSize={fs(has ? 11 : 10)}
              textAnchor="middle"
              dominantBaseline="middle"
            >
              {w.num}
            </text>
          );
        })}

        {/* dispatch lines */}
        {showDispatch &&
          self &&
          units
            .filter((u) => u.waveStatus)
            .map((u) => {
              const mx = (self.x + u.x) / 2;
              const my = -(self.y + u.y) / 2 - Math.hypot(u.x - self.x, u.y - self.y) * 0.35;
              return (
                <path
                  key={`arc-${u.id}`}
                  d={`M${self.x},${-self.y} Q${mx},${my} ${u.x},${-u.y}`}
                  className="wardmap__arc"
                  stroke={STATUS_COLORS[u.waveStatus] || "#55B9EF"}
                  strokeWidth={u.waveStatus === "Yes" ? 2.5 : 1.6}
                  vectorEffect="non-scaling-stroke"
                  fill="none"
                />
              );
            })}

        {/* unit pins */}
        {units.map((u) => {
          const active = selectedUnitId === u.id;
          const r = fs(u.kind === "self" ? 7 : 5.5) * (active ? 1.3 : 1);
          return (
            <g
              key={u.id}
              className={`wardmap__pin ${active ? "is-active" : ""} ${u.kind === "self" ? "is-self" : ""}`}
              transform={`translate(${u.x},${-u.y})`}
              tabIndex={decorative ? -1 : 0}
              role={decorative ? undefined : "button"}
              aria-label={decorative ? undefined : u.name}
              onPointerEnter={(e) => hovered("unit", u.id, e)}
              onPointerLeave={() => setHover(null)}
              onClick={(e) => {
                e.stopPropagation();
                select({ type: "unit", id: u.id });
              }}
              onKeyDown={(e) => {
                if (e.key === "Enter" || e.key === " ") {
                  e.preventDefault();
                  select({ type: "unit", id: u.id });
                }
              }}
            >
              <circle r={r * 2.4} className="wardmap__pulse" fill={u.color} />
              <circle r={r} fill={u.color} stroke={blueprint ? "#0A1326" : "#FFFFFF"} strokeWidth={fs(2)} />
              {(showUnitNames || active) && (
                <text x={r + fs(5)} y={fs(4)} fontSize={fs(11)} className="wardmap__unitlabel">
                  {u.name}
                </text>
              )}
            </g>
          );
        })}
      </svg>

      {showControls && !decorative && (
        <div className="wardmap__controls">
          <button type="button" onClick={() => zoom(1 / 1.4)} aria-label={d.controls.zoomIn}>
            <Plus size={15} />
          </button>
          <button type="button" onClick={() => zoom(1.4)} aria-label={d.controls.zoomOut}>
            <Minus size={15} />
          </button>
          <button type="button" onClick={() => setView(FULL)} aria-label={d.map.reset}>
            <RotateCcw size={14} />
          </button>
        </div>
      )}

      {(hoverWard || hoverUnit) && (
        <div className="wardmap__tip" style={{ transform: `translate(${hover.x + 14}px, ${hover.y + 12}px)` }}>
          {hoverWard && (
            <>
              <b>
                {d.ward} {hoverWard.num}
              </b>
              <span>
                {d.zone} {hoverWard.zone} · {plural((byWard[hoverWard.id] || []).length, d.map.unitOne, d.map.units)}
              </span>
            </>
          )}
          {hoverUnit && (
            <>
              <b>{hoverUnit.name}</b>
              <span>
                {hoverUnit.ward ? `${d.ward} ${hoverUnit.ward.num}` : ""}
                {hoverUnit.holder ? ` · ${hoverUnit.holder.matchType}` : ""}
              </span>
            </>
          )}
        </div>
      )}
    </div>
  );
}


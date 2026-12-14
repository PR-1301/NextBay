import { useState } from "react";
import { RotateCcw } from "lucide-react";

const NODES = [
  {
    id: "unit-b",
    code: "UNIT-B",
    name: "Bharat Gears — Unit B",
    kind: "request",
    kindLabel: "REQUESTER · LINE DOWN",
    zone: "ZONE E",
    x: 235,
    y: 195,
    partCode: "SKF 6205-2RS",
    partSummary: "Requests SKF 6205-2RS (Qty 1)",
    terms: "Lathe Line 2 · Plot E-14",
    distance: "Origin",
    matchTier: "REQUEST",
  },
  {
    id: "unit-d",
    code: "UNIT-D",
    name: "Apex Precision — Unit D",
    kind: "factory",
    kindLabel: "FACTORY HOLDER · LEND",
    zone: "ZONE E",
    x: 415,
    y: 112,
    partCode: "FAG 6205-2RS",
    partSummary: "Offers FAG 6205-2RS × 3",
    terms: "Lend 7 days (or ₹480 fallback)",
    distance: "1.2 km · 8 min",
    matchTier: "EQUIVALENT",
  },
  {
    id: "unit-k",
    code: "UNIT-K",
    name: "Kaveri Auto Components",
    kind: "factory",
    kindLabel: "FACTORY HOLDER · LEND",
    zone: "ZONE C",
    x: 132,
    y: 305,
    partCode: "SKF 6205-ZZ",
    partSummary: "Has SKF 6205-ZZ × 5",
    terms: "Metal shield · Supervisor fit check",
    distance: "1.9 km · 11 min",
    matchTier: "SUBSTITUTE",
  },
  {
    id: "dlr-1",
    code: "DLR-01",
    name: "Shree Ganesh Bearings",
    kind: "dealer",
    kindLabel: "DEALER COUNTER · SELL",
    zone: "ZONE F",
    x: 468,
    y: 255,
    partCode: "SKF 6205-2RS",
    partSummary: "Offers SKF 6205-2RS × 12",
    terms: "Direct counter sale · ₹520 / pc",
    distance: "3.1 km · 16 min",
    matchTier: "EXACT",
  },
  {
    id: "dlr-2",
    code: "DLR-02",
    name: "Mahalaxmi Industrial Mart",
    kind: "dealer",
    kindLabel: "DEALER COUNTER · SELL",
    zone: "ZONE A",
    x: 150,
    y: 96,
    partCode: "SKF 6205-2RS",
    partSummary: "Offers SKF 6205-2RS × 8",
    terms: "Direct counter sale · ₹510 / pc",
    distance: "2.6 km · 14 min",
    matchTier: "EXACT",
  },
];

const EDGES = [
  { id: "ex-1", from: "unit-b", to: "unit-d", isExample: true, label: "1.2 KM · 8 MIN" },
  { id: "ex-2", from: "unit-b", to: "unit-k", isExample: false },
  { id: "ex-3", from: "unit-b", to: "dlr-1", isExample: false },
  { id: "ex-4", from: "unit-b", to: "dlr-2", isExample: false },
  { id: "ex-5", from: "unit-d", to: "dlr-1", isExample: false },
];

const PART_FILTERS = ["ALL", "SKF 6205-2RS", "FAG 6205-2RS", "SKF 6205-ZZ"];

export function HeroClusterDiagram({ lang = "en" }) {
  const [selectedId, setSelectedId] = useState("unit-d");
  const [typeFilter, setTypeFilter] = useState("all"); // all | factory | dealer | request
  const [partFilter, setPartFilter] = useState("ALL");
  const [exampleActive, setExampleActive] = useState(true);

  const isHi = lang === "hi";
  const activeNode = NODES.find((n) => n.id === selectedId) || NODES[1];
  const getNode = (id) => NODES.find((n) => n.id === id);

  const isNodeHighlighted = (node) => {
    const typeOk = typeFilter === "all" || node.kind === typeFilter;
    const partOk =
      partFilter === "ALL" ||
      node.partCode === partFilter ||
      (partFilter === "SKF 6205-2RS" && node.id === "unit-b");
    return typeOk && partOk;
  };

  const handleReset = () => {
    setSelectedId("unit-d");
    setTypeFilter("all");
    setPartFilter("ALL");
    setExampleActive(true);
  };

  return (
    <div className="sl-topo-panel" aria-label="Interactive MIDC Bhosari Cluster Network Diagram">
      {/* Top Bar */}
      <div className="sl-topo-topbar">
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span
            style={{
              width: "8px",
              height: "8px",
              backgroundColor: "var(--sl-orange)",
              display: "inline-block",
            }}
          />
          <span className="sl-mono" style={{ fontSize: "0.7rem", fontWeight: 700, letterSpacing: "0.1em" }}>
            {isHi ? "भोसरी क्लस्टर नेटवर्क // उदाहरण" : "BHOSARI MIDC TOPOLOGY // EXAMPLE EXCHANGE"}
          </span>
        </div>
        <span className="sl-mono" style={{ fontSize: "0.65rem", color: "var(--sl-sage)", letterSpacing: "0.08em" }}>
          {isHi ? "उदाहरण डेटा · लाइव नहीं" : "ILLUSTRATIVE DEMO · NOT LIVE INVENTORY"}
        </span>
      </div>

      {/* Interactive Filter & Example Controls */}
      <div className="sl-topo-controls">
        <div className="sl-chip-group" role="group" aria-label="Filter network nodes">
          {[
            { id: "all", label: isHi ? "सभी" : "All" },
            { id: "factory", label: isHi ? "फैक्ट्रियां" : "Factories" },
            { id: "dealer", label: isHi ? "डीलर" : "Dealers" },
            { id: "request", label: isHi ? "अनुरोध" : "Requests" },
          ].map((f) => (
            <button
              key={f.id}
              type="button"
              onClick={() => setTypeFilter(f.id)}
              className={`sl-chip-btn ${typeFilter === f.id ? "is-active" : ""}`}
            >
              {f.label}
            </button>
          ))}
        </div>

        <div className="sl-chip-group" role="group" aria-label="Filter by part or animate example">
          <button
            type="button"
            onClick={() => {
              setExampleActive((v) => !v);
              setSelectedId("unit-d");
            }}
            className={`sl-chip-btn sl-chip-btn--subtle ${exampleActive ? "is-active" : ""}`}
          >
            {isHi ? "उदाहरण रूट: B → D" : "Example: UNIT-B → UNIT-D"}
          </button>
          <button
            type="button"
            onClick={handleReset}
            className="sl-chip-btn"
            title="Reset topology view"
            aria-label="Reset topology view"
            style={{ display: "inline-flex", alignItems: "center", gap: "4px" }}
          >
            <RotateCcw size={11} />
            <span>{isHi ? "रीसेट" : "Reset"}</span>
          </button>
        </div>
      </div>

      {/* Part Selection Bar */}
      <div
        style={{
          display: "flex",
          flexWrap: "wrap",
          alignItems: "center",
          gap: "6px",
          padding: "8px 16px",
          borderBottom: "1px solid var(--sl-slate)",
          backgroundColor: "rgba(20, 29, 38, 0.9)",
        }}
      >
        <span className="sl-mono" style={{ fontSize: "0.65rem", color: "var(--sl-sage)", marginRight: "4px" }}>
          {isHi ? "पार्ट चुनें:" : "PART:"}
        </span>
        {PART_FILTERS.map((p) => (
          <button
            key={p}
            type="button"
            onClick={() => setPartFilter(p)}
            className={`sl-chip-btn ${partFilter === p ? "is-active" : ""}`}
            style={{ padding: "3px 8px", fontSize: "0.65rem" }}
          >
            {p}
          </button>
        ))}
      </div>

      {/* Custom SVG Network Blueprint */}
      <div style={{ position: "relative", width: "100%" }}>
        <svg
          viewBox="0 0 640 390"
          role="img"
          aria-label="Interactive industrial network diagram showing zones A, C, E, and F, factory nodes, dealer nodes, and spare-part connections"
          style={{ display: "block", width: "100%", height: "auto" }}
        >
          <defs>
            <pattern id="sl-dark-grid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path
                d="M 32 0 L 0 0 0 32"
                fill="none"
                stroke="#A8B6AA"
                strokeOpacity="0.09"
                strokeWidth="1"
              />
            </pattern>
          </defs>

          <rect width="640" height="390" fill="#141D26" />
          <rect width="640" height="390" fill="url(#sl-dark-grid)" />

          {/* Zone Boundaries: A, C, E, F */}
          <g stroke="#A8B6AA" strokeOpacity="0.28" strokeWidth="1" strokeDasharray="4 4">
            <polygon points="28,26 285,26 300,165 180,220 28,200" fill="#28343E" fillOpacity="0.22" />
            <polygon points="285,26 612,26 612,195 335,205 300,165" fill="#A8B6AA" fillOpacity="0.08" />
            <polygon points="28,200 180,220 245,364 28,364" fill="#28343E" fillOpacity="0.14" />
            <polygon points="180,220 335,205 612,195 612,364 245,364" fill="#28343E" fillOpacity="0.28" />
          </g>

          {/* Zone Labels */}
          <g className="sl-mono" fontSize="10" fill="#A8B6AA" fillOpacity="0.72" letterSpacing="1.2">
            <text x="42" y="46">ZONE A // AUTO</text>
            <text x="598" y="46" textAnchor="end">ZONE E // PRECISION</text>
            <text x="42" y="350">ZONE C // FORGE</text>
            <text x="598" y="350" textAnchor="end">ZONE F // MARKET</text>
          </g>

          {/* Connections */}
          {EDGES.map((edge) => {
            const a = getNode(edge.from);
            const b = getNode(edge.to);
            const isHighlighted =
              (edge.isExample && exampleActive) ||
              edge.from === selectedId ||
              edge.to === selectedId;
            const midX = (a.x + b.x) / 2;
            const midY = (a.y + b.y) / 2;

            return (
              <g key={edge.id}>
                <line
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  className={edge.isExample && exampleActive ? "sl-route-animated" : ""}
                  stroke={edge.isExample && exampleActive ? "#E16F3D" : "#A8B6AA"}
                  strokeOpacity={edge.isExample && exampleActive ? 1 : isHighlighted ? 0.55 : 0.2}
                  strokeWidth={edge.isExample && exampleActive ? 2.4 : 1.2}
                  strokeDasharray={edge.isExample && exampleActive ? "6 6" : "3 4"}
                />
                {edge.label && exampleActive && (
                  <g transform={`translate(${midX}, ${midY - 12})`}>
                    <rect x="-46" y="-10" width="92" height="18" rx="2" fill="#E16F3D" />
                    <text
                      x="0"
                      y="3"
                      textAnchor="middle"
                      className="sl-mono"
                      fontSize="9"
                      fontWeight="700"
                      fill="#FFFFFF"
                    >
                      {edge.label}
                    </text>
                  </g>
                )}
              </g>
            );
          })}

          {/* Nodes */}
          {NODES.map((node) => {
            const isSelected = node.id === selectedId;
            const highlighted = isNodeHighlighted(node);
            const isRequest = node.kind === "request";
            const isDealer = node.kind === "dealer";

            return (
              <g
                key={node.id}
                transform={`translate(${node.x}, ${node.y})`}
                onClick={() => setSelectedId(node.id)}
                onKeyDown={(e) => {
                  if (e.key === "Enter" || e.key === " ") {
                    e.preventDefault();
                    setSelectedId(node.id);
                  }
                }}
                tabIndex={0}
                role="button"
                aria-label={`${node.name}: ${node.partSummary}`}
                style={{
                  cursor: "pointer",
                  outline: "none",
                  opacity: highlighted ? 1 : 0.32,
                  transition: "opacity 0.2s ease",
                }}
              >
                {isSelected && (
                  <rect
                    x="-17"
                    y="-17"
                    width="34"
                    height="34"
                    fill="none"
                    stroke="#E16F3D"
                    strokeWidth="1.5"
                    strokeDasharray="3 2"
                  />
                )}

                {isDealer ? (
                  <polygon
                    points="0,-11 11,0 0,11 -11,0"
                    fill={isSelected ? "#E16F3D" : "#28343E"}
                    stroke="#F2F0E8"
                    strokeWidth="1.8"
                  />
                ) : (
                  <rect
                    x="-10"
                    y="-10"
                    width="20"
                    height="20"
                    rx="1"
                    fill={isRequest ? "#E16F3D" : isSelected ? "#F2F0E8" : "#28343E"}
                    stroke={isRequest ? "#E16F3D" : "#F2F0E8"}
                    strokeWidth="1.8"
                  />
                )}

                {isRequest && <circle cx="0" cy="0" r="3.5" fill="#FFFFFF" />}
                {!isRequest && !isDealer && isSelected && <circle cx="0" cy="0" r="3.5" fill="#E16F3D" />}

                {/* Code Badge */}
                <g transform="translate(15, -9)">
                  <rect
                    x="0"
                    y="-8"
                    width={node.code.length * 7.2 + 14}
                    height="18"
                    rx="1"
                    fill={isSelected ? "#E16F3D" : "#28343E"}
                    stroke="#A8B6AA"
                    strokeOpacity={isSelected ? 0 : 0.4}
                  />
                  <text
                    x="7"
                    y="4"
                    className="sl-mono"
                    fontSize="9.5"
                    fontWeight="700"
                    fill="#F2F0E8"
                  >
                    {node.code}
                  </text>
                </g>

                {/* Part Label with clean backing */}
                <g transform="translate(15, 13)">
                  <rect
                    x="-2"
                    y="-2"
                    width={Math.min(148, node.partCode.length * 6.5 + 16)}
                    height="15"
                    fill="#141D26"
                    fillOpacity="0.92"
                  />
                  <text x="2" y="9" className="sl-mono" fontSize="9.5" fontWeight="600" fill="#F2F0E8">
                    {node.partCode}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Selected Node Information Panel */}
      <div className="sl-topo-inspector">
        <div>
          <div className="sl-mono" style={{ fontSize: "0.66rem", color: "var(--sl-orange)", fontWeight: 700 }}>
            {activeNode.kindLabel} · {activeNode.zone}
          </div>
          <div className="sl-display" style={{ fontSize: "1rem", fontWeight: 700, marginTop: "2px" }}>
            {activeNode.name}
          </div>
          <div style={{ fontSize: "0.84rem", color: "rgba(242, 240, 232, 0.85)", marginTop: "2px" }}>
            {activeNode.partSummary}
          </div>
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: "3px" }}>
          <span className="sl-mono" style={{ fontSize: "0.72rem", color: "var(--sl-sage)" }}>
            {activeNode.terms}
          </span>
          <span className="sl-mono" style={{ fontSize: "0.72rem", color: "#F2F0E8", fontWeight: 600 }}>
            {activeNode.distance} · {activeNode.matchTier}
          </span>
        </div>
      </div>

      {/* Legend */}
      <div className="sl-topo-legend">
        <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
          <span style={{ width: "9px", height: "9px", border: "1.5px solid #F2F0E8", background: "#28343E", display: "inline-block" }} />
          Factory
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
          <span style={{ width: "9px", height: "9px", border: "1.5px solid #F2F0E8", background: "#28343E", transform: "rotate(45deg)", display: "inline-block" }} />
          Dealer
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
          <span style={{ width: "9px", height: "9px", background: "#E16F3D", display: "inline-block" }} />
          Line-Down Request
        </span>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "6px" }}>
          <span style={{ width: "16px", height: "2px", background: "#E16F3D", display: "inline-block" }} />
          Active Exchange
        </span>
      </div>
    </div>
  );
}

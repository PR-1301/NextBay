import { useState } from "react";

const NODES = [
  {
    id: "unit-b",
    code: "UNIT-B",
    name: "Bharat Gears — Unit B",
    role: "REQUESTER · LINE DOWN",
    zone: "ZONE E",
    x: 245,
    y: 205,
    status: "alert",
    part: "Needs: 6205-2RS (Qty 1)",
    meta: "Lathe Line 2 · Plot E-14",
  },
  {
    id: "unit-d",
    code: "UNIT-D",
    name: "Apex Precision — Unit D",
    role: "FACTORY HOLDER · LEND",
    zone: "ZONE E",
    x: 410,
    y: 120,
    status: "match",
    part: "FAG 6205-2RS × 3",
    meta: "1.2 km · 8 min · Equivalent",
  },
  {
    id: "kaveri",
    code: "UNIT-K",
    name: "Kaveri Auto Components",
    role: "FACTORY HOLDER · LEND",
    zone: "ZONE C",
    x: 135,
    y: 315,
    status: "idle",
    part: "SKF 6205-ZZ × 5",
    meta: "1.9 km · 11 min · Substitute",
  },
  {
    id: "ganesh",
    code: "DLR-01",
    name: "Shree Ganesh Bearings",
    role: "DEALER COUNTER · SELL",
    zone: "ZONE F",
    x: 525,
    y: 255,
    status: "dealer",
    part: "SKF 6205-2RS × 12",
    meta: "3.1 km · 16 min · Exact",
  },
  {
    id: "mahalaxmi",
    code: "DLR-02",
    name: "Mahalaxmi Industrial Mart",
    role: "DEALER COUNTER · SELL",
    zone: "ZONE D",
    x: 345,
    y: 350,
    status: "idle",
    part: "SKF 6205-2RS × 8",
    meta: "2.6 km · 14 min · Exact",
  },
];

const EDGES = [
  { from: "unit-b", to: "unit-d", primary: true, label: "1.2 KM · 8 MIN" },
  { from: "unit-b", to: "kaveri", primary: false },
  { from: "unit-b", to: "ganesh", primary: false },
  { from: "unit-b", to: "mahalaxmi", primary: false },
  { from: "unit-d", to: "ganesh", primary: false },
];

export function HeroClusterDiagram({ lang = "en" }) {
  const [selectedId, setSelectedId] = useState("unit-d");
  const activeNode = NODES.find((n) => n.id === selectedId) || NODES[1];

  const getNode = (id) => NODES.find((n) => n.id === id);

  return (
    <div className="sl-diagram-frame" aria-label="Illustrative MIDC Bhosari Cluster Exchange Topology">
      {/* Top Engineering Header */}
      <div className="sl-diagram-header">
        <div style={{ display: "flex", alignItems: "center", gap: "8px" }}>
          <span
            style={{
              width: "8px",
              height: "8px",
              backgroundColor: "var(--sl-accent)",
              display: "inline-block",
            }}
          />
          <span className="sl-mono" style={{ fontSize: "0.7rem", fontWeight: 700, letterSpacing: "0.1em" }}>
            {lang === "hi"
              ? "भोसरी MIDC क्लस्टर टोपोलॉजी (उदाहरण डेटा)"
              : "BHOSARI MIDC CLUSTER TOPOLOGY // EXAMPLE EXCHANGE"}
          </span>
        </div>
        <span
          className="sl-mono"
          style={{
            fontSize: "0.66rem",
            color: "var(--sl-ink-3)",
            letterSpacing: "0.08em",
          }}
        >
          {lang === "hi" ? "गैर-लाइव डेमो आरेख" : "ILLUSTRATIVE · NON-LIVE"}
        </span>
      </div>

      {/* SVG Network Blueprint */}
      <div style={{ position: "relative", width: "100%", overflow: "hidden" }}>
        <svg
          viewBox="0 0 640 420"
          role="img"
          aria-label="Cluster network diagram showing zone boundaries, factory nodes, dealer counters, and an example part exchange route"
          style={{ display: "block", width: "100%", height: "auto" }}
        >
          <defs>
            <pattern id="sl-grid" width="32" height="32" patternUnits="userSpaceOnUse">
              <path
                d="M 32 0 L 0 0 0 32"
                fill="none"
                stroke="currentColor"
                strokeOpacity="0.06"
                strokeWidth="1"
              />
            </pattern>
          </defs>

          {/* Blueprint Grid */}
          <rect width="640" height="420" fill="url(#sl-grid)" />

          {/* Zone Boundaries (Abstracted Industrial Wards) */}
          <g stroke="currentColor" strokeOpacity="0.22" strokeWidth="1" strokeDasharray="4 4">
            <polygon
              points="36,36 280,36 305,180 190,260 36,230"
              fill="var(--sl-sage)"
              fillOpacity="0.16"
            />
            <polygon
              points="280,36 604,36 604,215 330,220 305,180"
              fill="var(--sl-sage)"
              fillOpacity="0.26"
            />
            <polygon
              points="36,230 190,260 250,388 36,388"
              fill="none"
            />
            <polygon
              points="190,260 330,220 604,215 604,388 250,388"
              fill="var(--sl-sage)"
              fillOpacity="0.12"
            />
          </g>

          {/* Zone Labels */}
          <g
            className="sl-mono"
            fontSize="10"
            fill="currentColor"
            fillOpacity="0.52"
            letterSpacing="1.2"
          >
            <text x="50" y="58">ZONE A // AUTO</text>
            <text x="590" y="58" textAnchor="end">ZONE E // PRECISION</text>
            <text x="50" y="374">ZONE C // FORGE</text>
            <text x="590" y="374" textAnchor="end">ZONE F // MARKET</text>
          </g>

          {/* Edges */}
          {EDGES.map((edge) => {
            const a = getNode(edge.from);
            const b = getNode(edge.to);
            const isActive =
              edge.primary || edge.from === selectedId || edge.to === selectedId;
            const midX = (a.x + b.x) / 2;
            const midY = (a.y + b.y) / 2;

            return (
              <g key={`${edge.from}-${edge.to}`}>
                <line
                  x1={a.x}
                  y1={a.y}
                  x2={b.x}
                  y2={b.y}
                  stroke={edge.primary ? "var(--sl-accent)" : "currentColor"}
                  strokeOpacity={edge.primary ? 1 : isActive ? 0.45 : 0.18}
                  strokeWidth={edge.primary ? 2.2 : 1.2}
                  strokeDasharray={edge.primary ? "none" : "3 3"}
                />
                {edge.label && (
                  <g transform={`translate(${midX}, ${midY - 12})`}>
                    <rect
                      x="-48"
                      y="-10"
                      width="96"
                      height="18"
                      rx="1"
                      fill="var(--sl-ink)"
                    />
                    <text
                      x="0"
                      y="3"
                      textAnchor="middle"
                      className="sl-mono"
                      fontSize="9"
                      fontWeight="700"
                      fill="var(--sl-bg)"
                      letterSpacing="0.8"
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
            const isAlert = node.status === "alert";
            const isMatch = node.status === "match";
            const isDealer = node.status === "dealer";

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
                aria-label={`${node.name}: ${node.part}`}
                style={{ cursor: "pointer", outline: "none" }}
              >
                {/* Outer Selection Ring */}
                {isSelected && (
                  <rect
                    x="-16"
                    y="-16"
                    width="32"
                    height="32"
                    fill="none"
                    stroke="var(--sl-accent)"
                    strokeWidth="1.5"
                    strokeDasharray="3 2"
                  />
                )}

                {/* Node Geometry: Square for Factories, Diamond for Dealers */}
                {isDealer ? (
                  <polygon
                    points="0,-11 11,0 0,11 -11,0"
                    fill="var(--sl-surface)"
                    stroke="var(--sl-ink)"
                    strokeWidth="2"
                  />
                ) : (
                  <rect
                    x="-10"
                    y="-10"
                    width="20"
                    height="20"
                    fill={
                      isAlert
                        ? "var(--sl-accent)"
                        : isMatch
                          ? "var(--sl-ink)"
                          : "var(--sl-surface)"
                    }
                    stroke={isAlert ? "var(--sl-accent)" : "var(--sl-ink)"}
                    strokeWidth="2"
                  />
                )}

                {/* Inner Indicator */}
                {isMatch && <circle cx="0" cy="0" r="3.5" fill="var(--sl-accent)" />}
                {isAlert && <circle cx="0" cy="0" r="3.5" fill="#FFFFFF" />}

                {/* Node Label Tag */}
                <g transform="translate(16, -8)">
                  <rect
                    x="0"
                    y="-8"
                    width={node.code.length * 7 + 16}
                    height="18"
                    fill={isSelected ? "var(--sl-ink)" : "var(--sl-surface)"}
                    stroke="var(--sl-ink)"
                    strokeOpacity={isSelected ? 1 : 0.3}
                    strokeWidth="1"
                  />
                  <text
                    x="8"
                    y="4"
                    className="sl-mono"
                    fontSize="9.5"
                    fontWeight="700"
                    fill={isSelected ? "var(--sl-bg)" : "var(--sl-ink)"}
                  >
                    {node.code}
                  </text>
                </g>

                {/* Part Availability Sub-label with clean backing */}
                <g transform="translate(16, 14)">
                  <rect
                    x="-2"
                    y="-2"
                    width={node.part.length * 5.8 + 8}
                    height="15"
                    fill="var(--sl-surface)"
                    fillOpacity="0.92"
                  />
                  <text
                    x="2"
                    y="9"
                    className="sl-mono"
                    fontSize="9.5"
                    fontWeight="600"
                    fill="currentColor"
                    fillOpacity="0.82"
                  >
                    {node.part}
                  </text>
                </g>
              </g>
            );
          })}
        </svg>
      </div>

      {/* Interactive Node Inspector Footer */}
      <div className="sl-diagram-footer">
        <div style={{ display: "flex", flexDirection: "column", gap: "2px" }}>
          <span className="sl-mono" style={{ fontSize: "0.66rem", color: "var(--sl-accent-ink)", fontWeight: 700 }}>
            {activeNode.role} · {activeNode.zone}
          </span>
          <span style={{ fontWeight: 700, color: "var(--sl-ink)", fontSize: "0.86rem" }}>
            {activeNode.name} — {activeNode.part}
          </span>
        </div>
        <span className="sl-mono" style={{ fontSize: "0.74rem", color: "var(--sl-ink-2)" }}>
          {activeNode.meta}
        </span>
      </div>
    </div>
  );
}

import { useState } from "react";
import { Lock, ShieldCheck } from "lucide-react";

export function PrivacyNetworkDiagram({ lang = "en" }) {
  const [unlocked, setUnlocked] = useState(false);

  return (
    <div className="sl-diagram-frame">
      <div className="sl-diagram-header">
        <span className="sl-mono" style={{ fontSize: "0.7rem", fontWeight: 700, letterSpacing: "0.1em" }}>
          {lang === "hi"
            ? "डेटा दृश्यता प्रोटोकॉल // एक्सेस कंट्रोल"
            : "DATA VISIBILITY PROTOCOL // ACCESS CONTROL"}
        </span>

        <div style={{ display: "inline-flex", border: "1px solid var(--sl-line-strong)" }}>
          <button
            type="button"
            onClick={() => setUnlocked(false)}
            className="sl-mono"
            style={{
              padding: "4px 10px",
              fontSize: "0.66rem",
              fontWeight: 700,
              border: 0,
              cursor: "pointer",
              background: !unlocked ? "var(--sl-ink)" : "transparent",
              color: !unlocked ? "var(--sl-bg)" : "var(--sl-ink-2)",
            }}
          >
            {lang === "hi" ? "डिफ़ॉल्ट: निजी" : "DEFAULT: PRIVATE"}
          </button>
          <button
            type="button"
            onClick={() => setUnlocked(true)}
            className="sl-mono"
            style={{
              padding: "4px 10px",
              fontSize: "0.66rem",
              fontWeight: 700,
              border: 0,
              cursor: "pointer",
              background: unlocked ? "var(--sl-accent)" : "transparent",
              color: unlocked ? "#FFFFFF" : "var(--sl-ink-2)",
            }}
          >
            {lang === "hi" ? "मैच स्वीकृत" : "MATCH ACCEPTED"}
          </button>
        </div>
      </div>

      <div style={{ padding: "20px 18px" }}>
        <svg
          viewBox="0 0 560 230"
          role="img"
          aria-label="Privacy-first network diagram showing masked coordinates and stock until mutual match acceptance"
          style={{ display: "block", width: "100%", height: "auto" }}
        >
          {/* Left Node: Requesting Unit */}
          <g transform="translate(20, 35)">
            <rect
              width="176"
              height="156"
              fill="var(--sl-bg)"
              stroke="var(--sl-ink)"
              strokeWidth="1.5"
            />
            <rect width="176" height="28" fill="var(--sl-ink)" />
            <text x="12" y="18" className="sl-mono" fontSize="9.5" fontWeight="700" fill="var(--sl-bg)">
              NODE A // REQUESTER
            </text>
            <text x="12" y="52" fontSize="12" fontWeight="700" fill="var(--sl-ink)">
              Bharat Gears — Unit B
            </text>
            <text x="12" y="76" className="sl-mono" fontSize="9.5" fill="var(--sl-ink-3)">
              NEED: 6205-2RS × 1
            </text>
            <line x1="12" y1="90" x2="164" y2="90" stroke="var(--sl-line-strong)" />
            <text x="12" y="110" className="sl-mono" fontSize="9" fill="var(--sl-ink-2)">
              {unlocked ? "GPS: 18.6298, 73.8412" : "GPS: MASKED (ZONE E)"}
            </text>
            <text x="12" y="128" className="sl-mono" fontSize="9" fill="var(--sl-ink-2)">
              {unlocked ? "TEL: +91 98230 44120" : "TEL: HIDDEN"}
            </text>
            <text x="12" y="146" className="sl-mono" fontSize="9" fill="var(--sl-ink-2)">
              REGISTER: PRIVATE
            </text>
          </g>

          {/* Center Channel */}
          <g>
            <line
              x1="196"
              y1="113"
              x2="364"
              y2="113"
              stroke={unlocked ? "var(--sl-accent)" : "var(--sl-ink)"}
              strokeOpacity={unlocked ? 1 : 0.35}
              strokeWidth={unlocked ? 2.2 : 1.5}
              strokeDasharray={unlocked ? "none" : "4 4"}
            />
            <rect
              x="224"
              y="92"
              width="112"
              height="42"
              fill={unlocked ? "var(--sl-accent)" : "var(--sl-bg-alt)"}
              stroke={unlocked ? "var(--sl-accent)" : "var(--sl-ink)"}
              strokeWidth="1.2"
            />
            <text
              x="280"
              y="110"
              textAnchor="middle"
              className="sl-mono"
              fontSize="8.5"
              fontWeight="700"
              fill={unlocked ? "#FFFFFF" : "var(--sl-ink)"}
            >
              {unlocked ? "HANDOVER CODE" : "ZERO PUBLIC PINS"}
            </text>
            <text
              x="280"
              y="125"
              textAnchor="middle"
              className="sl-mono"
              fontSize="10"
              fontWeight="700"
              fill={unlocked ? "#FFFFFF" : "var(--sl-ink-3)"}
            >
              {unlocked ? "PIN: 4829 · LOCKED" : "WAVE MATCH ONLY"}
            </text>
          </g>

          {/* Right Node: Holding Unit */}
          <g transform="translate(364, 35)">
            <rect
              width="176"
              height="156"
              fill="var(--sl-bg)"
              stroke={unlocked ? "var(--sl-accent)" : "var(--sl-ink)"}
              strokeWidth="1.5"
            />
            <rect width="176" height="28" fill={unlocked ? "var(--sl-accent)" : "var(--sl-sage)"} />
            <text
              x="12"
              y="18"
              className="sl-mono"
              fontSize="9.5"
              fontWeight="700"
              fill={unlocked ? "#FFFFFF" : "#151C24"}
            >
              NODE B // HOLDER
            </text>
            <text x="12" y="52" fontSize="12" fontWeight="700" fill="var(--sl-ink)">
              {unlocked ? "Apex Precision — Unit D" : "Verified Holder #D"}
            </text>
            <text x="12" y="76" className="sl-mono" fontSize="9.5" fill="var(--sl-ink-3)">
              {unlocked ? "FAG 6205-2RS · 8 MIN" : "PART: MATCHED (~8 MIN)"}
            </text>
            <line x1="12" y1="90" x2="164" y2="90" stroke="var(--sl-line-strong)" />
            <text x="12" y="110" className="sl-mono" fontSize="9" fill="var(--sl-ink-2)">
              {unlocked ? "GATE: Plot C-22, Sec 7" : "GATE: SEALED"}
            </text>
            <text x="12" y="128" className="sl-mono" fontSize="9" fill="var(--sl-ink-2)">
              {unlocked ? "TEL: +91 98231 11902" : "TEL: SEALED"}
            </text>
            <text x="12" y="146" className="sl-mono" fontSize="9" fill="var(--sl-ink-2)">
              {unlocked ? "STOCK: 3 PCS CONFIRMED" : "STOCK COUNT: HIDDEN"}
            </text>
          </g>
        </svg>
      </div>

      <div className="sl-diagram-footer">
        <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", fontWeight: 600 }}>
          {unlocked ? (
            <ShieldCheck size={15} color="var(--sl-accent)" />
          ) : (
            <Lock size={15} color="var(--sl-ink-2)" />
          )}
          {unlocked
            ? lang === "hi"
              ? "मैच स्वीकार करने पर केवल दो यूनिट के बीच पता और 4-अंकीय कोड साझा होता है।"
              : "Coordinates, gate address, and 4-digit pickup code unlock strictly between the two matched units."
            : lang === "hi"
              ? "कोई भी प्रतिस्पर्धी आपका पूरा स्टॉक रजिस्टर या सटीक स्थान नहीं देख सकता।"
              : "Competitors never see your full spare-parts register, stock counts, or exact factory pin."}
        </span>
      </div>
    </div>
  );
}

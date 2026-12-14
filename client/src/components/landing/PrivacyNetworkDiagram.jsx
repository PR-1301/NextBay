import { useState } from "react";
import { Lock, ShieldCheck } from "lucide-react";

export function PrivacyNetworkDiagram({ lang = "en" }) {
  const [unlocked, setUnlocked] = useState(false);
  const isHi = lang === "hi";

  return (
    <div className="sl-topo-panel" aria-label="Privacy-First Architecture Diagram">
      <div className="sl-topo-topbar">
        <span className="sl-mono" style={{ fontSize: "0.7rem", fontWeight: 700, letterSpacing: "0.1em" }}>
          {isHi
            ? "डेटा दृश्यता प्रोटोकॉल // एक्सेस कंट्रोल"
            : "DATA VISIBILITY PROTOCOL // DEMO STATE"}
        </span>

        <div style={{ display: "inline-flex", border: "1px solid var(--sl-slate)" }}>
          <button
            type="button"
            onClick={() => setUnlocked(false)}
            className="sl-mono"
            style={{
              padding: "5px 10px",
              fontSize: "0.66rem",
              fontWeight: 700,
              border: 0,
              cursor: "pointer",
              background: !unlocked ? "#F2F0E8" : "transparent",
              color: !unlocked ? "#141D26" : "#A8B6AA",
            }}
          >
            {isHi ? "डिफ़ॉल्ट: निजी" : "DEFAULT: PRIVATE"}
          </button>
          <button
            type="button"
            onClick={() => setUnlocked(true)}
            className="sl-mono"
            style={{
              padding: "5px 10px",
              fontSize: "0.66rem",
              fontWeight: 700,
              border: 0,
              cursor: "pointer",
              background: unlocked ? "#E16F3D" : "transparent",
              color: unlocked ? "#FFFFFF" : "#A8B6AA",
            }}
          >
            {isHi ? "मैच स्वीकृत" : "MATCH ACCEPTED"}
          </button>
        </div>
      </div>

      <div style={{ padding: "20px 16px", backgroundColor: "#141D26" }}>
        <svg
          viewBox="0 0 560 228"
          role="img"
          aria-label="Privacy architecture diagram showing Node A Requester and Node B Holder with masked data until match acceptance"
          style={{ display: "block", width: "100%", height: "auto" }}
        >
          {/* Node A — Requester */}
          <g transform="translate(16, 26)">
            <rect width="178" height="172" fill="#28343E" stroke="#A8B6AA" strokeOpacity="0.4" strokeWidth="1.2" />
            <rect width="178" height="28" fill="#0F161D" />
            <text x="12" y="18" className="sl-mono" fontSize="9.5" fontWeight="700" fill="#F2F0E8">
              NODE A — REQUESTER
            </text>
            <text x="12" y="52" fontSize="12" fontWeight="700" fill="#F2F0E8">
              Bharat Gears — Unit B
            </text>
            <text x="12" y="74" className="sl-mono" fontSize="9.5" fill="#E16F3D">
              NEED: SKF 6205-2RS × 1
            </text>
            <line x1="12" y1="88" x2="166" y2="88" stroke="#A8B6AA" strokeOpacity="0.25" />
            <text x="12" y="108" className="sl-mono" fontSize="9" fill="#F2F0E8" fillOpacity={unlocked ? 0.95 : 0.68}>
              {unlocked ? "GPS: 18.6298, 73.8412" : "GPS: MASKED (ZONE E)"}
            </text>
            <text x="12" y="128" className="sl-mono" fontSize="9" fill="#F2F0E8" fillOpacity={unlocked ? 0.95 : 0.68}>
              {unlocked ? "TEL: +91 98230 44120" : "PHONE: HIDDEN"}
            </text>
            <text x="12" y="148" className="sl-mono" fontSize="9" fill="#A8B6AA">
              INVENTORY: PRIVATE
            </text>
          </g>

          {/* Center Controlled Channel */}
          <g>
            <line
              x1="194"
              y1="112"
              x2="366"
              y2="112"
              className={unlocked ? "sl-route-animated" : ""}
              stroke={unlocked ? "#E16F3D" : "#A8B6AA"}
              strokeOpacity={unlocked ? 1 : 0.3}
              strokeWidth={unlocked ? 2.4 : 1.4}
              strokeDasharray={unlocked ? "6 6" : "4 5"}
            />
            <rect
              x="222"
              y="90"
              width="116"
              height="44"
              rx="2"
              fill={unlocked ? "#E16F3D" : "#141D26"}
              stroke={unlocked ? "#E16F3D" : "#A8B6AA"}
              strokeOpacity={unlocked ? 1 : 0.45}
            />
            <text
              x="280"
              y="109"
              textAnchor="middle"
              className="sl-mono"
              fontSize="8.5"
              fontWeight="700"
              fill={unlocked ? "#FFFFFF" : "#A8B6AA"}
            >
              {unlocked ? "CONTROLLED LINK" : "ZERO PUBLIC PINS"}
            </text>
            <text
              x="280"
              y="125"
              textAnchor="middle"
              className="sl-mono"
              fontSize="9.5"
              fontWeight="700"
              fill={unlocked ? "#FFFFFF" : "#F2F0E8"}
            >
              {unlocked ? "CODE: 4829 · ACTIVE" : "SEALED LEDGER"}
            </text>
          </g>

          {/* Node B — Holder */}
          <g transform="translate(366, 26)">
            <rect
              width="178"
              height="172"
              fill="#28343E"
              stroke={unlocked ? "#E16F3D" : "#A8B6AA"}
              strokeOpacity={unlocked ? 1 : 0.4}
              strokeWidth="1.2"
            />
            <rect width="178" height="28" fill={unlocked ? "#E16F3D" : "#A8B6AA"} />
            <text
              x="12"
              y="18"
              className="sl-mono"
              fontSize="9.5"
              fontWeight="700"
              fill={unlocked ? "#FFFFFF" : "#141D26"}
            >
              NODE B — HOLDER
            </text>
            <text x="12" y="52" fontSize="12" fontWeight="700" fill="#F2F0E8">
              {unlocked ? "Apex Precision — Unit D" : "Verified Holder #D"}
            </text>
            <text x="12" y="74" className="sl-mono" fontSize="9.5" fill="#A8B6AA">
              {unlocked ? "FAG 6205-2RS · 8 MIN" : "PART: MATCHED (~8 MIN)"}
            </text>
            <line x1="12" y1="88" x2="166" y2="88" stroke="#A8B6AA" strokeOpacity="0.25" />
            <text x="12" y="108" className="sl-mono" fontSize="9" fill="#F2F0E8" fillOpacity={unlocked ? 0.95 : 0.68}>
              {unlocked ? "GATE: Plot C-22, Sec 7" : "GATE ADDRESS: SEALED"}
            </text>
            <text x="12" y="128" className="sl-mono" fontSize="9" fill="#F2F0E8" fillOpacity={unlocked ? 0.95 : 0.68}>
              {unlocked ? "TEL: +91 98231 11902" : "PHONE: HIDDEN"}
            </text>
            <text x="12" y="148" className="sl-mono" fontSize="9" fill="#A8B6AA">
              {unlocked ? "STOCK: 3 PCS LOCKED" : "STOCK COUNT: HIDDEN"}
            </text>
          </g>
        </svg>
      </div>

      <div className="sl-topo-legend" style={{ justifyContent: "space-between", alignItems: "center" }}>
        <span style={{ display: "inline-flex", alignItems: "center", gap: "8px", color: "#F2F0E8" }}>
          {unlocked ? (
            <ShieldCheck size={14} color="#E16F3D" />
          ) : (
            <Lock size={14} color="#A8B6AA" />
          )}
          {unlocked
            ? isHi
              ? "स्वीकृति के बाद केवल दोनों यूनिट्स के बीच गेट पता और 4-अंकीय कोड साझा होता है।"
              : "Illustrative accepted state: gate address and 4-digit pickup code unlock strictly between matched units."
            : isHi
              ? "डिफ़ॉल्ट रूप से किसी भी यूनिट का स्टॉक रजिस्टर या सटीक स्थान सार्वजनिक नहीं होता।"
              : "Default state: coordinates, inventory registers, phone numbers, and stock counts remain private."}
        </span>
      </div>
    </div>
  );
}

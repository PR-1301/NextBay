import { useCountUp } from "../../hooks/useCountUp";
import { useISTClock } from "../../hooks/useISTClock";

export function StatCard({
  icon: Icon,
  label,
  value,
  suffix,
  sub,
  accent = "#2864C5",
  chart,
  delay = 0,
  decimals = 0,
  active = true,
}) {
  const counted = useCountUp(value, active, 1150);
  const shown = decimals ? (active ? value.toFixed(decimals) : (0).toFixed(decimals)) : counted;
  return (
    <article
      className="stat-card"
      style={{
        "--accent": accent,
        opacity: active ? 1 : 0,
        transform: active ? "translateY(0)" : "translateY(20px)",
        transition: `opacity 0.7s cubic-bezier(0.16, 1, 0.3, 1) ${delay}ms, transform 0.7s cubic-bezier(0.16, 1, 0.3, 1) ${delay}ms, box-shadow 0.3s cubic-bezier(0.16, 1, 0.3, 1)`,
        animation: "none",
      }}
    >
      <header className="stat-card__head">
        <span className="stat-card__icon" aria-hidden="true">
          {Icon && <Icon size={16} strokeWidth={2} />}
        </span>
        <span className="stat-card__label">{label}</span>
      </header>
      <div className="stat-card__body">
        <div>
          <div className="stat-card__value">
            {shown}
            {suffix && <span className="stat-card__suffix">{suffix}</span>}
          </div>
          {sub && <div className="stat-card__sub">{sub}</div>}
        </div>
        {chart && <div className="stat-card__chart">{chart}</div>}
      </div>
    </article>
  );
}

export function RingGauge({ value, max = 100, color = "#23B8A4", size = 46, stroke = 5, active = true }) {
  const r = (size - stroke) / 2;
  const c = 2 * Math.PI * r;
  const k = Math.max(0, Math.min(1, value / max));
  const targetOffset = active ? c * (1 - k) : c;
  return (
    <svg width={size} height={size} viewBox={`0 0 ${size} ${size}`} className="ring-gauge" aria-hidden="true">
      <circle cx={size / 2} cy={size / 2} r={r} fill="none" stroke="currentColor" strokeOpacity="0.12" strokeWidth={stroke} />
      <circle
        cx={size / 2}
        cy={size / 2}
        r={r}
        fill="none"
        stroke={color}
        strokeWidth={stroke}
        strokeLinecap="round"
        strokeDasharray={c}
        strokeDashoffset={targetOffset}
        transform={`rotate(-90 ${size / 2} ${size / 2})`}
        style={{
          transition: active ? "stroke-dashoffset 1.15s cubic-bezier(0.16, 1, 0.3, 1) 120ms" : "none",
        }}
      />
    </svg>
  );
}

/** Small vertical bars; animate cleanly from 0 height when active turns true. */
export function MiniBars({ values, colors, height = 38, width = 64, title, active = true }) {
  const max = Math.max(1, ...values);
  const bw = width / values.length;
  return (
    <svg width={width} height={height} viewBox={`0 0 ${width} ${height}`} className="mini-bars" role="img" aria-label={title}>
      {values.map((v, i) => {
        const h = Math.max(3, (v / max) * (height - 2));
        return (
          <rect
            key={i}
            x={i * bw + bw * 0.18}
            y={height - h}
            width={bw * 0.64}
            height={h}
            rx={2}
            fill={Array.isArray(colors) ? colors[i % colors.length] : colors}
            style={{
              transformBox: "fill-box",
              transformOrigin: "bottom",
              transform: active ? "scaleY(1)" : "scaleY(0)",
              transition: active ? `transform 0.85s cubic-bezier(0.16, 1, 0.3, 1) ${i * 75}ms` : "none",
            }}
          />
        );
      })}
    </svg>
  );
}

export function LiveClock({ className = "" }) {
  const time = useISTClock();
  return (
    <span className={`live-clock ${className}`} aria-live="off">
      {time.split("").map((ch, i) => (
        <span key={i} className={ch === ":" ? "live-clock__sep" : "live-clock__digit"}>
          {ch}
        </span>
      ))}
    </span>
  );
}

export function SectionHeading({ eyebrow, title, highlight, body, align = "left" }) {
  return (
    <div className={`section-heading section-heading--${align}`}>
      {eyebrow && <div className="eyebrow">{eyebrow}</div>}
      <h2 className="display-2">
        {title} {highlight && <span className="hl">{highlight}</span>}
      </h2>
      {body && <p className="lede">{body}</p>}
    </div>
  );
}

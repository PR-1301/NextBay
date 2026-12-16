import { useNavigate } from "react-router-dom";
import { AlertTriangle, ArrowRight, BellRing, CheckCircle2, Clock3, ShieldCheck } from "lucide-react";
import { useClusterData } from "../components/dashboard/useClusterData";
import { useApp } from "../context/useApp";

const TONES = {
  danger: { icon: AlertTriangle, color: "#EF5A5A" },
  warning: { icon: Clock3, color: "#F28C28" },
  success: { icon: CheckCircle2, color: "#3FA873" },
  info: { icon: ShieldCheck, color: "#2f8fd0" },
};

export function NotificationsPage() {
  const { t } = useApp();
  const navigate = useNavigate();
  const { alerts } = useClusterData();
  const d = t.dash;
  const rank = { danger: 0, warning: 1 };
  const sorted = [...alerts].sort((a, b) => (rank[a.tone] ?? 2) - (rank[b.tone] ?? 2));

  return (
    <div className="notifs">
      <header className="notifs__head">
        <h1 className="font-display">{d.nav.notifications}</h1>
        {sorted.length > 0 && <span className="notifs__count">{sorted.length}</span>}
      </header>
      {sorted.length === 0 ? (
        <div className="notif-empty glass-panel">
          <span>
            <BellRing size={28} />
          </span>
          <p>{d.nav.noNotifications}</p>
        </div>
      ) : (
        <ul className="notifs__list">
          {sorted.map((a) => {
            const { icon: Icon, color } = TONES[a.tone] || TONES.info;
            return (
              <li key={a.id} className="notif glass-panel" style={{ "--c": color }}>
                <button type="button" onClick={() => a.to && navigate(a.to)}>
                  <span className="notif__icon">
                    <Icon size={19} />
                  </span>
                  <span className="notif__body">
                    <b>{a.title}</b>
                    {(a.meta || a.sub) && <small>{[a.meta, a.sub].filter(Boolean).join(" · ")}</small>}
                  </span>
                  <ArrowRight size={17} className="notif__go" />
                </button>
              </li>
            );
          })}
        </ul>
      )}
    </div>
  );
}

import { useMemo } from "react";
import { useApp } from "../../context/useApp";
import { fmt, minutesAgo } from "../../lib/format";
import { useNow } from "../../hooks/useNow";
import { useCity } from "../city/cityContext";

const NO_UNITS = [];

/**
 * Derives everything the dashboard shows from the app's existing state —
 * no extra or invented figures. Returns alerts, an activity feed and KPIs.
 */
export function useClusterData() {
  const app = useApp();
  const city = useCity();
  const { t, user, holders, stock, loans, incomingAlerts, activeRequest, waveState, activeHandover, clusterStats } = app;
  const d = t.dash;
  const units = city?.units || NO_UNITS;
  const now = useNow();

  return useMemo(() => {
    const isFactory = user?.role === "factory";

    // ---------------- alerts / notifications
    const alerts = [];
    {
      incomingAlerts
        .filter((a) => a.status === "pending")
        .forEach((a) =>
          alerts.push({
            id: a.id,
            tone: "danger",
            title: fmt(d.ops.incoming, { unit: a.requesterUnit, part: a.neededPart }),
            meta: a.distanceKm === "—" ? a.urgency : `${a.urgency} · ${a.distanceKm} km`,
            sub: a.matchType === "Live" ? fmt(d.ops.neededFor, { machine: a.yourStockMatch }) : fmt(d.ops.yourMatch, { stock: a.yourStockMatch }),
            to: "/app/requests",
          })
        );
    }
    if (waveState?.winningHolder && !activeHandover) {
      alerts.push({
        id: "wave-winner",
        tone: "success",
        title: fmt(d.ops.winner, { unit: waveState.winningHolder.unitName }),
        meta: waveState.winningHolder.partListed,
        to: "/app/line-down",
      });
    }
    if (activeHandover && activeHandover.status !== "line_running") {
      alerts.push({
        id: "handover",
        tone: "info",
        title: fmt(d.ops.handover, { code: activeHandover.pickupCode || "••••", part: activeHandover.partName }),
        meta: activeHandover.holder.unitName,
        to: "/app/handover",
      });
    }
    loans.forEach((l) => {
      if (l.status === "Overdue") {
        alerts.push({
          id: `loan-${l.id}`,
          tone: "danger",
          title: fmt(l.type === "sell" ? d.ops.overduePay : d.ops.overdue, { part: l.partName, unit: l.otherUnit }),
          meta: `${Math.abs(l.daysLeft)}d`,
          to: "/app/loans",
        });
      } else if (l.status === "Due soon") {
        alerts.push({
          id: `loan-${l.id}`,
          tone: "warning",
          title: fmt(l.type === "sell" ? d.ops.duePay : d.ops.dueSoon, { part: l.partName, d: l.daysLeft }),
          meta: l.otherUnit,
          to: "/app/loans",
        });
      }
    });

    // ---------------- activity feed (most recent first)
    const activity = [];
    const ago = (ts) => {
      const m = minutesAgo(ts, now);
      return m < 1 ? d.ops.justNow : fmt(d.ops.minAgo, { n: m });
    };
    if (activeHandover?.status === "line_running" && !["no", "other"].includes(activeHandover.partFit)) {
      activity.push({ id: "a-run", tone: "success", text: fmt(d.ops.actRunning, { min: activeHandover.downtimeMin }), when: d.ops.justNow });
    }
    if (activeHandover?.status === "handed_over") {
      activity.push({ id: "a-hand", tone: "info", text: d.ops.actHandedOver, when: d.ops.justNow });
    }
    if (activeHandover) {
      activity.push({ id: "a-code", tone: "info", text: fmt(d.ops.actHandover, { part: activeHandover.partName }), when: activeHandover.holder.unitName });
    }
    if (waveState?.winningHolder) {
      activity.push({ id: "a-yes", tone: "success", text: fmt(d.ops.actYes, { unit: waveState.winningHolder.unitName }), when: waveState.winningHolder.partListed });
    }
    if (waveState?.active) {
      activity.push({
        id: "a-wave",
        tone: "accent",
        text: fmt(d.ops.actWave, { n: waveState.waveNumber, count: Object.keys(waveState.statuses).length }),
        when: activeRequest ? ago(activeRequest.startedAt) : "",
      });
    }
    if (activeRequest) {
      activity.push({
        id: "a-down",
        tone: "danger",
        text: fmt(d.ops.actLineDown, { part: activeRequest.rawQuery, qty: activeRequest.quantity, machine: activeRequest.machine ? ` (${activeRequest.machine})` : "" }),
        when: ago(activeRequest.startedAt),
      });
    }
    incomingAlerts.forEach((a) =>
      activity.push({ id: `a-${a.id}`, tone: "warning", text: fmt(d.ops.actIncoming, { unit: a.requesterUnit, part: a.neededPart }), when: a.urgency })
    );
    loans.forEach((l) =>
      activity.push({
        id: `a-${l.id}`,
        tone: l.direction === "borrowed" ? "accent" : "teal",
        text: fmt(l.direction === "borrowed" ? d.ops.actLoanBorrowed : d.ops.actLoanLent, { part: l.partName, unit: l.otherUnit }),
        when: l.dateIssued,
      })
    );

    // ---------------- KPIs
    const sharedItems = stock.filter((s) => s.shared).length;
    const wardsCovered = new Set(units.map((u) => u.ward?.id).filter(Boolean)).size;
    const openHolders = holders.filter((h) => h.isOpen).length;
    const openLoans = loans.filter((l) => l.status !== "Settled");
    const exposure = openLoans.reduce((s, l) => s + (l.agreedPrice || 0) * (l.quantity || 1), 0);
    const pendingRequests = incomingAlerts.filter((a) => a.status === "pending").length;

    return {
      isFactory,
      alerts,
      activity,
      kpis: {
        ...clusterStats,
        credits: user?.unit?.credits ?? 0,
        trust: user?.unit?.trustScore ?? 0,
        sharedItems,
        totalItems: stock.length,
        unitsOnMap: units.length,
        wardsCovered,
        openHolders,
        totalHolders: holders.length,
        openLoans: openLoans.length,
        exposure,
        pendingRequests,
        borrowed: loans.filter((l) => l.direction === "borrowed").length,
        lent: loans.filter((l) => l.direction === "lent").length,
      },
    };
  }, [user, holders, stock, loans, incomingAlerts, activeRequest, waveState, activeHandover, clusterStats, units, d, now]);
}

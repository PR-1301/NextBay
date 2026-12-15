import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEMO_UNITS,
  INITIAL_INCOMING_ALERTS,
  INITIAL_LOANS,
  INITIAL_STOCK,
  MOCK_HOLDERS,
} from "../data/mockData";
import { translations } from "../data/translations";
import { api, clearLegacyAuthTokens, connectEvents } from "../lib/api";
import { AppContext } from "./useApp";

function formatRelTime(isoOrDate) {
  if (!isoOrDate) return "Just now";
  const ms = Date.now() - new Date(isoOrDate).getTime();
  const min = Math.max(0, Math.floor(ms / 60000));
  if (min < 1) return "Just now";
  if (min < 60) return `${min} min ago`;
  const hrs = Math.floor(min / 60);
  if (hrs < 24) return `${hrs}h ago`;
  const days = Math.floor(hrs / 24);
  return `${days} day${days === 1 ? "" : "s"} ago`;
}

function toClientUser(authPayload) {
  const { user, unit } = authPayload;
  const role = unit.unitType === "dealer" ? "dealer" : "factory";
  return {
    id: user.id,
    name: user.name,
    phone: unit.phone || "",
    role,
    unit: {
      ...unit,
      role,
      contactPerson: user.name,
    },
  };
}

function normalizeStockItem(s) {
  const daysAgo = s.updatedAt
    ? Math.max(0, Math.floor((Date.now() - new Date(s.updatedAt).getTime()) / 86400000))
    : 0;
  return {
    ...s,
    lastUpdated: s.updatedAt ? formatRelTime(s.updatedAt) : s.lastUpdated || "Just now",
    daysAgo,
  };
}

function normalizeBackendHolder(h) {
  const matchType = h.tierLabel === "Substitute" ? "Possible substitute" : h.tierLabel || "Equivalent";
  return {
    id: h.unitId,
    stockId: h.stockId,
    unitId: h.unitId,
    unitName: h.unitName || h.companyName,
    role: h.unitType === "dealer" ? "dealer" : "factory",
    unitType: h.unitType,
    lat: h.lat,
    lng: h.lng,
    address: h.address || "",
    phone: h.phone || "",
    distanceKm: h.distanceKm ?? 1.5,
    travelMin: h.etaMin ?? 8,
    handoverMin: 5,
    matchType,
    partListed: h.partListed,
    partCode: h.partCode,
    quantity: h.quantityAvailable ?? 1,
    updatedLabel: h.updatedAt ? `Updated ${formatRelTime(h.updatedAt)}` : "Recently updated",
    a_i: Math.min(1, (h.quantityAvailable || 1) / 5),
    m_i: h.tier === 1 ? 1.0 : h.tier === 2 ? 0.85 : 0.5,
    r_i: Number(((h.trustScore || 80) / 100).toFixed(2)),
    replyBadge: h.hasTelegram ? "Telegram connected" : "App / phone alert",
    hasTelegram: Boolean(h.hasTelegram),
    isOpen: true,
    score: Number(((h.score || 50) / 100).toFixed(3)),
    defaultTerms:
      h.unitType === "dealer"
        ? { type: "sell", price: 520, deliveryNote: "Counter pickup" }
        : { type: "lend", returnDays: 7, fallbackPrice: 480 },
  };
}

function normalizeIncomingAlert(a) {
  const statusMap = {
    sent: "new",
    seen: "new",
    yes: "yes",
    partial: "partial",
    no: "no",
    expired: "no",
  };
  let offeredTerms = null;
  if (a.offered_terms) {
    if (a.offered_terms.type === "sell" && a.offered_terms.price) {
      offeredTerms = `₹${a.offered_terms.price}`;
    } else if (a.offered_terms.type === "lend" && a.offered_terms.returnDays) {
      offeredTerms = `${a.offered_terms.returnDays}d`;
    }
  }
  return {
    id: a.id,
    requestId: a.request_id,
    requesterUnit: a.requester_company || a.requester_unit,
    distanceKm: 1.5,
    partName: a.raw_query,
    quantity: a.quantity || 1,
    receivedAgo: formatRelTime(a.created_at),
    status: statusMap[a.status] || "new",
    offeredTerms,
  };
}

function normalizeLoan(l) {
  const statusMap = {
    open: "Open",
    due_soon: "Due soon",
    overdue: "Overdue",
    settled: "Settled",
  };
  let daysLeft = 0;
  if (l.due_date) {
    daysLeft = Math.ceil((new Date(l.due_date).getTime() - Date.now()) / 86400000);
  }
  return {
    id: l.id,
    direction: l.direction || "borrowed",
    partName: l.part_name || l.partName || "Spare Part",
    otherUnit: l.other_unit_name || l.otherUnit || "Cluster Unit",
    quantity: l.quantity || 1,
    type: l.type,
    daysLeft,
    status: statusMap[l.status] || "Open",
    agreedPrice: l.agreed_price ?? 0,
    lendingFee: l.lending_fee ?? 0,
    dateIssued: formatRelTime(l.created_at),
  };
}

function normalizeHandover(h, fallbackHolder = null) {
  const terms = h.terms || { type: "lend", returnDays: 7, fallbackPrice: 480 };
  return {
    id: h.id,
    requestId: h.request_id,
    holder: fallbackHolder || {
      id: h.winning_holder_id,
      unitName: h.holder_unit_name || h.holder_company || "Supplier Unit",
      address: h.holder_address || "",
      phone: h.holder_phone || "",
      travelMin: 8,
    },
    partName: h.part_name || "Spare Part",
    quantity: h.quantity || 1,
    terms,
    pickupCode: h.pickupCode || h.pickup_code || "----",
    status: h.status,
    startedAt: h.request_started_at ? new Date(h.request_started_at).getTime() : Date.now(),
    wrongAttempts: h.wrong_attempts || 0,
    downtimeMin: h.downtime_min ?? null,
    costSaved: h.cost_saved ?? null,
  };
}

export function AppProvider({ children }) {
  const [lang, setLang] = useState("en");
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem("junction-theme");
      if (saved === "light" || saved === "dark") return saved;
    } catch {
      /* storage unavailable */
    }
    return "light";
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    try {
      localStorage.setItem("junction-theme", theme);
    } catch {
      /* storage unavailable */
    }
  }, [theme]);

  const toggleTheme = () => setTheme((v) => (v === "light" ? "dark" : "light"));

  const [user, setUser] = useState(null);
  const [authMode, setAuthMode] = useState("demo"); // 'live' | 'demo'
  const [stock, setStock] = useState(INITIAL_STOCK);
  const [loans, setLoans] = useState(INITIAL_LOANS);
  const [incomingAlerts, setIncomingAlerts] = useState(INITIAL_INCOMING_ALERTS);
  const [telegramInfo, setTelegramInfo] = useState({ botUsername: null, deepLink: null, connected: false });

  // Active emergency request lifecycle
  const [activeRequest, setActiveRequest] = useState(null);
  const [waveState, setWaveState] = useState({
    active: false,
    waveNumber: 1,
    countdownSec: 300,
    statuses: {}, // holderId -> 'Sent' | 'Seen' | 'Yes' | 'No' | 'Partial'
    winningHolder: null,
  });

  // Active handover / pickup code lifecycle
  const [activeHandover, setActiveHandover] = useState(null);
  const [clusterStats, setClusterStats] = useState({
    breakdownsSolved: 47,
    medianDowntimeMin: 18,
    clusterFillRate: 89,
  });

  const sseCleanupRef = useRef(null);
  const t = translations[lang];

  const refreshTelegramLink = useCallback(async () => {
    if (authMode !== "live") return null;
    try {
      const info = await api.getTelegramLink();
      setTelegramInfo(info);
      return info;
    } catch {
      return null;
    }
  }, [authMode]);

  const syncClusterData = useCallback(async (clusterId) => {
    try {
      const [stockRes, loansRes, alertsRes, handoversRes, metricsRes, tgRes] =
        await Promise.allSettled([
          api.getStock(),
          api.getLoans("all"),
          api.getIncomingAlerts(),
          api.getHandovers(),
          api.getClusterMetrics(clusterId),
          api.getTelegramLink(),
        ]);

      if (stockRes.status === "fulfilled" && Array.isArray(stockRes.value?.items)) {
        setStock(stockRes.value.items.map(normalizeStockItem));
      }
      if (loansRes.status === "fulfilled" && Array.isArray(loansRes.value?.loans)) {
        setLoans(loansRes.value.loans.map(normalizeLoan));
      }
      if (alertsRes.status === "fulfilled" && Array.isArray(alertsRes.value?.alerts)) {
        setIncomingAlerts(alertsRes.value.alerts.map(normalizeIncomingAlert));
      }
      if (handoversRes.status === "fulfilled" && Array.isArray(handoversRes.value?.handovers)) {
        const active = handoversRes.value.handovers.find((h) => h.status !== "line_running");
        if (active) setActiveHandover(normalizeHandover(active));
      }
      if (metricsRes.status === "fulfilled" && metricsRes.value?.kpis) {
        setClusterStats(metricsRes.value.kpis);
      }
      if (tgRes.status === "fulfilled" && tgRes.value) {
        setTelegramInfo(tgRes.value);
      }
    } catch {
      /* keep fallback state */
    }
  }, []);

  // Restore HttpOnly session on mount
  useEffect(() => {
    clearLegacyAuthTokens();
    let cancelled = false;
    (async () => {
      try {
        const me = await api.getMe();
        if (cancelled || !me?.user) return;
        const clientUser = toClientUser(me);
        setUser(clientUser);
        setAuthMode("live");
        syncClusterData(clientUser.unit?.clusterId);
      } catch {
        /* no active cookie session */
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [syncClusterData]);

  // Subscribe to SSE real-time events when authenticated in live mode
  useEffect(() => {
    if (sseCleanupRef.current) {
      sseCleanupRef.current();
      sseCleanupRef.current = null;
    }
    if (authMode !== "live" || !user) return;

    const close = connectEvents({
      "wave:updated": (data) => {
        const label =
          data.status === "yes"
            ? "Yes"
            : data.status === "partial"
              ? "Partial"
              : data.status === "no"
                ? "No"
                : data.status === "seen"
                  ? "Seen"
                  : "Sent";
        setWaveState((prev) => {
          const nextStatuses = { ...prev.statuses, [data.holderUnitId]: label };
          let winningHolder = prev.winningHolder;
          if (label === "Yes" && activeRequest?.holders) {
            winningHolder =
              activeRequest.holders.find((h) => h.id === data.holderUnitId) || prev.winningHolder;
          }
          return { ...prev, statuses: nextStatuses, winningHolder };
        });
      },
      "alert:incoming": () => {
        api
          .getIncomingAlerts()
          .then((res) => {
            if (Array.isArray(res?.alerts)) {
              setIncomingAlerts(res.alerts.map(normalizeIncomingAlert));
            }
          })
          .catch(() => {});
      },
    });
    sseCleanupRef.current = close;

    return () => {
      close();
      sseCleanupRef.current = null;
    };
  }, [authMode, user, activeRequest]);

  const login = async ({ username, password, rememberMe = true }) => {
    const res = await api.login({ username, password, rememberMe });
    const clientUser = toClientUser(res);
    setUser(clientUser);
    setAuthMode("live");
    await syncClusterData(clientUser.unit?.clusterId);
    return clientUser;
  };

  const signup = async (payload) => {
    const res = await api.signup(payload);
    const clientUser = toClientUser(res);
    setUser(clientUser);
    setAuthMode("live");
    await syncClusterData(clientUser.unit?.clusterId);
    return clientUser;
  };

  const loginAsDemo = async (role = "factory", customUnit = null) => {
    if (customUnit) {
      try {
        const res = await api.signup({
          companyName: customUnit.name,
          unitName: customUnit.name,
          unitType: customUnit.role || role,
          contactName: customUnit.contactPerson || "Supervisor",
          address: customUnit.address || "",
          phone: customUnit.phone || "",
          lat: customUnit.lat ?? null,
          lng: customUnit.lng ?? null,
          machines: customUnit.machines || [],
        });
        const clientUser = toClientUser(res);
        setUser(clientUser);
        setAuthMode("live");
        await syncClusterData(clientUser.unit?.clusterId);
        return clientUser;
      } catch {
        // Fallback to local demo state if server is offline
      }
      const baseUnit = customUnit;
      setAuthMode("demo");
      setUser({
        name: baseUnit.contactPerson,
        phone: baseUnit.phone,
        role: baseUnit.role,
        unit: baseUnit,
      });
      return;
    }

    try {
      const res = await api.demoLogin({ unitType: role });
      const clientUser = toClientUser(res);
      setUser(clientUser);
      setAuthMode("live");
      await syncClusterData(clientUser.unit?.clusterId);
      return clientUser;
    } catch {
      const baseUnit = DEMO_UNITS[role];
      setAuthMode("demo");
      setUser({
        name: baseUnit.contactPerson,
        phone: baseUnit.phone,
        role: baseUnit.role,
        unit: baseUnit,
      });
    }
  };

  const switchRole = () => {
    if (!user) return;
    const nextRole = user.role === "factory" ? "dealer" : "factory";
    loginAsDemo(nextRole);
  };

  const logout = async () => {
    try {
      if (authMode === "live") await api.logout();
    } catch {
      /* ignore */
    }
    setUser(null);
    setAuthMode("demo");
    setActiveRequest(null);
    setActiveHandover(null);
  };

  const saveScannedStock = async (newItems) => {
    if (authMode === "live") {
      try {
        const res = await api.createStock({ items: newItems });
        if (Array.isArray(res?.items)) {
          const normalized = res.items.map(normalizeStockItem);
          setStock((prev) => [...normalized, ...prev]);
          return normalized;
        }
      } catch {
        /* fallback */
      }
    }
    setStock((prev) => [...newItems, ...prev]);
    return newItems;
  };

  const startLineDown = async ({ rawQuery, partKey, quantity, machine }) => {
    if (authMode === "live") {
      try {
        const res = await api.createRequest({ rawQuery, partKey, quantity, machine });
        const holders = (res.holders || []).map(normalizeBackendHolder);
        const req = {
          id: res.request.id,
          requesterId: res.request.requester_unit_id,
          rawQuery: res.request.raw_query,
          partKey: res.request.normalized_part_key,
          quantity: res.request.quantity,
          machine: res.request.machine_name,
          startedAt: new Date(res.request.started_at).getTime(),
          status: res.request.status,
          ownStockMatch: res.ownStockMatch,
          holders: holders.length > 0 ? holders : MOCK_HOLDERS,
        };
        setActiveRequest(req);
        setWaveState({
          active: false,
          waveNumber: 1,
          countdownSec: 300,
          statuses: {},
          winningHolder: null,
        });
        return req;
      } catch {
        /* fallback to mock */
      }
    }

    const req = {
      id: `req-${Date.now()}`,
      requesterId: user?.unit?.id || null,
      rawQuery,
      partKey,
      quantity,
      machine,
      startedAt: Date.now(),
      status: "matched",
      holders: MOCK_HOLDERS,
    };
    setActiveRequest(req);
    setWaveState({
      active: false,
      waveNumber: 1,
      countdownSec: 300,
      statuses: {},
      winningHolder: null,
    });
    return req;
  };

  const launchWaveAlerts = async (selectedIds) => {
    const initialStatuses = {};
    selectedIds.forEach((id) => {
      initialStatuses[id] = "Sent";
    });
    setWaveState({
      active: true,
      waveNumber: 1,
      countdownSec: 300,
      statuses: initialStatuses,
      winningHolder: null,
    });

    if (authMode === "live" && activeRequest?.id && !String(activeRequest.id).startsWith("req-17")) {
      try {
        await api.dispatchWave(activeRequest.id, { waveNumber: 1, holderIds: selectedIds });
        return;
      } catch {
        /* fallback to demo timer */
      }
    }

    setTimeout(() => {
      setWaveState((prev) => {
        const next = { ...prev.statuses };
        selectedIds.forEach((id) => {
          if (next[id] === "Sent") next[id] = "Seen";
        });
        return { ...prev, statuses: next };
      });
    }, 1200);
  };

  const simulateHolderYes = (holderId) => {
    const poolHolders = activeRequest?.holders || MOCK_HOLDERS;
    const holder = poolHolders.find((h) => h.id === holderId) || poolHolders[0];
    setWaveState((prev) => ({
      ...prev,
      statuses: { ...prev.statuses, [holder.id]: "Yes" },
      winningHolder: holder,
    }));
  };

  const acceptOffer = async (holder) => {
    if (authMode === "live" && activeRequest?.id && !String(activeRequest.id).startsWith("req-17")) {
      try {
        const res = await api.acceptOffer(activeRequest.id, {
          holderUnitId: holder.unitId || holder.id,
          stockId: holder.stockId,
          partName: holder.partListed,
          terms: holder.defaultTerms,
        });
        if (res?.handover) {
          setActiveHandover(normalizeHandover(res.handover, holder));
          return;
        }
      } catch {
        /* fallback */
      }
    }

    const code = String(Math.floor(1000 + Math.random() * 9000));
    setActiveHandover({
      id: `hnd-${Date.now()}`,
      holder,
      partName: holder.partListed,
      quantity: activeRequest?.quantity || 1,
      terms: holder.defaultTerms,
      pickupCode: code,
      status: "awaiting_pickup",
      startedAt: activeRequest?.startedAt || Date.now() - 38 * 60000,
      wrongAttempts: 0,
      downtimeMin: null,
    });
  };

  const verifyPickupCode = async (enteredCode) => {
    if (!activeHandover) return { ok: false, reason: "No active handover" };

    if (authMode === "live" && !String(activeHandover.id).startsWith("hnd-17")) {
      try {
        const res = await api.verifyHandover(activeHandover.id, enteredCode);
        if (res?.ok) {
          setActiveHandover((prev) => ({ ...prev, status: "handed_over" }));
          return { ok: true };
        }
      } catch (err) {
        const attempts = activeHandover.wrongAttempts + 1;
        setActiveHandover((prev) => ({ ...prev, wrongAttempts: attempts }));
        return { ok: false, attempts, reason: err.message };
      }
    }

    if (enteredCode === activeHandover.pickupCode) {
      setActiveHandover((prev) => ({ ...prev, status: "handed_over" }));
      return { ok: true };
    }
    const attempts = activeHandover.wrongAttempts + 1;
    setActiveHandover((prev) => ({ ...prev, wrongAttempts: attempts }));
    return { ok: false, attempts };
  };

  const markLineRunning = async (solvedWithSpareLink = true) => {
    if (!activeHandover) return;

    if (authMode === "live" && !String(activeHandover.id).startsWith("hnd-17")) {
      try {
        const res = await api.completeHandover(activeHandover.id, solvedWithSpareLink);
        if (res?.handover) {
          setActiveHandover((prev) => ({
            ...prev,
            status: "line_running",
            downtimeMin: res.handover.downtime_min,
            costSaved: res.handover.cost_saved,
            solvedWithSpareLink,
          }));
          await syncClusterData(user?.unit?.clusterId);
          return;
        }
      } catch {
        /* fallback */
      }
    }

    const elapsedMin = Math.max(
      12,
      Math.round((Date.now() - activeHandover.startedAt) / 60000)
    );
    setActiveHandover((prev) => ({
      ...prev,
      status: "line_running",
      downtimeMin: elapsedMin,
      solvedWithSpareLink,
    }));

    if (solvedWithSpareLink) {
      setClusterStats((prev) => ({
        ...prev,
        breakdownsSolved: prev.breakdownsSolved + 1,
      }));
      setLoans((prev) => [
        {
          id: `loan-${Date.now()}`,
          direction: "borrowed",
          partName: activeHandover.partName,
          otherUnit: activeHandover.holder.unitName,
          quantity: activeHandover.quantity,
          type: activeHandover.terms.type,
          daysLeft: activeHandover.terms.returnDays || 0,
          status: activeHandover.terms.type === "sell" ? "Settled" : "Open",
          agreedPrice: activeHandover.terms.price || activeHandover.terms.fallbackPrice || 480,
          lendingFee: activeHandover.terms.type === "lend" ? 40 : 0,
          dateIssued: "Just now",
        },
        ...prev,
      ]);
    }
  };

  const respondToIncomingAlert = async (alertId, payload) => {
    if (authMode === "live") {
      try {
        await api.respondToAlert(alertId, payload);
      } catch {
        /* optimistic local update */
      }
    }
  };

  const returnLoan = async (loanId) => {
    if (authMode === "live") {
      try {
        await api.returnLoan(loanId);
      } catch {
        /* fallback */
      }
    }
  };

  const settleLoan = async (loanId, payload = {}) => {
    if (authMode === "live") {
      try {
        await api.settleLoan(loanId, payload);
      } catch {
        /* fallback */
      }
    }
  };

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        theme,
        toggleTheme,
        t,
        user,
        authMode,
        login,
        signup,
        loginAsDemo,
        switchRole,
        logout,
        stock,
        setStock,
        saveScannedStock,
        loans,
        setLoans,
        returnLoan,
        settleLoan,
        incomingAlerts,
        setIncomingAlerts,
        respondToIncomingAlert,
        activeRequest,
        startLineDown,
        waveState,
        launchWaveAlerts,
        simulateHolderYes,
        activeHandover,
        acceptOffer,
        verifyPickupCode,
        markLineRunning,
        clusterStats,
        telegramInfo,
        refreshTelegramLink,
        syncClusterData,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

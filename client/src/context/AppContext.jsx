import { useCallback, useEffect, useRef, useState } from "react";
import {
  DEMO_DEALERS,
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
  if (!authPayload?.user?.id || !authPayload?.unit?.id) {
    throw new Error("Invalid authentication response from server.");
  }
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
  const statusMap = { sent: "pending", seen: "pending" };
  const status = statusMap[a.status] || a.status;
  const terms = a.offered_terms;
  let offeredTerms = "";
  if (terms?.type === "sell") offeredTerms = `₹${terms.price ?? 0}`;
  else if (terms?.type === "lend") offeredTerms = `${terms.returnDays ?? 7}d`;
  else if (status === "partial") offeredTerms = "Partial";
  else if (status === "no") offeredTerms = "No";

  return {
    id: a.id,
    requestId: a.request_id,
    wave: a.wave_number || 1,
    status,
    rawStatus: a.status,
    requesterUnit: a.requester_unit || a.requester_company || "Cluster Unit",
    distanceKm: a.distance_km ?? "—",
    neededPart: a.raw_query,
    neededQty: a.quantity || 1,
    yourStockMatch: a.machine_name ? `For ${a.machine_name}` : "Shared cluster match",
    matchType: "Live",
    urgency: `Line Down ${formatRelTime(a.started_at || a.created_at)}`,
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
  let daysLeft = l.daysLeft;
  if (daysLeft === undefined || daysLeft === null) {
    daysLeft = l.dueDate || l.due_date
      ? Math.ceil((new Date(l.dueDate || l.due_date).getTime() - Date.now()) / 86400000)
      : 0;
  }
  return {
    id: l.id,
    handoverId: l.handoverId,
    direction: l.direction || "borrowed",
    partName: l.partName || l.part_name || "Spare Part",
    otherUnit: l.otherUnit || l.other_unit_name || "Partner Unit",
    quantity: l.quantity || 1,
    type: l.type,
    daysLeft,
    status: statusMap[l.status] || l.status || "Open",
    agreedPrice: l.agreedPrice ?? l.agreed_price ?? 0,
    lendingFee: l.lendingFee ?? l.lending_fee ?? 0,
    dateIssued: formatRelTime(l.dateIssued || l.created_at),
  };
}

function normalizeHandover(h, existingHolder = null, explicitPickupCode = null) {
  return {
    id: h.id,
    requestId: h.requestId || h.request_id,
    holder: h.holderUnit
      ? {
          id: h.holderUnit.id,
          unitName: h.holderUnit.name || h.holderUnit.companyName,
          address: h.holderUnit.address || "",
          phone: h.holderUnit.phone || "",
          lat: h.holderUnit.lat,
          lng: h.holderUnit.lng,
          travelMin: existingHolder?.travelMin ?? 8,
        }
      : existingHolder || {
          id: h.winning_holder_id,
          unitName: h.holder_unit_name || h.holder_company || "Supplier Unit",
          address: h.holder_address || "",
          phone: h.holder_phone || "",
          travelMin: 8,
        },
    partName: h.partName || h.part_name || "Spare Part",
    quantity: h.quantity || 1,
    terms: h.terms || { type: "lend", returnDays: 7, fallbackPrice: 480 },
    pickupCode: explicitPickupCode || h.pickupCode || h.pickup_code || "Sent to Telegram",
    hasPlaintextCode: Boolean(explicitPickupCode || h.pickupCode),
    status: h.status,
    startedAt: h.createdAt ? new Date(h.createdAt).getTime() : Date.now(),
    wrongAttempts: h.wrongAttempts ?? h.wrong_attempts ?? 0,
    downtimeMin: h.downtimeMin ?? h.downtime_min ?? null,
    costSaved: h.costSaved ?? h.cost_saved ?? null,
  };
}

const WAVE_STATUS_LABELS = {
  sent: "Sent",
  seen: "Seen",
  yes: "Yes",
  partial: "Partial",
  no: "No",
  expired: "Expired",
};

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
  const [authBooting, setAuthBooting] = useState(true);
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
  const activeReqRef = useRef(activeRequest);
  useEffect(() => {
    activeReqRef.current = activeRequest;
  }, [activeRequest]);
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
        const list = handoversRes.value.handovers;
        const current = list.find((h) => h.status !== "line_running") || null;
        setActiveHandover((prev) => {
          if (!current) return prev?.status === "line_running" ? prev : null;
          const keepCode = prev?.id === current.id && prev?.hasPlaintextCode ? prev.pickupCode : null;
          return normalizeHandover(current, prev?.holder, keepCode);
        });
      }
      if (metricsRes.status === "fulfilled" && metricsRes.value) {
        const m = metricsRes.value;
        if (m.kpis) setClusterStats(m.kpis);
        if (m.unitSummary) {
          setUser((prev) =>
            prev
              ? {
                  ...prev,
                  unit: {
                    ...prev.unit,
                    credits: m.unitSummary.credits ?? prev.unit.credits,
                    trustScore: m.unitSummary.trust_score ?? prev.unit.trustScore,
                  },
                }
              : prev
          );
        }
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
      } finally {
        if (!cancelled) setAuthBooting(false);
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

    const clusterId = user?.unit?.clusterId;
    const close = connectEvents({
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
      "wave:dispatched": (ev) => {
        if (!ev) return;
        setWaveState((prev) => {
          const nextStatuses = { ...prev.statuses };
          (ev.alerts || []).forEach((a) => {
            nextStatuses[a.holder_unit_id] = WAVE_STATUS_LABELS[a.status] || "Sent";
          });
          return {
            ...prev,
            active: true,
            waveNumber: ev.waveNumber || prev.waveNumber,
            statuses: nextStatuses,
          };
        });
      },
      "wave:updated": (data) => {
        if (!data) return;
        const label = WAVE_STATUS_LABELS[data.status] || data.status || "Sent";
        setWaveState((prev) => {
          const nextStatuses = { ...prev.statuses, [data.holderUnitId]: label };
          let winningHolder = prev.winningHolder;
          if (data.status === "yes") {
            const found = activeReqRef.current?.holders?.find(
              (h) => h.id === data.holderUnitId || h.unitId === data.holderUnitId
            );
            if (found) {
              winningHolder = data.offeredTerms ? { ...found, defaultTerms: data.offeredTerms } : found;
            }
          }
          return { ...prev, statuses: nextStatuses, winningHolder };
        });
      },
      "handover:created": (ev) => {
        if (ev?.handover) {
          setActiveHandover(normalizeHandover(ev.handover, null, ev.pickupCode || null));
        }
        syncClusterData(clusterId);
      },
      "handover:verified": (ev) => {
        if (ev?.handover) {
          setActiveHandover((prev) =>
            normalizeHandover(
              ev.handover,
              prev?.holder,
              prev?.hasPlaintextCode ? prev.pickupCode : null
            )
          );
        }
      },
      "handover:completed": (ev) => {
        if (ev?.handover) {
          setActiveHandover((prev) =>
            normalizeHandover(
              ev.handover,
              prev?.holder,
              prev?.hasPlaintextCode ? prev.pickupCode : null
            )
          );
        }
        syncClusterData(clusterId);
      },
      "loan:created": () => syncClusterData(clusterId),
      "loan:updated": () => syncClusterData(clusterId),
      "loan:reminder": () => syncClusterData(clusterId),
    });
    sseCleanupRef.current = close;

    return () => {
      close();
      sseCleanupRef.current = null;
    };
  }, [authMode, user, syncClusterData]);

  const resetSessionWorkflows = useCallback(() => {
    setActiveRequest(null);
    setActiveHandover(null);
    setWaveState({
      active: false,
      waveNumber: 1,
      countdownSec: 300,
      statuses: {},
      winningHolder: null,
    });
  }, []);

  const login = async ({ username, password, rememberMe = true }) => {
    const res = await api.login({ username, password, rememberMe });
    const clientUser = toClientUser(res);
    resetSessionWorkflows();
    setUser(clientUser);
    setAuthMode("live");
    await syncClusterData(clientUser.unit?.clusterId);
    return clientUser;
  };

  const signup = async (payload) => {
    const res = await api.signup(payload);
    const clientUser = toClientUser(res);
    resetSessionWorkflows();
    setUser(clientUser);
    setAuthMode("live");
    await syncClusterData(clientUser.unit?.clusterId);
    return clientUser;
  };

  const loginAsDemo = async (role = "factory", customUnit = null, unitId = null) => {
    resetSessionWorkflows();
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

    const resolvedUnitId = unitId || (role === "factory" ? "unit-b" : undefined);
    try {
      const res = await api.demoLogin(resolvedUnitId ? { unitId: resolvedUnitId } : { unitType: role });
      const clientUser = toClientUser(res);
      setUser(clientUser);
      setAuthMode("live");
      await syncClusterData(clientUser.unit?.clusterId);
      return clientUser;
    } catch {
      const baseUnit =
        (resolvedUnitId && DEMO_DEALERS.find((d) => d.id === resolvedUnitId)) ||
        DEMO_UNITS[role];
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
    clearLegacyAuthTokens();
    try {
      if (authMode === "live") await api.logout();
    } catch {
      /* ignore */
    }
    setUser(null);
    setAuthMode("demo");
    setActiveRequest(null);
    setActiveHandover(null);
    setTelegramInfo({ botUsername: null, deepLink: null, connected: false });
  };

  const saveScannedStock = async (newItems) => {
    if (authMode === "live") {
      const res = await api.createStock({ items: newItems });
      const normalized = (res?.items || []).map(normalizeStockItem);
      setStock((prev) => [...normalized, ...prev]);
      return normalized;
    }
    setStock((prev) => [...newItems, ...prev]);
    return newItems;
  };

  const startLineDown = async ({ rawQuery, partKey, quantity, machine }) => {
    if (authMode === "live") {
      const res = await api.createRequest({ rawQuery, partKey, quantity, machine });
      const holders = (res.holders || []).map(normalizeBackendHolder);
      const req = {
        id: res.request.id,
        requesterId: res.request.requester_unit_id,
        rawQuery: res.request.raw_query,
        partKey: res.request.normalized_part_key || partKey,
        quantity: res.request.quantity,
        machine: res.request.machine_name || machine,
        startedAt: new Date(res.request.started_at).getTime(),
        status: res.request.status,
        ownStockMatch: res.ownStockMatch,
        holders,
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
    }

    const req = {
      id: `req-${Date.now()}`,
      requesterId: user?.unit?.id || null,
      rawQuery,
      partKey: partKey || {
        category: "Bearing",
        code: rawQuery.split(/\s+/)[0] || "6205",
        dimensions: "Standard",
        variant: "",
      },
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

    if (authMode === "live" && activeRequest?.id) {
      await api.dispatchWave(activeRequest.id, { waveNumber: 1, holderIds: selectedIds });
      return;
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
    if (!holder) return;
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
          setActiveHandover(
            normalizeHandover(
              { ...res.handover, pickupCode: res.pickupCode || res.handover.pickupCode },
              holder
            )
          );
          return;
        }
      } catch {
        /* fallback */
      }
    }

    const code = String(Math.floor(1000 + Math.random() * 9000));
    const local = {
      id: `hnd-${Date.now()}`,
      holder,
      partName: holder.partListed,
      quantity: activeRequest?.quantity || 1,
      terms: holder.defaultTerms,
      pickupCode: code,
      hasPlaintextCode: true,
      status: "awaiting_pickup",
      startedAt: activeRequest?.startedAt || Date.now() - 38 * 60000,
      wrongAttempts: 0,
      downtimeMin: null,
    };
    setActiveHandover(local);
    return local;
  };

  const verifyPickupCode = async (enteredCode) => {
    if (!activeHandover) return { ok: false, error: "No active handover" };

    if (authMode === "live") {
      try {
        const res = await api.verifyHandover(activeHandover.id, enteredCode);
        setActiveHandover((prev) =>
          normalizeHandover(
            res.handover,
            prev?.holder,
            prev?.hasPlaintextCode ? prev.pickupCode : null
          )
        );
        return { ok: true };
      } catch (err) {
        const attempts = err.data?.attempts ?? activeHandover.wrongAttempts + 1;
        setActiveHandover((prev) => (prev ? { ...prev, wrongAttempts: attempts } : prev));
        return { ok: false, attempts, locked: err.data?.locked, error: err.message };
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
          setActiveRequest(null);
          setWaveState({
            active: false,
            waveNumber: 1,
            countdownSec: 300,
            statuses: {},
            winningHolder: null,
          });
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
    setActiveRequest(null);
    setWaveState({
      active: false,
      waveNumber: 1,
      countdownSec: 300,
      statuses: {},
      winningHolder: null,
    });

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
      await api.respondToAlert(alertId, payload);
    }
  };

  const returnLoan = async (loanId) => {
    if (authMode === "live") {
      await api.returnLoan(loanId);
      await syncClusterData(user?.unit?.clusterId);
    }
  };

  const settleLoan = async (loanId, payload = {}) => {
    if (authMode === "live") {
      await api.settleLoan(loanId, payload);
      await syncClusterData(user?.unit?.clusterId);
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
        authBooting,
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

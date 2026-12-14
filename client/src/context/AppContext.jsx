import { useCallback, useEffect, useRef, useState } from "react";
import {
  getClusterSeed,
  INITIAL_INCOMING_ALERTS,
  INITIAL_LOANS,
  INITIAL_STOCK,
} from "../data/mockData";
import { translations } from "../data/translations";
import { api, clearLegacyAuthTokens, connectEvents } from "../lib/api";
import { DEFAULT_CLUSTER_ID } from "../lib/geo";
import { AppContext } from "./useApp";

function formatRelTime(isoOrDate) {
  if (!isoOrDate) return "Just now";
  const ms = Date.parse(String(isoOrDate));
  if (!Number.isFinite(ms)) return "Time unavailable";
  const diff = Date.now() - ms;
  const min = Math.max(0, Math.floor(diff / 60000));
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
    isCustom: false,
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
        ? { type: "sell", price: 520 }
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
  return {
    id: l.id,
    handoverId: l.handoverId,
    direction: l.direction,
    partName: l.partName || "Spare Part",
    otherUnit: l.otherUnit || "Partner Unit",
    quantity: l.quantity || 1,
    type: l.type,
    daysLeft: l.daysLeft ?? 0,
    status: statusMap[l.status] || l.status,
    agreedPrice: l.agreedPrice || 0,
    lendingFee: l.lendingFee || 0,
    dateIssued: formatRelTime(l.dateIssued),
  };
}

function normalizeHandover(h, existingHolder = null, explicitPickupCode = null) {
  return {
    id: h.id,
    requestId: h.requestId,
    holder: h.holderUnit
      ? {
          id: h.holderUnit.id,
          unitName: h.holderUnit.name || h.holderUnit.companyName,
          address: h.holderUnit.address || "",
          phone: h.holderUnit.phone || "",
          lat: h.holderUnit.lat,
          lng: h.holderUnit.lng,
        }
      : existingHolder || { unitName: "Supplier Unit", address: "", phone: "" },
    partName: h.partName || "Spare Part",
    quantity: h.quantity || 1,
    terms: h.terms || { type: "lend", returnDays: 7 },
    pickupCode: explicitPickupCode || "Sent to Telegram",
    hasPlaintextCode: Boolean(explicitPickupCode),
    status: h.status,
    startedAt: h.createdAt ? new Date(h.createdAt).getTime() : Date.now(),
    wrongAttempts: h.wrongAttempts || 0,
    downtimeMin: h.downtimeMin,
    costSaved: h.costSaved,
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
  const [introDone, setIntroDone] = useState(false);
  const [clusterId, setClusterIdState] = useState(DEFAULT_CLUSTER_ID);
  const [authMode, setAuthMode] = useState("demo"); // 'live' | 'demo'
  const [authBooting, setAuthBooting] = useState(true);
  const [user, setUser] = useState(null);

  const homeClusterId = user?.unit?.clusterId || DEFAULT_CLUSTER_ID;
  const allowedClusters = Array.isArray(user?.unit?.allowedClusters) && user.unit.allowedClusters.length > 0
    ? user.unit.allowedClusters
    : [homeClusterId];
  const [stock, setStock] = useState(INITIAL_STOCK);
  const [loans, setLoans] = useState(INITIAL_LOANS);
  const [incomingAlerts, setIncomingAlerts] = useState(INITIAL_INCOMING_ALERTS);

  const [activeRequest, setActiveRequest] = useState(null);
  const [waveState, setWaveState] = useState({
    active: false,
    waveNumber: 1,
    countdownSec: 300,
    statuses: {},
    winningHolder: null,
  });

  const [activeHandover, setActiveHandover] = useState(null);
  const [clusterStats, setClusterStats] = useState({
    breakdownsSolved: 47,
    medianDowntimeMin: 18,
    clusterFillRate: 89,
  });
  const [clusterUnits, setClusterUnits] = useState(null);
  const [recentActivity, setRecentActivity] = useState([]);
  const [telegramInfo, setTelegramInfo] = useState({
    botUsername: null,
    deepLink: null,
    connected: false,
  });

  const t = translations[lang];
  const activeReqRef = useRef(activeRequest);
  useEffect(() => {
    activeReqRef.current = activeRequest;
  }, [activeRequest]);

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

  const hydrateLiveData = useCallback(
    async (targetClusterId = DEFAULT_CLUSTER_ID) => {
      const [stockRes, loansRes, alertsRes, handoversRes, metricsRes, tgRes] =
        await Promise.allSettled([
          api.getStock(),
          api.getLoans("all"),
          api.getIncomingAlerts(),
          api.getHandovers(),
          api.getClusterMetrics(targetClusterId),
          api.getTelegramLink(),
        ]);

      if (stockRes.status === "fulfilled") {
        setStock((stockRes.value.items || []).map(normalizeStockItem));
      }
      if (loansRes.status === "fulfilled") {
        setLoans((loansRes.value.loans || []).map(normalizeLoan));
      }
      if (alertsRes.status === "fulfilled") {
        setIncomingAlerts((alertsRes.value.alerts || []).map(normalizeIncomingAlert));
      }
      if (handoversRes.status === "fulfilled") {
        const list = handoversRes.value.handovers || [];
        const current = list.find((h) => h.status !== "line_running") || null;
        setActiveHandover((prev) => {
          if (!current) return prev?.status === "line_running" ? prev : null;
          const keepCode = prev?.id === current.id && prev?.hasPlaintextCode ? prev.pickupCode : null;
          return normalizeHandover(current, prev?.holder, keepCode);
        });
      }
      if (metricsRes.status === "fulfilled") {
        const m = metricsRes.value;
        if (m.kpis) setClusterStats(m.kpis);
        if (Array.isArray(m.units)) setClusterUnits(m.units);
        if (Array.isArray(m.recentActivity)) setRecentActivity(m.recentActivity);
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
      if (tgRes.status === "fulfilled") {
        setTelegramInfo(tgRes.value);
      }
    },
    []
  );

  // Restore HttpOnly cookie session on boot
  useEffect(() => {
    clearLegacyAuthTokens();
    let cancelled = false;
    api
      .getMe()
      .then((me) => {
        if (cancelled) return;
        const nextUser = toClientUser(me);
        const cid = nextUser.unit.clusterId || DEFAULT_CLUSTER_ID;
        setUser(nextUser);
        setClusterIdState(cid);
        setAuthMode("live");
        return hydrateLiveData(cid);
      })
      .catch(() => {
        if (!cancelled) {
          setAuthMode("demo");
        }
      })
      .finally(() => {
        if (!cancelled) setAuthBooting(false);
      });
    return () => {
      cancelled = true;
    };
  }, [hydrateLiveData]);

  // Live SSE subscription when authenticated with backend
  useEffect(() => {
    if (authMode !== "live" || !user) return undefined;

    return connectEvents({
      "alert:incoming": () => {
        api
          .getIncomingAlerts()
          .then((r) => setIncomingAlerts((r.alerts || []).map(normalizeIncomingAlert)))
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
      "wave:updated": (ev) => {
        if (!ev) return;
        const label = WAVE_STATUS_LABELS[ev.status] || ev.status;
        setWaveState((prev) => {
          const nextStatuses = { ...prev.statuses, [ev.holderUnitId]: label };
          let winningHolder = prev.winningHolder;
          if (ev.status === "yes") {
            const found = activeReqRef.current?.holders?.find(
              (h) => h.id === ev.holderUnitId || h.unitId === ev.holderUnitId
            );
            if (found) {
              winningHolder = ev.offeredTerms ? { ...found, defaultTerms: ev.offeredTerms } : found;
            }
          }
          return { ...prev, statuses: nextStatuses, winningHolder };
        });
      },
      "handover:created": (ev) => {
        if (ev?.handover) {
          setActiveHandover(normalizeHandover(ev.handover, null, ev.pickupCode || null));
        }
        hydrateLiveData(clusterId);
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
        hydrateLiveData(clusterId);
      },
      "loan:created": () => hydrateLiveData(clusterId),
      "loan:updated": () => hydrateLiveData(clusterId),
      "loan:reminder": () => hydrateLiveData(clusterId),
    });
  }, [authMode, user, clusterId, hydrateLiveData]);

  const loginWithBackend = async ({ username, password, rememberMe = true }) => {
    const res = await api.login({ username, password, rememberMe });
    const nextUser = toClientUser(res);
    const cid = nextUser.unit.clusterId || DEFAULT_CLUSTER_ID;
    setUser(nextUser);
    setClusterIdState(cid);
    setAuthMode("live");
    await hydrateLiveData(cid);
    return nextUser;
  };

  const signupWithBackend = async (payload) => {
    const res = await api.signup(payload);
    const nextUser = toClientUser(res);
    const cid = nextUser.unit.clusterId || payload.clusterId || DEFAULT_CLUSTER_ID;
    setUser(nextUser);
    setClusterIdState(cid);
    setAuthMode("live");
    await hydrateLiveData(cid);
    return nextUser;
  };

  const loginAsDemo = async (role = "factory", customUnit = null, targetClusterId = null) => {
    const activeCluster = customUnit?.clusterId || targetClusterId || clusterId;
    if (activeCluster !== clusterId) setClusterIdState(activeCluster);
    const seed = getClusterSeed(activeCluster);
    const fallbackUnit = customUnit || seed.demoUnits[role] || seed.demoUnits.factory;

    // Try real backend demo auth first unless custom offline unit was passed
    if (!customUnit) {
      try {
        const unitIdForCluster = seed.demoUnits[role]?.id;
        const res = await api.demoLogin(
          unitIdForCluster ? { unitId: unitIdForCluster } : { unitType: role }
        );
        const nextUser = toClientUser(res);
        const cid = nextUser.unit.clusterId || DEFAULT_CLUSTER_ID;
        setUser(nextUser);
        setClusterIdState(cid);
        setAuthMode("live");
        await hydrateLiveData(cid);
        return nextUser;
      } catch {
        /* backend unavailable; fall back to local Demo Mode */
      }
    }

    setAuthMode("demo");
    setClusterUnits(null);
    setRecentActivity([]);
    setStock(INITIAL_STOCK);
    setLoans(INITIAL_LOANS);
    setIncomingAlerts(INITIAL_INCOMING_ALERTS);
    setUser({
      name: fallbackUnit.contactPerson,
      phone: fallbackUnit.phone,
      role: fallbackUnit.role,
      unit: fallbackUnit,
      isCustom: Boolean(customUnit),
    });
    return fallbackUnit;
  };

  const setClusterId = (nextClusterId) => {
    // Enforce account-based cluster access: do not switch to unauthorized clusters
    if (!allowedClusters.includes(nextClusterId)) {
      return false;
    }
    setClusterIdState(nextClusterId);
    if (authMode === "live") {
      api
        .getClusterMetrics(nextClusterId)
        .then((m) => {
          if (m.kpis) setClusterStats(m.kpis);
          if (Array.isArray(m.units)) setClusterUnits(m.units);
          if (Array.isArray(m.recentActivity)) setRecentActivity(m.recentActivity);
        })
        .catch(() => {});
      return true;
    }

    if (user && !user.isCustom) {
      const seed = getClusterSeed(nextClusterId);
      const nextUnit = seed.demoUnits[user.role] || seed.demoUnits.factory;
      setUser((prev) =>
        prev
          ? {
              ...prev,
              name: nextUnit.contactPerson,
              phone: nextUnit.phone,
              unit: nextUnit,
            }
          : null
      );
    }
    return true;
  };

  const switchRole = async () => {
    if (!user) return;
    const nextRole = user.role === "factory" ? "dealer" : "factory";
    await loginAsDemo(nextRole, null, clusterId);
  };

  const logout = async () => {
    clearLegacyAuthTokens();
    try {
      await api.logout();
    } catch {
      /* ignore network errors on logout */
    }
    setAuthMode("demo");
    setUser(null);
    setActiveRequest(null);
    setActiveHandover(null);
    setClusterUnits(null);
    setTelegramInfo({ botUsername: null, deepLink: null, connected: false });
  };

  // --- Stock Operations ---
  const toggleShareAllStock = async (nextShared) => {
    setStock((prev) => prev.map((item) => ({ ...item, shared: nextShared })));
    if (authMode === "live") {
      try {
        const res = await api.shareAllStock(nextShared);
        setStock((res.items || []).map(normalizeStockItem));
      } catch {
        hydrateLiveData(clusterId);
      }
    }
  };

  const toggleStockItemShare = async (id) => {
    const target = stock.find((s) => s.id === id);
    if (!target) return;
    const next = !target.shared;
    setStock((prev) => prev.map((item) => (item.id === id ? { ...item, shared: next } : item)));
    if (authMode === "live") {
      try {
        const res = await api.updateStock(id, { shared: next });
        setStock((prev) => prev.map((item) => (item.id === id ? normalizeStockItem(res.item) : item)));
      } catch {
        hydrateLiveData(clusterId);
      }
    }
  };

  const adjustStockQty = async (id, delta) => {
    const target = stock.find((s) => s.id === id);
    if (!target) return;
    const nextQty = Math.max(0, target.quantity + delta);
    setStock((prev) =>
      prev.map((item) =>
        item.id === id ? { ...item, quantity: nextQty, lastUpdated: "Just now", daysAgo: 0 } : item
      )
    );
    if (authMode === "live") {
      try {
        const res = await api.updateStock(id, { quantity: nextQty });
        setStock((prev) => prev.map((item) => (item.id === id ? normalizeStockItem(res.item) : item)));
      } catch {
        hydrateLiveData(clusterId);
      }
    }
  };

  const addStockItems = async (items) => {
    if (authMode === "live") {
      const res = await api.createStock({ items });
      const created = (res.items || []).map(normalizeStockItem);
      setStock((prev) => [...created, ...prev]);
      return created;
    }
    const localItems = items.map((row, idx) => ({
      id: `stk-scan-${Date.now()}-${idx}`,
      rawText: row.rawText,
      cleanedName: row.cleanedName,
      partKey: row.partKey,
      quantity: row.quantity,
      unit: row.unit || "pcs",
      lastUpdated: "Just now",
      daysAgo: 0,
      shared: Boolean(row.shared),
    }));
    setStock((prev) => [...localItems, ...prev]);
    return localItems;
  };

  // --- Line Down & Waves ---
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

    const clusterHolders = getClusterSeed(clusterId).holders;
    const req = {
      id: `req-${Date.now()}`,
      requesterId: user?.unit?.id || null,
      rawQuery,
      partKey,
      quantity,
      machine,
      startedAt: Date.now(),
      status: "matched",
      holders: clusterHolders,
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
    const poolHolders = activeRequest?.holders || getClusterSeed(clusterId).holders;
    const holder = poolHolders.find((h) => h.id === holderId) || poolHolders[0];
    if (!holder) return;
    setWaveState((prev) => ({
      ...prev,
      statuses: { ...prev.statuses, [holder.id]: "Yes" },
      winningHolder: holder,
    }));
  };

  const acceptOffer = async (holder) => {
    if (authMode === "live" && activeRequest?.id && holder?.unitId) {
      const res = await api.acceptOffer(activeRequest.id, {
        holderUnitId: holder.unitId,
        stockId: holder.stockId,
        quantity: activeRequest.quantity || 1,
        terms: holder.defaultTerms,
      });
      const normalized = normalizeHandover(res.handover, holder, res.pickupCode);
      setActiveHandover(normalized);
      return normalized;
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
    if (authMode === "live") {
      const res = await api.completeHandover(activeHandover.id, solvedWithSpareLink);
      setActiveHandover((prev) =>
        normalizeHandover(
          res.handover,
          prev?.holder,
          prev?.hasPlaintextCode ? prev.pickupCode : null
        )
      );
      await hydrateLiveData(clusterId);
      return res;
    }

    const elapsedMin = Math.max(12, Math.round((Date.now() - activeHandover.startedAt) / 60000));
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

  // --- Incoming Alerts & Loans ---
  const respondAlert = async (alertId, replyType, offeredTermsObj = null) => {
    const label =
      replyType === "yes"
        ? offeredTermsObj?.type === "sell"
          ? `₹${offeredTermsObj.price}`
          : `${offeredTermsObj?.returnDays || 7}d`
        : replyType === "partial"
          ? "Partial"
          : "No";

    setIncomingAlerts((prev) =>
      prev.map((a) => (a.id === alertId ? { ...a, status: replyType, offeredTerms: label } : a))
    );

    if (authMode === "live") {
      await api.respondToAlert(alertId, {
        status: replyType,
        offeredTerms: offeredTermsObj,
      });
    }
  };

  const markLoanReturned = async (loanId) => {
    setLoans((prev) =>
      prev.map((l) => (l.id === loanId ? { ...l, status: "Settled", daysLeft: 0 } : l))
    );
    if (authMode === "live") {
      await api.returnLoan(loanId);
      await hydrateLiveData(clusterId);
    }
  };

  const settleLoanPayment = async (loanId, payload = {}) => {
    setLoans((prev) =>
      prev.map((l) => (l.id === loanId ? { ...l, status: "Settled", daysLeft: 0 } : l))
    );
    if (authMode === "live") {
      await api.settleLoan(loanId, payload);
      await hydrateLiveData(clusterId);
    }
  };

  return (
    <AppContext.Provider
      value={{
        lang,
        setLang,
        theme,
        toggleTheme,
        introDone,
        setIntroDone,
        t,
        clusterId,
        homeClusterId,
        allowedClusters,
        setClusterId,
        authMode,
        authBooting,
        user,
        loginWithBackend,
        signupWithBackend,
        loginAsDemo,
        switchRole,
        logout,
        stock,
        setStock,
        toggleShareAllStock,
        toggleStockItemShare,
        adjustStockQty,
        addStockItems,
        loans,
        setLoans,
        markLoanReturned,
        settleLoanPayment,
        incomingAlerts,
        setIncomingAlerts,
        respondAlert,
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
        clusterUnits,
        recentActivity,
        telegramInfo,
        refreshTelegramLink,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

import { useCallback, useEffect, useMemo, useState } from "react";
import {
  DEMO_UNITS,
  INITIAL_INCOMING_ALERTS,
  INITIAL_LOANS,
  INITIAL_STOCK,
  MOCK_HOLDERS,
} from "../data/mockData";
import { approvalTranslations } from "../data/approvalTranslations";
import { flowTranslations } from "../data/flowTranslations";
import { translations } from "../data/translations";
import { upgradeTranslations } from "../data/upgradeTranslations";
import { api, apiFor, clearLegacyAuthTokens, connectEvents } from "../lib/api";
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
    isDemo: Boolean(user.isDemo),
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
  return {
    id: h.unitId,
    stockId: h.stockId,
    unitId: h.unitId,
    // An alias such as "Dealer A" until this supplier says yes.
    unitName: h.unitName || h.companyName,
    revealed: Boolean(h.revealed),
    role: h.unitType === "dealer" ? "dealer" : "factory",
    unitType: h.unitType,
    lat: h.lat,
    lng: h.lng,
    mapKey: h.mapKey,
    address: h.address || "",
    phone: h.phone || "",
    distanceKm: h.distanceKm,
    travelMin: h.etaMin,
    handoverMin: 5,
    matchType: h.tierLabel,
    reasons: h.reasons || [],
    link: h.link || null,
    rank: h.rank || null,
    trustBand: h.trustBand || null,
    partListed: h.partListed,
    partCode: h.partCode,
    updatedLabel: h.updatedAt ? `Updated ${formatRelTime(h.updatedAt)}` : "Recently updated",
    hasTelegram: Boolean(h.hasTelegram),
    isOpen: true,
    // Terms are only known once the holder replies.
    defaultTerms: null,
  };
}

function normalizeIncomingAlert(a) {
  const open = ["open", "matched"].includes(a.request_status);
  let status = a.status;
  if (status === "sent" || status === "seen") status = open ? "pending" : "expired";
  const terms = a.offered_terms;
  let offeredTerms = "";
  if (terms?.type === "sell" && terms.price) offeredTerms = `₹${terms.price}`;
  else if (terms?.type === "lend") offeredTerms = `${terms.returnDays ?? 7}d`;
  if (status === "partial" && terms?.quantity) offeredTerms = `${terms.quantity} pcs`;

  return {
    id: a.id,
    requestId: a.request_id,
    wave: a.wave_number || 1,
    status,
    canChange: open && status === "no",
    unlisted: a.kind === "ask",
    yourPart: a.your_part || null,
    yourTier: a.your_tier || null,
    reasons: a.reasons || [],
    requesterUnit: a.requester_unit || a.requester_company || "Cluster Unit",
    distanceKm: a.distance_km ?? "—",
    neededPart: a.raw_query,
    neededQty: a.quantity || 1,
    yourStockMatch: a.machine_name || "—",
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
    direction: l.direction || "borrowed",
    partName: l.partName || "Spare Part",
    otherUnit: l.otherUnit || "Partner Unit",
    quantity: l.quantity || 1,
    type: l.type,
    daysLeft: l.daysLeft ?? 0,
    status: statusMap[l.status] || l.status || "Open",
    agreedPrice: l.agreedPrice ?? 0,
    lendingFee: l.lendingFee ?? 0,
    dateIssued: formatRelTime(l.dateIssued),
    dispute: l.dispute || null,
  };
}

function normalizeHandover(h, myUnitId) {
  return {
    id: h.id,
    requestId: h.requestId,
    role: h.winningHolderId === myUnitId ? "holder" : "requester",
    holder: {
      id: h.winningHolderId,
      unitName: h.holderUnit?.name || h.holderUnit?.companyName || "Supplier Unit",
      address: h.holderUnit?.address || "",
      phone: h.holderUnit?.phone || "",
      lat: h.holderUnit?.lat,
      lng: h.holderUnit?.lng,
    },
    requester: {
      unitName: h.requesterUnit?.name || h.requesterUnit?.companyName || "Requesting Unit",
      phone: h.requesterUnit?.phone || "",
    },
    partName: h.partName || "Spare Part",
    quantity: h.quantity || 1,
    terms: h.terms || {},
    status: h.status,
    startedAt: h.createdAt ? new Date(h.createdAt).getTime() : Date.now(),
    wrongAttempts: h.wrongAttempts ?? 0,
    downtimeMin: h.downtimeMin ?? null,
    costSaved: h.costSaved ?? null,
    usualWaitMin: h.usualWaitMin ?? null,
    partFit: h.partFit ?? null,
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

const EMPTY_WAVE = {
  active: false,
  waveNumber: 1,
  expiresAt: null,
  statuses: {}, // holder unit id -> 'Sent' | 'Seen' | 'Yes' | 'No' | 'Partial'
  responses: [], // offers the requester can accept (Yes / Partial)
  winningHolder: null,
  stage: "matching", // 'matching' | 'asking' | 'exhausted'
  asked: 0,
  askedUnlisted: 0,
};

function buildLiveWave(alerts, holders, waveExpiresAt, stage) {
  if (!alerts?.length) return { ...EMPTY_WAVE, stage: stage || "matching" };
  const statuses = {};
  const responses = [];
  alerts.forEach((a) => {
    statuses[a.holder_unit_id] = WAVE_STATUS_LABELS[a.status] || a.status;
    if (a.status !== "yes" && a.status !== "partial") return;
    const match = holders.find((h) => h.id === a.holder_unit_id);
    responses.push({
      alertId: a.id,
      status: a.status,
      terms: a.offered_terms || null,
      id: a.holder_unit_id,
      unitName: match?.unitName || a.unit_name || a.company_name,
      partListed: match?.partListed || "",
    });
  });
  responses.sort((a, b) => (a.status === "yes" ? 0 : 1) - (b.status === "yes" ? 0 : 1));
  return {
    active: true,
    waveNumber: Math.max(...alerts.map((a) => a.wave_number || 1)),
    expiresAt: waveExpiresAt ? new Date(waveExpiresAt).getTime() : null,
    statuses,
    responses,
    winningHolder: responses[0] || null,
    stage: stage || "asking",
    asked: alerts.length,
    askedUnlisted: alerts.filter((a) => a.kind === "ask").length,
  };
}

const EMPTY_STATS = { breakdownsSolved: 0, medianDowntimeMin: null, clusterFillRate: null };

export function AppProvider({ children }) {
  const [lang, setLang] = useState(() => {
    try {
      return localStorage.getItem("nextbay-lang") === "hi" ? "hi" : "en";
    } catch {
      return "en";
    }
  });
  useEffect(() => {
    document.documentElement.lang = lang;
    try {
      localStorage.setItem("nextbay-lang", lang);
    } catch {
      /* storage unavailable */
    }
  }, [lang]);
  const [theme, setTheme] = useState(() => {
    try {
      const saved = localStorage.getItem("junction-theme") || localStorage.getItem("nextbay-site-theme");
      if (saved === "light" || saved === "dark") return saved;
    } catch {
      /* storage unavailable */
    }
    return "light";
  });

  useEffect(() => {
    document.documentElement.dataset.theme = theme;
    document.documentElement.style.colorScheme = theme;
    try {
      localStorage.setItem("junction-theme", theme);
    } catch {
      /* storage unavailable */
    }
  }, [theme]);

  const toggleTheme = () => setTheme((v) => (v === "light" ? "dark" : "light"));

  const t = useMemo(() => ({ ...translations[lang], flow: flowTranslations[lang], approval: approvalTranslations[lang], up: upgradeTranslations[lang] }), [lang]);

  const [user, setUser] = useState(null);
  // 'live' talks to the backend and nothing else. 'demo' is the offline sample app and never
  // talks to the backend. A failed live call is shown as an error, never replaced by mock data.
  const [authMode, setAuthMode] = useState("live");
  const [authBooting, setAuthBooting] = useState(true);
  const [stock, setStock] = useState([]);
  const [loans, setLoans] = useState([]);
  const [incomingAlerts, setIncomingAlerts] = useState([]);
  const [networkUnits, setNetworkUnits] = useState([]);
  const [telegramInfo, setTelegramInfo] = useState({ botUsername: null, deepLink: null, connected: false });
  const [clusterStats, setClusterStats] = useState(EMPTY_STATS);

  const [activeRequest, setActiveRequest] = useState(null);
  const [waveState, setWaveState] = useState(EMPTY_WAVE);

  const [handovers, setHandovers] = useState([]);
  const [selectedHandoverId, setSelectedHandoverId] = useState(null);
  // Plain pickup codes this browser has been shown. The server only stores a hash.
  const [pickupCodes, setPickupCodes] = useState({});

  const unitId = user?.unit?.id || null;
  const clusterId = user?.unit?.clusterId;
  const isLive = authMode === "live";

  const activeHandover = useMemo(() => {
    const found =
      handovers.find((h) => h.id === selectedHandoverId) ||
      handovers.find((h) => h.status !== "line_running") ||
      null;
    if (!found) return null;
    return { ...found, pickupCode: pickupCodes[found.id] || found.pickupCode || null };
  }, [handovers, selectedHandoverId, pickupCodes]);

  const resetData = useCallback(() => {
    setStock([]);
    setLoans([]);
    setIncomingAlerts([]);
    setNetworkUnits([]);
    setTelegramInfo({ botUsername: null, deepLink: null, connected: false });
    setClusterStats(EMPTY_STATS);
    setActiveRequest(null);
    setWaveState(EMPTY_WAVE);
    setHandovers([]);
    setSelectedHandoverId(null);
    setPickupCodes({});
  }, []);

  const refreshRequest = useCallback(async () => {
    const res = await api.getActiveRequest();
    if (!res?.request) {
      setActiveRequest(null);
      setWaveState(EMPTY_WAVE);
      return null;
    }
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
      understood: res.understood,
      question: res.question,
      nearMisses: res.nearMisses || [],
      farther: res.farther || 0,
      radiusKm: res.radiusKm,
      usualWaitMin: res.request.usual_wait_min,
      holders,
    };
    setActiveRequest(req);
    setWaveState(buildLiveWave(res.alerts, holders, res.waveExpiresAt, res.searchStage));
    return req;
  }, []);

  const refreshTelegramLink = useCallback(async () => {
    if (!isLive) return null;
    try {
      const info = await api.getTelegramLink();
      setTelegramInfo(info);
      return info;
    } catch {
      return null;
    }
  }, [isLive]);

  const syncClusterData = useCallback(
    async (forUnitId, forClusterId) => {
      if (!forUnitId) return;
      const [stockRes, loansRes, alertsRes, handoversRes, metricsRes, networkRes, tgRes] =
        await Promise.allSettled([
          api.getStock(),
          api.getLoans("all"),
          api.getIncomingAlerts(),
          api.getHandovers(),
          api.getClusterMetrics(forClusterId),
          api.getClusterMetrics(),
          api.getTelegramLink(),
          refreshRequest(),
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
        setHandovers(handoversRes.value.handovers.map((h) => normalizeHandover(h, forUnitId)));
      }
      if (networkRes.status === "fulfilled" && Array.isArray(networkRes.value?.units)) {
        setNetworkUnits(networkRes.value.units);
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
    },
    [refreshRequest]
  );

  const sync = useCallback(() => syncClusterData(unitId, clusterId), [syncClusterData, unitId, clusterId]);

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
        if (clientUser.unit.approvalStatus === "approved") {
          syncClusterData(clientUser.unit.id, clientUser.unit.clusterId);
        }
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

  // True once live updates have been down for a few seconds.
  const [liveDown, setLiveDown] = useState(false);

  // Real-time updates. Every event just re-reads the server state, and so does a reconnect.
  useEffect(() => {
    if (!isLive || !unitId || user?.unit?.approvalStatus === "pending" || user?.unit?.approvalStatus === "denied") return;
    // One action can raise several events at once; wait a moment and read the state a single time.
    let timer = null;
    const refetch = () => {
      clearTimeout(timer);
      timer = setTimeout(() => syncClusterData(unitId, clusterId), 250);
    };
    // Show the warning only if the stream stays down; a quick reconnect is not worth a flash.
    let downTimer = null;
    // Events sent while the tab slept or the network was gone are lost, so read the state again.
    const onReturn = () => document.visibilityState === "visible" && refetch();
    document.addEventListener("visibilitychange", onReturn);
    window.addEventListener("online", refetch);
    const disconnect = connectEvents({
      open: () => {
        clearTimeout(downTimer);
        downTimer = null;
        setLiveDown(false);
      },
      error: () => {
        if (!downTimer) downTimer = setTimeout(() => setLiveDown(true), 5000);
      },
      // An ended session also closes the stream; this request brings up the sign-in page then.
      closed: () => api.getMe().catch(() => {}),
      connected: refetch,
      "approval:changed": () => window.dispatchEvent(new CustomEvent("nextbay:approval-changed")),
      "alert:incoming": refetch,
      "wave:dispatched": refetch,
      "wave:updated": refetch,
      "wave:exhausted": refetch,
      "handover:created": refetch,
      "handover:updated": refetch,
      "handover:verified": refetch,
      "handover:completed": refetch,
      "handover:cancelled": refetch,
      "loan:created": refetch,
      "loan:updated": refetch,
      "loan:reminder": refetch,
    });
    return () => {
      clearTimeout(timer);
      clearTimeout(downTimer);
      document.removeEventListener("visibilitychange", onReturn);
      window.removeEventListener("online", refetch);
      disconnect();
      setLiveDown(false);
    };
  }, [isLive, unitId, clusterId, syncClusterData, user?.unit?.approvalStatus]);

  // An expired session returns to the sign-in page; a withdrawn approval returns to the waiting screen.
  useEffect(() => {
    if (!isLive || !unitId) return;
    const onExpired = () => {
      setUser(null);
      resetData();
    };
    const onApprovalChanged = async () => {
      try {
        setUser(toClientUser(await api.getMe()));
      } catch {
        /* the 401 handler covers a dead session */
      }
    };
    window.addEventListener("nextbay:session-expired", onExpired);
    window.addEventListener("nextbay:approval-changed", onApprovalChanged);
    return () => {
      window.removeEventListener("nextbay:session-expired", onExpired);
      window.removeEventListener("nextbay:approval-changed", onApprovalChanged);
    };
  }, [isLive, unitId, resetData]);

  const enterLive = async (authPayload) => {
    const clientUser = toClientUser(authPayload);
    resetData();
    setUser(clientUser);
    setAuthMode("live");
    // A company that is not approved yet cannot read cluster data.
    if (clientUser.unit.approvalStatus === "approved") {
      await syncClusterData(clientUser.unit.id, clientUser.unit.clusterId);
    }
    return clientUser;
  };

  /** Re-reads the account (approval status included). Opens the app once it is approved. */
  const refreshApproval = async () => {
    const me = await api.getMe();
    const clientUser = toClientUser(me);
    setUser(clientUser);
    if (clientUser.unit.approvalStatus === "approved") {
      await syncClusterData(clientUser.unit.id, clientUser.unit.clusterId);
    }
    return clientUser;
  };

  const login = async ({ username, password, rememberMe = true }) => {
    const session = await api.login({ username, password, rememberMe });
    sessionStorage.setItem("nextbay-just-logged-in", "1");
    return enterLive(session);
  };

  const signup = async (payload) => enterLive(await api.signup(payload));

  const loginAsDemo = async (role = "factory") => {
    let res;
    try {
      res = await api.demoLogin(role);
    } catch (err) {
      // Only an unreachable server drops into the offline demo; any other error is shown.
      if (!err.network) throw err;
      const baseUnit = DEMO_UNITS[role];
      resetData();
      setStock(INITIAL_STOCK);
      setLoans(INITIAL_LOANS);
      setIncomingAlerts(INITIAL_INCOMING_ALERTS);
      setAuthMode("demo");
      setUser({
        name: baseUnit.contactPerson,
        isDemo: true,
        phone: baseUnit.phone,
        role: baseUnit.role,
        unit: baseUnit,
      });
      return null;
    }
    return enterLive(res);
  };

  const switchRole = async () => {
    // Switching accounts is a demo convenience; a real account is never signed out by it.
    if (!user?.isDemo) return;
    const other = user.role === "factory" ? "dealer" : "factory";
    if (isLive) await enterLive(await api.demoSwitch(other));
    else await loginAsDemo(other);
  };

  /** Opens the full app as a company of a split-screen demo. */
  const enterDemoCompany = async (token, key) => enterLive(await apiFor(token).demoSwitch(key));

  const logout = async () => {
    clearLegacyAuthTokens();
    try {
      if (isLive) await api.logout();
    } catch {
      /* ignore */
    }
    setUser(null);
    setAuthMode("live");
    resetData();
  };

  const saveScannedStock = async (newItems) => {
    if (isLive) {
      const res = await api.createStock({ items: newItems });
      const normalized = (res?.items || []).map(normalizeStockItem);
      setStock((prev) => [...normalized, ...prev]);
      return normalized;
    }
    setStock((prev) => [...newItems, ...prev]);
    return newItems;
  };

  const deleteStockItem = async (id) => {
    if (isLive) await api.deleteStock(id);
    setStock((prev) => prev.filter((s) => s.id !== id));
  };

  const addStockItem = async (rawText) => {
    if (isLive) return saveScannedStock([{ rawText, shared: false }]);
    return saveScannedStock([
      { id: `stk-local-${Date.now()}`, rawText, cleanedName: rawText, partKey: { category: "General", code: "" }, unit: "pcs", shared: false, lastUpdated: "Just now", daysAgo: 0 },
    ]);
  };

  const startLineDown = async ({ rawQuery, partKey, quantity, machine, usualWaitMin = null }) => {
    if (isLive) {
      if (activeRequest?.id) await api.cancelRequest(activeRequest.id);
      await api.createRequest({ rawQuery, partKey, quantity, machine, usualWaitMin });
      return refreshRequest();
    }

    const req = {
      id: `req-${Date.now()}`,
      requesterId: unitId,
      rawQuery,
      partKey: { category: "Bearing", code: rawQuery.split(/\s+/)[0] || "6205" },
      quantity,
      machine,
      startedAt: Date.now(),
      status: "matched",
      holders: MOCK_HOLDERS,
    };
    setActiveRequest(req);
    setWaveState(EMPTY_WAVE);
    return req;
  };

  const cancelRequest = async () => {
    if (!activeRequest) return;
    if (isLive) await api.cancelRequest(activeRequest.id);
    setActiveRequest(null);
    setWaveState(EMPTY_WAVE);
  };

  /** Without ids NextBay picks who to ask next. */
  const launchWaveAlerts = async (selectedIds = null) => {
    if (!activeRequest) return;
    if (isLive) {
      await api.dispatchWave(activeRequest.id, selectedIds ? { holderIds: selectedIds } : {});
      await refreshRequest();
      return;
    }
    const ids = selectedIds || MOCK_HOLDERS.map((h) => h.id);
    const statuses = Object.fromEntries(ids.map((id) => [id, "Sent"]));
    setWaveState({ ...EMPTY_WAVE, active: true, stage: "asking", asked: ids.length, expiresAt: Date.now() + 300000, statuses });
  };

  const simulateHolderYes = (holderId) => {
    if (isLive) return;
    const holder = MOCK_HOLDERS.find((h) => h.id === holderId) || MOCK_HOLDERS[0];
    const response = {
      alertId: `demo-${holder.id}`,
      status: "yes",
      terms: holder.defaultTerms,
      id: holder.id,
      unitName: holder.unitName,
      partListed: holder.partListed,
    };
    setWaveState((prev) => ({
      ...prev,
      statuses: { ...prev.statuses, [holder.id]: "Yes" },
      responses: [response],
      winningHolder: response,
    }));
  };

  const acceptOffer = async (response) => {
    if (isLive) {
      if (!activeRequest) throw new Error("There is no open request to accept an offer for.");
      const res = await api.acceptOffer(activeRequest.id, { alertId: response.alertId });
      setPickupCodes((prev) => ({ ...prev, [res.handover.id]: res.pickupCode }));
      setSelectedHandoverId(res.handover.id);
      await sync();
      return;
    }

    const holder = MOCK_HOLDERS.find((h) => h.id === response.id) || MOCK_HOLDERS[0];
    const local = {
      id: `hnd-${Date.now()}`,
      role: "requester",
      holder,
      requester: { unitName: user?.unit?.name || "", phone: user?.phone || "" },
      partName: holder.partListed,
      quantity: activeRequest?.quantity || 1,
      terms: holder.defaultTerms,
      pickupCode: String(Math.floor(1000 + Math.random() * 9000)),
      status: "awaiting_pickup",
      startedAt: activeRequest?.startedAt || Date.now() - 38 * 60000,
      wrongAttempts: 0,
      downtimeMin: null,
    };
    setHandovers([local]);
    setSelectedHandoverId(local.id);
  };

  const patchLocalHandover = (id, patch) =>
    setHandovers((prev) => prev.map((h) => (h.id === id ? { ...h, ...patch } : h)));

  const verifyPickupCode = async (enteredCode) => {
    if (!activeHandover) return { ok: false, error: "No active handover" };
    const id = activeHandover.id;

    if (isLive) {
      try {
        await api.verifyHandover(id, enteredCode);
        setSelectedHandoverId(id);
        await sync();
        return { ok: true };
      } catch (err) {
        if (err.data?.attempts !== undefined) patchLocalHandover(id, { wrongAttempts: err.data.attempts });
        return { ok: false, error: err.message };
      }
    }

    if (enteredCode === activeHandover.pickupCode) {
      patchLocalHandover(id, { status: "handed_over" });
      return { ok: true };
    }
    const attempts = activeHandover.wrongAttempts + 1;
    patchLocalHandover(id, { wrongAttempts: attempts });
    return { ok: false, attempts };
  };

  const regeneratePickupCode = async () => {
    if (!activeHandover) return;
    const id = activeHandover.id;
    const code = isLive
      ? (await api.regeneratePickupCode(id)).pickupCode
      : String(Math.floor(1000 + Math.random() * 9000));
    setPickupCodes((prev) => ({ ...prev, [id]: code }));
    patchLocalHandover(id, { wrongAttempts: 0, ...(isLive ? {} : { pickupCode: code }) });
  };

  const cancelHandover = async () => {
    if (!activeHandover) return;
    const id = activeHandover.id;
    if (isLive) await api.cancelHandover(id);
    setSelectedHandoverId(null);
    setHandovers((prev) => prev.filter((h) => h.id !== id));
    if (isLive) await sync();
  };

  const markLineRunning = async (solvedWithNextBay = true, partFit = null) => {
    if (!activeHandover) return;
    const current = activeHandover;

    if (isLive) {
      const res = await api.completeHandover(current.id, solvedWithNextBay, partFit);
      // Keep this handover selected so its downtime summary stays on screen.
      setSelectedHandoverId(current.id);
      patchLocalHandover(current.id, {
        status: "line_running",
        downtimeMin: res.downtimeMin,
        costSaved: res.costSaved,
        partFit: res.handover?.partFit ?? partFit,
        usualWaitMin: res.handover?.usualWaitMin ?? null,
      });
      await sync();
      return;
    }

    const elapsedMin = Math.max(12, Math.round((Date.now() - current.startedAt) / 60000));
    setSelectedHandoverId(current.id);
    patchLocalHandover(current.id, { status: "line_running", downtimeMin: elapsedMin });
    setActiveRequest(null);
    setWaveState(EMPTY_WAVE);
    setClusterStats((prev) => ({ ...prev, breakdownsSolved: prev.breakdownsSolved + 1 }));
    setLoans((prev) => [
      {
        id: `loan-${Date.now()}`,
        direction: "borrowed",
        partName: current.partName,
        otherUnit: current.holder.unitName,
        quantity: current.quantity,
        type: current.terms.type,
        daysLeft: current.terms.returnDays || 0,
        status: "Open",
        agreedPrice: current.terms.price || current.terms.fallbackPrice || 0,
        lendingFee: 0,
        dateIssued: "Just now",
      },
      ...prev,
    ]);
  };

  const respondToIncomingAlert = async (alertId, payload) => {
    if (isLive) {
      try {
        await api.respondToAlert(alertId, payload);
      } finally {
        await sync();
      }
      return;
    }
    const terms = payload.offeredTerms;
    setIncomingAlerts((prev) =>
      prev.map((a) =>
        a.id === alertId
          ? {
              ...a,
              status: payload.status,
              offeredTerms:
                terms?.type === "sell" ? `₹${terms.price}` : terms?.type === "lend" ? `${terms.returnDays}d` : "",
            }
          : a
      )
    );
  };

  const settleLocally = (loanId) =>
    setLoans((prev) => prev.map((l) => (l.id === loanId ? { ...l, status: "Settled", daysLeft: 0 } : l)));

  const returnLoan = async (loanId) => {
    if (!isLive) return settleLocally(loanId);
    await api.returnLoan(loanId);
    await sync();
  };

  const settleLoan = async (loanId, payload = {}) => {
    if (!isLive) return settleLocally(loanId);
    await api.settleLoan(loanId, payload);
    await sync();
  };

  const disputeLoan = async (loanId, reason) => {
    if (!isLive) {
      const dispute = { status: "open", reason, raisedByMe: true, resolution: null, proposedByMe: false };
      setLoans((prev) => prev.map((l) => (l.id === loanId ? { ...l, dispute } : l)));
      return;
    }
    await api.disputeLoan(loanId, reason);
    await sync();
  };

  const proposeSettlement = async (loanId, resolution) => {
    if (!isLive) {
      setLoans((prev) =>
        prev.map((l) => (l.id === loanId ? { ...l, dispute: { ...l.dispute, status: "proposed", resolution, proposedByMe: true } } : l))
      );
      return;
    }
    await api.proposeSettlement(loanId, resolution);
    await sync();
  };

  const acceptSettlement = async (loanId) => {
    if (!isLive) return;
    await api.acceptSettlement(loanId);
    await sync();
  };

  const setTelegramLanguage = async (language) => {
    await api.setAlertLanguage(language);
    setTelegramInfo((prev) => ({ ...prev, language }));
  };

  // Holders shown on the dashboard: sample data offline, the open request's real matches live.
  const holders = useMemo(
    () => (isLive ? activeRequest?.holders || [] : MOCK_HOLDERS),
    [isLive, activeRequest]
  );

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
        liveDown,
        login,
        signup,
        refreshApproval,
        loginAsDemo,
        switchRole,
        enterDemoCompany,
        logout,
        stock,
        setStock,
        saveScannedStock,
        addStockItem,
        deleteStockItem,
        loans,
        returnLoan,
        settleLoan,
        disputeLoan,
        proposeSettlement,
        acceptSettlement,
        setTelegramLanguage,
        incomingAlerts,
        respondToIncomingAlert,
        activeRequest,
        startLineDown,
        cancelRequest,
        waveState,
        launchWaveAlerts,
        simulateHolderYes,
        holders,
        networkUnits,
        handovers,
        activeHandover,
        selectHandover: setSelectedHandoverId,
        acceptOffer,
        verifyPickupCode,
        regeneratePickupCode,
        cancelHandover,
        markLineRunning,
        clusterStats,
        telegramInfo,
        refreshTelegramLink,
        syncClusterData: sync,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

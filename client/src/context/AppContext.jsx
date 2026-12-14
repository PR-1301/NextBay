import { useEffect, useState } from "react";
import {
  getClusterSeed,
  INITIAL_INCOMING_ALERTS,
  INITIAL_LOANS,
  INITIAL_STOCK,
} from "../data/mockData";
import { DEFAULT_CLUSTER_ID } from "../lib/geo";
import { translations } from "../data/translations";
import { AppContext } from "./useApp";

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
  const [user, setUser] = useState(null); // null until logged in, or { role, unit }
  const [stock, setStock] = useState(INITIAL_STOCK);
  const [loans, setLoans] = useState(INITIAL_LOANS);
  const [incomingAlerts, setIncomingAlerts] = useState(INITIAL_INCOMING_ALERTS);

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

  const t = translations[lang];

  const loginAsDemo = (role = "factory", customUnit = null, targetClusterId = null) => {
    const activeCluster = customUnit?.clusterId || targetClusterId || clusterId;
    if (activeCluster !== clusterId) setClusterIdState(activeCluster);
    const seed = getClusterSeed(activeCluster);
    const baseUnit = customUnit || seed.demoUnits[role] || seed.demoUnits.factory;
    setUser({
      name: baseUnit.contactPerson,
      phone: baseUnit.phone,
      role: baseUnit.role,
      unit: baseUnit,
      isCustom: Boolean(customUnit),
    });
  };

  const setClusterId = (nextClusterId) => {
    setClusterIdState(nextClusterId);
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
  };

  const switchRole = () => {
    if (!user) return;
    const nextRole = user.role === "factory" ? "dealer" : "factory";
    loginAsDemo(nextRole, null, clusterId);
  };

  const logout = () => {
    setUser(null);
  };

  const startLineDown = ({ rawQuery, partKey, quantity, machine }) => {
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

  const launchWaveAlerts = (selectedIds) => {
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

    // Simulate realistic holder Seen -> Yes response for demo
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
    const clusterHolders = getClusterSeed(clusterId).holders;
    const holder = clusterHolders.find((h) => h.id === holderId) || clusterHolders[0];
    setWaveState((prev) => ({
      ...prev,
      statuses: { ...prev.statuses, [holder.id]: "Yes" },
      winningHolder: holder,
    }));
  };

  const acceptOffer = (holder) => {
    const code = String(Math.floor(1000 + Math.random() * 9000));
    setActiveHandover({
      id: `hnd-${Date.now()}`,
      holder,
      partName: holder.partListed,
      quantity: activeRequest?.quantity || 1,
      terms: holder.defaultTerms,
      pickupCode: code,
      status: "awaiting_pickup", // awaiting_pickup -> handed_over -> line_running
      startedAt: activeRequest?.startedAt || Date.now() - 38 * 60000,
      wrongAttempts: 0,
      downtimeMin: null,
    });
  };

  const verifyPickupCode = (enteredCode) => {
    if (!activeHandover) return { ok: false, reason: "No active handover" };
    if (enteredCode === activeHandover.pickupCode) {
      setActiveHandover((prev) => ({ ...prev, status: "handed_over" }));
      return { ok: true };
    }
    const attempts = activeHandover.wrongAttempts + 1;
    setActiveHandover((prev) => ({ ...prev, wrongAttempts: attempts }));
    return { ok: false, attempts };
  };

  const markLineRunning = (solvedWithSpareLink = true) => {
    if (!activeHandover) return;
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
        setClusterId,
        user,
        loginAsDemo,
        switchRole,
        logout,
        stock,
        setStock,
        loans,
        setLoans,
        incomingAlerts,
        setIncomingAlerts,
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
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

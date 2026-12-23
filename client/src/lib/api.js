// In dev, requests stay same-origin and Vite proxies them to VITE_API_URL (see vite.config.js).
const API_BASE = import.meta.env?.DEV ? "" : (import.meta.env?.VITE_API_URL || "").replace(/\/$/, "");

export function clearLegacyAuthTokens() {
  try {
    localStorage.removeItem("nextbay-token");
    localStorage.removeItem("nextbay_token");
  } catch {
    /* storage unavailable */
  }
}

function unreachable() {
  const err = new Error("Cannot reach NextBay backend server. Please make sure the server is running.");
  err.network = true;
  return err;
}

async function apiFetch(path, { method = "GET", body, headers = {} } = {}) {
  const isFormData = typeof FormData !== "undefined" && body instanceof FormData;
  const finalHeaders = { ...headers };

  if (!isFormData && body !== undefined && !finalHeaders["Content-Type"]) {
    finalHeaders["Content-Type"] = "application/json";
  }

  let res;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      method,
      credentials: "include",
      headers: finalHeaders,
      body: isFormData ? body : body !== undefined ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw unreachable();
  }

  const text = await res.text();
  let data = null;
  let isJson = false;
  if (text) {
    try {
      data = JSON.parse(text);
      isJson = true;
    } catch {
      data = { error: text };
    }
  }

  if (!res.ok) {
    // A gateway error without a JSON body is the dev proxy telling us the server is down.
    // JSON 5xx responses come from the backend itself and keep their message.
    if (res.status >= 500 && !isJson) {
      throw unreachable();
    }
    // Sign-in and admin calls have their own handling; anything else with 401 means the session ended.
    if (typeof window !== "undefined" && !path.startsWith("/api/admin") && !path.startsWith("/api/auth/login")) {
      if (res.status === 401) window.dispatchEvent(new CustomEvent("nextbay:session-expired"));
      if (res.status === 403 && data?.code === "APPROVAL_REQUIRED") window.dispatchEvent(new CustomEvent("nextbay:approval-changed"));
    }
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }

  if (text && !isJson) {
    throw new Error("Backend server is not connected or returned an invalid response.");
  }

  return data;
}

/**
 * Resizes and compresses a phone photo to max 1600px JPEG before uploading to /api/stock/scan.
 */
export async function compressImageToJpegBase64(file, maxDim = 1600, quality = 0.84) {
  if (!file) throw new Error("No image file provided");
  const bitmapUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error("Could not read selected image"));
      el.src = bitmapUrl;
    });

    const scale = Math.min(1, maxDim / Math.max(img.width || 1, img.height || 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement("canvas");
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext("2d");
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL("image/jpeg", quality);
    const base64 = dataUrl.split(",")[1] || "";
    return { base64, mimeType: "image/jpeg" };
  } finally {
    URL.revokeObjectURL(bitmapUrl);
  }
}

export const api = {
  health: () => apiFetch("/health"),

  // Auth (HttpOnly cookie session)
  login: (payload) => apiFetch("/api/auth/login", { method: "POST", body: payload }),
  signup: (payload) => apiFetch("/api/auth/signup", { method: "POST", body: payload }),
  demoLogin: (payload) => apiFetch("/api/auth/demo", { method: "POST", body: payload }),
  logout: () => apiFetch("/api/auth/logout", { method: "POST" }),
  getMe: () => apiFetch("/api/auth/me"),
  changePassword: (payload) => apiFetch("/api/auth/password", { method: "POST", body: payload }),

  // Company approval
  getVerification: () => apiFetch("/api/auth/verification"),
  uploadVerificationDocument: (file) => {
    const form = new FormData();
    form.append("document", file);
    return apiFetch("/api/auth/verification/document", { method: "POST", body: form });
  },
  resubmitVerification: ({ regType, regNumber, email, file }) => {
    const form = new FormData();
    form.append("regType", regType);
    form.append("regNumber", regNumber);
    if (email) form.append("email", email);
    if (file) form.append("document", file);
    return apiFetch("/api/auth/verification/resubmit", { method: "POST", body: form });
  },

  // Admin (hidden pages, separate cookie)
  adminLogin: (payload) => apiFetch("/api/admin/login", { method: "POST", body: payload }),
  adminLogout: () => apiFetch("/api/admin/logout", { method: "POST" }),
  adminMe: () => apiFetch("/api/admin/me"),
  adminCompanies: ({ status = "", q = "" } = {}) =>
    apiFetch(`/api/admin/companies?status=${encodeURIComponent(status)}&q=${encodeURIComponent(q)}`),
  adminCompany: (id) => apiFetch(`/api/admin/companies/${encodeURIComponent(id)}`),
  adminApprove: (id) => apiFetch(`/api/admin/companies/${encodeURIComponent(id)}/approve`, { method: "POST" }),
  adminDeny: (id, reason) => apiFetch(`/api/admin/companies/${encodeURIComponent(id)}/deny`, { method: "POST", body: { reason } }),

  // Stock
  getStockCatalog: () => apiFetch("/api/stock/catalog"),
  getStock: (q = "") => apiFetch(q ? `/api/stock?q=${encodeURIComponent(q)}` : "/api/stock"),
  createStock: (payload) => apiFetch("/api/stock", { method: "POST", body: payload }),
  updateStock: (id, payload) => apiFetch(`/api/stock/${encodeURIComponent(id)}`, { method: "PATCH", body: payload }),
  deleteStock: (id) => apiFetch(`/api/stock/${encodeURIComponent(id)}`, { method: "DELETE" }),
  shareAllStock: (shared) => apiFetch("/api/stock/share-all", { method: "PATCH", body: { shared } }),
  scanStock: ({ base64, mimeType = "image/jpeg" }) =>
    apiFetch("/api/stock/scan", { method: "POST", body: { imageBase64: base64, mimeType } }),
  importStockFile: (file) => {
    const form = new FormData();
    form.append("file", file);
    return apiFetch("/api/stock/import", { method: "POST", body: form });
  },
  importStockCsvText: (csvText) =>
    apiFetch("/api/stock/import", { method: "POST", body: { csvText } }),

  // Requests & Waves
  createRequest: (payload) => apiFetch("/api/requests", { method: "POST", body: payload }),
  getRequests: () => apiFetch("/api/requests"),
  getActiveRequest: () => apiFetch("/api/requests/active"),
  previewPart: (q) => apiFetch(`/api/requests/preview?q=${encodeURIComponent(q)}`),
  cancelRequest: (id) => apiFetch(`/api/requests/${encodeURIComponent(id)}/cancel`, { method: "POST" }),
  getRequest: (id) => apiFetch(`/api/requests/${encodeURIComponent(id)}`),
  dispatchWave: (requestId, payload) =>
    apiFetch(`/api/requests/${encodeURIComponent(requestId)}/waves`, { method: "POST", body: payload }),
  acceptOffer: (requestId, payload) =>
    apiFetch(`/api/requests/${encodeURIComponent(requestId)}/accept`, { method: "POST", body: payload }),

  // Alerts & Telegram Link
  getTelegramLink: () => apiFetch("/api/alerts/telegram-link"),
  getIncomingAlerts: () => apiFetch("/api/alerts/incoming"),
  respondToAlert: (alertId, payload) =>
    apiFetch(`/api/alerts/${encodeURIComponent(alertId)}/respond`, { method: "POST", body: payload }),

  // Handovers
  getHandovers: () => apiFetch("/api/handovers"),
  verifyHandover: (handoverId, code) =>
    apiFetch(`/api/handovers/${encodeURIComponent(handoverId)}/verify`, { method: "POST", body: { code } }),
  completeHandover: (handoverId, solvedByPart = true) =>
    apiFetch(`/api/handovers/${encodeURIComponent(handoverId)}/complete`, {
      method: "POST",
      body: { solvedByPart },
    }),

  regeneratePickupCode: (handoverId) =>
    apiFetch(`/api/handovers/${encodeURIComponent(handoverId)}/code`, { method: "POST" }),
  cancelHandover: (handoverId) =>
    apiFetch(`/api/handovers/${encodeURIComponent(handoverId)}/cancel`, { method: "POST" }),

  // Loans & Metrics
  disputeLoan: (loanId, reason) =>
    apiFetch(`/api/loans/${encodeURIComponent(loanId)}/dispute`, { method: "POST", body: { reason } }),
  getLoans: (direction = "all") => apiFetch(`/api/loans?direction=${encodeURIComponent(direction)}`),
  returnLoan: (loanId) => apiFetch(`/api/loans/${encodeURIComponent(loanId)}/return`, { method: "POST" }),
  settleLoan: (loanId, payload = {}) =>
    apiFetch(`/api/loans/${encodeURIComponent(loanId)}/settle`, { method: "POST", body: payload }),
  getClusterMetrics: (clusterId = "") =>
    apiFetch(clusterId ? `/api/metrics/cluster?clusterId=${encodeURIComponent(clusterId)}` : "/api/metrics/cluster"),
};

/**
 * Opens an SSE connection to /api/events using the HttpOnly session cookie.
 * Returns a cleanup function.
 */
export function connectEvents(handlers = {}) {
  if (typeof EventSource === "undefined") return () => {};

  const url = `${API_BASE}/api/events`;
  const eventNames = [
    "connected",
    "alert:incoming",
    "wave:dispatched",
    "wave:updated",
    "handover:created",
    "handover:verified",
    "handover:completed",
    "handover:updated",
    "handover:cancelled",
    "loan:created",
    "loan:updated",
    "loan:reminder",
  ];

  let es = null;
  let retry = null;
  let delay = 2000;
  let stopped = false;

  const open = () => {
    es = new EventSource(url, { withCredentials: true });
    eventNames.forEach((name) => {
      es.addEventListener(name, (ev) => {
        try {
          const parsed = ev.data ? JSON.parse(ev.data) : null;
          handlers[name]?.(parsed);
        } catch {
          /* ignore malformed event payload */
        }
      });
    });
    es.onopen = () => {
      delay = 2000;
      handlers.open?.();
    };
    es.onerror = () => {
      handlers.error?.();
      // The browser retries a dropped stream by itself, but gives up for good after an error
      // response (such as a 502 while the server restarts). Start a new stream in that case.
      if (es.readyState === EventSource.CLOSED && !stopped) {
        handlers.closed?.();
        clearTimeout(retry);
        retry = setTimeout(open, delay);
        delay = Math.min(delay * 2, 30000);
      }
    };
  };
  open();

  return () => {
    stopped = true;
    clearTimeout(retry);
    es.close();
  };
}

# SpareLink — Frontend to Backend API Connections

All frontend API calls go through the centralized HTTP/SSE client in [client/src/lib/api.js](file:///run/media/pr/New%20Volume/junction-/client/src/lib/api.js) (using `VITE_API_URL` and `credentials: "include"` for HttpOnly cookie auth), and are consumed by [client/src/context/AppContext.jsx](file:///run/media/pr/New%20Volume/junction-/client/src/context/AppContext.jsx) and [client/src/pages/StockPage.jsx](file:///run/media/pr/New%20Volume/junction-/client/src/pages/StockPage.jsx).

Backend routes are mounted in [server/src/index.js](file:///run/media/pr/New%20Volume/junction-/server/src/index.js) inside `server/src/routes/`.

---

## 1. Auth (`/api/auth`)
- **Frontend:** `api.login`, `api.signup`, `api.demoLogin`, `api.logout`, `api.getMe` in `client/src/lib/api.js` (called from `client/src/context/AppContext.jsx`)
- **Backend:** `server/src/routes/auth.js`
  - `POST /api/auth/login`
  - `POST /api/auth/signup`
  - `POST /api/auth/demo`
  - `POST /api/auth/logout`
  - `GET /api/auth/me`

---

## 2. Stock & Messy-Data Ingestion (`/api/stock`)
- **Frontend:**
  - `api.getStock`, `api.createStock`, `api.updateStock`, `api.deleteStock`, `api.shareAllStock` in `client/src/lib/api.js` (called from `client/src/context/AppContext.jsx` and `client/src/pages/StockPage.jsx`)
  - `api.scanStock` in `client/src/lib/api.js` (called from `client/src/pages/StockPage.jsx`); `api.importStockFile` & `api.importStockCsv` are also exported in `client/src/lib/api.js`
- **Backend:** `server/src/routes/stock.js`
  - `GET /api/stock` (`?q=`)
  - `POST /api/stock`
  - `PATCH /api/stock/share-all`
  - `PATCH /api/stock/:id`
  - `DELETE /api/stock/:id`
  - `POST /api/stock/scan` (Groq Vision OCR)
  - `POST /api/stock/import` (CSV / XLSX parser + Groq text normalization)

---

## 3. Line-Down Requests & Wave Dispatch (`/api/requests`)
- **Frontend:** `api.createRequest`, `api.getRequests`, `api.getRequest`, `api.dispatchWave`, `api.acceptOffer` in `client/src/lib/api.js` (called from `client/src/context/AppContext.jsx`)
- **Backend:**
  - `server/src/routes/requests.js`: `POST /api/requests`, `GET /api/requests`, `GET /api/requests/:id`, `POST /api/requests/:id/waves`, `POST /api/requests/:id/accept`

---

## 4. Incoming Alerts & Telegram Linking (`/api/alerts`)
- **Frontend:** `api.getTelegramLink`, `api.getIncomingAlerts`, `api.respondToAlert` in `client/src/lib/api.js` (called from `client/src/context/AppContext.jsx` and `client/src/pages/DealerRequestsPage.jsx`)
- **Backend:** `server/src/routes/alerts.js`
  - `GET /api/alerts/telegram-link`
  - `GET /api/alerts/incoming`
  - `POST /api/alerts/:id/respond`

---

## 5. Handovers (`/api/handovers`)
- **Frontend:** `api.getHandovers`, `api.verifyHandover`, `api.completeHandover` in `client/src/lib/api.js` (called from `client/src/context/AppContext.jsx`)
- **Backend:** `server/src/routes/handovers.js`
  - `GET /api/handovers`
  - `GET /api/handovers/:id`
  - `POST /api/handovers/:id/verify`
  - `POST /api/handovers/:id/complete`

---

## 6. Loans & Settlement (`/api/loans`)
- **Frontend:** `api.getLoans`, `api.returnLoan`, `api.settleLoan` in `client/src/lib/api.js` (called from `client/src/context/AppContext.jsx` and `client/src/pages/LoansPage.jsx`)
- **Backend:** `server/src/routes/loans.js`
  - `GET /api/loans` (`?direction=`)
  - `POST /api/loans/:id/return`
  - `POST /api/loans/:id/settle`

---

## 7. Cluster Metrics (`/api/metrics`)
- **Frontend:** `api.getClusterMetrics` in `client/src/lib/api.js` (called from `client/src/context/AppContext.jsx`)
- **Backend:** `server/src/routes/metrics.js`
  - `GET /api/metrics/cluster` (`?clusterId=`)

---

## 8. Real-Time Updates (`/api/events`) & Health (`/health`)
- **Frontend SSE:** `EventSource` to `/api/events` in `client/src/lib/api.js`
- **Backend SSE:** `server/src/routes/events.js` (`GET /api/events`)
- **Backend Health:** `server/src/index.js` (`GET /health`)

# SpareLink — Project Progress & Remaining Work

> Last updated: 2026-12-14  
> Reference plan: [server/plan.md](file:///run/media/pr/New%20Volume/junction-/server/plan.md)

---

## Completed Changes (Phases 1 – 6)

### Phase 1: Backend Foundation, Neon Postgres & Auth
- **Express 5 Server & Config:**
  - Updated [server/package.json](file:///run/media/pr/New%20Volume/junction-/server/package.json) with `"type": "module"`, `dev`, `start`, and `db:init` scripts, plus `pg`, `cors`, `dotenv`, `jsonwebtoken`, `multer`, `csv-parse`, and `xlsx`.
  - Created [env.js](file:///run/media/pr/New%20Volume/junction-/server/src/config/env.js) and [index.js](file:///run/media/pr/New%20Volume/junction-/server/src/index.js) with CORS, JSON parsing, `GET /health` DB check, and centralized error handling.
- **Neon Postgres Schema & Seed:**
  - Created [pool.js](file:///run/media/pr/New%20Volume/junction-/server/src/db/pool.js) (`pg.Pool` with SSL support).
  - Created [schema.sql](file:///run/media/pr/New%20Volume/junction-/server/src/db/schema.sql) defining `units`, `users`, `stock_items`, `requests`, `wave_alerts`, `handovers`, and `loans`.
  - Refined `units` and `users` so **every unit can both request and supply parts** (removed `users.role` and role-based permission gating; added `company_name`, non-restrictive `unit_type`, and `telegram_chat_id` on `units`).
  - Created [init.js](file:///run/media/pr/New%20Volume/junction-/server/src/db/init.js) with idempotent schema/migration application and demo seed data (`unit-b`, `unit-dealer-1`, demo users, and sample stock).
- **Lightweight Auth (No Phone/OTP):**
  - Created [middleware/auth.js](file:///run/media/pr/New%20Volume/junction-/server/src/middleware/auth.js) (JWT `signAuthToken`, `requireAuth`).
  - Created [routes/auth.js](file:///run/media/pr/New%20Volume/junction-/server/src/routes/auth.js) (`POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/auth/me`).

### Phase 2: Messy-Data Ingestion & Shared Inventory
- **Part Normalization & Groq Integration:**
  - Created [partNormalizer.js](file:///run/media/pr/New%20Volume/junction-/server/src/services/partNormalizer.js) with deterministic regex/alias rules for Bearings, V-Belts, Contactors, Oil Seals, Sensors, and Valves.
  - Created [groqService.js](file:///run/media/pr/New%20Volume/junction-/server/src/services/groqService.js) using Groq Vision (`qwen/qwen3.8-27b`) for paper register OCR and Groq Text (`openai/gpt-oss-120b`) for batch spreadsheet normalization with deterministic fallback.
- **Stock API (`/api/stock`):**
  - Created [stock.js](file:///run/media/pr/New%20Volume/junction-/server/src/routes/stock.js): `GET /api/stock` (`?q=`), `POST /api/stock` (single/bulk), `PATCH /api/stock/share-all`, `PATCH /api/stock/:id`, `DELETE /api/stock/:id`, `POST /api/stock/scan`, and `POST /api/stock/import` (`.csv` / `.xlsx`).

### Phase 3: 3-Tier Matching, Wave Dispatch & Telegram Bot
- **Matching & Real-Time Events:**
  - Created [matcher.js](file:///run/media/pr/New%20Volume/junction-/server/src/services/matcher.js): checks own stock first, classifies nearby shared stock into **Tier 1 (Exact)**, **Tier 2 (Equivalent)**, and **Tier 3 (Substitute)**, and ranks holders by tier, Haversine distance/ETA, trust score, and stock freshness.
  - Created [eventBus.js](file:///run/media/pr/New%20Volume/junction-/server/src/services/eventBus.js) and [events.js](file:///run/media/pr/New%20Volume/junction-/server/src/routes/events.js) (`GET /api/events` SSE stream).
- **Telegram Bot (`@sparelink_bot`):**
  - Created [telegramBot.js](file:///run/media/pr/New%20Volume/junction-/server/src/services/telegramBot.js): long-polling bot supporting deep-link (`/start <unitId>`) and `/link <unitId>` binding, `/alerts`, `/status`, and inline keyboard one-tap responses (`✅ Yes`, `⚠️ Partial`, `❌ No`).
- **Requests & Alerts API:**
  - Created [requests.js](file:///run/media/pr/New%20Volume/junction-/server/src/routes/requests.js): `POST /api/requests`, `GET /api/requests`, `GET /api/requests/:id`, and `POST /api/requests/:id/waves` (with 5-minute Wave 1 → Wave 2 auto-escalation).
  - Created [alerts.js](file:///run/media/pr/New%20Volume/junction-/server/src/routes/alerts.js): `GET /api/alerts/telegram-link`, `GET /api/alerts/incoming`, and `POST /api/alerts/:id/respond`.

### Phase 4: Code-Verified Handover, Loans & Downtime Metrics
- **Handover & Pickup Code Flow:**
  - Created [handoverService.js](file:///d:/junction-/server/src/services/handoverService.js) and [handovers.js](file:///d:/junction-/server/src/routes/handovers.js), plus `POST /api/requests/:id/accept` in [requests.js](file:///d:/junction-/server/src/routes/requests.js):
    - Generates a random 4-digit pickup code, stores its HMAC-SHA256 hash (`pickup_code_hash`), reserves stock in `stock_items`, cancels the active wave timer, and sends the **4-digit pickup code to the requester's Telegram Bot** plus a runner-on-the-way alert to the holder.
    - `POST /api/handovers/:id/verify` (and `/verify <code>` in [telegramBot.js](file:///d:/junction-/server/src/services/telegramBot.js)): verifies the 4-digit code with a 3-wrong-attempt lock (`429`), transitions `awaiting_pickup → handed_over`, and emits SSE + Telegram updates.
    - `POST /api/handovers/:id/complete`: records `resolved_at`, computes `downtime_min` and `cost_saved`, transitions to `line_running`, creates the `loans` record, and awards `+25` credits to the supplying unit.
- **Loans, Reminders & Cluster Metrics:**
  - Created [loans.js](file:///d:/junction-/server/src/routes/loans.js): `GET /api/loans`, `POST /api/loans/:id/return`, and `POST /api/loans/:id/settle` with stock restoration, `trust_score` adjustments, SSE updates, and Telegram notifications.
  - Created [loanScheduler.js](file:///d:/junction-/server/src/services/loanScheduler.js): daily sweep flagging `due_soon` (<= 48h) and `overdue` loans, adjusting `trust_score`, and sending Telegram Bot due-date reminders.
  - Created [metrics.js](file:///d:/junction-/server/src/routes/metrics.js): `GET /api/metrics/cluster` returning aggregated cluster KPIs, unit summary, and recent activity for `OverviewPage.jsx` and `MonitorPage.jsx`.
  - Extended [schema.sql](file:///d:/junction-/server/src/db/schema.sql) and [init.js](file:///d:/junction-/server/src/db/init.js) with additive Phase 4 handover/loan columns and added unit tests in [phase4.test.js](file:///d:/junction-/server/tests/phase4.test.js).

### Phase 5: Nagpur (MIDC / MIHAN) Cluster & Geo Adaptation
- **Cluster-Parameterized Geo & 3D City:**
  - Added Nagpur sector/ward datasets [nagpur-hingna-wards.json](file:///d:/junction-/client/src/data/geo/nagpur-hingna-wards.json) (`midc-nagpur`) and [nagpur-mihan-wards.json](file:///d:/junction-/client/src/data/geo/nagpur-mihan-wards.json) (`mihan-nagpur`), and parameterized [build-wards.mjs](file:///d:/junction-/client/scripts/build-wards.mjs) with `--cluster`.
  - Refactored [geo.js](file:///d:/junction-/client/src/lib/geo.js) around `getClusterGeo(clusterId)` (`DEFAULT_CLUSTER_ID = "midc-nagpur"`, supporting `midc-nagpur`, `mihan-nagpur`, and `midc-bhosari`) and parameterized [CityEngine.js](file:///d:/junction-/client/src/three/CityEngine.js) by `clusterId` instead of hardcoded Bhosari/Pune wards.
  - Wired `clusterId` and live cluster switching through [AppContext.jsx](file:///d:/junction-/client/src/context/AppContext.jsx), [CityProvider.jsx](file:///d:/junction-/client/src/components/city/CityProvider.jsx), [WardMap2D.jsx](file:///d:/junction-/client/src/components/city/WardMap2D.jsx), [PublicCityStage.jsx](file:///d:/junction-/client/src/components/city/PublicCityStage.jsx), [LocationPanel.jsx](file:///d:/junction-/client/src/components/dashboard/LocationPanel.jsx), [MapDock.jsx](file:///d:/junction-/client/src/components/dashboard/MapDock.jsx), [OverviewPage.jsx](file:///d:/junction-/client/src/pages/OverviewPage.jsx), and [MonitorPage.jsx](file:///d:/junction-/client/src/pages/MonitorPage.jsx).
- **Nagpur MIDC / MIHAN Seed Data & UI Defaults:**
  - Updated [mockData.js](file:///d:/junction-/client/src/data/mockData.js), [LeafletMap.jsx](file:///d:/junction-/client/src/components/LeafletMap.jsx), [SignupPage.jsx](file:///d:/junction-/client/src/pages/SignupPage.jsx), [LineDownPage.jsx](file:///d:/junction-/client/src/pages/LineDownPage.jsx), [dashTranslations.js](file:///d:/junction-/client/src/data/dashTranslations.js), and [translations.js](file:///d:/junction-/client/src/data/translations.js) for Nagpur MIDC Hingna & MIHAN SEZ.
  - Updated [init.js](file:///d:/junction-/server/src/db/init.js) with Nagpur MIDC Hingna & MIHAN SEZ factory, dealer, and repair-shop seed coordinates and stock.

### Phase 6: Frontend Integration & Automated Verification
- **API, SSE & Photo Compression Client:**
  - Added `/api` and `/health` dev proxy in [vite.config.js](file:///d:/junction-/client/vite.config.js).
  - Created [api.js](file:///d:/junction-/client/src/lib/api.js) with JWT persistence, HTTP wrappers for all backend endpoints, `connectEvents` SSE subscription (`/api/events?token=...`), and client-side JPEG photo resizing/compression (`compressImageToJpegBase64` up to 1600px).
- **Live Backend State + Demo Mode Fallback:**
  - Refactored [AppContext.jsx](file:///d:/junction-/client/src/context/AppContext.jsx), [useClusterData.js](file:///d:/junction-/client/src/components/dashboard/useClusterData.js), [geo.js](file:///d:/junction-/client/src/lib/geo.js), and [CityProvider.jsx](file:///d:/junction-/client/src/components/city/CityProvider.jsx) to hydrate and persist state via the Express + Neon Postgres backend when available (with automatic Demo Mode fallback if offline).
  - Added **Connect Telegram** controls and live status indicator in [AppShell.jsx](file:///d:/junction-/client/src/components/AppShell.jsx) backed by `GET /api/alerts/telegram-link` (`botUsername`, `deepLink`, `connected`).
  - Wired [LoginPage.jsx](file:///d:/junction-/client/src/pages/LoginPage.jsx), [SignupPage.jsx](file:///d:/junction-/client/src/pages/SignupPage.jsx), [StockPage.jsx](file:///d:/junction-/client/src/pages/StockPage.jsx) (photo OCR scan + CSV/Excel import + live stock CRUD), [LineDownPage.jsx](file:///d:/junction-/client/src/pages/LineDownPage.jsx), [DealerRequestsPage.jsx](file:///d:/junction-/client/src/pages/DealerRequestsPage.jsx), [HandoverPage.jsx](file:///d:/junction-/client/src/pages/HandoverPage.jsx), and [LoansPage.jsx](file:///d:/junction-/client/src/pages/LoansPage.jsx).
- **Tests:**
  - Added unit tests in [phase6.test.js](file:///d:/junction-/server/tests/phase6.test.js) alongside [phase4.test.js](file:///d:/junction-/server/tests/phase4.test.js).

---

## Remaining / Pilot Rollout

### Security / Config Cleanup
- Set a strong `JWT_SECRET` in `server/.env` before deployment.

### Pilot Rollout & E2E
- Deploy pilot build for 5–10 factories and 2–3 dealers in one Nagpur MIDC sector (`MIDC Hingna` or `MIHAN SEZ`).

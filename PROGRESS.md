# SpareLink — Project Progress & Remaining Work

> Last updated: 2026-12-14  
> Reference plan: [server/plan.md](file:///run/media/pr/New%20Volume/junction-/server/plan.md)

---

## Completed Changes (Phases 1 – 3)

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

---

## Yet To Be Done (Phases 4 – 6 & Hardening)

### Security / Config Cleanup
- Set a strong `JWT_SECRET` in `server/.env` before deployment.

### Phase 4: Code-Verified Handover, Loans & Downtime Metrics
- Create `server/src/routes/handovers.js`:
  - `POST /api/requests/:id/accept`: generate 4-digit pickup code, store hash, reserve quantity in `stock_items`, and send the pickup code / dispatch confirmation via the **Telegram Bot**.
  - `POST /api/handovers/:id/verify`: verify pickup code (rate-limited on wrong attempts, plus optional `/verify <code>` in Telegram) to transition `awaiting_pickup → handed_over`.
  - `POST /api/handovers/:id/complete`: record `resolved_at`, compute `downtime_min` and `cost_saved`, and create the `loans` record.
- Create `server/src/routes/loans.js` (`GET /api/loans`, `POST /api/loans/:id/return`, `POST /api/loans/:id/settle`) and a daily job to flag `due_soon` / `overdue` loans, send **Telegram Bot** due-date reminders, and update `trust_score`.
- Add aggregated cluster KPIs endpoint for `OverviewPage.jsx` and `MonitorPage.jsx`.

### Phase 5: Nagpur (MIDC / MIHAN) Cluster & Geo Adaptation
- Parameterize [geo.js](file:///run/media/pr/New%20Volume/junction-/client/src/lib/geo.js) and [CityEngine.js](file:///run/media/pr/New%20Volume/junction-/client/src/three/CityEngine.js) by `clusterId` instead of hardcoding Bhosari/Pune.
- Add GeoJSON boundaries and seed coordinates for **MIDC Hingna (Nagpur)** and **MIHAN SEZ (Nagpur)** using [build-wards.mjs](file:///run/media/pr/New%20Volume/junction-/client/scripts/build-wards.mjs).

### Phase 6: Frontend Integration, Testing & Pilot Rollout
- Create `client/src/lib/api.js` (HTTP + SSE client) and refactor [AppContext.jsx](file:///run/media/pr/New%20Volume/junction-/client/src/context/AppContext.jsx) and [useClusterData.js](file:///run/media/pr/New%20Volume/junction-/client/src/components/dashboard/useClusterData.js) to use the backend instead of `mockData.js` (including wiring the "Connect Telegram" button and `StockPage.jsx` scan/import modals).
- Add automated backend unit/integration tests and run `npm run lint` / `npm run build` + E2E checks on `client/`.
- Deploy pilot build for 5–10 factories and 2–3 dealers in one Nagpur MIDC sector.

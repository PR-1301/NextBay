<img src="./assets/header-j2027.png" alt="Junction 2027 — Official Hackathon of Advantage Vidarbha 2027" width="100%" />

# SpareLink | Junction 2027 — Official Hackathon of Advantage Vidarbha 2027

**SpareLink** turns paper stock registers and spreadsheets into a shared nearby inventory for industrial clusters (Nagpur MIDC Hingna & MIHAN, and Bhosari MIDC), ranks the best local holders when a production line stops, dispatches urgent alert waves, and tracks code-verified handover, downtime saved, and loan returns.

---

## Current Project Status

The full-stack application is implemented and wired end-to-end between the React frontend (`client/`), Express 5 API (`server/`), Neon Postgres database, Groq AI services, and Telegram Bot (`@sparelink_bot`):

- **Auth & Sessions:** HttpOnly cookie + JWT authentication (`/api/auth/*`) with unit signup, login, demo quick-switch, and rate limiting/security headers (`middleware/security.js`). Every unit can both request and supply parts.
- **Messy-Data Stock Ingestion:** Inventory CRUD and sharing controls (`/api/stock/*`), **Groq Vision OCR** (`POST /api/stock/scan`) for paper register photos, and deterministic `.csv`/`.xlsx` parsing + **Groq Text** normalization (`POST /api/stock/import`) with regex/alias fallback.
- **3-Tier Matching & Wave Dispatch:** Own-stock pre-check plus **Exact / Equivalent / Substitute** classification (including bearing variant handling) and weighted ranking (`services/matcher.js`), with Wave 1 → Wave 2 auto-escalation (`services/waveService.js`) and live SSE streaming (`GET /api/events`).
- **Telegram Bot (`@sparelink_bot`):** Deep-link (`/start <unitId>`) and `/link <unitId>` binding, urgent wave alerts with one-tap inline responses (`Yes` / `Partial` / `No`), pickup code delivery, `/verify`, `/alerts`, and `/status`.
- **Code-Verified Handover, Loans & Metrics:** 4-digit pickup-code generation & verification (`POST /api/handovers/:id/verify`), line-running downtime & cost-saved calculation (`POST /api/handovers/:id/complete`), loan/settlement/dispute tracking (`/api/loans/*`) with a scheduled due-soon/overdue checker (`services/loanScheduler.js`), and cluster KPI aggregation (`GET /api/metrics/cluster`).
- **Frontend UI & Maps:** Interactive 3D Three.js cluster view (`CityEngine.js`), MapLibre GL Nagpur network map (`NagpurNetworkMap.jsx`), Leaflet maps, and live API/SSE wiring (`client/src/lib/api.js`, `AppContext.jsx`) with Vite `/api` proxy support.

---

## Tech Stack

- **Frontend (`client/`):** React 19, Vite 8, React Router v7, Three.js, MapLibre GL, Leaflet, Lucide Icons.
- **Backend (`server/`):** Express 5 (ESM), Neon Postgres (`pg`), JWT + HttpOnly cookies, Server-Sent Events (`GET /api/events`), Multer, `csv-parse`, `xlsx`.
- **AI & Messaging:**
  - **Groq Vision API** (`qwen/qwen3.8-27b`) for paper stock register OCR.
  - **Groq Text API** (`openai/gpt-oss-120b`) + deterministic regex/alias normalizer (`partNormalizer.js`) for messy spreadsheet part descriptions.
  - **Telegram Bot API** (`@sparelink_bot`) for targeted wave alerts, inline responses, pickup codes, and loan reminders.

---

## Repository Structure

```text
junction-/
├── assets/                  # README banner assets
├── client/                  # React + Vite frontend
│   ├── src/
│   │   ├── components/      # AppShell, 3D CityProvider/WardMap2D, Dashboard panels, LeafletMap
│   │   ├── context/         # AppContext (auth, stock, requests, waves, handovers, loans, SSE)
│   │   ├── landing/         # NagpurNetworkMap & MapLibre MapEngine
│   │   ├── lib/             # api.js (HTTP + SSE client), geo.js, nagpur.js, format.js, webgl.js
│   │   ├── pages/           # Landing, Login, Signup, Overview, Monitor, LineDown, Stock, Handover, Loans, DealerRequests
│   │   └── three/           # Three.js CityEngine
│   └── vite.config.js       # Proxies /api and /health to http://localhost:4000
├── server/
│   └── src/
│       ├── config/env.js    # Environment configuration
│       ├── db/              # Neon Postgres pool, schema.sql, and init.js seeder
│       ├── middleware/      # auth.js (JWT/cookie) & security.js (headers, rate limiting)
│       ├── routes/          # auth, stock, requests, alerts, handovers, loans, metrics, events
│       └── services/        # partNormalizer, groqService, matcher, waveService, alertService, handoverService, loanScheduler, eventBus, telegramBot
├── API_CONNECTIONS.md       # Frontend-to-backend API mapping
└── README.md
```

---

## Getting Started

### 1. Configure Environment (`server/.env`)
Create `server/.env` with your Neon Postgres, Groq, and Telegram credentials:

```env
PORT=4000
CLIENT_ORIGIN=http://localhost:5173
JWT_SECRET=replace-with-a-strong-secret

DATABASE_URL=postgresql://...?sslmode=require
DATABASE_URL_POOLED=postgresql://...-pooler...?sslmode=require

GROQ_API=your-groq-api-key
GROQ_VISION_MODEL=qwen/qwen3.8-27b
GROQ_TEXT_MODEL=openai/gpt-oss-120b

TELEGRAM_BOT_TOKEN=your-telegram-bot-token
```

### 2. Install Dependencies & Initialize Database

```bash
# Install server & client dependencies
yarn --cwd server install
yarn --cwd client install

# Apply schema and seed demo units, users, and stock in Neon Postgres
yarn --cwd server db:init
```

### 3. Run Locally

```bash
# Start the Express API + Telegram Bot + Loan Scheduler (http://localhost:4000)
yarn --cwd server dev

# Start the Vite frontend (http://localhost:5173)
yarn --cwd client dev
```

*(Note: Ensure only one backend instance polls `TELEGRAM_BOT_TOKEN` at a time to avoid Telegram `getUpdates` 409 conflicts.)*

---

## Implemented API Endpoints

| Area | Endpoints |
| :--- | :--- |
| **Health** | `GET /health` |
| **Auth** | `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/demo`, `POST /api/auth/logout`, `GET /api/auth/me` |
| **Stock & Ingestion** | `GET /api/stock`, `POST /api/stock`, `PATCH /api/stock/share-all`, `PATCH /api/stock/:id`, `DELETE /api/stock/:id`, `POST /api/stock/scan`, `POST /api/stock/import` |
| **Requests & Waves** | `POST /api/requests`, `GET /api/requests`, `GET /api/requests/preview`, `GET /api/requests/active`, `GET /api/requests/:id`, `POST /api/requests/:id/cancel`, `POST /api/requests/:id/waves`, `POST /api/requests/:id/accept` |
| **Alerts & Telegram** | `GET /api/alerts/telegram-link`, `GET /api/alerts/incoming`, `POST /api/alerts/:id/respond` |
| **Handovers** | `GET /api/handovers`, `GET /api/handovers/:id`, `POST /api/handovers/:id/verify`, `POST /api/handovers/:id/complete`, `POST /api/handovers/:id/code`, `POST /api/handovers/:id/cancel` |
| **Loans** | `GET /api/loans`, `POST /api/loans/:id/return`, `POST /api/loans/:id/settle`, `POST /api/loans/:id/dispute` |
| **Metrics & Events** | `GET /api/metrics/cluster`, `GET /api/events` (SSE) |

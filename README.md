<img src="./assets/header-j2027.png" alt="Junction 2027 — Official Hackathon of Advantage Vidarbha 2027" width="100%" />

# SpareLink | Junction 2027 — Official Hackathon of Advantage Vidarbha 2027

**SpareLink** turns paper stock registers and spreadsheets into a shared nearby inventory for industrial clusters (such as MIDC and MIHAN), ranks the best local holders when a production line stops, dispatches urgent alert waves, and tracks handover, downtime, and loan returns.

---

## Tech Stack

- **Frontend (`client/`):** React 19, Vite 8, React Router v7, Three.js (3D cluster view), Leaflet (2D map), Lucide Icons.
- **Backend (`server/`):** Express 5 (ESM), Neon Postgres (`pg`), JWT authentication, Server-Sent Events (`GET /api/events`), Multer, `csv-parse`, `xlsx`.
- **AI & Messaging:**
  - **Groq Vision API** (`qwen/qwen3.8-27b`) for paper stock register OCR.
  - **Groq Text API** (`openai/gpt-oss-120b`) + deterministic regex/alias normalizer for messy spreadsheet part descriptions.
  - **Telegram Bot API** (`@sparelink_bot`) for targeted wave alerts, one-tap inline responses, and `/alerts` / `/status` monitoring.

---

## Repository Structure

```text
junction-/
├── client/                  # React + Vite frontend (3D/2D map, Line Down, Stock, Handover, Loans)
├── server/
│   ├── plan.md              # 6-phase implementation roadmap
│   └── src/
│       ├── config/env.js    # Environment configuration
│       ├── db/              # Neon Postgres pool, schema.sql, and init.js seeder
│       ├── middleware/      # JWT auth middleware
│       ├── routes/          # auth, stock, requests, alerts, events (SSE)
│       └── services/        # partNormalizer, groqService, matcher, eventBus, telegramBot
├── PROGRESS.md              # Completed work and remaining phases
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
# Start the Express API + Telegram Bot (http://localhost:4000)
yarn --cwd server dev

# Start the Vite frontend (http://localhost:5173)
yarn --cwd client dev
```

---

## Implemented API Endpoints

| Area | Endpoints |
| :--- | :--- |
| **Health** | `GET /health` |
| **Auth** | `POST /api/auth/signup`, `POST /api/auth/login`, `GET /api/auth/me` |
| **Stock & Ingestion** | `GET /api/stock`, `POST /api/stock`, `PATCH /api/stock/share-all`, `PATCH /api/stock/:id`, `DELETE /api/stock/:id`, `POST /api/stock/scan`, `POST /api/stock/import` |
| **Requests & Waves** | `POST /api/requests`, `GET /api/requests`, `GET /api/requests/:id`, `POST /api/requests/:id/waves` |
| **Alerts & Telegram** | `GET /api/alerts/telegram-link`, `GET /api/alerts/incoming`, `POST /api/alerts/:id/respond` |
| **Real-Time Events** | `GET /api/events` (SSE) |

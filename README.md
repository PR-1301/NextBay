<p align="center">
  <img src="./assets/nextbay-logo.png" alt="NextBay logo" width="160" />
</p>

<h1 align="center">NextBay</h1>

<h3 align="center">The spare part you need is probably in the next factory.<br/>NextBay finds it before your line stops.</h3>

<p align="center">An emergency spare-parts exchange for industrial clusters. Factories find, borrow or buy a missing part from nearby factories and dealers, and hand it over with a verified pickup code.</p>

<p align="center">
  <b><a href="https://next-bay-og.vercel.app/">Live demo</a></b> ·
  <b><a href="#demo-video">Watch the video</a></b> ·
  <b><a href="#try-it-in-2-minutes">Try it in 2 minutes</a></b> ·
  <b><a href="./docs/FEATURES.md">Features</a></b> ·
  <b><a href="./docs/HOW_TO_USE.md">How to use it</a></b> ·
  <b><a href="./client/public/llms.txt">For AI agents</a></b>
</p>

<p align="center">
  <img alt="React 19" src="https://img.shields.io/badge/React_19-149ECA?style=flat-square&logo=react&logoColor=white" />
  <img alt="Express 5" src="https://img.shields.io/badge/Express_5-303030?style=flat-square&logo=express&logoColor=white" />
  <img alt="Three.js" src="https://img.shields.io/badge/Three.js-111111?style=flat-square&logo=threedotjs&logoColor=white" />
  <img alt="Neon Postgres" src="https://img.shields.io/badge/Neon_Postgres-336791?style=flat-square&logo=postgresql&logoColor=white" />
  <img alt="Groq AI" src="https://img.shields.io/badge/Groq_AI-F55036?style=flat-square&logo=lightning&logoColor=white" />
  <img alt="Telegram Bot" src="https://img.shields.io/badge/Telegram_Bot-26A5E4?style=flat-square&logo=telegram&logoColor=white" />
</p>

<table align="center">
  <tr>
    <td align="center" width="33%"><h3>⏱️ 5 minutes</h3>No reply? The next suppliers<br/>are alerted automatically</td>
    <td align="center" width="33%"><h3>🎯 Reasons shown</h3>See why a part fits,<br/>or what is different</td>
    <td align="center" width="33%"><h3>🔐 4-digit code</h3>Every handover is<br/>verified at pickup</td>
  </tr>
</table>

---

## Demo video

https://github.com/user-attachments/assets/784aa54d-bfb3-482b-aa24-a358a9ee9b5f

---

## The problem

A ₹300 bearing fails and a whole production line stops. The factory spends hours phoning around, or waits days for a delivery, while the same part may be sitting on a shelf a few kilometres away in another factory or at a local dealer.

The part isn't missing. It is **invisible**: stock lives in paper registers, WhatsApp chats and half-updated spreadsheets, and nobody can search it when a machine is down.

## The solution

NextBay turns those scattered records into one shared, searchable network for a cluster, and runs the whole emergency from alert to handover.

```mermaid
flowchart LR
    A["Machine breaks down"] --> B["Factory taps Line Down<br/>types or photographs the part"]
    B --> C["NextBay checks which parts fit<br/>and asks if a fact is missing"]
    C --> D["The best few<br/>suppliers are asked"]
    D -->|"no yes in 5 min"| E["More suppliers, then a wider area,<br/>then dealers who do not list it"]
    D -->|"supplier says Yes"| F["Factory accepts the offer"]
    E -->|"supplier says Yes"| F
    F --> G["4-digit pickup code<br/>verified at handover"]
    G --> H["Line running again.<br/>Loan or sale is tracked"]
```

1. **List.** Suppliers photograph their paper stock register or upload an Excel/CSV file. AI cleans the messy part names into a standard format.
2. **Find.** A factory taps **Line Down** and types, speaks or photographs the part. If one missing fact could lead to the wrong part, such as the coil voltage, NextBay asks for it.
3. **Match, with reasons.** Each part is marked **Exact**, **Equivalent**, **Substitute** or **Check first**, with the reason written out. Look-alikes that cannot fit are refused, and shown with why.
4. **Ask in rounds.** Suppliers are ordered by expected minutes until the part is in your hands: how fast they usually reply, the drive, their chance of saying yes and the chance that it fits. With no yes in 5 minutes NextBay asks more suppliers, then a wider area, then nearby dealers who do not list the part.
5. **Hand over safely.** The supplier offers to sell or lend the part, and pickup is confirmed with a **4-digit code**. Borrowed parts are tracked until returned or paid for. If the part did not fit, the next company is warned.

## See it in action

<table>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/screens/line-down-search.jpg" alt="Line Down part search with suggestions" width="100%" />
      <br/><b>1. Name the part</b><br/>One question rules out the wrong ones.
    </td>
    <td width="50%" valign="top">
      <img src="./assets/screens/line-down-matches.jpg" alt="Ranked supplier matches for a bearing" width="100%" />
      <br/><b>2. See what fits, and why</b><br/>Names stay hidden until a supplier says yes.
    </td>
  </tr>
  <tr>
    <td width="50%" valign="top">
      <img src="./assets/screens/dealer-alert.jpg" alt="Dealer incoming breakdown request" width="100%" />
      <br/><b>3. Dealer replies in one tap</b><br/>The same alert also reaches them on Telegram.
    </td>
    <td width="50%" valign="top">
      <img src="./assets/screens/handover-code.jpg" alt="Verified handover with 4-digit pickup code" width="100%" />
      <br/><b>4. Collect with a pickup code</b><br/>Verified at the counter to complete the handover.
    </td>
  </tr>
</table>

**Spare risk** shows which of your critical parts nobody nearby shares, so you can stock them before a breakdown.

<img src="./assets/screens/spare-risk.jpg" alt="Spare risk page with parts nobody nearby shares" width="100%" />

**The overview** is a 3D map of the cluster. Buildings and streets are illustrative; other companies' positions are approximate.

<img src="./assets/screens/overview.jpg" alt="Overview with 3D city map" width="100%" />

## Try it in 2 minutes

No sign-up needed. Open **https://next-bay-og.vercel.app/demo**.

<img src="./assets/screens/split-demo.jpg" alt="Demo with the factory on one side and its suppliers on the other" width="100%" />

You play both sides on one screen: a factory with a stopped line, and its suppliers.

1. Pick **NTN 6205LLU bearing**. Nobody nearby has that maker, and a plain text search finds nothing. NextBay finds a sealed SKF of the same size.
2. Click **Ask suppliers**, then answer **Yes, I have it** on the supplier side.
3. Accept the offer, and type the pickup code on the supplier side.
4. Click **Line running** to see what the breakdown saved.
5. Try the other two: a contactor with the **wrong coil** that must be refused, and a request too vague to match safely.

**Open the full app** continues as the same sample factory. Every visitor gets a private set of sample companies. They never mix with real companies, never message anyone on Telegram, and are deleted after 24 hours.

> The backend runs on a free server, so the first request can take up to a minute to wake up.

## Does the matching work?

`yarn --cwd server benchmark` runs the matcher on 162 pairs of part names with the answer we expect for each. **We wrote the pairs ourselves. They are not field data**, and the matcher was improved while we had them, so expect lower scores on real registers.

| | Plain text search | Our earlier matcher | NextBay now |
| :--- | :---: | :---: | :---: |
| Wrongly called Exact or Equivalent | 4 of 11 | 27 of 43 | **0 of 40** |
| Wrong part offered as usable | 0 of 77 | 17 of 77 | **0 of 77** |
| Fitting part found | 10 of 64 | 33 of 64 | **62 of 64** |

The same command runs a simulation of the supplier order, with made-up suppliers. Ordering by expected minutes did **not** beat asking the nearest first for a typical breakdown (median 34 against 33 minutes). It saved some wasted trips (1.20 against 1.25 per breakdown) and slightly shortened the slowest cases. Real reply times may change this.

## Key features

- **Paper to live inventory.** Photo scan of stock registers (Groq Vision), CSV/Excel import, and AI plus rule-based normalisation of messy part descriptions.
- **Smart part search.** Type, speak or photograph a part. Suggestions are built from what nearby suppliers really share.
- **Verified companies, anywhere in India.** Signup asks for a real address, checks the pincode against India Post, finds the address on the map, and checks the GSTIN, Udyam or licence number. An admin approves every company before it can use the network, and can place it on the map by hand. Two approved companies cannot share a registration number. Taking approval away stops the company's requests, offers, pending pickups and live updates at once. Nearby suppliers are found by real distance.
- **Matching that explains itself.** Four levels, a reason for each, and one question when a fact is missing. Swaps between brands use only facts with a source link, plus what companies on NextBay report after fitting a part.
- **Asking that does not stop.** Rounds continue on the server even if the browser is closed, until someone says yes or everyone has been asked. A supplier can change No to Yes.
- **Private matching.** Buyers see "Dealer A" and a rough position until that supplier says yes. A factory asked for help does not learn who is asking until it says yes.
- **Telegram in English, Hindi and Marathi.** Suppliers can answer Yes with a price or a loan, Partial or No without opening the app. The Marathi and Hindi text still needs a check by a native speaker.
- **Spare risk map.** List critical parts and see which have no supplier nearby. It counts shared stock; it does not predict failures.
- **Code-verified handover.** Only the buyer gets the 4-digit code. Three wrong tries lock it.
- **Honest savings.** Money saved is shown only if the factory gave its usual wait: usual wait minus this downtime, times its own hourly cost.
- **Loans and disputes.** Lend or sell, return and payment tracking, reminders, and a trust score. In a dispute one side suggests a settlement and the other accepts it.
- **Control room.** Live 3D city map (Three.js), cluster blueprint, notifications, light and dark themes, and English and Hindi.
- **Secure by default.** HttpOnly cookie sessions, rate limiting, security headers, and stock that stays private until you share it.

## Design decisions

**Why Telegram for alerts, and WhatsApp for production.**
Dealers won't keep a web app open all day, so urgent alerts must reach them where they already chat. In India that is **WhatsApp**, and it is the intended channel for NextBay. Using WhatsApp with real users needs the paid WhatsApp Business API and business verification, so for now we use Telegram's free Bot API. The alert, reply and pickup-code steps stay the same.

**No stock quantities, on purpose.**
NextBay does not claim to know how many parts are on a shelf, because paper registers are never exact. It tells a supplier *"a factory needs this part"*, and the supplier checks the shelf and confirms or rejects. Any quantity in an uploaded sheet is ignored.

**Handover by code, not by trust.**
Parts change hands only when the pickup code is verified, so both sides have a record, and loans are tracked until closed.

**Frontend and backend on different hosts.**
The frontend is static (Vercel) and forwards `/api` calls to the backend, so the browser sees one site and login cookies work. The backend needs an **always-on** server (Render) because the Telegram bot long-polls and wave escalation and loan reminders run on timers. Serverless hosting would stop them.

## Architecture

```mermaid
flowchart TB
    UI["Browser<br/>React 19 + Three.js 3D map"] --> FE["Vercel<br/>static frontend + /api rewrite"]
    FE --> API["Render<br/>Express 5 API"]
    API -->|"live updates (SSE)"| UI
    API --> DB[("Neon Postgres")]
    API --> AI["Groq AI<br/>vision OCR + part normalisation"]
    API <--> BOT["Telegram bot<br/>alerts, replies, /verify"]
    JOBS["Timers<br/>wave escalation, loan reminders"] --> API
```

## Tech stack

| Layer | Technology |
| :--- | :--- |
| Frontend | React 19, Vite 8, React Router 7, Three.js, Leaflet, Lucide Icons |
| Backend | Node.js, Express 5 (ESM), `pg`, JWT + HttpOnly cookies, Server-Sent Events, Multer, `csv-parse`, `xlsx` |
| Database | Neon Postgres |
| AI | Groq Vision (`qwen/qwen3.8-27b`) for stock-register OCR, Groq Text (`openai/gpt-oss-120b`) plus a deterministic normaliser (`partNormalizer.js`) for part names |
| Messaging | Telegram Bot API (WhatsApp planned for production) |
| Hosting | Vercel (frontend), Render (backend) |

## Run it locally

**1. Backend environment** (`server/.env`)

```env
PORT=4000
CLIENT_ORIGIN=http://localhost:5173
JWT_SECRET=replace-with-a-strong-secret
ENABLE_DEMO_AUTH=true

DATABASE_URL=postgresql://...?sslmode=require
DATABASE_URL_POOLED=postgresql://...-pooler...?sslmode=require

GROQ_API=your-groq-api-key
GROQ_VISION_MODEL=qwen/qwen3.8-27b
GROQ_TEXT_MODEL=openai/gpt-oss-120b

TELEGRAM_BOT_TOKEN=your-telegram-bot-token   # optional, the app works without it

# How far (km, straight line) a supplier can be from the company that needs the part. Default 50.
MATCH_RADIUS_KM=50

# Number of proxies in front of the server, so the login rate limit counts each visitor
# separately. Render alone = 1. With the Vercel rewrite in front of Render (the setup in
# client/vercel.json) use 2. Too high a number lets a visitor fake their address.
TRUST_PROXY=2

# Company approval. New companies wait for an admin decision before they can use the app.
ADMIN_USERNAME=choose-an-admin-username      # hidden admin page at /admin/login (not linked in the UI)
ADMIN_PASSWORD=at-least-10-characters

# Optional: registration documents (private Supabase Storage bucket). Without it, signup still works, with no document.
SUPABASE_URL=https://your-project.supabase.co
SUPABASE_SERVICE_ROLE_KEY=your-service-role-key
SUPABASE_BUCKET=company-documents

# Optional: approval / denial emails through Brevo. Without a key nothing is sent and nothing is shown in the UI.
BREVO_API_KEY=your-brevo-api-key
BREVO_SENDER_EMAIL=a-sender-verified-in-brevo@example.com
BREVO_SENDER_NAME=NextBay
```

**2. Frontend environment** (`client/.env`, optional)

```env
VITE_API_URL=http://localhost:4000
```

In development, Vite forwards `/api` to this address. In a production build the frontend calls `/api` on its own domain, which Vercel forwards using `client/vercel.json`.

**3. Install, seed and run**

```bash
yarn --cwd server install
yarn --cwd client install

# create tables and seed the demo units, users and stock
yarn --cwd server db:init

yarn --cwd server dev     # API + Telegram bot + schedulers on http://localhost:4000
yarn --cwd client dev     # frontend on http://localhost:5173
```

Only one backend should poll a given `TELEGRAM_BOT_TOKEN` at a time, otherwise Telegram returns `409` conflicts.

**4. Tests**

The database tests write and delete rows, so they run only against a local Postgres (`TEST_DATABASE_URL=postgres://...@localhost/...`).

```bash
yarn --cwd server test        # 73 tests; the 12 database tests are skipped unless TEST_DATABASE_URL is set
yarn --cwd server benchmark   # matching test and supplier-order simulation
```

## Deploy

| | Frontend | Backend |
| :--- | :--- | :--- |
| Host | Vercel | Render (any always-on Node host works) |
| Root directory | `client` | `server` |
| Build / start | `vite build` | `yarn start` |
| Settings | Leave `VITE_API_URL` empty. Put your backend URL in the rewrites in `client/vercel.json`. | Set the variables above. `ENABLE_DEMO_AUTH=true` is needed for the demo, because it is off in production by default. New columns and tables are added when the server starts; nothing is dropped. |

<details>
<summary><b>API reference</b></summary>

| Area | Endpoints |
| :--- | :--- |
| **Health** | `GET /health` |
| **Auth** | `POST /api/auth/signup`, `POST /api/auth/login`, `POST /api/auth/logout`, `GET /api/auth/me` |
| **Demo** | `POST /api/demo/start`, `POST /api/demo/switch`, `GET /api/demo/plain-search` |
| **Stock** | `GET /api/stock`, `GET /api/stock/catalog`, `POST /api/stock`, `PATCH /api/stock/share-all`, `PATCH /api/stock/:id`, `DELETE /api/stock/:id`, `POST /api/stock/scan`, `POST /api/stock/import` |
| **Requests and waves** | `POST /api/requests`, `GET /api/requests`, `GET /api/requests/preview`, `POST /api/requests/photo`, `GET /api/requests/active`, `GET /api/requests/:id`, `POST /api/requests/:id/cancel`, `POST /api/requests/:id/waves`, `POST /api/requests/:id/accept` |
| **Alerts** | `GET /api/alerts/telegram-link`, `POST /api/alerts/language`, `GET /api/alerts/incoming`, `POST /api/alerts/:id/respond` |
| **Handovers** | `GET /api/handovers`, `GET /api/handovers/:id`, `POST /api/handovers/:id/verify`, `POST /api/handovers/:id/complete`, `POST /api/handovers/:id/code`, `POST /api/handovers/:id/cancel` |
| **Loans** | `GET /api/loans`, `POST /api/loans/:id/return`, `POST /api/loans/:id/settle`, `POST /api/loans/:id/dispute`, `POST /api/loans/:id/dispute/propose`, `POST /api/loans/:id/dispute/accept` |
| **Spare risk** | `GET /api/risk`, `POST /api/risk/parts`, `DELETE /api/risk/parts/:id` |
| **Metrics and events** | `GET /api/metrics/cluster`, `GET /api/events` (SSE) |

Telegram bot commands: `/start <unitId>` and `/link <unitId>` (connect a unit), `/alerts`, `/status`, `/verify <code>`, `/language`.

</details>

<details>
<summary><b>Repository structure</b></summary>

```text
NextBay/
├── assets/                  # logo and screenshots
├── docs/                    # features, how to use it, rollout plan, interview sheet
├── client/                  # React + Vite frontend (Vercel)
│   ├── vercel.json          # forwards /api/* to the backend
│   └── src/
│       ├── components/      # app shell, sidebar, 3D city provider, dashboard panels, part search
│       ├── context/         # AppContext: auth, stock, requests, waves, handovers, loans, SSE
│       ├── data/            # English and Hindi translations
│       ├── hooks/           # scroll reveal, landing motion, card morph animations
│       ├── lib/             # api.js (HTTP + SSE client), geo, formatting, WebGL checks
│       ├── pages/           # Landing, Demo, Login, Signup, Overview, Notifications, Line Down,
│       │                    # Incoming, Stock, Handover, Loans, Spare risk, Monitor
│       └── three/           # CityEngine (Three.js 3D city)
└── server/                  # Express 5 API (Render)
    ├── src/
    │   ├── config/          # environment configuration
    │   ├── db/              # Postgres pool, schema, seeder
    │   ├── middleware/      # auth (JWT + cookie), security (headers, rate limiting)
    │   ├── routes/          # auth, stock, requests, alerts, handovers, loans, metrics, events
    │   └── services/        # partIdentity, compatibility, partFacts, dispatch, waveService,
    │                        # privacy, riskService, demoService, groqService, telegramBot,
    │                        # handoverService, loanScheduler, eventBus
    ├── benchmark/           # labelled part pairs and the supplier-order simulation
    └── tests/
```

</details>

## What's next

- **WhatsApp alerts** to replace Telegram in production, where dealers already work.
- **A phone call** when an urgent alert is not seen. It needs a paid calling service.
- **Paid GSTIN lookup** to read a company's legal name and address straight from the GST registry.
- **A street-level map** for the control room, using the company's real location instead of the schematic grid.

## Limitations

- NextBay is a prototype. No factory or dealer has used it for a real breakdown yet. The plan for that is in [docs/ROLLOUT.md](docs/ROLLOUT.md), with an [interview sheet](docs/INTERVIEWS.md).
- The person fitting a part decides whether to use a substitute. NextBay states the difference and does not approve a swap.
- Matching knows bearings, belts, contactors, seals, sensors and a few more families. For anything else it compares part numbers and says "Check first".
- Demo data is sample data: the factories, dealers and stock shown are seeded for the demo.
- Stock quantities are not tracked by design (see Design decisions).
- The live demo backend is on a free tier and sleeps when idle, so the first load can be slow.


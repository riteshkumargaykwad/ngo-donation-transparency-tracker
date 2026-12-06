# TrustLedger NGO — Donation Transparency Tracker

A full-stack, production-grade 3-tier web platform ensuring end-to-end financial accountability for NGO fundraising through **milestone-gated escrow releases**, **vendor GST invoice tracking**, **automated transparency scoring**, and a **tamper-evident SHA-256 hash-chained audit ledger**.

---

## Tech Stack

| Layer | Technologies |
| :--- | :--- |
| **Tier 1 — Frontend SPA** | React 18, Vite 6, Tailwind CSS 3.4, Chart.js (`react-chartjs-2`), React Router v6, Axios, Lucide Icons |
| **Tier 2 — Backend API** | Go 1.22+, Gin Web Framework, GORM, JWT (`golang-jwt/jwt/v5`), `bcrypt`, Rate Limiter, Swagger UI (`/docs`) |
| **Tier 3 — Database & Storage** | PostgreSQL 15+ (`ngo_tracker_db` — 11 relational tables, JSONB evidence, ACID transactions) + Pluggable Local / Cloudinary Storage |
| **External Integrations** | Pluggable Payment Gateway (`mock` local simulator / `razorpay` HMAC-SHA256) & Mailer (`log` / `smtp` TLS 587) |

---

## Repository Structure

```text
ngo-donation-transparency-tracker/
├── .github/workflows/ci.yml      # GitHub Actions CI (Go vet/test/build + React production build)
├── .vscode/                      # VS Code recommended extensions & 1-click launch tasks
├── backend/                      # Go (Gin + GORM) Clean Architecture REST API
│   ├── cmd/api/main.go           # Main API server (:8080)
│   ├── cmd/migrate/main.go       # Auto-DB creator, SQL migration runner & demo seeder
│   ├── internal/
│   │   ├── config/               # Environment loader & DSN builder
│   │   ├── database/             # Connection pool, migrations & seed dataset
│   │   ├── domain/               # GORM entities & JSONB types
│   │   ├── handlers/             # Auth, Campaign, Donation, Admin & Swagger controllers
│   │   ├── middleware/           # JWT Bearer Auth, RBAC, CORS, Logger, IP Rate Limiter
│   │   ├── pkg/                  # HashChain (SHA-256), JWT, Storage, Payment, Mailer, Receipt
│   │   └── services/             # Escrow release engine, Transparency score & Audit service
│   └── migrations/               # Versioned SQL migrations (001_initial_schema.up/down.sql)
├── frontend/                     # React 18 + Tailwind CSS + Chart.js SPA (:5173)
│   └── src/
│       ├── components/           # Navbar (with Notification Bell), Footer, StatusBadge, ProtectedRoute
│       ├── context/              # AuthContext (JWT persistence & session sync)
│       ├── pages/                # HomePage, CampaignDetail, Donor, NGO & Admin Dashboards
│       └── services/             # Axios client, multipart upload & receipt helpers
├── docs/                         # Architecture, Database Schema & Production Deployment guides
└── scripts/                      # PowerShell launcher (start-dev.ps1) & live API verifier
```

---

## Running the Full Application Locally

### Option A — One Command PowerShell Launcher
From `F:\Ngo Project`:
```powershell
.\scripts\start-dev.ps1
```

### Option B — Two Terminals in VS Code (`Ctrl + ~`)

**Terminal 1 — Start Go Backend (`http://localhost:8080`):**
```powershell
cd backend
go run ./cmd/api
```

**Terminal 2 — Start React Frontend (`http://localhost:5173`):**
```powershell
cd frontend
npm run dev
```

Then open **http://localhost:5173** in your browser!
- **Interactive Swagger API Docs**: http://localhost:8080/docs
- **Live Health & SHA-256 Chain Status**: http://localhost:8080/api/v1/health

---

## Demo Role Accounts (One-Click Sign In Available on `/login`)

| Role | Email | Password | Capabilities |
| :--- | :--- | :--- | :--- |
| **Donor** | `donor@ngotracker.org` | `Donor@123` | Donate via Escrow Gateway, view milestone timeline & print SHA-256 receipts |
| **NGO Admin (Verified)** | `ashahealth@ngo.org` | `Ngo@1234` | Launch campaigns, upload milestone evidence & log vendor GST invoices |
| **NGO Admin (Pending)** | `pawsrescue@ngo.org` | `Ngo@1234` | Upload registration certificates for Admin compliance verification |
| **Platform Admin** | `admin@ngotracker.org` | `Admin@123` | Verify NGOs, approve campaigns, release escrow tranches & verify SHA-256 chain |

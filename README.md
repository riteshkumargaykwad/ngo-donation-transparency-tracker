# NGO Donation Transparency Tracker

A production-grade, 3-tier web platform ensuring end-to-end financial accountability for NGO fundraising through **milestone-gated fund releases**, **invoice-backed expense tracking**, **real-time transparency scoring**, and a **tamper-evident SHA-256 hash-chained audit ledger**.

---

## Architecture Overview

| Tier | Stack | Responsibilities |
| :--- | :--- | :--- |
| **Tier 1 — Presentation** | React 18+, Vite, Tailwind CSS, Chart.js | Donor Dashboard, NGO Admin Panel, Platform Admin Panel, Interactive Timelines & Analytics |
| **Tier 2 — Application** | Go (1.22+), Gin REST API, GORM, JWT + RBAC, Swaggo | Auth, Campaign State Machine, Milestone-Gated Fund Engine, Transparency Score Calculator, Hash-Chained Audit Service |
| **Tier 3 — Data & Storage** | PostgreSQL 15+ & Local / Cloudinary Storage | ACID relational transactions (`users`, `ngos`, `campaigns`, `campaign_tiers`, `milestones`, `expenses`, `donations`, `audit_log`, `notifications`, `fraud_reports`) + Invoice/Evidence storage |

---

## Monorepo Structure

```text
ngo-donation-transparency-tracker/
├── .github/workflows/ci.yml   # Automated CI for Go API & React SPA
├── backend/                   # Go (Gin + GORM) Clean Architecture API
│   ├── cmd/api/               # Application entrypoint (ngo-tracker-api)
│   ├── internal/
│   │   ├── config/            # Environment & runtime configuration
│   │   ├── database/          # PostgreSQL connection pool, migrations & seeders
│   │   ├── domain/            # Domain models & interfaces
│   │   ├── handlers/          # REST controllers & Swagger annotations
│   │   ├── middleware/        # JWT Auth, RBAC, CORS, Request Logger, Rate Limit
│   │   ├── pkg/               # Pluggable Payment, Storage, Mailer, Receipt & HashChain
│   │   ├── repositories/      # GORM PostgreSQL repositories
│   │   └── services/          # Business logic, fund release & transparency engine
│   ├── migrations/            # Versioned SQL schema migrations
│   └── .env.example           # Backend environment template
├── frontend/                  # React + Tailwind CSS + Chart.js SPA
│   └── .env.example           # Frontend environment template
└── docs/                      # Architecture & API documentation
```

---

## Prerequisites Verified

- **Go**: 1.22+
- **Node.js**: 20+ & npm 10+
- **PostgreSQL**: 15+
- **Git**: 2.40+

---

## Quick Start (Local Development)

1. **Database Setup**: Create the `ngo_tracker_db` database in PostgreSQL.
2. **Backend**:
   ```powershell
   cd backend
   Copy-Item .env.example .env
   # Update DB_PASSWORD in backend/.env
   go run ./cmd/api
   ```
3. **Frontend**:
   ```powershell
   cd frontend
   Copy-Item .env.example .env
   npm install
   npm run dev
   ```

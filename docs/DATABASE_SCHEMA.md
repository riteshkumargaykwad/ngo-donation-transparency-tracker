# PostgreSQL Database Schema & Demo Accounts

## Database Details
- **Database Name**: `ngo_tracker_db`
- **Engine**: PostgreSQL 15+ (Verified on PostgreSQL 18.6)
- **Migration Runner**: `go -C backend run ./cmd/migrate --seed`

---

## Tables Inventory

| # | Table | Primary Key | Purpose |
| :--- | :--- | :--- | :--- |
| 1 | `users` | `user_id` | Donors, NGO Admins, and Platform Admins (`bcrypt` password hashes) |
| 2 | `ngos` | `ngo_id` | Organization registration, verification docs, status (`pending`/`approved`/`rejected`), and `transparency_score` (`0–100`) |
| 3 | `campaigns` | `campaign_id` | Fundraising lifecycle (`draft` → `pending_approval` → `active` → `in_progress` → `completed` / `closed` / `rejected`), `raised_amount`, `released_amount`, `utilized_amount` |
| 4 | `campaign_tiers` | `tier_id` | Suggested impact tiers for donors |
| 5 | `milestones` | `milestone_id` | Phase-ordered milestones gating fund releases (`pending` → `active` → `submitted` → `verified` / `rejected`) with JSONB `evidence_files` |
| 6 | `expenses` | `expense_id` | Vendor GST invoices & utilization line items tied to milestones |
| 7 | `donations` | `donation_id` | Captured & pending donations, gateway references, and tax receipt numbers |
| 8 | `audit_log` | `log_id` | Tamper-evident SHA-256 hash-chained ledger (`prev_hash` → `entry_hash`) |
| 9 | `notifications` | `notif_id` | Real-time user alerts for donations, approvals, and fund releases |
| 10 | `fraud_reports` | `report_id` | Donor-submitted campaign flags reviewed by Platform Admins |
| 11 | `schema_migrations` | `version` | Tracks applied SQL migration versions |

---

## Pre-Seeded Demo Credentials (Local Development)

| Role | Email | Password | Notes |
| :--- | :--- | :--- | :--- |
| **Platform Admin** | `admin@ngotracker.org` | `Admin@123` | Verify NGOs, approve milestones & release funds, inspect SHA-256 audit chain |
| **NGO Admin (Verified)** | `ashahealth@ngo.org` | `Ngo@1234` | Asha Community Health Foundation (has active campaign & Phase 2 pending review) |
| **NGO Admin (Verified)** | `vidyarural@ngo.org` | `Ngo@1234` | Vidya Digital Classrooms Trust |
| **NGO Admin (Pending)** | `pawsrescue@ngo.org` | `Ngo@1234` | Paws & Wildlife Rapid Rescue (awaiting Admin verification) |
| **Donor** | `donor@ngotracker.org` | `Donor@123` | Has existing donations, downloadable receipts, and impact timeline |

-- =============================================================================
-- Migration: 001_initial_schema.up.sql
-- NGO Donation Transparency Tracker - Production PostgreSQL Schema
-- =============================================================================

BEGIN;

-- 1. USERS
CREATE TABLE IF NOT EXISTS users (
  user_id       SERIAL PRIMARY KEY,
  name          VARCHAR(100) NOT NULL,
  email         VARCHAR(150) NOT NULL UNIQUE,
  password_hash VARCHAR(255) NOT NULL,
  role          VARCHAR(20)  NOT NULL CHECK (role IN ('donor', 'ngo', 'admin')),
  is_active     BOOLEAN      NOT NULL DEFAULT TRUE,
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 2. NGOS
CREATE TABLE IF NOT EXISTS ngos (
  ngo_id             SERIAL PRIMARY KEY,
  user_id            INTEGER      NOT NULL UNIQUE REFERENCES users(user_id) ON DELETE CASCADE,
  org_name           VARCHAR(150) NOT NULL,
  reg_number         VARCHAR(50)  NOT NULL UNIQUE,
  description        TEXT         NOT NULL DEFAULT '',
  address            TEXT         NOT NULL,
  website            VARCHAR(255) NOT NULL DEFAULT '',
  docs_url           VARCHAR(500) NOT NULL DEFAULT '',
  verified_status    VARCHAR(20)  NOT NULL DEFAULT 'pending' CHECK (verified_status IN ('pending', 'approved', 'rejected')),
  rejection_reason   TEXT         NOT NULL DEFAULT '',
  transparency_score NUMERIC(5,2) NOT NULL DEFAULT 50.00 CHECK (transparency_score >= 0 AND transparency_score <= 100),
  verified_at        TIMESTAMPTZ,
  created_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  updated_at         TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 3. CAMPAIGNS
CREATE TABLE IF NOT EXISTS campaigns (
  campaign_id           SERIAL PRIMARY KEY,
  ngo_id                INTEGER       NOT NULL REFERENCES ngos(ngo_id) ON DELETE RESTRICT,
  title                 VARCHAR(200)  NOT NULL,
  category              VARCHAR(30)   NOT NULL CHECK (category IN ('health', 'animal_welfare', 'education', 'other')),
  description           TEXT          NOT NULL,
  banner_url            VARCHAR(500)  NOT NULL DEFAULT '',
  target_amount         NUMERIC(12,2) NOT NULL CHECK (target_amount > 0),
  raised_amount         NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (raised_amount >= 0),
  released_amount       NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (released_amount >= 0),
  utilized_amount       NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (utilized_amount >= 0),
  location              VARCHAR(150)  NOT NULL,
  start_date            DATE          NOT NULL,
  end_date              DATE          NOT NULL CHECK (end_date >= start_date),
  status                VARCHAR(30)   NOT NULL DEFAULT 'draft' CHECK (status IN ('draft', 'pending_approval', 'active', 'in_progress', 'completed', 'closed', 'rejected')),
  completion_report_url VARCHAR(500)  NOT NULL DEFAULT '',
  completion_notes      TEXT          NOT NULL DEFAULT '',
  rejection_reason      TEXT          NOT NULL DEFAULT '',
  created_at            TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at            TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- 4. CAMPAIGN TIERS
CREATE TABLE IF NOT EXISTS campaign_tiers (
  tier_id            SERIAL PRIMARY KEY,
  campaign_id        INTEGER       NOT NULL REFERENCES campaigns(campaign_id) ON DELETE CASCADE,
  title              VARCHAR(100)  NOT NULL,
  amount             NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  impact_description VARCHAR(255)  NOT NULL,
  sort_order         INTEGER       NOT NULL DEFAULT 1
);

-- 5. MILESTONES (Milestone-Gated Fund Release)
CREATE TABLE IF NOT EXISTS milestones (
  milestone_id    SERIAL PRIMARY KEY,
  campaign_id     INTEGER       NOT NULL REFERENCES campaigns(campaign_id) ON DELETE CASCADE,
  phase_order     INTEGER       NOT NULL DEFAULT 1,
  title           VARCHAR(200)  NOT NULL,
  description     TEXT          NOT NULL,
  target_amount   NUMERIC(12,2) NOT NULL CHECK (target_amount > 0),
  released_amount NUMERIC(12,2) NOT NULL DEFAULT 0.00 CHECK (released_amount >= 0),
  due_date        DATE,
  status          VARCHAR(20)   NOT NULL DEFAULT 'pending' CHECK (status IN ('pending', 'active', 'submitted', 'verified', 'rejected')),
  evidence_files  JSONB         NOT NULL DEFAULT '[]'::jsonb,
  progress_notes  TEXT          NOT NULL DEFAULT '',
  admin_feedback  TEXT          NOT NULL DEFAULT '',
  verified_by     INTEGER       REFERENCES users(user_id) ON DELETE SET NULL,
  verified_at     TIMESTAMPTZ,
  created_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW(),
  updated_at      TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- 6. EXPENSES (Invoice-Backed Utilization)
CREATE TABLE IF NOT EXISTS expenses (
  expense_id   SERIAL PRIMARY KEY,
  milestone_id INTEGER       NOT NULL REFERENCES milestones(milestone_id) ON DELETE CASCADE,
  campaign_id  INTEGER       NOT NULL REFERENCES campaigns(campaign_id) ON DELETE CASCADE,
  item_name    VARCHAR(150)  NOT NULL,
  vendor_name  VARCHAR(150)  NOT NULL DEFAULT '',
  amount       NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  invoice_url  VARCHAR(500)  NOT NULL,
  notes        TEXT          NOT NULL DEFAULT '',
  uploaded_by  INTEGER       NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  uploaded_at  TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- 7. DONATIONS
CREATE TABLE IF NOT EXISTS donations (
  donation_id        SERIAL PRIMARY KEY,
  donor_id           INTEGER       NOT NULL REFERENCES users(user_id) ON DELETE RESTRICT,
  campaign_id        INTEGER       NOT NULL REFERENCES campaigns(campaign_id) ON DELETE RESTRICT,
  tier_id            INTEGER       REFERENCES campaign_tiers(tier_id) ON DELETE SET NULL,
  amount             NUMERIC(12,2) NOT NULL CHECK (amount > 0),
  currency           VARCHAR(10)   NOT NULL DEFAULT 'INR',
  transaction_ref    VARCHAR(100)  NOT NULL UNIQUE,
  gateway_provider   VARCHAR(30)   NOT NULL DEFAULT 'mock',
  gateway_order_id   VARCHAR(100)  NOT NULL DEFAULT '',
  gateway_payment_id VARCHAR(100)  NOT NULL DEFAULT '',
  payment_status     VARCHAR(20)   NOT NULL DEFAULT 'pending' CHECK (payment_status IN ('pending', 'captured', 'failed', 'refunded')),
  is_recurring       BOOLEAN       NOT NULL DEFAULT FALSE,
  is_anonymous       BOOLEAN       NOT NULL DEFAULT FALSE,
  donor_message      VARCHAR(300)  NOT NULL DEFAULT '',
  receipt_number     VARCHAR(50)   UNIQUE,
  receipt_url        VARCHAR(500)  NOT NULL DEFAULT '',
  donated_at         TIMESTAMPTZ   NOT NULL DEFAULT NOW()
);

-- 8. AUDIT LOG (SHA-256 Cryptographic Hash Chain)
CREATE TABLE IF NOT EXISTS audit_log (
  log_id      SERIAL PRIMARY KEY,
  entity_type VARCHAR(50)  NOT NULL,
  entity_id   INTEGER      NOT NULL,
  action      VARCHAR(50)  NOT NULL,
  actor_id    INTEGER      REFERENCES users(user_id) ON DELETE SET NULL,
  metadata    JSONB        NOT NULL DEFAULT '{}'::jsonb,
  timestamp   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  prev_hash   VARCHAR(64)  NOT NULL,
  entry_hash  VARCHAR(64)  NOT NULL UNIQUE
);

-- 9. NOTIFICATIONS
CREATE TABLE IF NOT EXISTS notifications (
  notif_id   SERIAL PRIMARY KEY,
  user_id    INTEGER      NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  title      VARCHAR(150) NOT NULL DEFAULT 'Notification',
  message    TEXT         NOT NULL,
  notif_type VARCHAR(30)  NOT NULL DEFAULT 'info',
  is_read    BOOLEAN      NOT NULL DEFAULT FALSE,
  sent_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

-- 10. FRAUD REPORTS (Flag Suspicious Campaign)
CREATE TABLE IF NOT EXISTS fraud_reports (
  report_id    SERIAL PRIMARY KEY,
  campaign_id  INTEGER      NOT NULL REFERENCES campaigns(campaign_id) ON DELETE CASCADE,
  reporter_id  INTEGER      NOT NULL REFERENCES users(user_id) ON DELETE CASCADE,
  reason       VARCHAR(100) NOT NULL,
  details      TEXT         NOT NULL,
  evidence_url VARCHAR(500) NOT NULL DEFAULT '',
  status       VARCHAR(20)  NOT NULL DEFAULT 'open' CHECK (status IN ('open', 'investigating', 'resolved', 'dismissed')),
  admin_notes  TEXT         NOT NULL DEFAULT '',
  resolved_by  INTEGER      REFERENCES users(user_id) ON DELETE SET NULL,
  created_at   TIMESTAMPTZ  NOT NULL DEFAULT NOW(),
  resolved_at  TIMESTAMPTZ
);

-- PERFORMANCE INDEXES
CREATE INDEX IF NOT EXISTS idx_ngos_verified_status ON ngos(verified_status);
CREATE INDEX IF NOT EXISTS idx_campaigns_ngo_id ON campaigns(ngo_id);
CREATE INDEX IF NOT EXISTS idx_campaigns_status_category ON campaigns(status, category);
CREATE INDEX IF NOT EXISTS idx_milestones_campaign_phase ON milestones(campaign_id, phase_order);
CREATE INDEX IF NOT EXISTS idx_expenses_milestone_id ON expenses(milestone_id);
CREATE INDEX IF NOT EXISTS idx_expenses_campaign_id ON expenses(campaign_id);
CREATE INDEX IF NOT EXISTS idx_donations_donor_id ON donations(donor_id);
CREATE INDEX IF NOT EXISTS idx_donations_campaign_status ON donations(campaign_id, payment_status);
CREATE INDEX IF NOT EXISTS idx_audit_log_entity ON audit_log(entity_type, entity_id);
CREATE INDEX IF NOT EXISTS idx_notifications_user_unread ON notifications(user_id, is_read);
CREATE INDEX IF NOT EXISTS idx_fraud_reports_status ON fraud_reports(status);

COMMIT;

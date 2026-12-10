-- =============================================================================
-- Migration: 002_enterprise_auth_and_otp.up.sql
-- Enterprise Account Security, Brute-Force Lockout & Mobile OTP Authentication
-- =============================================================================

BEGIN;

-- 1. Enhance users table with mobile identity & enterprise security telemetry
ALTER TABLE users
  ADD COLUMN IF NOT EXISTS phone VARCHAR(20),
  ADD COLUMN IF NOT EXISTS phone_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS email_verified BOOLEAN NOT NULL DEFAULT FALSE,
  ADD COLUMN IF NOT EXISTS failed_login_attempts INTEGER NOT NULL DEFAULT 0,
  ADD COLUMN IF NOT EXISTS locked_until TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_login_at TIMESTAMPTZ,
  ADD COLUMN IF NOT EXISTS last_login_ip VARCHAR(64) NOT NULL DEFAULT '';

CREATE UNIQUE INDEX IF NOT EXISTS idx_users_phone_unique
  ON users(phone)
  WHERE phone IS NOT NULL AND phone <> '';

-- 2. Cryptographically Hashed One-Time Passwords (OTP) Ledger
CREATE TABLE IF NOT EXISTS otp_codes (
  otp_id        SERIAL PRIMARY KEY,
  phone         VARCHAR(20)  NOT NULL,
  purpose       VARCHAR(30)  NOT NULL CHECK (purpose IN ('login', 'signup_verify', 'phone_bind')),
  code_hash     VARCHAR(255) NOT NULL,
  attempts      INTEGER      NOT NULL DEFAULT 0,
  max_attempts  INTEGER      NOT NULL DEFAULT 5,
  expires_at    TIMESTAMPTZ  NOT NULL,
  consumed_at   TIMESTAMPTZ,
  requester_ip  VARCHAR(64)  NOT NULL DEFAULT '',
  created_at    TIMESTAMPTZ  NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_otp_codes_phone_purpose
  ON otp_codes(phone, purpose, created_at DESC);

-- 3. Backfill verified mobile numbers for pre-seeded demo accounts so Mobile OTP Login works immediately
UPDATE users SET phone = '+919900001111', phone_verified = TRUE, email_verified = TRUE
  WHERE email = 'admin@ngotracker.org' AND (phone IS NULL OR phone = '');

UPDATE users SET phone = '+919820112233', phone_verified = TRUE, email_verified = TRUE
  WHERE email = 'ashahealth@ngo.org' AND (phone IS NULL OR phone = '');

UPDATE users SET phone = '+919811009988', phone_verified = TRUE, email_verified = TRUE
  WHERE email = 'vidyarural@ngo.org' AND (phone IS NULL OR phone = '');

UPDATE users SET phone = '+919845012345', phone_verified = TRUE, email_verified = TRUE
  WHERE email = 'pawsrescue@ngo.org' AND (phone IS NULL OR phone = '');

UPDATE users SET phone = '+919876543210', phone_verified = TRUE, email_verified = TRUE
  WHERE email = 'donor@ngotracker.org' AND (phone IS NULL OR phone = '');

COMMIT;

-- =============================================================================
-- Migration: 002_enterprise_auth_and_otp.down.sql
-- =============================================================================

BEGIN;

DROP TABLE IF EXISTS otp_codes CASCADE;

DROP INDEX IF EXISTS idx_users_phone_unique;

ALTER TABLE users
  DROP COLUMN IF EXISTS last_login_ip,
  DROP COLUMN IF EXISTS last_login_at,
  DROP COLUMN IF EXISTS locked_until,
  DROP COLUMN IF EXISTS failed_login_attempts,
  DROP COLUMN IF EXISTS email_verified,
  DROP COLUMN IF EXISTS phone_verified,
  DROP COLUMN IF EXISTS phone;

COMMIT;

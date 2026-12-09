-- RatAvert final-submission requirements (December 2026).
-- Safe to run more than once: every statement is idempotent.
-- The backend runs this file automatically at startup (db.init).

-- ── Accounts: email, verification and forced password change ──────────────
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS email text;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS email_verified boolean NOT NULL DEFAULT true;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS must_change_password boolean NOT NULL DEFAULT false;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS temp_password_expires_at timestamptz;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS password_changed_at timestamptz;
ALTER TABLE accounts ADD COLUMN IF NOT EXISTS last_login_at timestamptz;
CREATE UNIQUE INDEX IF NOT EXISTS accounts_email_key ON accounts (lower(email)) WHERE email IS NOT NULL;

-- ── One-time email codes (verification and password reset) ────────────────
CREATE TABLE IF NOT EXISTS email_tokens (
  id          bigserial PRIMARY KEY,
  username    text NOT NULL,
  purpose     text NOT NULL CHECK (purpose IN ('verify', 'reset')),
  code_hash   text NOT NULL,
  expires_at  timestamptz NOT NULL,
  used_at     timestamptz,
  attempts    integer NOT NULL DEFAULT 0,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS email_tokens_lookup_idx ON email_tokens (username, purpose, created_at DESC);
ALTER TABLE email_tokens ENABLE ROW LEVEL SECURITY;

-- ── Application notifications ──────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS notifications (
  id          bigserial PRIMARY KEY,
  recipient   text NOT NULL,
  type        text NOT NULL,
  title       text NOT NULL,
  message     text NOT NULL DEFAULT '',
  link        text,
  is_read     boolean NOT NULL DEFAULT false,
  read_at     timestamptz,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS notifications_recipient_idx ON notifications (recipient, created_at DESC);
ALTER TABLE notifications ENABLE ROW LEVEL SECURITY;

-- ── Activity logs / audit trail ─────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS activity_logs (
  id          bigserial PRIMARY KEY,
  username    text NOT NULL,
  role        text NOT NULL,
  action      text NOT NULL,
  module      text NOT NULL,
  description text NOT NULL DEFAULT '',
  status      text NOT NULL DEFAULT 'success',
  ip_address  text,
  created_at  timestamptz NOT NULL DEFAULT now()
);
CREATE INDEX IF NOT EXISTS activity_logs_created_idx ON activity_logs (created_at DESC);
CREATE INDEX IF NOT EXISTS activity_logs_user_idx ON activity_logs (username);
ALTER TABLE activity_logs ENABLE ROW LEVEL SECURITY;

-- Audit records are append-only: block every UPDATE, DELETE and TRUNCATE,
-- including from the backend itself.
CREATE OR REPLACE FUNCTION activity_logs_block_change() RETURNS trigger
LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  RAISE EXCEPTION 'activity_logs is append-only; records cannot be changed or deleted';
END;
$$;
DROP TRIGGER IF EXISTS activity_logs_no_update_delete ON activity_logs;
CREATE TRIGGER activity_logs_no_update_delete
  BEFORE UPDATE OR DELETE ON activity_logs
  FOR EACH ROW EXECUTE FUNCTION activity_logs_block_change();
DROP TRIGGER IF EXISTS activity_logs_no_truncate ON activity_logs;
CREATE TRIGGER activity_logs_no_truncate
  BEFORE TRUNCATE ON activity_logs
  FOR EACH STATEMENT EXECUTE FUNCTION activity_logs_block_change();

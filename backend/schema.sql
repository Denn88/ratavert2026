-- RatAvert database schema (Supabase PostgreSQL).
-- Run this once in the Supabase SQL Editor on a new, empty project.
-- After that, the backend applies migrations/*.sql automatically at startup.

-- ── Accounts ────────────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS accounts (
  username                  text PRIMARY KEY,
  password_hash             text NOT NULL,
  role                      text NOT NULL DEFAULT 'user' CHECK (role IN ('admin', 'user')),
  active                    boolean NOT NULL DEFAULT true,
  created_at                timestamptz NOT NULL DEFAULT now(),
  email                     text,
  email_verified            boolean NOT NULL DEFAULT true,
  must_change_password      boolean NOT NULL DEFAULT false,
  temp_password_expires_at  timestamptz,
  password_changed_at       timestamptz,
  last_login_at             timestamptz
);
CREATE UNIQUE INDEX IF NOT EXISTS accounts_email_key ON accounts (lower(email)) WHERE email IS NOT NULL;

-- ── Small key/value store for server secrets (pairing salt) ────────────────
CREATE TABLE IF NOT EXISTS app_meta (
  key   text PRIMARY KEY,
  value text NOT NULL
);

-- ── Raspberry Pi device ─────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS device (
  id              integer PRIMARY KEY CHECK (id = 1),
  ip              text,
  owner           text,
  online          boolean NOT NULL DEFAULT false,
  armed_lights    boolean NOT NULL DEFAULT true,
  armed_audio     boolean NOT NULL DEFAULT true,
  armed_pepper    boolean NOT NULL DEFAULT true,
  armed_last      boolean NOT NULL DEFAULT true,
  armed_vibrate   boolean DEFAULT true,
  last_seen       timestamptz,
  name            text,
  device_key      text,
  detecting       boolean DEFAULT true,
  reserved_owner  text,
  pair_hash       text,
  last_owner      text
);

-- ── Global settings ─────────────────────────────────────────────────────────
CREATE TABLE IF NOT EXISTS settings (
  id                  integer PRIMARY KEY CHECK (id = 1),
  detecting           boolean NOT NULL DEFAULT true,
  detection_interval  integer NOT NULL DEFAULT 20
);

-- ── Rat detections reported by the Pi ───────────────────────────────────────
CREATE TABLE IF NOT EXISTS detections (
  id             text PRIMARY KEY,
  "timestamp"    timestamptz NOT NULL,
  confidence     double precision,
  photo_path     text,
  actions_fired  jsonb NOT NULL DEFAULT '[]'::jsonb,
  escalated      boolean NOT NULL DEFAULT false,
  created_at     timestamptz NOT NULL DEFAULT now(),
  source         text NOT NULL DEFAULT 'device',
  captured_by    text,
  device_id      integer DEFAULT 1
);
CREATE INDEX IF NOT EXISTS detections_timestamp_idx ON detections ("timestamp" DESC);

-- ── Deterrent trigger events (automatic and manual) ────────────────────────
CREATE TABLE IF NOT EXISTS trigger_events (
  id            text PRIMARY KEY,
  type          text NOT NULL,
  status        text NOT NULL DEFAULT 'pending',
  source        text NOT NULL,
  is_rat        boolean NOT NULL DEFAULT false,
  is_last       boolean NOT NULL DEFAULT false,
  detail        text,
  requested_by  text,
  detection_id  text REFERENCES detections(id) ON DELETE SET NULL,
  confidence    double precision,
  fired_at      timestamptz,
  created_at    timestamptz NOT NULL DEFAULT now(),
  device_id     integer DEFAULT 1
);
CREATE INDEX IF NOT EXISTS trigger_events_detection_idx ON trigger_events (detection_id);
CREATE INDEX IF NOT EXISTS trigger_events_created_at_idx ON trigger_events (created_at DESC);
CREATE INDEX IF NOT EXISTS trigger_events_requested_idx ON trigger_events (requested_by);

-- ── Command queue (dashboard → Pi) ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS commands (
  id                text PRIMARY KEY,
  type              text NOT NULL,
  duration          double precision NOT NULL DEFAULT 2,
  status            text NOT NULL DEFAULT 'pending',
  trigger_event_id  text REFERENCES trigger_events(id) ON DELETE SET NULL,
  created_at        timestamptz NOT NULL DEFAULT now(),
  device_id         integer DEFAULT 1
);
CREATE INDEX IF NOT EXISTS commands_queue_idx ON commands (status, created_at);

-- ── Stored weekly report snapshots ──────────────────────────────────────────
CREATE TABLE IF NOT EXISTS weekly_reports (
  id                    text PRIMARY KEY,
  device_owner          text,
  device_ip             text,
  period_since          timestamptz NOT NULL,
  period_until          timestamptz NOT NULL,
  generated_at          timestamptz NOT NULL,
  detections_total      integer NOT NULL DEFAULT 0,
  detections_escalated  integer NOT NULL DEFAULT 0,
  deterrence_json       jsonb NOT NULL DEFAULT '{}'::jsonb,
  entries_json          jsonb NOT NULL DEFAULT '[]'::jsonb,
  device_id             integer DEFAULT 1
);
CREATE INDEX IF NOT EXISTS weekly_reports_generated_idx ON weekly_reports (generated_at DESC);

-- Only the backend (service connection) reads these tables; the public API keys get nothing.
ALTER TABLE accounts        ENABLE ROW LEVEL SECURITY;
ALTER TABLE app_meta        ENABLE ROW LEVEL SECURITY;
ALTER TABLE device          ENABLE ROW LEVEL SECURITY;
ALTER TABLE settings        ENABLE ROW LEVEL SECURITY;
ALTER TABLE detections      ENABLE ROW LEVEL SECURITY;
ALTER TABLE trigger_events  ENABLE ROW LEVEL SECURITY;
ALTER TABLE commands        ENABLE ROW LEVEL SECURITY;
ALTER TABLE weekly_reports  ENABLE ROW LEVEL SECURITY;

-- Email codes, notifications and the append-only activity log are created by
-- migrations/001_final_requirements.sql (also run automatically by the backend).

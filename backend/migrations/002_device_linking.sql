-- Device linking by administrators (December 2026). Idempotent.
-- last_owner remembers who had the device before it was unlinked, so relinking
-- it to the same account keeps that account's history.
ALTER TABLE device ADD COLUMN IF NOT EXISTS last_owner text;

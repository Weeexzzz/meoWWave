ALTER TABLE user_grants ADD COLUMN expires_at INTEGER;
CREATE TABLE admin_dialogs (
 admin_id TEXT PRIMARY KEY, state TEXT NOT NULL, expires_at INTEGER NOT NULL
);
CREATE TABLE promo_codes (
 code_hash TEXT PRIMARY KEY, code_preview TEXT NOT NULL, batch_id TEXT NOT NULL,
 kind TEXT NOT NULL CHECK(kind IN ('badge','item','club','role')), value TEXT NOT NULL,
 duration_days INTEGER CHECK(duration_days IS NULL OR (kind='club' AND duration_days>0)),
 created_by TEXT NOT NULL, created_at INTEGER NOT NULL, expires_at INTEGER,
 claim_id TEXT, redeemed_by TEXT REFERENCES users(id), redeemed_at INTEGER, revoked_at INTEGER,
 CHECK((redeemed_by IS NULL)=(redeemed_at IS NULL))
);
CREATE INDEX promo_batch ON promo_codes(batch_id);
CREATE INDEX promo_open ON promo_codes(expires_at) WHERE revoked_at IS NULL AND redeemed_by IS NULL;


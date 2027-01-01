ALTER TABLE users ADD COLUMN banned_by TEXT NOT NULL DEFAULT '';
CREATE TABLE tg_admin_groups(chat_id TEXT PRIMARY KEY, connected_by TEXT NOT NULL, created_at INTEGER NOT NULL);
CREATE TABLE tg_admin_names(admin_id TEXT PRIMARY KEY, nickname TEXT NOT NULL, normalized TEXT NOT NULL UNIQUE);

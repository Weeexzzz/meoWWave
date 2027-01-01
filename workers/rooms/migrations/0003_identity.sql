ALTER TABLE sessions ADD COLUMN revoked_at INTEGER;
CREATE TABLE account_profiles(user_id TEXT PRIMARY KEY REFERENCES users(id),revision INTEGER NOT NULL,body TEXT NOT NULL);
CREATE TABLE profile_media(user_id TEXT REFERENCES users(id),media_key TEXT PRIMARY KEY, mime TEXT NOT NULL,backend TEXT NOT NULL);
CREATE TABLE media_parts(media_key TEXT,part INTEGER,bytes TEXT NOT NULL,PRIMARY KEY(media_key,part));
CREATE TABLE directory(user_id TEXT PRIMARY KEY REFERENCES users(id),code TEXT UNIQUE NOT NULL,nick TEXT,photo TEXT);
CREATE TABLE friendships(sender TEXT REFERENCES users(id),recipient TEXT REFERENCES users(id),at INTEGER NOT NULL,accepted INTEGER NOT NULL DEFAULT 0,PRIMARY KEY(sender,recipient),CHECK(sender<>recipient));
CREATE UNIQUE INDEX one_friendship ON friendships(min(sender,recipient),max(sender,recipient));
CREATE INDEX friends_in ON friendships(recipient);


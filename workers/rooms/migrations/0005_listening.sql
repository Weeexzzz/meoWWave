ALTER TABLE users ADD COLUMN listening_ms INTEGER NOT NULL DEFAULT 0;
ALTER TABLE sessions ADD COLUMN listening_ms INTEGER NOT NULL DEFAULT 0;

-- A repeated exit for the same session cannot credit the same interval twice.
CREATE TRIGGER credit_listening AFTER UPDATE OF listening_ms ON sessions
WHEN NEW.listening_ms > OLD.listening_ms AND OLD.kind = 'session'
BEGIN
  UPDATE users SET listening_ms = listening_ms + NEW.listening_ms - OLD.listening_ms WHERE id = NEW.user_id;
END;

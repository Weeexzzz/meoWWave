CREATE TABLE app_access(id INTEGER PRIMARY KEY CHECK(id=1), maintenance_until INTEGER NOT NULL DEFAULT 0, minimum_version TEXT NOT NULL DEFAULT '');
INSERT INTO app_access(id) VALUES(1);

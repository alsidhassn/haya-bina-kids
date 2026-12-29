CREATE TABLE ai_settings (id TEXT PRIMARY KEY, ciphertext TEXT NOT NULL, iv TEXT NOT NULL, updated_at TEXT NOT NULL);
--> statement-breakpoint
CREATE TABLE ai_limits (bucket TEXT PRIMARY KEY, count INTEGER NOT NULL DEFAULT 0);

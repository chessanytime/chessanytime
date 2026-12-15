CREATE TABLE IF NOT EXISTS study_cycles (
 id TEXT PRIMARY KEY, username TEXT NOT NULL, study_id TEXT NOT NULL, number INTEGER NOT NULL, total INTEGER NOT NULL CHECK(total>0),
 started_at TEXT NOT NULL DEFAULT CURRENT_TIMESTAMP, completed_at TEXT, current_puzzle INTEGER NOT NULL DEFAULT 1,
 UNIQUE(username,study_id,number)
);
CREATE INDEX IF NOT EXISTS study_cycles_owner ON study_cycles(username,study_id);
CREATE TABLE IF NOT EXISTS study_results (
 cycle_id TEXT NOT NULL REFERENCES study_cycles(id) ON DELETE CASCADE, puzzle INTEGER NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('correct','incorrect','assisted','unavailable')), seconds INTEGER NOT NULL CHECK(seconds>=0),
 PRIMARY KEY(cycle_id,puzzle)
);
CREATE TABLE IF NOT EXISTS study_checkpoints (
 cycle_id TEXT NOT NULL REFERENCES study_cycles(id) ON DELETE CASCADE, puzzle INTEGER NOT NULL,
 wrong INTEGER NOT NULL DEFAULT 0, assisted INTEGER NOT NULL DEFAULT 0, seconds INTEGER NOT NULL DEFAULT 0,
 PRIMARY KEY(cycle_id,puzzle)
);
CREATE TABLE IF NOT EXISTS study_activity (
 cycle_id TEXT PRIMARY KEY REFERENCES study_cycles(id) ON DELETE CASCADE,
 last_result_at TEXT NOT NULL
);

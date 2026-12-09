CREATE TABLE IF NOT EXISTS study_move_attempts (
 cycle_id TEXT NOT NULL,
 puzzle INTEGER NOT NULL,
 attempt_id TEXT NOT NULL,
 fen TEXT NOT NULL,
 uci TEXT NOT NULL,
 san TEXT NOT NULL,
 correct INTEGER NOT NULL,
 recorded_at INTEGER NOT NULL,
 PRIMARY KEY (cycle_id,puzzle,attempt_id)
);
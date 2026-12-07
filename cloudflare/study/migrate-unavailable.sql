-- Run once in D1 before deploying the new Worker. Keeps all existing results.
CREATE TABLE study_results_upgrade (
 cycle_id TEXT NOT NULL REFERENCES study_cycles(id) ON DELETE CASCADE,
 puzzle INTEGER NOT NULL,
 status TEXT NOT NULL CHECK(status IN ('correct','incorrect','assisted','unavailable')),
 seconds INTEGER NOT NULL CHECK(seconds>=0),
 PRIMARY KEY(cycle_id,puzzle)
);
INSERT INTO study_results_upgrade SELECT cycle_id,puzzle,status,seconds FROM study_results;
-- Keep a backup of the old table instead of deleting any results.
ALTER TABLE study_results RENAME TO study_results_pre_ungraded;
ALTER TABLE study_results_upgrade RENAME TO study_results;

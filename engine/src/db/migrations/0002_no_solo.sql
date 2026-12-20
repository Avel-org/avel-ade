-- Migration 0002: solo mode is gone from the ADE, and agents no longer have a character.
--
-- A lease is now 'pair' or 'agent'. SQLite can't change a CHECK in place, so lease is rebuilt the SQLite way (create,
-- copy, drop, rename) with foreign keys off; the runner checks every link before it commits. A stored 'solo' becomes
-- 'pair', the nearest mode left: a person drives.
--
-- receipt.mode keeps 'solo' on purpose. A receipt is stored exactly as the factory signed it, and the factory still
-- allows solo, so the ADE neither refuses nor rewrites one that says it. A later migration closes it once the factory
-- drops solo too (docs/factory-alignment.md, Modes).

CREATE TABLE lease_new (
  id            TEXT    NOT NULL PRIMARY KEY,
  module_id     TEXT    NOT NULL REFERENCES work_order (module_id),
  holder_id     TEXT    NOT NULL REFERENCES user (id),
  mode          TEXT    NOT NULL CHECK (mode IN ('pair', 'agent')),
  state         TEXT    NOT NULL CHECK (state IN ('active', 'handed_back', 'released', 'expired')),
  fencing_token INTEGER NOT NULL CHECK (fencing_token >= 1),
  taken_at      INTEGER NOT NULL,
  last_beat_at  INTEGER NOT NULL,
  expires_at    INTEGER NOT NULL,
  row_version   INTEGER NOT NULL CHECK (row_version >= 1),
  CHECK (taken_at <= last_beat_at AND last_beat_at < expires_at)
) STRICT;

INSERT INTO lease_new (id, module_id, holder_id, mode, state, fencing_token, taken_at, last_beat_at, expires_at,
                       row_version)
SELECT id, module_id, holder_id, CASE mode WHEN 'solo' THEN 'pair' ELSE mode END, state, fencing_token, taken_at,
       last_beat_at, expires_at, row_version
FROM lease;

DROP TABLE lease; -- takes its index and its no-delete trigger with it
ALTER TABLE lease_new RENAME TO lease;
CREATE UNIQUE INDEX lease_one_active_per_module ON lease (module_id) WHERE state = 'active';
CREATE TRIGGER lease_no_delete BEFORE DELETE ON lease BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;

-- An agent is its name and its tool's mark; nothing reads a character any more.
ALTER TABLE agent_profile DROP COLUMN character;

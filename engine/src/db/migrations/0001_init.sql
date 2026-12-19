-- Migration 0001: the engine's database. This file is the definition; engine/src/db/schema.ts is generated from it
-- (npm run db:schema) and a test fails if the two drift. Every table, column and link matches the diagram in
-- docs/data-model.md; docs/database.md explains the design. Migrations are forward only: change the database with a new
-- numbered file, never by editing this one once it has shipped.
--
-- Conventions, kept by every table:
--   STRICT tables, so a column only ever holds its declared type. Key columns are NOT NULL (SQLite doesn't imply it).
--   Ids are UUIDv7 text. Times are whole milliseconds since 1970 UTC (`*_at`). Money is whole micros.
--   Booleans are 0 or 1. Hashes are 64 lowercase hex characters. Allowed values are the CHECK lists below; in code
--   they become `as const` arrays in engine/src/db/values.ts, with a test that the two agree.
--   Nothing is deleted: every table refuses DELETE (triggers at the end). Ending something is a state. The engine opens
--   the database with recursive_triggers on, so INSERT OR REPLACE (which deletes the row it replaces) is refused too.
--   The event log also refuses UPDATE, and checks its own numbering and hash chain.

-- ---------------------------------------------------------------- the factory's records (read-only copies)

CREATE TABLE org (
  id         TEXT    NOT NULL PRIMARY KEY,
  name       TEXT    NOT NULL,
  fetched_at INTEGER NOT NULL
) STRICT;

CREATE TABLE user (
  id         TEXT    NOT NULL PRIMARY KEY,
  org_id     TEXT    NOT NULL REFERENCES org (id),
  name       TEXT    NOT NULL,
  email      TEXT    NOT NULL,
  fetched_at INTEGER NOT NULL
) STRICT;

CREATE TABLE mission (
  id         TEXT    NOT NULL PRIMARY KEY,
  org_id     TEXT    NOT NULL REFERENCES org (id),
  name       TEXT    NOT NULL,
  fetched_at INTEGER NOT NULL
) STRICT;

CREATE TABLE work_order (
  module_id           TEXT    NOT NULL PRIMARY KEY,
  mission_id          TEXT    NOT NULL REFERENCES mission (id),
  ref                 TEXT    NOT NULL CHECK (ref GLOB 'M[1-9]*'),
  name                TEXT    NOT NULL,
  goal                TEXT    NOT NULL,
  branch              TEXT    NOT NULL,
  base_commit         TEXT    NOT NULL CHECK (length(base_commit) BETWEEN 7 AND 40 AND base_commit NOT GLOB '*[^0-9a-f]*'),
  version              INTEGER NOT NULL CHECK (version >= 1), -- changes when the owned or protected paths change
  -- Holdouts are counts only: their content is never stored. The deciding set runs only at Gate 5 and is never asked
  -- about; the advisory set can be asked about, pass or fail for the whole set, within a budget for the module's life.
  holdouts_deciding    INTEGER NOT NULL CHECK (holdouts_deciding >= 0),
  holdouts_advisory    INTEGER NOT NULL CHECK (holdouts_advisory >= 0),
  advisory_budget      INTEGER NOT NULL CHECK (advisory_budget >= 0),
  advisory_remaining   INTEGER NOT NULL CHECK (advisory_remaining BETWEEN 0 AND advisory_budget),
  advisory_set_version INTEGER NOT NULL CHECK (advisory_set_version >= 1),
  budget_limit         INTEGER NOT NULL CHECK (budget_limit >= 0),
  budget_spent         INTEGER NOT NULL CHECK (budget_spent >= 0),
  fetched_at           INTEGER NOT NULL
) STRICT;

CREATE TABLE territory_rule (
  module_id TEXT NOT NULL REFERENCES work_order (module_id),
  kind      TEXT NOT NULL CHECK (kind IN ('owned', 'protected')), -- protected: never written on the device; Gate 3's list
  pattern   TEXT NOT NULL CHECK (pattern NOT GLOB '/*' AND pattern NOT GLOB '*..*'),
  PRIMARY KEY (module_id, kind, pattern)
) STRICT;

-- Test ids such as M4-s2 are unique within a module, not across missions (two missions can each have an M4).
CREATE TABLE acceptance_test (
  module_id TEXT NOT NULL REFERENCES work_order (module_id),
  id        TEXT NOT NULL CHECK (id GLOB 'M[1-9]*-s[1-9]*'),
  text      TEXT NOT NULL,
  path      TEXT NOT NULL,
  PRIMARY KEY (module_id, id)
) STRICT;

CREATE TABLE lease (
  id            TEXT    NOT NULL PRIMARY KEY,
  module_id     TEXT    NOT NULL REFERENCES work_order (module_id),
  holder_id     TEXT    NOT NULL REFERENCES user (id),
  mode          TEXT    NOT NULL CHECK (mode IN ('solo', 'pair', 'agent')),
  state         TEXT    NOT NULL CHECK (state IN ('active', 'handed_back', 'released', 'expired')),
  fencing_token INTEGER NOT NULL CHECK (fencing_token >= 1),
  taken_at      INTEGER NOT NULL,
  last_beat_at  INTEGER NOT NULL,
  expires_at    INTEGER NOT NULL,
  row_version   INTEGER NOT NULL CHECK (row_version >= 1),
  CHECK (taken_at <= last_beat_at AND last_beat_at < expires_at)
) STRICT;
CREATE UNIQUE INDEX lease_one_active_per_module ON lease (module_id) WHERE state = 'active';

CREATE TABLE receipt_key (
  key_id     TEXT    NOT NULL PRIMARY KEY,
  alg        TEXT    NOT NULL CHECK (alg = 'Ed25519'),
  spki       TEXT    NOT NULL, -- the public key only
  not_before INTEGER NOT NULL,
  not_after  INTEGER,
  revoked_at INTEGER,
  fetched_at INTEGER NOT NULL,
  CHECK (not_after IS NULL OR not_before < not_after)
) STRICT;

CREATE TABLE receipt (
  id             TEXT    NOT NULL PRIMARY KEY,
  module_id      TEXT    NOT NULL REFERENCES work_order (module_id),
  lease_id       TEXT    NOT NULL REFERENCES lease (id),
  driven_by_id   TEXT    NOT NULL REFERENCES user (id),
  key_id         TEXT    NOT NULL REFERENCES receipt_key (key_id),
  commit_sha     TEXT    NOT NULL CHECK (length(commit_sha) BETWEEN 7 AND 40 AND commit_sha NOT GLOB '*[^0-9a-f]*'),
  verdict        TEXT    NOT NULL CHECK (verdict IN ('verified', 'failed')),
  trust          TEXT    NOT NULL CHECK (trust IN ('sealed', 'split', 'client_hosted')),
  mode           TEXT    NOT NULL CHECK (mode IN ('solo', 'pair', 'agent')),
  event_log_head TEXT    NOT NULL CHECK (length(event_log_head) = 64 AND event_log_head NOT GLOB '*[^0-9a-f]*'),
  event_count    INTEGER NOT NULL CHECK (event_count >= 1),
  locked_passed  INTEGER NOT NULL CHECK (locked_passed >= 0),
  locked_total   INTEGER NOT NULL CHECK (locked_total >= locked_passed),
  hidden_passed  INTEGER NOT NULL CHECK (hidden_passed >= 0),
  hidden_failed  INTEGER NOT NULL CHECK (hidden_failed >= 0),
  refused_writes INTEGER NOT NULL CHECK (refused_writes >= 0),
  digest         TEXT    NOT NULL CHECK (length(digest) = 64 AND digest NOT GLOB '*[^0-9a-f]*'),
  signature      TEXT    NOT NULL CHECK (signature NOT GLOB '*[^A-Za-z0-9_-]*'),
  signed_body    TEXT    NOT NULL CHECK (json_valid(signed_body)), -- exactly as received, so it can be checked again
  created_at     INTEGER NOT NULL,
  fetched_at     INTEGER NOT NULL,
  -- A verified receipt has every locked test passed and no hidden test failed.
  CHECK (verdict <> 'verified' OR (locked_passed = locked_total AND hidden_failed = 0))
) STRICT;

CREATE TABLE proof_file (
  receipt_id TEXT    NOT NULL REFERENCES receipt (id),
  position   INTEGER NOT NULL CHECK (position BETWEEN 0 AND 4),
  name       TEXT    NOT NULL CHECK (name IN ('tests', 'hidden', 'checks', 'diff', 'log')),
  path       TEXT    NOT NULL,
  sha256     TEXT    NOT NULL CHECK (length(sha256) = 64 AND sha256 NOT GLOB '*[^0-9a-f]*'),
  PRIMARY KEY (receipt_id, position),
  -- The five proof files come in a fixed order.
  CHECK (name = CASE position WHEN 0 THEN 'tests' WHEN 1 THEN 'hidden' WHEN 2 THEN 'checks' WHEN 3 THEN 'diff' ELSE 'log' END)
) STRICT;

CREATE TABLE receipt_agent (
  receipt_id          TEXT    NOT NULL REFERENCES receipt (id),
  position            INTEGER NOT NULL CHECK (position >= 0),
  harness             TEXT    NOT NULL CHECK (harness IN ('claude_code', 'codex', 'gemini_cli', 'acp')),
  name                TEXT    NOT NULL,
  model               TEXT    NOT NULL,
  version             TEXT    NOT NULL,
  role                TEXT    NOT NULL CHECK (role IN ('driver', 'advisor', 'off')),
  prompt_digest_count INTEGER NOT NULL CHECK (prompt_digest_count >= 0),
  PRIMARY KEY (receipt_id, position)
) STRICT;

CREATE TABLE receipt_opened_read (
  receipt_id TEXT NOT NULL REFERENCES receipt (id),
  path       TEXT NOT NULL,
  PRIMARY KEY (receipt_id, path)
) STRICT;

-- ---------------------------------------------------------------- this device

CREATE TABLE setting (
  key        TEXT    NOT NULL PRIMARY KEY,
  value      TEXT    NOT NULL CHECK (json_valid(value)),
  updated_at INTEGER NOT NULL
) STRICT;

CREATE TABLE device (
  id             TEXT    NOT NULL PRIMARY KEY,
  user_id        TEXT    NOT NULL REFERENCES user (id),
  name           TEXT    NOT NULL,
  keychain_entry TEXT    NOT NULL, -- the name of the OS keychain entry that holds the token; never the token
  approved_at    INTEGER NOT NULL,
  revoked_at     INTEGER
) STRICT;

CREATE TABLE agent_profile (
  id           TEXT    NOT NULL PRIMARY KEY,
  harness      TEXT    NOT NULL CHECK (harness IN ('claude_code', 'codex', 'gemini_cli', 'acp')),
  adapter      TEXT    NOT NULL CHECK (adapter IN ('acp', 'stream_json')), -- how the engine talks to it
  persona      TEXT    NOT NULL,
  product      TEXT    NOT NULL,
  model        TEXT    NOT NULL, -- one the agent's own tool offers (agents.tune)
  effort       TEXT    NOT NULL DEFAULT 'normal' CHECK (effort IN ('normal', 'high')),
  -- its look in the ADE: {"body","eyes","top","colour"}; picked from the persona name until someone chooses one
  character    TEXT    CHECK (character IS NULL OR (json_valid(character) AND json_type(character) = 'object')),
  command      TEXT    NOT NULL, -- how to start it; agents sign themselves in, so no credentials here
  args         TEXT    NOT NULL CHECK (json_valid(args) AND json_type(args) = 'array'),
  default_role TEXT    NOT NULL CHECK (default_role IN ('driver', 'advisor', 'off')),
  added_at     INTEGER NOT NULL
) STRICT;

-- Large content (patches, terminal output, review text), stored once by its hash. Events and rows point to it.
-- After 90 days unused, a closed session's blobs are pruned: the bytes go, the hash stays, so the log still checks.
CREATE TABLE blob (
  sha256       TEXT    NOT NULL PRIMARY KEY CHECK (length(sha256) = 64 AND sha256 NOT GLOB '*[^0-9a-f]*'),
  size         INTEGER NOT NULL CHECK (size >= 0),
  media_type   TEXT    NOT NULL,
  bytes        BLOB,
  created_at   INTEGER NOT NULL,
  last_used_at INTEGER NOT NULL,
  pruned_at    INTEGER,
  CHECK ((bytes IS NULL) = (pruned_at IS NOT NULL)),
  CHECK (bytes IS NULL OR length(bytes) = size)
) STRICT;

CREATE TABLE room (
  id             TEXT    NOT NULL PRIMARY KEY,
  kind           TEXT    NOT NULL CHECK (kind IN ('local', 'cloud')),
  worktree_path  TEXT,
  remote_room_id TEXT,
  egress         TEXT    NOT NULL CHECK (egress IN ('audit_only', 'enforce')),
  state          TEXT    NOT NULL CHECK (state IN ('starting', 'ready', 'stopped', 'lost')),
  created_at     INTEGER NOT NULL,
  CHECK ((kind = 'local') = (worktree_path IS NOT NULL)),
  CHECK ((kind = 'cloud') = (remote_room_id IS NOT NULL))
) STRICT;

CREATE TABLE session (
  id          TEXT    NOT NULL PRIMARY KEY,
  lease_id    TEXT    NOT NULL REFERENCES lease (id),
  room_id     TEXT    NOT NULL REFERENCES room (id),
  base_commit TEXT    NOT NULL CHECK (length(base_commit) BETWEEN 7 AND 40 AND base_commit NOT GLOB '*[^0-9a-f]*'),
  state       TEXT    NOT NULL CHECK (state IN ('active', 'lease_lost', 'handed_back', 'closed')),
  event_count INTEGER NOT NULL DEFAULT 0, -- kept by the event log's trigger
  head_hash   TEXT,                       -- kept by the event log's trigger
  started_at  INTEGER NOT NULL,
  ended_at    INTEGER,
  CHECK ((ended_at IS NULL) = (state IN ('active', 'lease_lost'))),
  CHECK ((event_count = 0) = (head_hash IS NULL))
) STRICT;

-- The event log: append-only, numbered 0, 1, 2 … per session with no gaps, each event carrying the hash of the one
-- before. The engine computes `hash` (SHA-256 of the event's RFC 8785 canonical JSON); the database checks the links.
CREATE TABLE event (
  session_id TEXT    NOT NULL REFERENCES session (id),
  seq        INTEGER NOT NULL CHECK (seq >= 0),
  id         TEXT    NOT NULL UNIQUE,
  type       TEXT    NOT NULL CHECK (type IN (
    'session.started', 'session.resumed', 'session.ended',
    'lease.taken', 'lease.mode_changed', 'lease.lost', 'lease.handed_back',
    'run.started', 'run.paused', 'run.resumed', 'run.interrupted', 'run.recovered', 'run.stopped',
    'agent.state', 'agent.plan', 'agent.message', 'agent.tool', 'agent.usage',
    'person.edit', 'person.command',
    'suggestion.proposed', 'suggestion.resolved',
    'decision.raised', 'decision.answered', 'decision.expired',
    'boundary.refused', 'boundary.kept', 'boundary.opened',
    'preflight.local_finished', 'preflight.advisory_answered',
    'review.requested', 'review.finished',
    'code.committed', 'code.synced',
    'handback.sent', 'handback.accepted',
    'receipt.issued', 'receipt.checked'
  )),
  actor      TEXT    NOT NULL CHECK (actor IN ('person', 'agent', 'engine', 'factory')),
  prev       TEXT    CHECK (prev IS NULL OR (length(prev) = 64 AND prev NOT GLOB '*[^0-9a-f]*')),
  hash       TEXT    NOT NULL CHECK (length(hash) = 64 AND hash NOT GLOB '*[^0-9a-f]*'),
  payload    TEXT    NOT NULL CHECK (json_valid(payload) AND json_type(payload) = 'object'),
  at         INTEGER NOT NULL,
  PRIMARY KEY (session_id, seq),
  CHECK ((seq = 0) = (prev IS NULL))
) STRICT;

CREATE TABLE hidden_preflight (
  id                  TEXT    NOT NULL PRIMARY KEY,
  session_id          TEXT    NOT NULL REFERENCES session (id),
  passed              INTEGER NOT NULL CHECK (passed IN (0, 1)), -- pass or fail only
  remaining           INTEGER NOT NULL CHECK (remaining >= 0), -- questions left for the module's life
  set_version         INTEGER NOT NULL CHECK (set_version >= 1),
  at                  INTEGER NOT NULL
) STRICT;

CREATE TABLE agent_run (
  id                 TEXT    NOT NULL PRIMARY KEY,
  session_id         TEXT    NOT NULL REFERENCES session (id),
  profile_id         TEXT    NOT NULL REFERENCES agent_profile (id),
  role               TEXT    NOT NULL CHECK (role IN ('driver', 'advisor')),
  state              TEXT    NOT NULL CHECK (state IN ('plan', 'working', 'command', 'needs')),
  paused             INTEGER NOT NULL CHECK (paused IN (0, 1)),
  harness_session_id TEXT, -- the agent's own session id, to reload it after a crash
  end_reason         TEXT    CHECK (end_reason IN ('finished', 'taken_over', 'stopped', 'failed')),
  started_at         INTEGER NOT NULL,
  ended_at           INTEGER,
  CHECK ((ended_at IS NULL) = (end_reason IS NULL))
) STRICT;
-- One driver at a time (CR-64 rule 10).
CREATE UNIQUE INDEX agent_run_one_live_driver ON agent_run (session_id) WHERE role = 'driver' AND ended_at IS NULL;

CREATE TABLE plan_step (
  run_id     TEXT    NOT NULL REFERENCES agent_run (id),
  n          INTEGER NOT NULL CHECK (n >= 1),
  title      TEXT    NOT NULL,
  state      TEXT    NOT NULL CHECK (state IN ('todo', 'doing', 'done', 'skipped')),
  checkpoint INTEGER NOT NULL CHECK (checkpoint IN (0, 1)),
  PRIMARY KEY (run_id, n)
) STRICT;

-- The command ledger: what's in flight, so a restart knows what to resend, with the same idempotency key.
CREATE TABLE command (
  id              TEXT    NOT NULL PRIMARY KEY,
  session_id      TEXT    NOT NULL REFERENCES session (id),
  run_id          TEXT    REFERENCES agent_run (id),
  kind            TEXT    NOT NULL CHECK (kind IN ('prompt', 'permission', 'apply_patch', 'run_checks', 'commit', 'factory_call')),
  idempotency_key TEXT    NOT NULL UNIQUE,
  state           TEXT    NOT NULL CHECK (state IN ('pending', 'sent', 'done', 'failed', 'lost')),
  attempts        INTEGER NOT NULL CHECK (attempts >= 0),
  issued_seq      INTEGER NOT NULL,
  result_seq      INTEGER,
  updated_at      INTEGER NOT NULL,
  FOREIGN KEY (session_id, issued_seq) REFERENCES event (session_id, seq) DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY (session_id, result_seq) REFERENCES event (session_id, seq) DEFERRABLE INITIALLY DEFERRED,
  CHECK ((state IN ('done', 'failed')) = (result_seq IS NOT NULL)),
  CHECK (result_seq IS NULL OR result_seq > issued_seq)
) STRICT;
CREATE INDEX command_open ON command (session_id) WHERE state IN ('pending', 'sent', 'lost');

CREATE TABLE suggestion (
  id             TEXT    NOT NULL PRIMARY KEY,
  run_id         TEXT    NOT NULL REFERENCES agent_run (id),
  path           TEXT    NOT NULL,
  reason         TEXT    NOT NULL,
  patch_sha256   TEXT    NOT NULL REFERENCES blob (sha256), -- the unified diff
  base_sha256    TEXT    NOT NULL CHECK (length(base_sha256) = 64 AND base_sha256 NOT GLOB '*[^0-9a-f]*'),
  added          INTEGER NOT NULL CHECK (added >= 0),
  removed        INTEGER NOT NULL CHECK (removed >= 0),
  state          TEXT    NOT NULL CHECK (state IN ('open', 'accepted', 'rejected', 'superseded')),
  resolved_by_id TEXT    REFERENCES user (id),
  created_at     INTEGER NOT NULL,
  resolved_at    INTEGER,
  row_version    INTEGER NOT NULL CHECK (row_version >= 1),
  CHECK ((state = 'open') = (resolved_at IS NULL)),
  -- A person accepts or rejects; the engine supersedes.
  CHECK ((state IN ('accepted', 'rejected')) = (resolved_by_id IS NOT NULL))
) STRICT;

CREATE TABLE decision (
  id             TEXT    NOT NULL PRIMARY KEY,
  session_id     TEXT    NOT NULL REFERENCES session (id),
  run_id         TEXT    REFERENCES agent_run (id),
  origin         TEXT    NOT NULL CHECK (origin IN ('engine', 'factory')),
  kind           TEXT    NOT NULL CHECK (kind IN ('two_way', 'one_way')),
  state          TEXT    NOT NULL CHECK (state IN ('open', 'answered', 'expired')),
  question       TEXT    NOT NULL,
  recommended    TEXT,
  answer         TEXT,
  answered_by_id TEXT    REFERENCES user (id),
  note           TEXT,
  raised_at      INTEGER NOT NULL,
  expires_at     INTEGER,
  answered_at    INTEGER,
  row_version    INTEGER NOT NULL CHECK (row_version >= 1),
  -- The recommended choice and the answer are always one of this decision's choices (written in the same transaction).
  FOREIGN KEY (id, recommended) REFERENCES choice (decision_id, key) DEFERRABLE INITIALLY DEFERRED,
  FOREIGN KEY (id, answer) REFERENCES choice (decision_id, key) DEFERRABLE INITIALLY DEFERRED,
  -- An answer exists exactly when the decision is answered, with who and when.
  CHECK ((state = 'answered') = (answer IS NOT NULL)),
  CHECK ((answer IS NULL) = (answered_by_id IS NULL) AND (answer IS NULL) = (answered_at IS NULL)),
  CHECK (origin = 'engine' OR run_id IS NULL),
  CHECK (expires_at IS NULL OR expires_at > raised_at)
) STRICT;
CREATE INDEX decision_open ON decision (session_id) WHERE state = 'open';

CREATE TABLE choice (
  decision_id TEXT NOT NULL REFERENCES decision (id),
  key         TEXT NOT NULL CHECK (key IN ('A', 'B', 'C', 'D', 'E', 'F', 'G', 'H')),
  label       TEXT NOT NULL,
  detail      TEXT,
  PRIMARY KEY (decision_id, key)
) STRICT;

CREATE TABLE boundary_attempt (
  id             TEXT    NOT NULL PRIMARY KEY,
  run_id         TEXT    NOT NULL REFERENCES agent_run (id),
  path           TEXT    NOT NULL,
  op             TEXT    NOT NULL CHECK (op IN ('read', 'write')),
  reason         TEXT    NOT NULL,
  answer         TEXT    CHECK (answer IN ('kept', 'opened')),
  answered_by_id TEXT    REFERENCES user (id),
  refused_at     INTEGER NOT NULL,
  answered_at    INTEGER,
  -- Only a read can be opened, by a person, once (an attempt is answered once).
  CHECK (answer IS NOT 'opened' OR op = 'read'),
  CHECK ((answer IS NULL) = (answered_by_id IS NULL) AND (answer IS NULL) = (answered_at IS NULL))
) STRICT;

CREATE TABLE check_run (
  id          TEXT    NOT NULL PRIMARY KEY,
  session_id  TEXT    NOT NULL REFERENCES session (id),
  tree_hash   TEXT    NOT NULL CHECK (length(tree_hash) = 64 AND tree_hash NOT GLOB '*[^0-9a-f]*'),
  trigger     TEXT    NOT NULL CHECK (trigger IN ('person', 'agent')),
  state       TEXT    NOT NULL CHECK (state IN ('running', 'done')),
  passed      INTEGER CHECK (passed IN (0, 1)),
  started_at  INTEGER NOT NULL,
  finished_at INTEGER,
  CHECK ((state = 'done') = (passed IS NOT NULL)),
  CHECK ((state = 'done') = (finished_at IS NOT NULL))
) STRICT;

CREATE TABLE check_result (
  check_run_id TEXT NOT NULL REFERENCES check_run (id),
  kind         TEXT NOT NULL CHECK (kind IN ('typecheck', 'lint', 'locked_tests', 'boundary')),
  state        TEXT NOT NULL CHECK (state IN ('pass', 'fail')),
  detail       TEXT,
  PRIMARY KEY (check_run_id, kind)
) STRICT;

CREATE TABLE test_result (
  check_run_id TEXT NOT NULL REFERENCES check_run (id),
  module_id    TEXT NOT NULL,
  test_id      TEXT NOT NULL,
  result       TEXT NOT NULL CHECK (result IN ('pass', 'fail', 'not_run')),
  message      TEXT,
  location     TEXT,
  PRIMARY KEY (check_run_id, test_id),
  FOREIGN KEY (module_id, test_id) REFERENCES acceptance_test (module_id, id)
) STRICT;

CREATE TABLE review (
  id              TEXT    NOT NULL PRIMARY KEY,
  session_id      TEXT    NOT NULL REFERENCES session (id),
  run_id          TEXT    NOT NULL REFERENCES agent_run (id),
  requested_by_id TEXT    NOT NULL REFERENCES user (id),
  tree_hash       TEXT    NOT NULL CHECK (length(tree_hash) = 64 AND tree_hash NOT GLOB '*[^0-9a-f]*'),
  agrees          INTEGER CHECK (agrees IN (0, 1)),
  summary         TEXT,
  requested_at    INTEGER NOT NULL,
  finished_at     INTEGER,
  CHECK ((finished_at IS NULL) = (agrees IS NULL))
) STRICT;

CREATE TABLE review_finding (
  review_id TEXT    NOT NULL REFERENCES review (id),
  n         INTEGER NOT NULL CHECK (n >= 1),
  path      TEXT    NOT NULL,
  line      INTEGER CHECK (line >= 1),
  severity  TEXT    NOT NULL CHECK (severity IN ('note', 'suggest', 'concern')),
  text      TEXT    NOT NULL,
  state     TEXT    NOT NULL CHECK (state IN ('open', 'taken', 'dismissed')),
  PRIMARY KEY (review_id, n)
) STRICT;

CREATE TABLE hand_back (
  id             TEXT    NOT NULL PRIMARY KEY,
  session_id     TEXT    NOT NULL REFERENCES session (id),
  check_run_id   TEXT    NOT NULL REFERENCES check_run (id), -- the passing pre-flight it relied on
  receipt_id     TEXT    REFERENCES receipt (id),
  base_commit    TEXT    NOT NULL CHECK (length(base_commit) BETWEEN 7 AND 40 AND base_commit NOT GLOB '*[^0-9a-f]*'),
  commit_sha     TEXT    NOT NULL CHECK (length(commit_sha) BETWEEN 7 AND 40 AND commit_sha NOT GLOB '*[^0-9a-f]*'),
  tree_hash      TEXT    NOT NULL CHECK (length(tree_hash) = 64 AND tree_hash NOT GLOB '*[^0-9a-f]*'),
  diff_sha256    TEXT    NOT NULL CHECK (length(diff_sha256) = 64 AND diff_sha256 NOT GLOB '*[^0-9a-f]*'),
  work_order_version INTEGER NOT NULL CHECK (work_order_version >= 1), -- the lists the ADE enforced
  event_count    INTEGER NOT NULL CHECK (event_count >= 1),
  event_log_head TEXT    NOT NULL CHECK (length(event_log_head) = 64 AND event_log_head NOT GLOB '*[^0-9a-f]*'),
  -- {"checked":[{"text","by"}],"notChecked":[...]}: claims for reviewers, never part of the verdict
  handover_note  TEXT    NOT NULL DEFAULT '{"checked":[],"notChecked":[]}' CHECK (json_valid(handover_note) AND json_type(handover_note) = 'object'),
  state          TEXT    NOT NULL CHECK (state IN ('confirmed', 'sent', 'accepted', 'receipt_issued', 'failed')),
  sent_at        INTEGER,
  accepted_at    INTEGER,
  CHECK ((state = 'receipt_issued') = (receipt_id IS NOT NULL)),
  CHECK (state IN ('confirmed', 'failed') OR sent_at IS NOT NULL),
  CHECK (state NOT IN ('accepted', 'receipt_issued') OR accepted_at IS NOT NULL)
) STRICT;

CREATE TABLE receipt_check (
  id                    TEXT    NOT NULL PRIMARY KEY,
  receipt_id            TEXT    NOT NULL REFERENCES receipt (id),
  key_id                TEXT    REFERENCES receipt_key (key_id), -- null when the key isn't known
  digest_ok             INTEGER NOT NULL CHECK (digest_ok IN (0, 1)),
  signature_ok          INTEGER NOT NULL CHECK (signature_ok IN (0, 1)),
  key_valid_at_signing  INTEGER NOT NULL CHECK (key_valid_at_signing IN (0, 1)),
  matches_hand_back     INTEGER NOT NULL CHECK (matches_hand_back IN (0, 1)),
  result                TEXT    NOT NULL CHECK (result IN ('checked', 'void')),
  reason                TEXT,
  at                    INTEGER NOT NULL,
  -- CHECKED only when every check passed; VOID always says why.
  CHECK ((result = 'checked') = (digest_ok AND signature_ok AND key_valid_at_signing AND matches_hand_back AND key_id IS NOT NULL)),
  CHECK ((result = 'void') = (reason IS NOT NULL))
) STRICT;

-- ---------------------------------------------------------------- indexes for the common reads

CREATE INDEX agent_run_session ON agent_run (session_id);
CREATE INDEX suggestion_run ON suggestion (run_id);
CREATE INDEX check_run_session ON check_run (session_id, started_at);
CREATE INDEX hand_back_session ON hand_back (session_id);
CREATE INDEX receipt_module ON receipt (module_id);

-- ---------------------------------------------------------------- the event log's rules

CREATE TRIGGER event_numbered_without_gaps BEFORE INSERT ON event
WHEN NEW.seq <> (SELECT count(*) FROM event WHERE session_id = NEW.session_id)
BEGIN
  SELECT RAISE(ABORT, 'event: seq must be the next number in its session, with no gaps');
END;

CREATE TRIGGER event_chained BEFORE INSERT ON event
WHEN NEW.seq > 0 AND NEW.prev IS NOT (SELECT hash FROM event WHERE session_id = NEW.session_id AND seq = NEW.seq - 1)
BEGIN
  SELECT RAISE(ABORT, 'event: prev must be the hash of the event before it');
END;

CREATE TRIGGER event_keeps_session_head AFTER INSERT ON event
BEGIN
  UPDATE session SET event_count = NEW.seq + 1, head_hash = NEW.hash WHERE id = NEW.session_id;
END;

-- A session starts with an empty log; only the log's own trigger moves its head after that.
CREATE TRIGGER session_starts_empty BEFORE INSERT ON session
WHEN NEW.event_count <> 0 OR NEW.head_hash IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'session: starts with no events; event_count and head_hash follow the log');
END;

CREATE TRIGGER event_never_edited BEFORE UPDATE ON event
BEGIN
  SELECT RAISE(ABORT, 'event: the log is append-only');
END;

-- Only the log's own trigger moves a session's head.
CREATE TRIGGER session_head_follows_log BEFORE UPDATE OF event_count, head_hash ON session
WHEN NEW.event_count IS NOT (SELECT count(*) FROM event WHERE session_id = NEW.id)
  OR NEW.head_hash IS NOT (SELECT hash FROM event WHERE session_id = NEW.id ORDER BY seq DESC LIMIT 1)
BEGIN
  SELECT RAISE(ABORT, 'session: event_count and head_hash follow the log');
END;

-- ---------------------------------------------------------------- cross-table rules

-- Hand back needs a passing pre-flight from the same session, on the same code.
CREATE TRIGGER hand_back_needs_passing_preflight BEFORE INSERT ON hand_back
WHEN NOT EXISTS (
  SELECT 1 FROM check_run c
  WHERE c.id = NEW.check_run_id AND c.session_id = NEW.session_id
    AND c.state = 'done' AND c.passed = 1 AND c.tree_hash = NEW.tree_hash
)
BEGIN
  SELECT RAISE(ABORT, 'hand_back: needs a passing pre-flight on the same code (tree_hash)');
END;

-- ...and keeps that rule when its pre-flight, code or session is changed later.
CREATE TRIGGER hand_back_keeps_passing_preflight BEFORE UPDATE OF check_run_id, tree_hash, session_id ON hand_back
WHEN NOT EXISTS (
  SELECT 1 FROM check_run c
  WHERE c.id = NEW.check_run_id AND c.session_id = NEW.session_id
    AND c.state = 'done' AND c.passed = 1 AND c.tree_hash = NEW.tree_hash
)
BEGIN
  SELECT RAISE(ABORT, 'hand_back: needs a passing pre-flight on the same code (tree_hash)');
END;

-- A boundary attempt is answered once.
CREATE TRIGGER boundary_answered_once BEFORE UPDATE OF answer ON boundary_attempt
WHEN OLD.answer IS NOT NULL
BEGIN
  SELECT RAISE(ABORT, 'boundary_attempt: already answered');
END;

-- A resolved suggestion never goes back to open.
CREATE TRIGGER suggestion_never_reopened BEFORE UPDATE OF state ON suggestion
WHEN OLD.state <> 'open' AND NEW.state <> OLD.state
BEGIN
  SELECT RAISE(ABORT, 'suggestion: a resolved suggestion stays resolved');
END;

-- Receipts are the factory's: stored once, exactly as received.
CREATE TRIGGER receipt_never_edited BEFORE UPDATE ON receipt
BEGIN
  SELECT RAISE(ABORT, 'receipt: stored exactly as the factory sent it');
END;

-- ---------------------------------------------------------------- nothing is deleted

CREATE TRIGGER org_no_delete BEFORE DELETE ON org BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER user_no_delete BEFORE DELETE ON user BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER mission_no_delete BEFORE DELETE ON mission BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER work_order_no_delete BEFORE DELETE ON work_order BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER territory_rule_no_delete BEFORE DELETE ON territory_rule BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER acceptance_test_no_delete BEFORE DELETE ON acceptance_test BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER lease_no_delete BEFORE DELETE ON lease BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER receipt_key_no_delete BEFORE DELETE ON receipt_key BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER receipt_no_delete BEFORE DELETE ON receipt BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER proof_file_no_delete BEFORE DELETE ON proof_file BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER receipt_agent_no_delete BEFORE DELETE ON receipt_agent BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER receipt_opened_read_no_delete BEFORE DELETE ON receipt_opened_read BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER setting_no_delete BEFORE DELETE ON setting BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER device_no_delete BEFORE DELETE ON device BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER agent_profile_no_delete BEFORE DELETE ON agent_profile BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER blob_no_delete BEFORE DELETE ON blob BEGIN SELECT RAISE(ABORT, 'nothing is deleted (prune the bytes instead)'); END;
CREATE TRIGGER room_no_delete BEFORE DELETE ON room BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER session_no_delete BEFORE DELETE ON session BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER event_no_delete BEFORE DELETE ON event BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER hidden_preflight_no_delete BEFORE DELETE ON hidden_preflight BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER agent_run_no_delete BEFORE DELETE ON agent_run BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER plan_step_no_delete BEFORE DELETE ON plan_step BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER command_no_delete BEFORE DELETE ON command BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER suggestion_no_delete BEFORE DELETE ON suggestion BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER decision_no_delete BEFORE DELETE ON decision BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER choice_no_delete BEFORE DELETE ON choice BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER boundary_attempt_no_delete BEFORE DELETE ON boundary_attempt BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER check_run_no_delete BEFORE DELETE ON check_run BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER check_result_no_delete BEFORE DELETE ON check_result BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER test_result_no_delete BEFORE DELETE ON test_result BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER review_no_delete BEFORE DELETE ON review BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER review_finding_no_delete BEFORE DELETE ON review_finding BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER hand_back_no_delete BEFORE DELETE ON hand_back BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;
CREATE TRIGGER receipt_check_no_delete BEFORE DELETE ON receipt_check BEGIN SELECT RAISE(ABORT, 'nothing is deleted'); END;

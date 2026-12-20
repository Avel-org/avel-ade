# Database: the engine's store on each device

**Status: Proposed, Dec 17 2026. Build step 0 done Dec 19:** the database below exists in `engine/` and its rule tests
pass; no module writes to it yet. The tables, fields and links are defined in [`data-model.md`](data-model.md); the SQL
that implements them is [`0001_init.sql`](../engine/src/db/migrations/0001_init.sql), changed since by
[`0002_no_solo.sql`](../engine/src/db/migrations/0002_no_solo.sql) (a lease is pair or agent; no agent character); the
modules that own each table are in [`backend-modules.md`](backend-modules.md). If the three ever disagree,
`data-model.md` wins and the other two are fixed.

## 1. Where it lives

- **One SQLite file per device**, in the app's data folder, readable only by the person's own Windows account.
- **The engine is its only writer.** The UI never opens it: it asks the engine (CR-64 rule 7).
- **The factory keeps its own Postgres.** The engine keeps read-only copies of the factory records it needs (the work
  order, its owned and protected file lists, locked tests, lease, receipts), refreshed on fetch.
- **Cloud rooms:** the device's engine writes the log; when a room must keep running with the laptop closed, the room
  gets its own engine, which owns that session's log while the device keeps a read-only copy. Still one writer per
  session.

## 2. Decisions

| Decision                          | What it means                                                                                                                                                                                                                                      |
| --------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Rows and the log written together | Every change updates its row and appends its event in one transaction, so the two can't disagree                                                                                                                                                   |
| The database enforces the rules   | STRICT tables, CHECKs for every value list and cross-field rule, foreign keys, partial unique indexes and triggers (section 4)                                                                                                                     |
| Nothing is deleted                | Every table refuses DELETE. Ending something is a state (`ended_at`, `revoked_at`, `state = 'expired'`)                                                                                                                                            |
| Large content stored once         | Patches, terminal output and review text live in `blob`, by SHA-256; events and rows point to the hash                                                                                                                                             |
| Ids, times, money                 | UUIDv7 as text; times as whole milliseconds UTC (`*_at`, `Date` in code); money as whole micros                                                                                                                                                    |
| Migrations                        | Numbered SQL files, forward only, recorded in `PRAGMA user_version`. A database with data is copied first; a failed migration rolls back                                                                                                           |
| Query layer                       | Drizzle over Node's built-in `node:sqlite`, pinned exactly (the driver's support is in Drizzle 1.0 RC). The SQL file is the definition; a test fails if the Drizzle schema drifts from it, because Drizzle can't declare STRICT tables or triggers |
| Retention                         | Events are kept for good. A closed session's blobs lose their bytes after 90 days unused; their hashes stay, so the log still checks                                                                                                               |
| Encryption and secrets            | Windows disk encryption (BitLocker), and nothing secret in the file: no token, no key, no password, no hidden-test content. A test scans every column after a demo session                                                                         |

## 3. The tables

34 tables in [`0001_init.sql`](../engine/src/db/migrations/0001_init.sql), as 0002 left them. Owner = the engine module that writes it.

| Group                           | Tables                                                                               | Owner              |
| ------------------------------- | ------------------------------------------------------------------------------------ | ------------------ |
| The factory's records (copies)  | `org`, `user`, `mission`, `work_order`, `territory_rule`, `acceptance_test`, `lease` | factory            |
| Receipts (copies)               | `receipt_key`, `receipt`, `proof_file`, `receipt_agent`, `receipt_opened_read`       | receipts           |
| This device                     | `setting`                                                                            | settings           |
|                                 | `device`                                                                             | auth               |
|                                 | `agent_profile`                                                                      | agents             |
| The log                         | `session`, `event`, `command`, `blob`                                                | sessions           |
| The room                        | `room`                                                                               | workspace          |
| Agents                          | `agent_run`, `plan_step`                                                             | agents             |
| Waiting on a person             | `suggestion`, `decision`, `choice`                                                   | approvals          |
| Owned and protected files       | `boundary_attempt`                                                                   | fence              |
| Checks                          | `check_run`, `check_result`, `test_result`                                           | checks             |
| Advisory holdout answers        | `hidden_preflight`                                                                   | factory            |
| Review                          | `review`, `review_finding`                                                           | review             |
| Hand back and checking receipts | `hand_back`, `receipt_check`                                                         | handback, receipts |

`setting` is a key with a JSON value (theme, glass, layout, `telemetry: false`); it links to nothing, so the diagram in
`data-model.md` leaves it out. `device.keychain_entry` is the _name_ of the Windows Credential Manager entry, never the
token. `territory_rule` holds the work order's `owned` and `protected` globs; `work_order.version` changes when either changes,
and the hand back records the version it was enforced against. `hidden_preflight` keeps each advisory holdout answer
(pass or fail for the whole set) and the questions left for the module's life. `agent_profile` holds the command that starts an agent and how the engine talks to it (`adapter`: `acp` or
`stream_json`), never its credentials: agents sign in with their own tools.

## 4. Rules the database enforces

**The event log** (`event`, `session`):

- `event_numbered_without_gaps`: `seq` is the next number in its session, from 0.
- `event_chained`: each event's `prev` is the hash of the one before it (hashes over RFC 8785 canonical JSON).
- `event_never_edited`, `event_no_delete`: the log is append-only.
- `session_starts_empty`, `event_keeps_session_head` and `session_head_follows_log`: a session starts with no events,
  and `session.event_count` and `head_hash` always match the log; only the log's own trigger moves them.

**One of a kind:**

- `lease_one_active_per_module`: one active lease per module.
- `agent_run_one_live_driver`: one live driver per session (CR-64 rule 10).

**Across tables:**

- `hand_back_needs_passing_preflight` and `hand_back_keeps_passing_preflight`: a hand back needs a finished, passing
  check run from the same session on the same `tree_hash`, when it's written and whenever those fields change.
- `boundary_answered_once`: a read outside the territory is answered once.
- `suggestion_never_reopened`: a resolved suggestion stays resolved.
- `receipt_never_edited`: receipts are stored exactly as the factory sent them.

**Everywhere:** a `*_no_delete` trigger on every table (with `recursive_triggers` on, so `INSERT OR REPLACE` can't
delete a row either), CHECK lists for every state and kind, `json_valid` on JSON
columns, 64-hex checks on hashes, and cross-field CHECKs (an ended run has an end reason, a lease's beat falls between
taken and expiry).

## 5. How code uses it

- **Run it:** `npm run db:dev` creates or upgrades the dev database at `engine/.data/dev.sqlite` (ignored by git);
  `npm run db:dev -- --fresh` starts again empty. The engine ships no data: tests build their own rows
  (`engine/src/db/fixtures.ts`).
- **Change it:** add the next numbered file in `engine/src/db/migrations/`, never edit a shipped one, then run
  `npm run db:schema` to regenerate Drizzle's `schema.ts`. A new value list goes in `values.ts` too.
- **Write through `db.transact()`**, the only way to write (`engine/src/db/db.ts`). Store functions take its `Tx`, not
  the database.

- **Each module touches only its own tables** (section 3). Others go through its `index.ts` or an event.
- **The write path:** open a transaction, check `row_version`, update the row, `append()` the event, commit. See the
  `acceptSuggestion` example in `backend-modules.md`, section 4.
- **Commands to the factory** are a `command` row first (with an idempotency key and the lease's fencing token), then
  sent, then settled. After a restart, open commands are retried with the same key.
- **Reads for the UI** come from rows (current state) and `session.log` pages (history), never by parsing blobs in the
  UI.

## 6. Tests the database needs

| Test                 | What it proves                                                                                                                                                       | Today                                                               |
| -------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------- |
| Schema runs          | The migrations bring an empty database to the latest version: 34 tables, 45 triggers                                                                                 | Built: `db.test.ts`                                                 |
| Each trigger refuses | A gap or repeat in `seq`, a broken `prev`, an edited event, a delete anywhere, a second active lease, a second live driver, a hand back without a passing pre-flight | Built: `rules.test.ts`                                              |
| Value lists agree    | Every CHECK list equals its array in `values.ts`                                                                                                                     | Built: `values.test.ts`                                             |
| Drizzle matches SQL  | `schema.ts` is generated from the migrations and must be current                                                                                                     | Built: `schema.test.ts`                                             |
| Migrations           | A database with data is copied before an upgrade; a failing migration rolls back                                                                                     | Built: `db.test.ts`. Run on a real release's copy once there is one |
| Doc and SQL agree    | Every entity and field in `data-model.md`'s diagram has its table and column, and back                                                                               | To build                                                            |
| Replay               | Rebuild every session table (all but `command`) from the log; it equals the live tables                                                                              | To build with `sessions`                                            |
| Nothing secret       | After a full demo session, no column holds a token, a key or hidden-test content                                                                                     | To build with the first modules                                     |

## 7. Open questions

1. Whether `node:sqlite` is stable on the Node line the engine ships with; if not, the adapter switches drivers and the
   SQL stays the same.
2. Blob retention for sessions that are never closed.
3. How the device's read-only copy of a cloud room's log stays current (pull on open, or a stream).

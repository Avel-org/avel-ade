# Syllabus: the engine (backend), module by module

**Status: Proposed, Dec 19 2026.** For junior developers building the engine. It doesn't replace
[`backend-modules.md`](../backend-modules.md) (what each module is) or [`data-model.md`](../data-model.md) (tables and
events). It adds the senior view: **why** each module exists, **how to approach** building it, and **what will go
wrong** so you test for it before it happens.

## How to use this syllabus

- Work the lessons **in order**. Each one builds on the ones before, following the build order in
  `backend-modules.md` §8.
- Before writing code for a lesson, read its **Read first** list, then write the tests for its **Expected failures**.
  Most of them are cheap to test and expensive to find later.
- A lesson is finished when its **Done when** list is true and `npm run check` passes.
- When a failure on the list happens to you, that's normal. When one that is **not** on the list happens, add it here,
  with the fix, in the same pull request. This file is meant to grow.

## The five rules behind every lesson

1. **One transaction, row and event together.** Every change updates the row and appends the event in one SQLite
   transaction. If you ever write one without the other, the log and the tables disagree, and replay fails.
2. **Bad input is a value, not an exception.** Anything from outside (the factory, an agent, the UI) goes through
   `decode()` and returns a `Result`. Exceptions are for our own bugs.
3. **Only the owner touches a table.** Everyone else calls the owner's `index.ts` or reads its events.
4. **Calls that change something outside are commands first.** Write the COMMAND row with an idempotency key, then
   send. A retry reuses the key.
5. **The engine never signs, never says "verified", never sees hidden tests, never stores a secret.** If your code
   comes near any of these, stop and ask a senior.

## Lesson map

The lessons follow `backend-modules.md` §8 step by step. Lesson 0 is built (Dec 19): the database, its rule tests
and the kernel's ids, clock, `Result` and logger. Lesson 1, the spike, is built too; what it learned is in
`backend-modules.md` §9. Lesson 2, sessions, is built (see `backend-modules.md` → sessions). Lesson 3 is next. Step 9 of that build order (the UI moves off demo data) is Lesson 11 of the
[frontend syllabus](frontend.md).

| #   | Lesson              | Build-order step | Status    | Depends on  |
| --- | ------------------- | ---------------- | --------- | ----------- |
| 0   | Database and kernel | 0 (kernel in 2)  | Built     | nothing     |
| 1   | The spike           | 1                | Built     | 0           |
| 2   | sessions (the log)  | 2                | Built     | 0           |
| 3   | settings            | 2                | Not built | 0, 2        |
| 4   | fence               | 3                | Not built | 0, 2        |
| 5   | workspace           | 3                | Not built | 0, 2, 4     |
| 6   | The engine API      | 4 (first)        | Parts A–B | 2           |
| 7   | agents              | 4                | Not built | 2, 4, 5, 6  |
| 8   | approvals           | 4                | Not built | 2, 5, 6, 7  |
| 9   | checks              | 5                | Not built | 2, 5        |
| 10  | factory (client)    | 6                | Not built | 0, 2        |
| 11  | auth                | 6                | Not built | 10          |
| 12  | handback            | 7                | Not built | 2, 5, 9, 10 |
| 13  | receipts            | 7                | Not built | 2, 10, 12   |
| 14  | review              | 8                | Not built | 5, 7        |

Two orders worth knowing: **fence comes before workspace**, because every file operation in workspace calls fence
first. **The engine API comes at the start of step 4**, because Pair suggestions and decisions have to work from the
UI in that step.

---

## Lesson 0. Database and kernel

**What it is.** `db/` opens SQLite, runs migrations and defines the schema. `kernel/` holds what every module shares:
ids, the clock, the logger, `Result`, and the event bus.

**Why it's needed.** Every other module stands on these. If ids, time or transactions are wrong here, every module
inherits the bug, and it shows up far from its cause.

**Read first.** `backend-modules.md` §2–§4; `database.md` §1–§2; `engine/src/db/migrations/0001_init.sql`.

**Approach.**

1. Write `migrations/0001_init.sql` first: tables, CHECKs and triggers. The SQL is the real definition.
2. Write `schema.ts` (Drizzle) to match, then a test that compares the two and fails on any difference.
3. Put every stored value list in `values.ts` as `as const` arrays; derive types from them.
4. Build `kernel/`: branded UUIDv7 ids, an injectable clock (`ctx.clock.now()`, never `new Date()` in a module), a
   logger that redacts, and `Result`.
5. Add `db.transact(fn)` and make it the only way to write.

**Expected failures.**

| What goes wrong                                                  | Why                                                 | Catch it with                                                           |
| ---------------------------------------------------------------- | --------------------------------------------------- | ----------------------------------------------------------------------- |
| SQL and Drizzle schema drift apart                               | Someone edits one file and not the other            | The schema-equality test                                                |
| `node:sqlite` needs a flag or behaves differently on a Node line | It's newer than other drivers                       | Pin Node in `.nvmrc`; one smoke test per supported Node version         |
| A write happens outside a transaction                            | A helper calls `store` directly                     | Make `store` functions take `tx`, not `db`                              |
| Tests pass locally and fail in CI because of time                | Code calls `Date.now()` directly                    | Inject the clock; a lint rule against `Date.now` in `modules/`          |
| Ids sort wrong                                                   | A v4 UUID slipped in, or ids built by hand          | Only `kernel/ids` makes ids; a test that ids sort by creation time      |
| A secret reaches the log file                                    | Logging a whole object that happens to hold a token | The logger redacts known keys; the "nothing secret stored" test         |
| Two processes open the same database                             | The app was started twice                           | A lock file or SQLite's exclusive mode; a clear "already running" error |

**Done when.** The first migration runs on an empty file; the schema test passes; a module can write a row and an
event in one transaction; time and ids are injectable in tests.

---

## Lesson 1. The spike

**What it is.** A short, throwaway proof before the real modules: the engine drives the fake agent over ACP, writes
what it does into a hash-chained log, and carries on by itself after the agent is killed.

**Why it's needed.** It tests the two riskiest ideas (talking ACP to a real agent process, and recovering from a crash
without losing or repeating anything) before anyone builds twelve modules on top of them. If either idea is wrong,
it's cheap to find out here.

**Read first.** `backend-modules.md` §8 step 1; the ACP SDK docs; Lesson 0.

**Approach.**

1. Build the fake agent (a scripted ACP agent that reads, edits, asks and crashes on cue). It stays: every later test
   uses it.
2. Write the smallest engine that starts it, appends each message to a hash-chained log, and restarts it after a kill.
3. Keep it in one folder, outside `modules/`. Write down what you learned in `backend-modules.md` §9.
4. Then build the real modules from Lesson 2 on. Reuse ideas from the spike, not its code.

**Expected failures.**

| What goes wrong                                 | Why                                      | Catch it with                                             |
| ----------------------------------------------- | ---------------------------------------- | --------------------------------------------------------- |
| The spike becomes production code               | It works, so it stays                    | Keep it outside `modules/`; delete it when Lesson 7 lands |
| The spike grows into a whole engine             | Each "one more thing" seems small        | Stop when the done-when line is true                      |
| Recovery only works because the timing is lucky | The kill always lands at the same moment | Kill at several points in the script                      |
| The ACP SDK version doesn't match the agent's   | Agent tools move fast                    | Pin versions; note which ones the spike used              |

**Done when.** The engine drives the fake agent over ACP into a hash-chained log, and resumes by itself after the
agent is killed.

---

## Lesson 2. sessions: the event log and the command ledger

**What it is.** A session is one stretch of work on one lease. This module owns the event log (what happened), the
command ledger (what's in flight) and the blob store.

**Why it's needed.** The log is AVEL's memory and its evidence. Recovery after a crash, the hand-back bundle, the
receipt match and every "what happened?" question are answered from it. If the log can lie or lose an event, nothing
built on it can be trusted.

**Read first.** `backend-modules.md` → sessions; `data-model.md` (EVENT, COMMAND, BLOB); RFC 8785 (JSON
canonicalization).

**Approach.**

1. Write `append(tx, sessionId, event)`: next `seq`, previous hash, the event's own hash over its RFC 8785 canonical
   JSON.
2. Write the chain check: walk the log from `seq 0` and name the first broken link.
3. Write `issue()` and `settle()` for commands, with idempotency keys.
4. Write the **replay test** early: rebuild every session table from the log and compare to the live tables.
5. Add `session.subscribe`: live events to the UI, resumable from a `seq`.

**Expected failures.**

| What goes wrong                                     | Why                                                                                                | Catch it with                                                            |
| --------------------------------------------------- | -------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------ |
| The chain breaks after an upgrade with no tampering | Hashing `JSON.stringify` output instead of canonical JSON; key order or number format changed      | Hash only RFC 8785 output; a fixed test vector checked into the repo     |
| Two events get the same `seq`, or a gap appears     | Two writers for one session, or `seq` read outside the transaction                                 | One writer per session; `seq` assigned inside `transact`; a unique index |
| Dates hash differently on different machines        | `Date` objects serialized with local time or milliseconds dropped                                  | Store times as integer UTC milliseconds; canonical JSON refuses a `Date` |
| Replay doesn't match the live tables                | A module updated a row without writing the event, or wrote a derived field the event doesn't carry | The replay test, run on every module's tests                             |
| The UI misses events after a reconnect              | `subscribe` starts from "now" instead of the last `seq` the UI saw                                 | Subscribe takes `fromSeq`; a test that drops and resumes the stream      |
| The blob store fills up with duplicates             | Storing by id instead of by content hash                                                           | Key blobs by SHA-256; a test that the same content is stored once        |
| Someone "fixes" an old event                        | Editing looks easier than appending a correction                                                   | No update or delete on EVENT (a trigger refuses); the chain test         |

**Done when.** Appending, the chain check and the replay test pass; editing, dropping or reordering any event is
named by the chain check; a dropped subscription resumes without gaps.

---

## Lesson 3. settings

**What it is.** The person's preferences on this device.

**Why it's needed.** Small, but it holds two promises: telemetry is off until the person turns it on, and the look
moves off the browser's `localStorage` to a real store.

**Read first.** `backend-modules.md` → settings; `frontend-modules.md` §10 question 4.

**Approach.** A typed key list with a Zod schema per key; `settings.get` and `settings.set`; a one-time import of the
UI's `localStorage` values; `telemetry` defaults to `false` in the schema itself.

**Expected failures.**

| What goes wrong                                | Why                                              | Catch it with                                         |
| ---------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------- |
| Telemetry turns on by itself                   | A default of `true`, or a missing key read as on | A test on a fresh database: telemetry is `false`      |
| An unknown or old key crashes the app on start | A setting was renamed between versions           | Decode each value; unknown keys are kept and ignored  |
| The UI and the engine disagree on a setting    | Both keep their own copy                         | The engine is the source of truth; the UI caches only |

**Done when.** Get and set work through the API; a fresh install reads telemetry as off; old `localStorage` values
are imported once.

---

## Lesson 4. fence

**What it is.** The module's territory, enforced on this device: owned files writable, protected files never
writable, reads outside the territory refused until a person allows them once.

**Why it's needed.** It's what lets a client trust that a builder or an agent touched only its own module, and it's
why the hidden tests can't be gamed by editing the tests. The counts of refused attempts go on the receipt.

**Read first.** `backend-modules.md` → fence; `factory-alignment.md` R3 (protected paths); `src/lib/glob.ts` and its
test in the UI.

**Approach.**

1. Use **the same glob library and options as the factory**. Write shared test cases (the same paths, the same answers)
   and run them on both sides.
2. Order the rules: protected beats owned. A protected path is never writable, even inside an owned glob.
3. `canRead(path)` and `canWrite(path)` take a resolved, normalized path.
4. Every refusal writes `boundary.refused`; a person's one-time allow writes `boundary.opened`.

**Expected failures.**

| What goes wrong                                               | Why                                                                             | Catch it with                                                                                                                                                             |
| ------------------------------------------------------------- | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| The ADE allows a path the factory refuses, or the reverse     | Different glob libraries or options (dotfiles, `**`, trailing slashes)          | Shared glob test cases run in both repos                                                                                                                                  |
| A protected file is written because it's inside an owned glob | Rules checked in the wrong order                                                | A test: protected inside owned is refused                                                                                                                                 |
| A rename or move slips through                                | Only the destination is checked                                                 | Treat a move as a write to both paths; a test                                                                                                                             |
| Case tricks on Windows and macOS                              | `Tests/` and `tests/` are the same folder there                                 | Compare case-folded on those systems; a test                                                                                                                              |
| **The agent writes through its own shell**                    | An agent can run `echo > file` in a terminal, which ACP file requests don't see | Diff the worktree after each agent turn and refuse or revert outside writes; say plainly that a local worktree is a convenience, and cloud rooms are the boundary (CR-64) |

**Done when.** The shared glob cases pass on both sides; every write outside the territory and every write to a
protected file is refused and logged; the after-turn diff catches a shell write.

---

## Lesson 5. workspace

**What it is.** The room the code lives in: files, the terminal and git.

**Why it's needed.** It's the only module allowed to touch the disk and git, so it's where AVEL keeps its promises
about what changed, when, and by whom. `treeHash` comes from here, and pre-flight, review and hand-back all depend on
it.

**Read first.** `backend-modules.md` → workspace; CR-64 rule 4; `factory-alignment.md` R4 (commit sync).

**Approach.**

1. A local room is a git worktree on the module's branch. Create, reuse and clean it up.
2. Every file operation calls `fence.canRead` or `fence.canWrite` first. No exceptions, including the person's own.
3. Write `treeHash`: a deterministic hash of the working tree's tracked contents.
4. Wrap `git` commands with timeouts and clear errors. Commits write `code.committed` and hand off to `factory`.
5. The terminal runs commands in the room with a timeout and streams output as blobs.

**Expected failures.**

| What goes wrong                           | Why                                                             | Catch it with                                                                |
| ----------------------------------------- | --------------------------------------------------------------- | ---------------------------------------------------------------------------- |
| A path escapes the room                   | `../`, an absolute path, or a symlink pointing out              | Resolve real paths before `fence`; tests with `../`, absolute and symlinks   |
| Windows paths break things                | Backslashes, drive letters, case-insensitive names              | Normalize to POSIX inside the engine; run the test suite on Windows          |
| `treeHash` changes when nothing changed   | File order, CRLF vs LF, file modes, or untracked files included | Sort paths; hash git's view (`git ls-files -s`); a test across two checkouts |
| `git` isn't installed, or is too old      | A new machine                                                   | Check on start; a clear "install git" problem, not a stack trace             |
| A worktree already exists for that branch | A crash left one behind                                         | Detect and reuse or repair; a test that starts twice                         |
| The terminal hangs the engine             | A command waits for input or runs forever                       | Timeouts; no stdin unless asked; a kill test                                 |
| Retaking a lost lease loses local work    | Resetting to the branch instead of rebasing local commits       | Rebase and show conflicts; a test with a local commit and a moved branch     |

**Done when.** A room is made on the branch; every write passes through `fence`; `treeHash` is the same on two
checkouts of the same tree; commits are logged and handed to `factory`.

---

## Lesson 6. The engine API

**What it is.** The typed API the UI calls: oRPC over local HTTP, plus `session.subscribe` as an event stream on the
same connection.

**Why it's needed.** It's what lets the UI stay thin and lets a phone client come later without rewriting the engine.

**Read first.** `backend-modules.md` §6; `frontend-modules.md` §7.

**Approach.** Schemas in `packages/engine-contract`; one error shape (`code`, `message`, `retryable`, `details`);
listen on `127.0.0.1` only, with a port and token chosen at each start. Not a WebSocket: a browser can't send the
token as a header on one, and a token in a URL ends up in logs. Built in three parts: the contract and the server's
gates (A, done Dec 20), the session routes and live events (B, done Dec 21), and stand-ins for routes whose module isn't built yet (C).

**Expected failures.**

| What goes wrong                               | Why                                    | Catch it with                                    |
| --------------------------------------------- | -------------------------------------- | ------------------------------------------------ |
| The engine listens beyond this machine        | Binding to `0.0.0.0` "to make it work" | A test that the server binds to `127.0.0.1` only |
| A web page in the browser talks to the engine | No token or origin check               | Require the per-start token; check the origin    |
| A page reaches it through its own domain      | DNS rebinding to 127.0.0.1             | Refuse any Host but `127.0.0.1:<port>`           |
| Errors reach the UI as stack traces           | Exceptions not mapped                  | One error mapper; a test per error code          |
| The UI and engine disagree on a shape         | Hand-written types on one side         | Both import `packages/engine-contract`           |

**Done when.** Every module's routes are served through the contract; the binding and token tests pass.

---

## Lesson 7. agents

**What it is.** Starts and supervises coding agents, turns what they do into events, and brings them back after a
crash.

**Why it's needed.** It's the bridge between AVEL's rules and tools AVEL doesn't control. Every promise about what an
agent can see, touch and send depends on this module getting the environment, the protocol and recovery right.

**Read first.** `backend-modules.md` → agents; `factory-alignment.md` R2; the ACP SDK docs; [`modes.md`](../modes.md).

**Approach.**

1. Reuse the **fake agent** from the spike (Lesson 1). Every test uses it.
2. Write the `acp` adapter, then `stream-json`. One interface, two adapters.
3. Build the agent's environment from an **allowlist**, never from `process.env`. No AVEL or factory token in it.
4. Serve the local MCP server (`work_order`, `locked_tests`, `file_rules`, `run_preflight`, `ask_decision`) over stdio.
5. Recovery: on a crash, `run.interrupted`, mark in-flight commands `lost`, restart, reload or recap, resend once,
   `run.recovered`.
6. Enforce one driver per session; an advisor run has no write access at all.

**Expected failures.**

| What goes wrong                                 | Why                                              | Catch it with                                                                 |
| ----------------------------------------------- | ------------------------------------------------ | ----------------------------------------------------------------------------- |
| **A token leaks to the agent**                  | The child process inherits `process.env`         | Allowlisted environment; a test that inspects the child's environment         |
| Messages are cut in half                        | Reading stdout as chunks, not as lines or frames | A line/frame reader; a test with a message split across chunks                |
| The same command is sent twice after a crash    | Resending without checking the ledger            | Resend only `lost` commands, with the same key; the kill-and-resume test      |
| The agent hangs on a question in its own UI     | It asks for permission in a TUI we can't see     | Run harnesses in their non-interactive mode; a timeout that raises a decision |
| Zombie processes on Windows                     | Killing the parent doesn't kill the child tree   | Kill the process tree; a test that no child outlives the run                  |
| Two drivers in one session                      | A race between two `run.start` calls             | A unique rule in the database; a concurrent-start test                        |
| The advisor edits a file                        | Its run was given write access by mistake        | Advisor runs get no write tools, and `fence` refuses its writes anyway        |
| The recap after a crash is too long or too thin | The whole log is pasted, or only the last event  | A recap builder with a size limit and a test on a long session                |
| A harness update changes its output             | Agent tools change often                         | Pin tested versions; `agents.test` reports what the tool says it can do       |

**Done when.** The fake agent drives a session into a hash-chained log; killing it mid-turn ends in `run.recovered`
with nothing sent twice; the environment test shows no token; an advisor can't write.

---

## Lesson 8. approvals

**What it is.** Everything that waits on a person: suggestions (Pair) and decisions.

**Why it's needed.** It's where a person stays in charge. Pair mode, the one-way "second yes", and the Needs you list
all depend on it, and the factory's own decisions are mirrored here.

**Read first.** `backend-modules.md` → approvals and §4 (the `acceptSuggestion` example).

**Approach.** Model the states first (`open`, `accepted`, `rejected`, `superseded`, `expired`). Accept applies the
patch only if the file still matches `baseSha256`. A one-way decision needs a second, explicit yes from the app.
Factory decisions keep `origin: factory` and are answered through `factory`.

**Expected failures.**

| What goes wrong                                 | Why                                                 | Catch it with                                                         |
| ----------------------------------------------- | --------------------------------------------------- | --------------------------------------------------------------------- |
| A suggestion overwrites the person's newer edit | Applied without checking `baseSha256`               | Mark it `superseded`; a test that edits the file first                |
| A suggestion is accepted twice                  | Two clicks, two requests                            | `rowVersion` check; a double-accept test                              |
| A one-way decision passes with one click        | The second yes is only in the UI, not in the engine | The engine requires the confirm token; a test that calls the API once |
| A factory decision is answered only locally     | It's treated like a local decision                  | Route by `origin`; a test against the fake factory                    |
| An old decision is answered after it expired    | Expiry checked with the wrong clock, or not at all  | Injected clock; an expiry test                                        |

**Done when.** Pair suggestions and decisions work end to end with the fake agent; the double-accept, stale-file and
second-yes tests pass.

---

## Lesson 9. checks (pre-flight)

**What it is.** Runs the project's typecheck, lint and tests on this device. It never says "verified".

**Why it's needed.** It saves builders from handing back work that fails, and it's required before a hand-back. But it
must never pretend to be the factory: the hidden tests run only there.

**Read first.** `backend-modules.md` → checks; the desk's pre-flight states in `frontend-modules.md`.

**Approach.** Read the commands from the work order, not from a guess. Record the `treeHash` at the start of the run.
Separate "failed" from "couldn't run". The result always says the hidden tests are sealed.

**Expected failures.**

| What goes wrong                                      | Why                                                           | Catch it with                                                      |
| ---------------------------------------------------- | ------------------------------------------------------------- | ------------------------------------------------------------------ |
| "Couldn't run" shown as "failed"                     | Exit code 127 (command not found) treated like a test failure | Map exit codes; a test with a missing runner                       |
| A pass is shown for code that changed during the run | `treeHash` read at the end, not the start                     | Hash at start; mark stale on any later edit; a test                |
| A flaky test makes pre-flight flip                   | The project's tests aren't stable                             | Show the failing test by name; don't retry silently                |
| Huge output freezes the UI                           | Thousands of lines sent at once                               | Stream output as blobs; page it                                    |
| The word "verified" appears                          | Someone copies factory wording                                | The UI's rule test; the engine's result type has no verified state |

**Done when.** Local pre-flight runs with stale detection, as the desk shows it today; "couldn't run" is its own state.

---

## Lesson 10. factory (the client)

**What it is.** The only module that talks to the factory: work orders, the lease and heartbeat, the advisory holdout
question, commit sync and the factory's event stream.

**Why it's needed.** It's the one door between a builder's device and the factory. Keeping it single makes the
security story simple: one place holds the token and the fencing token, and neither reaches an agent.

**Read first.** `backend-modules.md` → factory and §4 (calls to the factory); `factory-alignment.md` R1–R4;
`src/contract/factory.ts`.

**Approach.**

1. Build the **fake factory** from `@avel/contract` first. Never hand-copy a factory type.
2. Decode every response; send `X-Contract-Version`; stop with "update the ADE" on a major mismatch.
3. Every changing call is a COMMAND with an idempotency key and the fencing token.
4. The heartbeat runs every minute while a lease is active.
5. `STALE_FENCE` or `LEASE_EXPIRED` stops every write and moves the session to `lease_lost`.

**Expected failures.**

| What goes wrong                                  | Why                                | Catch it with                                                                        |
| ------------------------------------------------ | ---------------------------------- | ------------------------------------------------------------------------------------ |
| The lease is lost while the laptop sleeps        | No heartbeat during sleep          | Treat waking as "check the lease first"; a test that skips beats                     |
| Writes continue after the lease is lost          | Only the UI was told               | Every module checks session state before writing; a test after `STALE_FENCE`         |
| A retried call does the work twice               | A new idempotency key on retry     | Keys stored on the COMMAND row; a retry test                                         |
| Offline commands are sent out of order           | A queue without ordering           | Send by command creation order; a test with three queued commands                    |
| The event stream delivers the same event twice   | Reconnects replay recent events    | De-duplicate by the factory's event id                                               |
| The token appears in a log or an error           | Logging request headers            | Redaction in the logger; the "nothing secret stored" test                            |
| Contract changes break silently                  | A field renamed in a minor version | Decode with the contract's schemas; contract tests against the fake                  |
| Someone adds a call for the deciding holdout set | Trying to "help" builders          | There is no such call in the contract; a test that only the advisory question exists |

**Done when.** Lease, heartbeat, work order, commit sync and the advisory question work against the fake factory;
lease loss stops all writes; retries are safe.

---

## Lesson 11. auth

**What it is.** Signs this device in to the factory with a device code, and keeps the person's identity.

**Why it's needed.** Without it there's no lease, no work order and no receipt. It also carries a promise: the token
lives in the OS keychain, held by the shell, and the engine never writes it to disk.

**Read first.** `backend-modules.md` → auth; CR-64 rule 5.

**Approach.** Device-code login (show a code, the person approves on another device); the shell keeps the token in the
keychain and passes it on stdin; `auth.devices` and `auth.revoke`.

**Expected failures.**

| What goes wrong                                | Why                                                 | Catch it with                                                      |
| ---------------------------------------------- | --------------------------------------------------- | ------------------------------------------------------------------ |
| Polling for approval gets rate-limited         | Polling too fast                                    | Use the interval the factory returns; back off                     |
| The code expires while the person is approving | Codes are short-lived                               | Show the expiry and offer a new code                               |
| No keychain on a Linux machine                 | Not every desktop has a secret service              | A clear message; never fall back to a plain file                   |
| The token is written to disk                   | Saved in settings or the database "for convenience" | The "nothing secret stored" test                                   |
| A revoked device keeps working                 | Revocation only checked at sign-in                  | Handle `401` everywhere by signing out cleanly                     |
| Another tool's credential files are read       | Trying to reuse a sign-in                           | Never. A code review rule; nothing in the engine opens those paths |

**Done when.** Sign-in, sign-out, the devices list and revoke work against the fake factory; the token is never on
disk.

---

## Lesson 12. handback

**What it is.** Builds the submission bundle from the log and sends it.

**Why it's needed.** It's the moment work leaves the builder's hands. Everything the receipt will say (the commit,
the log's head hash and count, what was enforced, the handover note) is fixed here.

**Read first.** `backend-modules.md` → handback; `src/contract/factory.ts` (`HandBackBundle`); `frontend-modules.md`
→ handback.

**Approach.** `handback.preview` builds the bundle without sending. `handback.confirm` requires: a passing check on
the same `treeHash` as the commit, the commit present as `code.committed`, and the work order version recorded. Sent
as a COMMAND, so a retry is safe.

**Expected failures.**

| What goes wrong                            | Why                                                 | Catch it with                                                    |
| ------------------------------------------ | --------------------------------------------------- | ---------------------------------------------------------------- |
| Hand-back of code that wasn't pre-flighted | The check ran on an older tree                      | Compare `treeHash`; a test with an edit after the check          |
| The receipt doesn't match what was sent    | The log head read before the last event was written | Read the head inside the same transaction that builds the bundle |
| Sent twice                                 | A double click or a retry with a new key            | One COMMAND per hand-back; a retry test                          |
| The handover note changes after confirm    | Not locked                                          | Lock at confirm; a test                                          |
| A huge bundle fails to send                | Big binaries in the commit                          | Size check in preview; a clear message                           |

**Done when.** A hand-back reaches the fake factory with its bundle; it can't be sent without a matching passing
check; retries don't duplicate.

---

## Lesson 13. receipts

**What it is.** Fetches the factory's receipts and checks them on this device.

**Why it's needed.** The receipt is AVEL's whole product promise. This module decides whether the app is allowed to
say "verified", so it has the strictest rules in the engine.

**Read first.** `backend-modules.md` → receipts; RFC 8785; Ed25519 basics; `src/features/handback/ticket.tsx` (today's
check in the UI).

**Approach.** Verified only when all of these hold: the verdict is `verified`, the digest matches the canonical body,
the signature checks with a key that was valid at signing and isn't revoked, and the receipt matches the hand-back
that was sent (commit, log head, count). Anything else is VOID with its reason.

**Expected failures.**

| What goes wrong                          | Why                                                          | Catch it with                                                 |
| ---------------------------------------- | ------------------------------------------------------------ | ------------------------------------------------------------- |
| A good receipt fails the check           | Canonical JSON differs (numbers, key order, Unicode)         | Shared test vectors from the factory                          |
| A receipt signed by a revoked key passes | Revocation not checked, or checked against "now" only        | Check validity at signing time and revocation; tests for both |
| A receipt for different work passes      | Only the signature checked, not the match with the hand-back | The match test (commit, log head, count)                      |
| VOID with no reason                      | Errors collapsed into one message                            | Each failure has its own reason code                          |
| The check needs the internet             | Keys fetched every time                                      | Cache keys with their validity; the check runs offline        |

**Done when.** A good receipt is CHECKED; a changed field, a wrong key, a revoked key or a mismatched log head is VOID
with the right reason.

---

## Lesson 14. review (the advisor)

**What it is.** A second agent, from a different provider by default, reviews the driver's work. Advisory only: it
never edits and never decides.

**Why it's needed.** A second opinion with no stake in the code catches mistakes the driver can't see in its own
work. It's also part of how AVEL shows care before the factory's checks.

**Read first.** `backend-modules.md` → review; CR-68; [`modes.md`](../modes.md) (advisor checks per step).

**Approach.** `review.request` takes a `treeHash`; the advisor run has no write access; findings are cards the person
can take or dismiss; taking a finding becomes a suggestion or a note to the driver.

**Expected failures.**

| What goes wrong                              | Why                                | Catch it with                                        |
| -------------------------------------------- | ---------------------------------- | ---------------------------------------------------- |
| The advisor runs on the same provider        | The default isn't enforced         | A test on profile choice                             |
| The review is of stale code                  | The tree changed after the request | Show "reviewed an older version"; compare `treeHash` |
| The advisor's findings repeat across reviews | No memory of dismissed findings    | Keep dismissed findings; don't show them again       |
| Review costs pile up                         | A review on every keystroke        | Review on request or at a plan step's end only       |

**Done when.** An advisor from a second provider reviews a `treeHash` and its findings show as cards.

---

## Glossary

| Term            | Meaning                                                                     |
| --------------- | --------------------------------------------------------------------------- |
| Lease           | Permission to work on one module, with a fencing token                      |
| Fencing token   | A number that proves this lease is still current; old ones are refused      |
| Work order      | What the factory sends for a module: spec, owned and protected files, tests |
| Owned files     | The globs a module may write                                                |
| Protected files | Tests, fixtures and test config: never writable                             |
| Pre-flight      | Local checks on this device; never "verified"                               |
| Holdout         | A hidden test; only the factory runs it                                     |
| `treeHash`      | A hash of the working tree's tracked contents                               |
| Receipt         | The factory's signed verdict; checked on this device                        |
| Idempotency key | A key that makes a retried call safe                                        |

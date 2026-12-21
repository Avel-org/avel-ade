# Backend: the engine, module by module

**Status: Proposed, Dec 16 2026.** Decided today: the engine is TypeScript, and this spec covers the engine plus
everything it exchanges with the factory. The factory's own 20 modules are documented in the factory repo
(`build-order.md`, "The backend modules") and aren't repeated here. Tables and events are in
[`data-model.md`](data-model.md).

## 1. What the engine is

CR-64 rule 7 asks for a headless engine with thin clients. The engine does the work: it starts coding agents, keeps the
event log, enforces the module's territory, runs pre-flight, and talks to the factory. Clients only show what the
engine says and send what the person does. Today's only client is the desktop app; a web or phone client later talks
to the same engine API.

```mermaid
flowchart LR
  subgraph Desktop["Desktop app (Tauri)"]
    UI["UI (this repo's React app)"]
    Shell["Shell (Rust, thin): window, keychain, starts the engine"]
  end
  Engine["Engine (TypeScript, a sidecar process)"]
  Agents["Coding agents (child processes: ACP, stream-json)"]
  Factory["AVEL factory (HTTPS, @avel/contract)"]
  UI <-- "engine API over a local WebSocket" --> Engine
  Shell -- "starts it; passes the factory token on stdin" --> Engine
  Engine <-- "ACP / JSON-RPC over stdio" --> Agents
  Engine <-- "leases, pre-flight, hand back, receipts" --> Factory
```

**What the engine never does:** sign anything, mark anything verified, see hidden test content, read another tool's
credential files, or send telemetry unless the person turns it on.

## 2. Stack

| Part              | Choice                                                                                             | Why                                                                                                                                                            |
| ----------------- | -------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Runtime           | Node 26 LTS                                                                                        | The current LTS line; the same language as the UI and the factory                                                                                              |
| Shipping          | A single executable (`node --build-sea`) as a Tauri sidecar                                        | No Node install for the person. Node marks this feature as still in active development, so the fallback is a bundled Node binary with the script as a resource |
| Factory shapes    | `@avel/contract` and `@avel/client` (published by the factory)                                     | CR-64 says these are the only code the two repos share. Never copy a factory type by hand                                                                      |
| Engine API shapes | `packages/engine-contract`: Zod schemas and an oRPC router                                         | The same pattern the factory uses, so people can move between repos                                                                                            |
| Storage           | SQLite through `node:sqlite`, one file per device, with Drizzle (1.0 RC, pinned) for typed queries | Built into Node, so there's no native add-on to compile. See `database.md`, section 2                                                                          |
| Agents            | `@agentclientprotocol/sdk` (the client side) plus one adapter per harness                          | ACP first (CR-64 rule 2); adapters for agents that speak stream-json instead                                                                                   |
| Git               | The `git` command line, run by `workspace`                                                         | Agents need it installed anyway; every developer can read what it runs                                                                                         |
| Tests             | Vitest                                                                                             | Same as the UI                                                                                                                                                 |
| Lint, format      | oxlint, Prettier                                                                                   | Same as the UI                                                                                                                                                 |

## 3. Repo layout (when the engine starts)

Today the repo is the UI only. When the engine starts, it becomes npm workspaces; the UI can stay at the root.

```
src/, index.html, vite.config.ts   the desktop UI (as today)
src-tauri/                         the Rust shell
engine/                            the @avel/engine workspace, with its own tsconfig, Vitest config and `npm run check`
  src/db/
    migrations/NNNN_*.sql          the database's real definition: tables, CHECKs, triggers
    schema.ts                      Drizzle's typed view of the same tables (a test keeps them equal)
    values.ts                      every value list the database stores
  src/kernel/                      shared by every module, owned by none
  src/modules/<module>/            one folder per module (section 5)
  src/modules/projections.ts       each module's part in rebuilding its tables from the log
  src/modules/replay.ts            the replay: those tables rebuilt from the log alone, to compare with the live ones
  src/api/                         the engine API server: the gates, the router, the error mapping
  src/main.ts                      the entry point the shell starts (`npm run engine`)
packages/engine-contract/          schemas and routes for UI ↔ engine (the UI imports only this)
docs/                              this file, data-model.md
```

## 4. Rules every module follows

These are the factory's rules, kept so the two codebases read alike.

**Files.** Each module has the same files. Leave one out when it would be empty.

| File               | Holds                                                                                              |
| ------------------ | -------------------------------------------------------------------------------------------------- |
| `index.ts`         | The module's public functions and types. The only file other modules may import                    |
| `service.ts`       | The rules: what may happen, in what order. Calls `store` and writes events                         |
| `store.ts`         | The SQL for the module's own tables, and nothing else                                              |
| `events.ts`        | The event types this module writes, as Zod schemas, plus what it does when it reads others' events |
| `routes.ts`        | The engine API procedures this module serves. Thin: decode, call the service, map the result       |
| `mappers.ts`       | Row → engine-contract DTO, and factory DTO → row                                                   |
| `<module>.test.ts` | Tests next to the code                                                                             |

**Boundaries.**

1. A module touches only its own tables (the owner is named in section 5). Anything else goes through the other
   module's `index.ts` or an event. A lint rule and a test check imports.
2. `db/` (opening, migrations, the schema) and `kernel/` (ids, the clock, the logger, `Result`, the event bus) are
   shared by every module and import from none.
3. Only `factory` talks to the factory. Only `agents` talks to agent processes. Only `workspace` touches files and git.

**The write path.** Every change is one SQLite transaction that updates the row and appends the event. The row and
the log can't disagree, and the log stays complete (CR-64 rule 2).

```ts
// modules/approvals/service.ts
export function acceptSuggestion(ctx: Ctx, input: ResolveSuggestion): Result<Suggestion, AppError> {
  return ctx.db.transact((tx) => {
    const row = store.getSuggestion(tx, input.suggestionId)
    if (!row) return err('NOT_FOUND')
    if (row.rowVersion !== input.rowVersion) return err('STALE_VERSION', { current: row.rowVersion })
    if (row.state !== 'open') return err('ALREADY_RESOLVED')
    const updated = store.resolveSuggestion(tx, row.id, 'accepted', ctx.person.id)
    sessions.append(tx, row.sessionId, {
      type: 'suggestion.resolved',
      suggestionId: row.id,
      state: 'accepted',
      by: ctx.person.id,
    })
    return ok(updated)
  })
}
```

**Data rules.**

- **Schema first.** `export const X = z.object(…)`, then `export type X = z.infer<typeof X>`. No hand-written wire
  types.
- **Value lists are `as const` arrays**, and types come from them. A new value can't reach one side without the other.
- **Brands for ids:** `LeaseId`, `SessionId` and the others are UUIDv7 with a brand, so one can't be passed for
  another.
- **Times are UTC instants on the wire and `Date` inside. Money is whole micros.**
- **Nothing is deleted.** Ending is a state.
- **Rows are the current state; the log is the history.** A test rebuilds every session table from the log and
  compares (section 7). The command ledger is the exception: it tracks delivery, not history.

**Errors.** Bad data from outside (the factory, an agent, the UI) is a value: `decode()` returns
`Result<T, BoundaryError>`. Exceptions are for bugs. Every `switch` over a state ends with `assertNever`, so a new state
can't be forgotten. One error shape for the engine API, as for the factory: `code`, `message`, `retryable`, `details`.

**Calls to the factory.** Each one that changes something is a COMMAND row first (the ledger), with an idempotency
key, and carries the lease's fencing token. It's sent, marked `done` or `failed`, and retried with the same key after
a restart. A `STALE_FENCE` or `LEASE_EXPIRED` answer stops every write and moves the session to `lease_lost`.

## 5. The modules

Twelve modules. Each block says what the module is for, the tables it owns, the events it writes, its engine API
procedures, what it calls outside, and the rules that matter most.

### auth

Signs this device in to the factory and keeps the person's identity.

- **Owns:** DEVICE.
- **Writes:** none (device-level, outside any session).
- **API:** `auth.status`, `auth.startDeviceLogin` (shows a code to approve), `auth.signOut`, `auth.devices` (every
  device on the account), `auth.revoke` (signs another device out the next time it connects).
- **Calls:** the factory's device-login routes. The token goes to the shell, which keeps it in the OS keychain (Windows
  Credential Manager first) and hands it to the engine on stdin at start. The engine never writes it to disk.
- **Rules:** never reads another tool's credential files (CR-64 rule 5). Device approval is on by default.

### settings

The person's preferences on this device.

- **Owns:** SETTING.
- **API:** `settings.get`, `settings.set`.
- **Rules:** `telemetry` is `false` until the person turns it on. Theme, glass and layout live here once the UI moves
  off `localStorage`. So does each thread's last-read `seq` (decided Dec 20): the log keeps the order, and what the
  person has read is this device's, not the log's.

### factory

The only module that talks to the factory: the work order, the lease and its heartbeat, the hidden pre-flight, and the
factory's event stream.

- **Owns:** copies of ORG, USER, MISSION, WORK_ORDER, TERRITORY_RULE, ACCEPTANCE_TEST, LEASE and DISPATCH (with its
  task doc's version and hash); HIDDEN_PREFLIGHT.
- **Writes:** `lease.taken`, `lease.mode_changed`, `lease.lost`, `lease.handed_back`, `preflight.advisory_answered`,
  `code.synced`.
- **API:** `module.list` (the missions and modules this person can see, with each one's state), `module.open` (takes
  the lease and fetches the work order), `lease.setMode`, `lease.request` (asks the holder of a taken module for it),
  `preflight.askAdvisory`, `missions.modules` (a mission's modules with each one's state and receipt, for the module
  switcher), `dispatch.list` (a module's dispatches: its team).
- **Calls:** the mission's dispatches with DISPATCH.md and a dispatch's task docs (factory routes 49 and 50),
  `workOrder.get`, `lease.take`, `lease.beat`, `lease.setMode`, `lease.syncCommit`, `lease.request`, the
  advisory holdout question, the factory's event stream (lease changes, decisions it raises, `receipt.issued`).
- **Jobs:** the heartbeat, every minute while a lease is active.
- **Rules:**
  - Decodes every response with the contract's schemas. Sends `X-Contract-Version` and stops with an "update the ADE"
    problem on a major mismatch.
  - **The only factory client on the device** (`factory-alignment.md`, R2). It holds the token (from the shell, in
    memory) and the lease's fencing token; neither is ever passed to an agent.
  - **Advisory holdouts only** (R1): it asks about the advisory set, gets pass or fail for the whole set and the
    questions left for the module's life, and never asks about the deciding set (there's no call for it).
  - **Commit sync** (R4): after `workspace` writes `code.committed`, it sends the new commits to the factory as a git
    bundle with the fencing token (`lease.syncCommit`), as a COMMAND with an idempotency key. The factory fast-forwards
    the module branch; `code.synced` records it. Offline, the command waits and is sent when the factory is back.
  - **The team is the module's dispatches** (decided Dec 20). The factory serves them (routes 49 to 51); the engine
    keeps copies and builds no team or package of its own. Each dispatch's role is the factory's `DispatchRole`
    (`build`, `test-unit`, `review-spec` and nine more), stored without a CHECK list so a role the factory adds isn't
    refused. The roster (name, model, roles, read-only) is the factory's too; its shape is still a placeholder there,
    and missions pin `rosterVersion`. The budget stays the work order's; no dispatch has its own.
  - **Fingerprints, not proof:** the UI may show DISPATCH.md's hash and each task doc's hash to copy and compare. They
    are never called "verified" (only a checked receipt is).

### workspace

The room the code lives in, and everything that touches files or git.

- **Owns:** ROOM.
- **Writes:** `person.edit`, `person.command`, `code.committed`.
- **API:** `files.read`, `files.write`, `files.tree`, `terminal.run`, `git.commit`, `git.diff`.
- **Calls:** `git`; for cloud rooms, MIOSA (CR-64 rule 4).
- **Rules:** every file operation, by a person or an agent, goes through `fence` first. A commit is written as
  `code.committed`, then handed to `factory` to sync to the module branch; on re-taking a lost lease, local commits
  and edits are rebased onto the branch and conflicts shown. A local room is a git worktree
  on the module's branch; CR-64 calls worktrees a convenience, not the security boundary, so cloud rooms are where
  isolation lives. `treeHash` (the hash of the working tree's contents) is computed here and used by `checks` and
  `handback`.
- **A room per dispatch** (decided Dec 20): the builder's room `writes`; a reviewer's is a `read_only` copy at a base
  commit; some dispatches get `none` and read the builder's room through `fence`. ROOM needs an access column for
  this, in the migration that builds it.

### sessions

A session is one stretch of work on one lease. This module owns what makes it durable: the event log (what happened)
and the command ledger (what's in flight).

- **Owns:** SESSION, EVENT, COMMAND, BLOB (the content store: patches, output, review text, by hash).
- **Writes:** `session.started`, `session.resumed`, `session.ended`. It also gives every other module `append()`
  for events and `issue()` / `settle()` for commands, used inside that module's own transaction.
- **API:** `session.current`, `session.log` (pages of events), `session.subscribe` (live events to the UI).
- **Rules:** one writer per session; `seq` from 0 with no gaps; each event carries the previous one's hash, computed
  over RFC 8785 canonical JSON; on start, the chain is checked and the first broken link is named. The log is never
  edited.
- **Built (Dec 19), with what it settled:**
  - `append(ctx, tx, sessionId, event)` runs inside the caller's transaction; the next seq and the previous hash are
    read in that same transaction. A test has five processes write one session at once: no repeat, no gap.
  - `append` returns a `Result`: it refuses a session that has ended (after a hand back, only `handback.accepted`,
    `receipt.issued` and `receipt.checked` still go in) and a payload that can't hash the same everywhere, such as an
    agent's text with a broken character. Return its error from the transaction and the row change rolls back too.
  - One open session at a time on a lease, and in a room. Whether the lease is still live and the room ready is for
    `factory` and `workspace` to say, through their own `index.ts`, when they're built.
  - A command lost in a crash can still be settled by its real answer arriving late, so it isn't sent again.
  - Times in events are integer UTC milliseconds. Canonical JSON refuses a `Date` (and NaN, a lone surrogate, any
    non-plain object), so nothing can hash differently from one machine to another. A fixed hash vector, worked out
    separately, is checked in.
  - The chain check names the first broken link for an edit, a dropped event, two events swapped, a dropped tail, and
    an edit whose own hash was redone. A rewrite of the whole tail and the session's head together can't be told
    apart locally: the hand back's `eventLogHead`, held by the factory, is what catches that.
  - `subscribe` resumes from any seq, and hears of an event only once its transaction commits (`tx.afterCommit`).
    It's in-process: a write from another process isn't heard until the next one from this process.
  - Rows the log describes are rebuilt from it by each module's projection (`modules/projections.ts`); the replay
    check compares them with the live rows. A module's tests end with `expectReplayMatches(db)`.

### agents

Starts and supervises coding agents, turns what they do into events, and brings them back after a crash.

- **Owns:** AGENT_PROFILE, AGENT_RUN, PLAN_STEP.
- **Writes:** `run.started`, `run.paused`, `run.resumed`, `run.interrupted`, `run.recovered`, `run.stopped`,
  `agent.state`, `agent.plan`, `agent.message`, `agent.tool`, `agent.usage`.
- **API:** `agents.detect` (first run: which known tools are installed and their versions, by asking each program
  for its version only; never reading its sign-ins), `agents.list`, `agents.add`, `agents.test` (starts it once and asks what it can do), `agents.setRoles` (who
  drives, who advises), `agents.tune` (a model or effort the agent's own tool offers, through its ACP session config
  options; per dispatch, from the next checkpoint), `thread.send` (a person's message to one agent or to
  everyone: one event, then one prompt COMMAND per live run, so "everyone" fans out with one message id), `run.start`, `run.pause`, `run.resume`, `run.note` (steer), `run.takeOver`.
- **Calls:** agent processes, through one adapter per harness: `acp` (ACP's client side) and `stream-json`.
- **What an agent gets** (`factory-alignment.md`, R2): an environment with no AVEL or factory token and no Factory MCP;
  file access only through protocol requests that `fence` checks; and one local MCP server, served by the engine over
  stdio, with AVEL's tools: `work_order`, `locked_tests`, `file_rules` (owned and protected paths), `run_preflight`
  and `ask_decision`. Each tool call is an `agent.tool` event. In a cloud room, the room's egress policy also leaves
  out the factory's host.
- **Rules:**
  - **Driver and advisor are this device's words** (decided Dec 20): who the person pairs with here
    (`agents.setRoles`), not a dispatch role. Swapping them changes no lease; the lease's mode only says whether a
    person or an agent drives (`pair` or `agent`).
  - **Writing takes the factory's role:** a run may write only if its dispatch's role is `build` and its roster agent
    isn't read-only, even when it drives. One writer per session (CR-64 rule 10); every other run reads.
  - **Handoffs** (one agent asks another and gets an answer) are `handoff.opened` and `handoff.closed` events, with
    counts and times rather than prose; the helper's messages in between carry the handoff id. New event types, so
    they come with a migration.
  - The agent's file reads and writes arrive as ACP requests and go through `fence`. Its proposed edits become
    suggestions in Pair, or applied changes in Agent drives, always logged.
  - **Recovery** (CR-64 rule 6): if the process dies or the network drops, write `run.interrupted` and mark its
    in-flight COMMANDs `lost`. Restart the agent, reload its own session where the harness supports it, otherwise start
    a new run with a recap built from the log, resend what was lost, and write `run.recovered`.
  - Prompts are recorded as digests for provenance, not text.

### approvals

Everything that waits on a person: suggestions in Pair and decisions.

- **Owns:** SUGGESTION, DECISION, CHOICE.
- **Writes:** `suggestion.proposed`, `suggestion.resolved`, `decision.raised`, `decision.answered`, `decision.expired`.
- **API:** `suggestion.accept`, `suggestion.reject`, `decision.answer`, `needsYou.list` (the digest).
- **Rules:** accepting applies the patch only if the file still matches `baseSha256`, otherwise the suggestion is
  `superseded`. A one-way decision needs a second, explicit yes in the app (no system prompt or password). Factory decisions are mirrored here with `origin: factory`
  and answered through `factory`.

### fence

The module's territory, enforced on this device (CR-64 rule 3).

- **Owns:** BOUNDARY_ATTEMPT.
- **Writes:** `boundary.refused`, `boundary.kept`, `boundary.opened`.
- **API:** `boundary.keep`, `boundary.allowRead`.
- **Rules:** a write outside the owned globs is refused; a protected path (the work order's list: the tests, fixtures,
  test config and the runner's setup, the same list as Gate 3) is never writable, even inside the owned globs; a read outside the
  territory is refused until a person allows it, once. Exposes `canRead(path)` and `canWrite(path)` to `workspace` and
  `agents`. The counts go on the receipt.

### checks

Pre-flight on this device. It never says "verified".

- **Owns:** CHECK_RUN, CHECK_RESULT, TEST_RESULT.
- **Writes:** `preflight.local_finished`.
- **API:** `preflight.run`, `preflight.latest`.
- **Calls:** the project's own typecheck, lint and test commands, in the room.
- **Rules:** each run records the `treeHash` it checked; a later edit makes it stale. Hidden tests aren't run here; the
  result says they're sealed and only the factory runs them.

### review

Cross-provider review by the advisor (CR-68): advisory only, it never edits and never decides.

- **Owns:** REVIEW, REVIEW_FINDING.
- **Writes:** `review.requested`, `review.finished`.
- **API:** `review.request`, `review.get`, `finding.take`, `finding.dismiss`.
- **Rules:** runs on a different provider from the driver by default; reviews the `treeHash` it was given.

### handback

Builds the submission bundle from the log and sends it.

- **Owns:** HAND_BACK.
- **Writes:** `handback.sent`, `handback.accepted`.
- **API:** `handback.preview` (what gets sent), `handback.confirm`.
- **Calls:** `lease.handBack`, sent as a COMMAND so a retry reuses its idempotency key.
- **Rules:** needs a passing CHECK_RUN on the same `treeHash` as the commit; carries the work order `version` whose
  owned and protected lists were enforced; the bundle's commit must appear in the log
  as `code.committed`; approvals are read from the log; the bundle carries the log's head hash and count. Sending
  twice with the same key is safe.

### receipts

Fetches the factory's receipts and checks them on this device.

- **Owns:** copies of RECEIPT, PROOF_FILE, RECEIPT_AGENT, RECEIPT_OPENED_READ, RECEIPT_KEY; RECEIPT_CHECK.
- **Writes:** `receipt.issued`, `receipt.checked`.
- **API:** `receipt.get`, `receipt.check`.
- **Calls:** `receipt.get`, `receipt.keys`.
- **Rules:** a receipt reads "verified" only when its verdict is `verified` and the check passes: the digest over the
  canonical body, the Ed25519 signature with a key valid when it was signed and not revoked, and a match with the hand
  back that was sent (commit, log head, count). Otherwise it's VOID, with the reason.

## 6. The engine API

The UI calls the engine through one typed client generated from `packages/engine-contract`, the way the factory's app
calls the factory. The server listens on `127.0.0.1` only, on a port and token chosen at each start and handed to the UI
by the shell. Live events reach the UI through `session.subscribe`. Remote access (a phone) waits for the end-to-end
encrypted relay (CR-64 rule 5); until then nothing listens beyond this machine.

**Decided Dec 20, built in step 6 part A** (`engine/src/main.ts`, `engine/src/api/`, `packages/engine-contract`):

- **HTTP, not a WebSocket.** oRPC over HTTP under `/rpc`, with the token as `Authorization: Bearer …`.
  `session.subscribe` is an oRPC event iterator on the same connection, as the factory's `events.stream` is. A browser
  can't put a header on a WebSocket, and the token never goes in a URL.
- **Three gates before any route:** `Host` must be `127.0.0.1:<port>` (DNS rebinding); `Origin`, when sent, must be the
  app's (`tauri://localhost`, `http(s)://tauri.localhost`, and Vite's `http://localhost:1420` only with `--dev`); and
  the token, compared in constant time. A preflight needs only the app's origin.
- **One error shape.** The contract's catalog lists every code with its status; a route's error is an oRPC error with
  that `code` and `message`, and `retryable` and `details` in its `data`. A validation failure is `BAD_INPUT` with the
  issues; anything else a route throws is `INTERNAL`, its cause written to the log only. A body that can't be read is
  `BAD_INPUT` too. `appError` takes only the catalog's codes, so the compiler checks every error a module returns.
- **The shell's contract** is the stand-in's (`scripts/engine-stand-in.ts`): tokens in one JSON line on stdin, the
  port in one JSON line on stdout, exit when stdin closes. `GET /health` stays, answering what `engine.health` does.
- **The database** is `engine.sqlite` in the OS's app-data folder (`%APPDATA%\avel-ade`, `~/Library/Application
Support/avel-ade`, `$XDG_DATA_HOME/avel-ade`), or `--data-dir` for development and tests. Not secret, so it's an
  argument.
- **Part B, built Dec 21:** `session.current`, `session.get`, `session.log` (pages of up to 1,000) and
  `session.subscribe`. The stream sends the log from `fromSeq`, then each new event; each event's id on the stream is
  its `seq`, so a client that reconnects with Last-Event-ID carries on with no gap or repeat. Events carry their hash
  and `prev`, with `at` as an ISO instant, so the UI can check the chain it received. Payloads are open records for
  now; each type's schema joins the contract with the module that writes it. `npm run db:demo` writes a demo session
  (M4 in Pair, Iyo driving) through `sessions.append` into `engine/.data/engine.sqlite`.
- **Next:** part C, stand-ins behind the contract for routes whose module isn't built (`module.list`, `module.open`,
  `lease.setMode`, `missions.modules`, `dispatch.list`), each listed by a test until its module replaces it.

## 7. Testing

| Test                      | What it proves                                                                                                                          |
| ------------------------- | --------------------------------------------------------------------------------------------------------------------------------------- |
| Unit tests per module     | The service's rules, with an in-memory database                                                                                         |
| **A fake factory**        | An oRPC server built from `@avel/contract` with demo data, so the engine is tested against the real shapes                              |
| **A fake agent**          | A small ACP agent (the SDK's agent side) that follows a script: reads, edits, asks, crashes on cue                                      |
| **Kill and resume**       | Kill the fake agent mid-turn and drop the network; the run comes back with `run.recovered`, nothing is sent twice, and no event is lost |
| **Replay**                | Rebuild every session table (all but the ledger) from the log; it must equal the live tables                                            |
| **Chain**                 | Edit, drop or reorder any event; the chain check names the first broken link                                                            |
| **Fence**                 | Every write outside the territory and every write to a locked file is refused and logged                                                |
| **Nothing secret stored** | After a full demo session, scan the database and logs: no hidden test content, no token, no key                                         |
| **Receipt**               | A good receipt is CHECKED; a changed field, a wrong key, a revoked key or a mismatched log head is VOID                                 |

The tests build their own inputs. The engine ships no data.

## 8. Build order

| Step                              | Done when                                                                                                          |
| --------------------------------- | ------------------------------------------------------------------------------------------------------------------ |
| 0. Workspaces and the database ✓  | `engine/` is a workspace with its schema, first migration and rule tests; `npm run check` runs both                |
| 1. **Spike** (from the handoff) ✓ | The engine drives the fake agent over ACP into a hash-chained log, and resumes by itself after the agent is killed |
| 2. Kernel, sessions ✓, settings   | The database, migrations, the log with its chain check, the replay test                                            |
| 3. Workspace and fence            | A local room on the module's branch; refused writes logged; `treeHash`                                             |
| 4. Agents and approvals           | One real agent over ACP drives a session; Pair suggestions and decisions work from the UI                          |
| 5. Checks                         | Local pre-flight with stale detection, as the desk shows it today                                                  |
| 6. Factory and auth               | Device login, lease and heartbeat, work order, against the fake factory, then the real one when Phase 7 ships      |
| 7. Handback and receipts          | A hand back reaches the factory with its bundle; the receipt comes back and is checked here                        |
| 8. Review                         | An advisor from a second provider reviews and its findings show as cards                                           |
| 9. The UI moves off demo data     | `src/demo` is replaced by the engine client; the demo stays only as the fake factory's and fake agent's script     |

## 9. Open questions

1. Which harnesses can reload their own session after a crash, and how good the recap fallback is for the others.
2. Whether a cloud room's engine runs in the room or on the device, with the room as a remote workspace.
3. The lease's length and the heartbeat interval (CR-64).
4. Whether `node:sqlite` is stable on the Node line we ship before the engine's first release; if not, the adapter
   switches drivers.
5. Spend with people's own subscriptions (see `data-model.md`, open question 1).

### What the spike learned (Dec 19)

The spike lives in `engine/src/spike/`, outside the modules, and goes when `agents` lands. Its tests start real fake
agent processes (`engine/src/testing/fake-agent.ts`, which stays) and break them on purpose. It used
`@agentclientprotocol/sdk` 2.15.0, protocol version 1.

- **Recovery works the same way for every crash we tried.** The agent killed before, during and after its edit; killed
  from outside at a moment it didn't choose; killed between turns; hung; its session lost with the process alive; and
  the engine itself killed mid-turn. Each time: `run.interrupted`, in-flight commands `lost`, start again, get the
  session back, resend with the same key, `run.recovered`. The turn finishes once, the edit is made once, and the chain
  stays whole.
- **Three ways back, tried in order:** `session/resume`, then `session/load` (its replay is not logged again), then a
  new session with a recap from the log. All three are tested for every crash point.
- **A resent turn repeats itself, and the engine must recognise the repeat.** Updates are matched by messageId and
  toolCallId, the same plan again isn't logged, and a write of identical content is a no-op. After an engine restart
  these come from the log, not from memory. Messages without a messageId are only safe because load's replay is
  suppressed; a resumed agent that repeats an id-less message would log it twice.
- **A hung agent needs a watchdog.** Silence while working, past a limit, is treated as a crash (`agent_stalled`).
  Between turns, silence is fine.
- **Killing the engine leaves its agent running.** The real `agents` module must start agents in their own process
  group (or a job object on Windows) and end the orphan on restart.
- **The agent's environment is built, not inherited:** PATH and what its profile names. A test checks no token gets
  through.
- **A remote agent outlives a dropped network; getting it back means connecting again.** Tested over a real TCP link
  through a proxy that cuts it, keeps it down, or freezes it while both ends stay open. Retries wait longer each time
  (0.5 s, 2 s, 5 s, 10 s, then 30 s), and every step of a recovery has a time limit, so a link that never answers
  counts as a failed try instead of hanging the run.
- **A silent link looks like a hung agent,** and the watchdog handles both: it drops the link and reconnects.
- **A remote agent may finish its turn while nobody is listening.** After a load, the replay holds what it said
  meanwhile, and the engine logs just the part it lacks. After a resume that is lost: ACP has no way to ask for missed
  updates. A test pins this gap. Until ACP has a way, prefer load for remote agents, or have the agent stop its turn
  when its connection drops.
- **A recap has a size budget** (32,000 characters by default). It keeps the task, the latest plan, the files changed
  and as many of the latest messages as fit, and says how many it left out. An agent that refuses it as too long gets
  one half the size, then a quarter; past that, the try fails and the run stops cleanly. Characters stand in for tokens
  here; the real module should count tokens for its agent.
- **Real agents:** `npm run probe-agent -w engine -- <command>` asks an agent what it supports, without a session or a
  model call. `engine/src/spike/real-agent.test.ts` kills a real agent between turns and mid-answer. It is skipped
  unless `AVEL_REAL_AGENT` names one, because it spends a little of the person's usage. Real agents need HOME to find
  their own login, so the agent's environment allowlist needs it too. Our client doesn't answer
  `session/request_permission` yet, so a real agent that asks before editing will be refused.
- **Still open, for Lesson 7 (`agents`):** how each real agent behaves (run the probe and the opt-in test there,
  alongside answering permission requests and adding HOME to the allowlist), and counting tokens rather than
  characters.

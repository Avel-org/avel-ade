# AVEL ADE: an engineering case study and developer guide

**Dec 17 2026. Status: the desktop UI is built and tested on demo data; the engine, its database and the Windows shell
are designed (Proposed); of the engine, only its database (build step 0) is built.** This document explains the whole system end to end, module by module, and the
engineering approach behind it: what problem it solves, the constraints that shaped it, every decision with the options
it beat, how each flow moves through every layer, how each module works inside, what went wrong while building it, and
how to carry it on. It contains no invented metrics, clients or results. The only numbers are design values (such as
the 7:1 contrast target) and measurements taken while building it.

The detailed references sit beside it: [`frontend-modules.md`](frontend-modules.md),
[`backend-modules.md`](backend-modules.md), [`database.md`](database.md), [`data-model.md`](data-model.md) and
the first migration, [`0001_init.sql`](../engine/src/db/migrations/0001_init.sql). When they disagree, `data-model.md` wins and the others are fixed.

**How to read it.** New to the project: parts 1, 2 and 3, then the README to get running. Building the engine: parts
3 and 6, then `backend-modules.md`. Building screens: parts 3 and 7, then `frontend-modules.md`.

---

## Part 1. The problem

### 1.1 What AVEL is

AVEL has two halves.

- **The factory** (another repo) hands out work and decides whether it's done. A client project is a **mission**,
  split into **modules**. Each module has a **work order**: its branch, its **owned files** (what it may change), its
  **protected files** (the tests and their setup, which nobody on the device may change), **locked tests** (acceptance
  tests the builder can read and run but not change) and **holdouts** (hidden tests only the factory runs: a deciding
  set for Gate 5, and a smaller advisory set the builder may ask about a few times). When a module comes back, the factory reruns everything in its own room and signs a
  **receipt** with its key. Only a receipt says "verified".
- **The ADE** (this project) is where a person builds a module, alone or with coding agents. It is a Windows desktop
  app.

### 1.2 The job of the ADE

A person signs in on their device, picks a module, takes its **lease** (one holder at a time), and works in one of
two modes, both one agent and them: **Pair** (the agent suggests, they accept or reject) or **Agent drives** (the
agent works through a plan and stops at checkpoints for their decisions). Solo (typing alone) was removed on Dec 19. A second agent from another provider can
**advise**: it reads and suggests, and never changes files. Before handing back, the ADE runs **pre-flight** (typecheck,
lint, the locked tests) on the device. Then it **hands back** the commit and a record of everything that happened, and
later checks the factory's receipt on the device.

### 1.3 The constraints that shaped everything

These come from AVEL's change requests (CR-64 for the ADE, CR-68 for cross-provider review). Every design choice in
this document traces back to one of them.

| #   | Constraint                                                                                    | What it forces                                                                                                                 |
| --- | --------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| C1  | The ADE never marks anything verified and never holds a signing key                           | The word "verified" only ever comes from a checked factory receipt                                                             |
| C2  | The ADE never sees holdout content                                                            | The deciding holdouts are never asked about; the advisory set answers pass or fail, within a budget for the module's life (R1) |
| C3  | Everything that happens is recorded, completely (CR-64 rule 2)                                | An append-only, hash-chained event log written in the same transaction as every change                                         |
| C4  | Owned and protected files are enforced on the device (rule 3)                                 | One module (`fence`) stands between every file operation and the disk, with the same lists as Gate 3 (R3)                      |
| C5  | Rooms: a local worktree, or an isolated cloud machine (rule 4)                                | A `workspace` module that hides which kind of room it is                                                                       |
| C6  | Never read another tool's credentials; remote access only through an encrypted relay (rule 5) | Agents sign in with their own tools; the engine listens on this machine only                                                   |
| C7  | Agents crash and networks drop; work must survive (rule 6)                                    | A durable command ledger, idempotency keys, and recovery from the log                                                          |
| C8  | A headless engine with thin clients (rule 7)                                                  | All logic in one engine process; the UI only shows and sends                                                                   |
| C9  | People may bring their own model subscriptions (rule 8)                                       | Spend can be unknown; tokens are always recorded, dollars when reported                                                        |
| C10 | One driver per module at a time (rule 10)                                                     | Leases with fencing tokens; one live driver run per session                                                                    |
| C11 | Review by a different provider (CR-68)                                                        | An advisor role with no write access, on another provider by default                                                           |
| C12 | No telemetry, demo data only, nothing invented                                                | The app sends nothing; the repo ships only made-up data; docs say Proposed                                                     |

### 1.4 What "good" means here

Correctness and trust over speed of delivery. A person must be able to answer, at any point: who changed this line,
what did the agent see, what did I approve, and is this the code the factory checked. If the system can't answer one of
those from its own records, it's a bug.

---

## Part 2. Architecture

### 2.1 The system

```mermaid
flowchart LR
  subgraph Device["The person's Windows PC"]
    subgraph App["Desktop app (Tauri)"]
      UI["UI: React (this repo)"]
      Shell["Shell: Rust, thin. Window, keychain, starts the engine"]
    end
    Engine["Engine: TypeScript sidecar. All the logic"]
    DB[("SQLite: one file per device")]
    Agents["Coding agents: child processes"]
    Room["Room: git worktree on the module's branch"]
  end
  Cloud["Cloud room (optional): isolated machine"]
  Factory["AVEL factory: HTTPS, @avel/contract"]

  UI <-- "engine API: oRPC over a local WebSocket, 127.0.0.1, per-start token" --> Engine
  Shell -- "starts it, passes the factory token on stdin" --> Engine
  Engine --- DB
  Engine <-- "ACP / JSON-RPC over stdio" --> Agents
  Engine -- "files and git, through fence" --> Room
  Engine -. "remote workspace" .- Cloud
  Engine <-- "work order, lease, hidden pre-flight, hand back, receipts" --> Factory
```

**Responsibilities in one line each.** The UI shows state and sends intent. The shell owns the window and the OS
keychain, and starts the engine. The engine owns every rule, every record and every outside connection. The factory
owns truth about work and verdicts.

### 2.2 Trust boundaries and the threat model

| Asset                                              | Threat                                                       | Control                                                                                                                                         |
| -------------------------------------------------- | ------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| The factory token                                  | Read from disk or logs by another process                    | Kept only in Windows Credential Manager; given to the engine on stdin; the database stores the entry's _name_                                   |
| The verdict ("verified")                           | The ADE, a bug or a tampered file claims work is verified    | Only a factory receipt whose Ed25519 signature and digest check on this device; no other code path says it                                      |
| Holdouts                                           | Leaked to the builder or an agent                            | Never sent to the device. Only the advisory set can be asked about: pass or fail for the whole set, within a budget below log2 of its size (R1) |
| Files outside the owned files, and protected files | An agent writes or reads where it shouldn't                  | Every file operation goes through `fence`: protected and outside writes refused, outside reads need a yes, once; all logged                     |
| The record of what happened                        | Edited after the fact to hide a change                       | Append-only log, hash-chained, checked at start; database triggers refuse UPDATE and DELETE                                                     |
| The engine API                                     | Another local process drives the engine                      | Listens on 127.0.0.1 only, with a random port and token per start, handed to the UI by the shell                                                |
| Another tool's credentials                         | The ADE reads `~/.aws`, `gh` tokens and the like             | Never read, by rule (C6); agents authenticate themselves; Claude Code's own settings deny those paths too                                       |
| A second writer                                    | Two devices change one module at once                        | One active lease per module (unique index); every factory write carries the lease's fencing token                                               |
| The lease, through an agent                        | An agent calls the factory directly and acts outside the log | Agents get no factory token and no Factory MCP; lease-scoped calls need the fencing token only the engine holds (R2)                            |
| Committed work                                     | Stranded on a device when a lease is lost                    | Each commit goes to the module branch through the factory as it's made (R4)                                                                     |

### 2.3 Decisions, and what they beat

Each row is a decision a senior engineer should be able to defend. "Cost" is what we accept by choosing it.

| Decision                                                   | Options considered                                       | Why this one                                                                                                                                                                   | Cost we accept                                                             |
| ---------------------------------------------------------- | -------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------------------- |
| A headless engine and a thin UI                            | Logic in the UI; logic in the Rust shell                 | C8; one place for rules; a phone or web client later talks to the same API                                                                                                     | An extra process and an API to version                                     |
| The engine in TypeScript                                   | Rust (in the shell), Go                                  | Same language as the UI and the factory; the ACP SDK and `@avel/contract` are TypeScript; one team can move between repos                                                      | Shipping Node: a single executable, with a bundled Node as the fallback    |
| SQLite, one file per device                                | A server database; files of JSON                         | Works offline; transactions make "row and event together" cheap; triggers enforce rules at the lowest layer                                                                    | Cross-device views come from the factory, not from our database            |
| Rows plus an event log, written in one transaction         | Rows only; pure event sourcing (rebuild every read)      | Rows answer "now" fast; the log answers "how" completely (C3); one transaction means they can't disagree                                                                       | Two shapes to keep in step; a replay test keeps us honest                  |
| A hash-chained log, checked at start                       | A plain table; signing each event                        | Tampering is detectable with no key on the device (C1); the head hash vouches for the whole log in the hand back                                                               | Strict ordering: one writer per session                                    |
| A command ledger with idempotency keys                     | Fire and forget; retries without keys                    | C7: after a crash, we know what was in flight and can resend without doing it twice                                                                                            | A table and a state machine for delivery                                   |
| Leases with fencing tokens                                 | Locks without tokens; trust the client                   | C10: a device that lost its lease can't write with a stale token, even if it doesn't know yet                                                                                  | A heartbeat, and a `lease_lost` state every screen must handle             |
| ACP as the agent protocol, with adapters                   | One integration per vendor                               | One protocol for most agents; `stream-json` adapter for the rest; file access arrives as requests we can fence                                                                 | Agents without either protocol aren't supported                            |
| Schema-first contracts (Zod, oRPC)                         | Hand-written types; OpenAPI generation                   | The factory uses the same pair; types can't drift from validation                                                                                                              | A build step for the contract package                                      |
| UI first, on demo data, before the engine                  | Build engine and UI together                             | Every screen and state is agreed before the engine is written, so the engine API is designed from real needs                                                                   | Demo stand-ins to remove later (frontend-modules.md, section 7)            |
| Feature folders with checked import rules                  | Layers (components, hooks, services)                     | A feature is changed in one place; `structure.test.ts` stops the tangles that make take-overs hard                                                                             | Some shared code moves to `components/` deliberately                       |
| One desk context, the URL for shareable state              | A global store (Redux, Zustand)                          | The desk is one screen; a context is enough until real data, when TanStack Query takes the server state                                                                        | The context file grows; it's split if it passes what one person can read   |
| Backdrop overlay solved ahead of time for built-in images  | Measuring every image at runtime; an overlay set by eye  | Readability is decided once, testably, for every theme and image; only your own image is measured on the device, by the same solver                                            | `npm run glass` after a theme, image or colour change (a test reminds you) |
| Tauri for the Windows app                                  | Electron                                                 | A small Rust shell that owns the keychain; uses the system web view rather than shipping a browser                                                                             | Rust in the build, kept thin on purpose                                    |
| Advisory holdouts with a budget for the module's life (R1) | Early runs on all holdouts, a few an hour; no early runs | Per-hour answers on the deciding set leak a failing test in about log2(N) questions and contradict CR-61; a separate advisory set, below that budget, keeps the useful warning | The factory writes two holdout sets                                        |
| The engine is the only factory client (R2)                 | Agents call the Factory MCP; the engine proxies it       | Every action stays in the log, behind `fence` and the ledger; no factory token in an agent's environment                                                                       | Agents get only AVEL's local tools                                         |
| Protected paths in the work order, with a version (R3)     | Locked test files only; each side keeps its own list     | The ADE and Gate 3 can't disagree about what may change; the hand back names the version                                                                                       | A glob dialect both sides must implement alike                             |
| Commits sync to the branch through the factory (R4)        | `git push` from the device; sync at hand back only       | A lost lease strands nothing committed; the fencing token guards the branch; no git credentials needed                                                                         | More traffic to the factory                                                |

---

## Part 3. End to end: every flow through every layer

Each flow names the UI module, the engine call, the engine module, the tables, the events and the factory call, then
what can go wrong. Names match the code and the other docs exactly.

### 3.1 Sign in this device

```mermaid
sequenceDiagram
  actor P as Person
  participant UI as UI start/sign-in
  participant E as Engine auth
  participant S as Shell
  participant F as Factory
  P->>UI: opens the app
  UI->>E: auth.status
  E-->>UI: signed out
  UI->>E: auth.startDeviceLogin
  E->>F: device login start
  F-->>E: code QK7M-4TZR, expiry
  E-->>UI: code
  P->>F: approves the code on another signed-in device
  F-->>E: token
  E->>S: store token in Credential Manager
  E->>E: write DEVICE (keychain entry name only)
  E-->>UI: signed in
```

**Records:** `device`. No event (it's outside any session). **Can fail:** the code expires (show a new one); the shell
can't reach the keychain (stay signed out and say why). **Never:** a password field, or reading another tool's sign-in.

### 3.2 See your work and take a module

```mermaid
sequenceDiagram
  actor P as Person
  participant UI as UI start/home, start/setup
  participant FA as Engine factory
  participant WS as Engine workspace
  participant SE as Engine sessions
  participant F as Factory
  UI->>FA: module.list, needsYou.list
  FA->>F: missions and modules
  FA-->>UI: modules with state (yours, open, taken, handed back)
  P->>UI: Take it, chooses This PC and a folder
  UI->>FA: module.open
  FA->>F: lease.take (returns fencing token)
  FA->>F: workOrder.get (branch, owned and protected paths, version, locked tests)
  FA->>FA: copy WORK_ORDER, TERRITORY_RULE, ACCEPTANCE_TEST, LEASE
  FA->>WS: make the room (git worktree on the branch)
  FA->>SE: start a session
  SE->>SE: append session.started, lease.taken
  FA-->>UI: session id, then the desk opens
```

**Records:** copies of `mission`, `work_order`, `territory_rule`, `acceptance_test`, `lease`; `room`; `session`;
events `session.started`, `lease.taken`. **Can fail:** someone else took it between list and open (the factory refuses;
the UI offers "Ask Dana…", which is `lease.request`); the folder isn't a clone (workspace says so before anything is
taken). **Rule:** the unique index `lease_one_active_per_module` makes a second active lease impossible locally too.

### 3.3 Pair: an agent suggests, the person decides

```mermaid
sequenceDiagram
  participant A as Agent (ACP)
  participant AG as Engine agents
  participant FE as Engine fence
  participant AP as Engine approvals
  participant UI as UI editor, agent
  actor P as Person
  A->>AG: fs/read_text_file window.ts
  AG->>FE: canRead(path)
  FE-->>AG: yes (owned, not protected)
  AG->>AG: append agent.tool (read)
  A->>AG: proposes an edit to window.ts
  AG->>AP: create SUGGESTION with baseSha256 of the file
  AP->>AP: append suggestion.proposed
  AP-->>UI: live event, the idea bar shows old and new
  P->>UI: Accept (Ctrl+Enter)
  UI->>AP: suggestion.accept with rowVersion
  AP->>AP: file still matches baseSha256?
  AP->>AP: yes, apply the patch through workspace, append suggestion.resolved (by the person)
  AP-->>UI: accepted, Problems clears after checks rerun
```

**Records:** `suggestion`, `blob` (the patch), events `agent.tool`, `suggestion.proposed`, `suggestion.resolved`.
**Can fail:** the person edited the file meanwhile, so the hash doesn't match: the suggestion becomes `superseded`,
never applied blind. Two clicks race: `rowVersion` makes the second one `STALE_VERSION`. **Rule:** the trigger
`suggestion_never_reopened`.

### 3.4 Agent drives: a plan, checkpoints and a decision

```mermaid
sequenceDiagram
  participant A as Agent
  participant AG as Engine agents
  participant AP as Engine approvals
  participant UI as UI agent pane
  actor P as Person
  A->>AG: plan with 4 steps
  AG->>AG: PLAN_STEP rows, append agent.plan
  A->>AG: needs a choice, add date-fns 4.1 or use built-in Date
  AG->>AP: raise DECISION (one-way) with two CHOICEs
  AP->>AP: append decision.raised, run state needs
  AP-->>UI: Waiting on you, checkpoint 3 of 4
  P->>UI: Allow it…
  UI-->>P: second yes in the app, can't be undone automatically
  P->>UI: Allow it
  UI->>AP: decision.answer with choice and confirmation
  AP->>AP: append decision.answered with confirmedAt
  AP->>AG: run continues
```

**Records:** `plan_step`, `decision`, `choice`; events `agent.plan`, `decision.raised`, `decision.answered`.
**Can fail:** the decision expires (`decision.expired`, the agent is told); the person takes over (`run.takeOver`, the
run ends with `taken_over`). **Design note:** the second yes is an in-app dialog, not an OS prompt (a decision taken on
Dec 17); Cancel comes first so Enter can't approve by accident.

### 3.5 A read outside the owned files, and protected files

The agent asks to read `src/api/bookings/types.ts`, outside `src/api/refunds/**`. `fence` refuses and writes a
`boundary_attempt` with `boundary.refused`. The agent pane shows the boundary card; the person chooses Keep blocked
(`boundary.kept`) or Allow read-only (`boundary.opened`, reads only). The trigger `boundary_answered_once` stops a
second answer. Writes outside the owned files are never offered, and protected files (the tests and their setup, from the work order, the same list as Gate 3) are never written by anyone on the device, even inside the owned files. The counts go on the receipt.

### 3.6 The agent crashes, and the run comes back

```mermaid
sequenceDiagram
  participant A as Agent process
  participant AG as Engine agents
  participant SE as Engine sessions
  participant UI as UI
  A--xAG: process exits (exit 137) mid-command
  AG->>SE: append run.interrupted (agent_killed)
  AG->>SE: mark in-flight COMMANDs lost
  SE-->>UI: Iyo stopped unexpectedly, recovering
  AG->>A: restart the agent
  AG->>A: reload its own session if the harness supports it, else a recap built from the log
  AG->>A: resend the lost commands with the same idempotency keys
  AG->>SE: append run.recovered (tookMs, resentCommands)
  SE-->>UI: Recovered by itself
```

**Why it works:** the ledger knows what was in flight; idempotency keys mean a resent command that had in fact landed
does nothing the second time. **Test:** "kill and resume" kills the fake agent mid-turn and drops the network; nothing
is sent twice and no event is lost.

### 3.7 Pre-flight, staleness and the advisory holdouts

`checks` runs the project's typecheck, lint and locked tests in the room and records a `check_run` with the `treeHash`
it checked (`preflight.local_finished`). Any later edit changes the tree hash, so the run is **stale** and no longer
counts for hand back; the UI says so, and every result reads "(not verified)". Holdouts are never run here. The
deciding set runs only at Gate 5 and nothing can ask about it. A person can ask the factory about the **advisory set**
(`preflight.askAdvisory`): it answers pass or fail for the whole set, the questions left for the module's life and the
set's version (`preflight.advisory_answered`), never which test. The budget is below log2 of the set's size, so even
every answer together can't single out a failing test (R1).

### 3.8 Commit, hand back, receipt

```mermaid
sequenceDiagram
  actor P as Person
  participant UI as UI editor/changes, handback
  participant WS as Engine workspace
  participant HB as Engine handback
  participant RC as Engine receipts
  participant F as Factory
  P->>UI: Changes tab, Commit
  UI->>WS: git.commit
    WS->>WS: append code.committed (commit, diff hash)
  WS->>F: lease.syncCommit, a git bundle with the fencing token (through the factory module)
  F-->>WS: fast-forwarded, branch head
  WS->>WS: append code.synced
  P->>UI: Hand back…, then Send to the factory
  UI->>HB: handback.preview, then handback.confirm
  HB->>HB: a passing CHECK_RUN on the same treeHash? (trigger enforces it)
  HB->>HB: bundle = commit, work order version, log head hash and count, approvals read from the log
  HB->>F: lease.handBack as a COMMAND with an idempotency key
  F-->>HB: accepted
  HB->>HB: append handback.sent, handback.accepted
  F-->>RC: receipt.issued (later)
  RC->>F: receipt.keys
  RC->>RC: check digest over canonical JSON, Ed25519 signature, key valid then and not revoked, matches the hand back
  RC-->>UI: CHECKED, or VOID with the reason
```

**Records:** `hand_back`, `receipt` (copy, never edited), `receipt_check`. **Can fail:** pre-flight is stale (Hand
back stays disabled, the trigger `hand_back_needs_passing_preflight` would refuse anyway); the send times out (retry
reuses the key, so the factory sees one hand back); the receipt doesn't match what was sent (VOID, with which field).
**C1 in practice:** the UI never says verified; only a CHECKED receipt with verdict `verified` does.

### 3.9 The lease is lost

The heartbeat fails, or the factory answers `STALE_FENCE` or `LEASE_EXPIRED`. `factory` appends `lease.lost`, every
write stops, the session moves to `lease_lost`, agents pause. The desk shows the banner "You're no longer driving M4";
the person can ask for it back (`lease.request`). Every commit is already on the module branch, because each one was
synced as it was made (R4); commits not yet synced and edits not yet committed stay on the device, and the banner says
so. On re-taking, they're rebased onto the branch and any conflicts shown. Nothing is sent with a stale token.

---

## Part 4. The frontend

Built, tested and running on demo data. Every feature, its screens, states and engine calls, the rules each module
follows and the look (the backdrop, themes, motion) are in [`frontend-modules.md`](frontend-modules.md). The short
version: routes are thin, features own their screens, one fact lives in one place, and every desk-wide state is
reachable with `?demo=` so it can be seen and tested without the engine.

**Settings.** Appearance holds the theme, Motion and the Background: Solid or Image. With Image: one of the built-in
images or your own, its strength (never past what the theme's text allows, and the slider says so), and Fit the theme.

**The backdrop.** One image lies under the whole window, under one overlay of the theme's background. The overlay's
strength is solved, not chosen by eye: body text keeps 7:1 and every other text colour (secondary text, line numbers,
the signals, code colours) 4.5:1 over the brightest and darkest parts of the image. Panels don't paint; their lines,
keys and wells are the text colour at low alpha, so they fit any image, and menus, sheets and the palette stay solid.
The built-in images are solved ahead of time (`npm run glass`); your own is measured on this device by the same solver
(`glass/contrast.ts`). It replaced per-panel glass, whose frosting, halos and sliders made readability depend on where a
panel sat. Over an image the quieter text colours are lifted toward the text colour (`glass/inks.ts`), so the overlay
can be lighter and about twice as much picture shows; every built-in image now reaches full contrast in every theme.

**The desk follows Warp's layout.** The workspace, the agent's stream with one input at its foot, then the code; docks
that open, close and resize from their own edge; one next-step key in the top bar; the chips under the input in place
of a status bar; and a budget of two bars that a test holds.

**An agent's look: its tool's mark and its name, nothing more.** Agents are shown by name and tool mark (`AgentMark`),
with no avatar, face or character, and no lamps on the desk. People keep their initials.

---

## Part 5. The engine

Designed, not built. Every module, its API, the tables it owns and its failure handling are in
[`backend-modules.md`](backend-modules.md). Each module has the same files: `index.ts` (its only public face),
`service.ts` (the rules), `store.ts` (its SQL), `events.ts`, `routes.ts`, `mappers.ts`, and tests beside them. A module
touches only its own tables, and every write is one transaction that checks `rowVersion`, updates the row and appends
the event.

---

## Part 6. Data: the log, the rows and the database

Reference: [`data-model.md`](data-model.md) (33 entities, 47 relationships, the event list, 25 gaps found and fixed)
and [`database.md`](database.md).

- **Two owners.** The factory owns orgs, people, missions, modules, leases, receipts and keys; the engine keeps
  read-only copies. The engine owns everything that happens on the device.
- **Rows are now; the log is how.** Every change is one transaction: the row and its event. A replay test rebuilds
  every session table from the log and compares.
- **The log protects itself.** Triggers refuse a gap in `seq`, a wrong `prev`, any UPDATE or DELETE of an event, and
  any change to the session's head that the log didn't make.
- **Rules live at the lowest layer that can hold them.** One active lease per module and one live driver per session
  are partial unique indexes; "hand back needs a passing pre-flight on the same code" is a trigger; every value list is
  a CHECK; nothing anywhere can be deleted. The application checks too, but the database is the last line.
- **Approvals aren't stored twice.** They're read from the log, so there's no second copy to disagree.
- **Nothing secret.** No token, key, password or holdout content in any column, with a test that scans the database
  after a full demo session.
- **The SQL is the definition.** [`0001_init.sql`](../engine/src/db/migrations/0001_init.sql) has 34 tables and 45 triggers and matches the data
  model's diagram field for field. Drizzle's typed view (`schema.ts`) is generated from it, and a test fails if they
  drift. `npm run db:dev` creates the dev database.

---

## Part 7. The engineering approach

This is how the project is meant to be built. It's the opposite of generating code until something works: each change
starts from a written intent, meets checks it can't argue with, and leaves a record.

### 7.1 Design before code, and write it down

Every subsystem here was specified before it was built: the data model was checked against every screen and the
constraints, which found 25 gaps in the earlier contract draft (data-model.md, section 6), each fixed before a line of
engine code. New work follows the same order: the change in the relevant doc (marked Proposed), then the contract, then
the tests, then the code.

### 7.2 Contracts at every boundary

- **Schema first:** `export const X = z.object(…)` then `type X = z.infer<typeof X>`. No hand-written wire types.
- **Decode at the edge:** anything from outside (the factory, an agent, the UI) is decoded into a `Result`; bad data is
  a value, not an exception. Exceptions are for bugs.
- **One error shape** across the engine API: `code`, `message`, `retryable`, `details`. The UI decides on `code`, not on
  message text.

### 7.3 Make illegal states unrepresentable

- Value lists are `as const` arrays; types come from them; the database's CHECK lists match them, with a test.
- Branded ids: a `LeaseId` can't be passed where a `SessionId` is expected.
- Every `switch` over a state ends in `assertNever`, so a new state can't be forgotten.
- Cross-field rules are CHECKs (an ended run has an end reason; a lease's last beat lies between taken and expiry).

### 7.4 Durability and idempotency by design

Anything that crosses a process or network boundary and changes something is a command row first, with an idempotency
key, then sent, then settled. After a restart, open commands are retried with the same key. Writes to the factory carry
the fencing token. These three together (ledger, keys, fencing) are what make C7 and C10 hold under crashes, timeouts
and races, not just on the happy path.

### 7.5 Tests are the specification

| Layer        | What it proves                                                                                  | Where                              |
| ------------ | ----------------------------------------------------------------------------------------------- | ---------------------------------- |
| Flow tests   | A person can do each job through the real routes                                                | `src/**/*.test.tsx`                |
| Rule tests   | Import boundaries, the accent rule, the backdrop table, contrast, hairlines, the bar budget     | `structure`, `accent`, glass tests |
| Pure logic   | Pre-flight rules, receipt checking (including a tampered copy failing)                          | `preflight.ts`, `proof.test.ts`    |
| Engine units | Each service's rules with an in-memory database                                                 | per module (to build)              |
| Fakes        | A fake factory from `@avel/contract`; a fake ACP agent that reads, edits, asks, crashes on cue  | engine tests (to build)            |
| Durability   | Kill and resume; replay; chain tampering; fence; nothing secret; receipt CHECKED and VOID cases | engine tests (to build)            |
| Database     | Each trigger refuses what it should; Drizzle matches the SQL; migrations on a copy              | engine tests (to build)            |

A change without a test for its behaviour isn't done. A bug fix starts with a failing test.

### 7.6 Measure, don't guess

- **Readability:** the backdrop's overlay is solved per theme and image against 7:1 for body text and 4.5:1 for every
  other text colour, not tuned by eye. A pixel check of 4,128 texts across 8 themes and 3 images found none under
  4.5:1.
- **Alignment:** the `alignment` skill's script measures the rendered page at 2x. On Dec 17 it found 34 candidates on
  the desk and 24 on Missions; after fixes to button icon-side padding, sidebar edges, row baselines, whole pixels and
  padding against gaps, 22 and 15 remain, mostly spacing steps off the 4px scale and false positives. One attempted fix
  (`text-box: trim`) measured no improvement and was taken back out.
- **Performance:** when the glass table took over five minutes to build, the cause was found (luminance recomputed
  inside a sort comparator) rather than the script being run less often; computing it once and dropping duplicate
  colours brought it to 7.6 seconds.

### 7.7 Security by subtraction

The safest secret is one the app never has. No token on disk, no password field, no other tool's credentials, no holdout
content, no telemetry, an API that listens only on this machine. Each is enforced by a design rule and, where
possible, a test or a deny rule, so it doesn't depend on someone remembering.

### 7.8 Accessibility and design quality are requirements

Every control has a name; status is never colour alone; dialogs trap focus with Cancel first; live results are
announced politely and blocking states as alerts; reduced motion stops every animation; contrast targets are checked.
Lint enforces what it can; flow tests find controls by role and name, which only works if they're accessible.

### 7.9 Dependencies are decisions

Each dependency is pinned exact, audited to 0 vulnerabilities, and justified. Example: `border-beam` was added for
Signal's state beam only after checking its licence (MIT), size, that it has no dependencies of its own, and that it's
wrapped in one component (`components/beam.tsx`) so it can be replaced in one place.

### 7.10 Scope discipline

Build what was asked, at the size it was asked. On Dec 16 an engine database layer was built before it was asked for;
the decision was to keep the scaffold to UI and docs, so the code was removed and only its design kept (now
the reference SQL that is now migration `0001`). The lesson is in the process: propose, agree, then build.

### 7.11 Code review: what a reviewer checks

1. Does the change match a doc, and is the doc updated?
2. Are boundaries respected (imports, module-owned tables, only `factory` talks to the factory)?
3. Is every new state reachable and shown (`?demo=` for desk-wide ones), with text, not colour alone?
4. Is outside data decoded, and are errors values with the right `code`?
5. Is anything secret stored, logged or sent? Does anything say "verified" without a checked receipt?
6. Are there tests for the behaviour and the failure path, through the real routes?
7. Screenshots for visual changes, Signal dark and light plus one other theme.
8. `npm run check` passes and `npm audit` is clean.

### 7.12 Definition of done

The behaviour is in the doc; tests cover the happy path and each failure the flow names; `npm run check` and the
format check pass; accessibility names exist; screenshots are attached for visual work; nothing secret or invented was
added; the reviewer's list (7.11) is clear.

### 7.13 Working with coding agents, without vibe coding

Agents are held to the same gates as people. In this repo: `AGENTS.md` is the house rules; `.claude/rules/` adds rules
by file type; a Stop hook runs typecheck, lint and the changed tests after every agent turn and hands back any failure;
`git push` and reading credentials are denied; the three UI skills are pinned and reviewed like dependencies. An agent's
change is reviewed like anyone's: against the doc, the tests and the checklist.

### 7.14 Commits, branches and pull requests

Every commit says what kind of change it is, so the history can be read and filtered by kind.

```
type(scope): what changed, in plain words

Why, then what, as short bullets. Name any migration, contract or doc that changed.
```

| Type       | For                                                                     |
| ---------- | ----------------------------------------------------------------------- |
| `feat`     | New behaviour someone can use or call                                   |
| `fix`      | Behaviour that was wrong, now right                                     |
| `polish`   | Look, wording, spacing or motion, with no new behaviour                 |
| `refactor` | The same behaviour, different code                                      |
| `perf`     | The same behaviour, faster or lighter, with the measurement in the body |
| `test`     | Tests only                                                              |
| `docs`     | Docs only                                                               |
| `chore`    | Dependencies, tooling, config, generated files                          |
| `ci`       | The CI workflow                                                         |

- **Scope** is where it lands: `engine`, `frontend`, `shell` (the Tauri app), `contract` (shared shapes), or `repo` for
  the root. Leave it out only when a change truly spans everything.
- **`!` after the scope** (`feat(engine)!:`) marks a change others must act on: a migration that removes or narrows
  something, or a changed contract shape. The body says what they must do.
- **One kind per commit.** A feature with its tests and docs is one `feat`; an unrelated fix found on the way is its own
  `fix` commit.
- **The subject line** is lowercase after the colon, has no full stop, and stays under about 72 characters.
- **Branches** are `area/what` (`engine/step-3-settings`, `frontend/tauri-shell`), cut from an up-to-date `main`.
- **Pull request titles** use the same `type(scope): …` form, since the title is what shows in `main`'s history.
- Commits carry only the author's name: no co-author or tool trailers.

---

## Part 8. What went wrong while building it, and what changed

Real problems from this project, kept because they teach more than the successes.

| What happened                                                  | Cause                                                               | Fix, and the lasting change                                                             |
| -------------------------------------------------------------- | ------------------------------------------------------------------- | --------------------------------------------------------------------------------------- |
| The glass table took over five minutes to build                | Luminance recomputed inside a sort comparator                       | Computed once per sample, duplicates dropped: 7.6 s. Profile before optimising          |
| A circular import between the glass constants and the table    | Constants and lookup in one module                                  | `glass.ts` holds constants only; the lookup moved to `use-glass.ts`                     |
| Glass didn't update when switching to a light theme            | The theme id was read before it was applied                         | Read it in the MutationObserver that watches `data-theme`                               |
| A packaging script deleted files in the working copy           | Steps chained with `;`, so a missing tool didn't stop the next `rm` | `&&` chains and `tar`; scripts must fail fast                                           |
| Code appeared doubled at the top of the editor on glass        | Monaco's sticky header has no background of its own                 | Sticky scroll off; noted at the option                                                  |
| The "waiting on you" ring vanished in Signal                   | The beam wrapper clips overflow, and the ring was drawn outside     | `ring-inset`, and the clipping is documented on the `Beam` component                    |
| `text-box: trim` didn't centre button labels                   | It doesn't apply to anonymous text inside a flex button             | Measured, removed; the avatar's initials were centred by measurement instead            |
| An engine database layer was built before it was asked for     | Building ahead of agreement                                         | Removed, design kept as reference SQL; propose before building (7.10)                   |
| The Windows Hello step for one-way decisions wasn't wanted     | A security assumption not checked with the owner                    | Replaced with an in-app second yes; the data model records `confirmedAt` instead        |
| Early hidden runs could, over time, find a failing hidden test | A per-hour limit on pass or fail answers about the deciding set     | Found in the alignment review: an advisory set with a budget for the module's life (R1) |
| A lost lease could strand committed work on the device         | Commits reached the branch only at hand back                        | Each commit syncs through the factory as it's made (R4)                                 |

---

## Part 9. Running and changing the project

- **Getting started, the URL tour and day to day:** [`README.md`](../README.md).
- **The house rules, and where code goes:** [`AGENTS.md`](../AGENTS.md).
- **How to add a screen, a state or a component:** [`frontend-modules.md`](frontend-modules.md), section 4.
- **Demo stand-ins and known limits today:** [`frontend-modules.md`](frontend-modules.md), section 7.

---

## Part 10. What's next, risks and open questions

### 10.1 Build order

| Order | Frontend                                  | Engine and database                                                             |
| ----- | ----------------------------------------- | ------------------------------------------------------------------------------- |
| 1     | Tauri shell for Windows                   | Workspaces; the database (migration `0001`) with its trigger tests ✓            |
| 2     |                                           | The spike: drive a fake agent over ACP into a chained log, recover after a kill |
| 3     | `src/engine/` client and live events      | Kernel, sessions, settings; the replay test                                     |
| 4     | Start screens on the engine               | Workspace and fence; agents and approvals; checks                               |
| 5     | Desk, editor and agent on the engine      | Factory and auth, against the fake factory, then the real one                   |
| 6     | Settings on the engine; remove `src/demo` | Handback and receipts; review                                                   |

Step 2 is deliberately early: it proves the riskiest idea (durable, recoverable agent runs on a chained log) before
the rest is built on it.

### 10.2 Risks

| Risk                                                             | Mitigation                                                                                                                       |
| ---------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------- |
| Agent harnesses differ in how (or whether) they resume a session | Recovery falls back to a recap from the log; the spike tests both paths                                                          |
| `node:sqlite` and Drizzle's support for it are young             | Versions pinned; the SQL file is the definition, so the driver can change without the schema                                     |
| Single-executable Node is still marked as in development by Node | A bundled Node binary with the script as a resource is the fallback                                                              |
| The contract with the factory changes under us                   | Only `@avel/contract` is shared; a major version mismatch stops with "update the ADE"                                            |
| The UI's demo shapes differ from the real API                    | Every screen's engine calls are listed now (frontend-modules.md, section 6); replace one feature at a time behind the same props |

### 10.3 Open questions

Spend with people's own subscriptions; which harnesses report a resumable session; lease length and heartbeat interval;
whether a cloud room runs its own engine; whether the phone client shares components or only the API. Details in the
open-question sections of each reference doc.

---

## Words

| Word                   | Means                                                                                                                                                            |
| ---------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Factory                | AVEL's server side: hands out work, reruns everything in its own room, signs receipts                                                                            |
| Mission, module        | A client project, and one piece of it that one person takes at a time                                                                                            |
| Work order             | What the factory says a module is: its branch, owned and protected files, version and tests                                                                      |
| Owned, protected files | What a module may change; what nobody on the device may change (the tests and their setup). Gate 3 uses the same lists                                           |
| Lease, fencing token   | Holding a module, one holder at a time; the token on every write proves the lease is still yours                                                                 |
| Locked tests, holdouts | Acceptance tests you can read but not change; hidden tests only the factory runs: a deciding set (Gate 5 only) and an advisory set you may ask about a few times |
| Pair, Agent drives     | An agent suggests and you decide; an agent works and stops for your decisions (Solo was removed)                                                                 |
| Driver, advisor        | The agent that may change files; a second agent, from another provider, that only reads and suggests                                                             |
| Suggestion, decision   | A proposed edit to accept or reject; a choice the agent can't make alone                                                                                         |
| Pre-flight             | Typecheck, lint and locked tests on this device; never "verified"                                                                                                |
| Tree hash              | A hash of the working tree's contents; ties a pre-flight to the exact code it checked                                                                            |
| The log, the ledger    | The append-only, hash-chained record of a session; the table of commands in flight and their delivery                                                            |
| Hand back              | Sending the commit and the log's head to the factory                                                                                                             |
| Receipt, CHECKED, VOID | The factory's signed verdict; whether it checks on this device                                                                                                   |
| Signal                 | The second default theme: a late-2000s console dashboard in deep blue, dark and light                                                                            |

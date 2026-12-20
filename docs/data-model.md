# Data model

**Status: Proposed, Dec 16 2026.** This covers every piece of data the ADE keeps or exchanges, and every link between
them. It builds on the Dec 12 contract draft for CR-64 (`ade-contract.md` in the earlier preview repo) and fills the
gaps listed in [section 5](#6-gaps-found-and-how-theyre-fixed). Nothing here is accepted until CR-64's contract delta is.

Read with [`backend-modules.md`](backend-modules.md), which says which module owns each table.

## 1. Two owners

- **The factory owns** the org, people, missions, modules, leases, receipts and the keys that sign them. The engine
  keeps a read-only copy so the desk works offline and restarts quickly. It never edits one: changes go through the
  factory's routes.
- **The engine owns** everything that happens on this device: sessions, rooms, agent runs, the event log,
  suggestions, decisions the agent raises, boundary questions, pre-flight, reviews, hand backs and receipt checks.

Three things are never stored anywhere in the ADE: **hidden test content** (only a count, and pass or fail from the
factory), **signing keys**, and **another tool's credentials** (agents sign themselves in; the engine keeps its own
factory token in the OS keychain and stores only the keychain entry's name).

## 2. At a glance

Each box is the module that owns those tables (see [`backend-modules.md`](backend-modules.md)). The full diagram with
every field follows.

```mermaid
flowchart LR
  subgraph F["factory · read-only copies"]
    ORG --> USER
    ORG --> MISSION --> WORK_ORDER
    WORK_ORDER --> TERRITORY_RULE
    WORK_ORDER --> ACCEPTANCE_TEST
    WORK_ORDER --> LEASE
    HIDDEN_PREFLIGHT
  end
  subgraph AU["auth"]
    DEVICE
  end
  subgraph WS["workspace"]
    ROOM
  end
  subgraph SE["sessions"]
    SESSION --> EVENT
    SESSION --> COMMAND
    BLOB
  end
  BLOB --> SUGGESTION
  subgraph AG["agents"]
    AGENT_PROFILE --> AGENT_RUN
    AGENT_RUN --> PLAN_STEP
  end
  AGENT_RUN --> COMMAND
  subgraph AP["approvals"]
    SUGGESTION
    DECISION --> CHOICE
  end
  subgraph FE["fence"]
    BOUNDARY_ATTEMPT
  end
  subgraph CH["checks"]
    CHECK_RUN --> CHECK_RESULT
    CHECK_RUN --> TEST_RESULT
  end
  subgraph RV["review"]
    REVIEW --> REVIEW_FINDING
  end
  subgraph HB["handback"]
    HAND_BACK
  end
  subgraph RC["receipts"]
    RECEIPT_KEY --> RECEIPT
    RECEIPT --> PROOF_FILE
    RECEIPT --> RECEIPT_AGENT
    RECEIPT --> RECEIPT_OPENED_READ
    RECEIPT --> RECEIPT_CHECK
  end
  USER --> DEVICE
  LEASE --> SESSION
  ROOM --> SESSION
  SESSION --> AGENT_RUN
  SESSION --> HIDDEN_PREFLIGHT
  AGENT_RUN --> SUGGESTION
  AGENT_RUN --> DECISION
  AGENT_RUN --> BOUNDARY_ATTEMPT
  SESSION --> CHECK_RUN
  ACCEPTANCE_TEST --> TEST_RESULT
  AGENT_RUN --> REVIEW
  CHECK_RUN --> HAND_BACK
  SESSION --> HAND_BACK
  HAND_BACK --> RECEIPT
  LEASE --> RECEIPT
```

## 3. Every table and field

Green-field names: tables are singular. Owner tags: **F** = factory (read-only copy), **E** = engine.

```mermaid
erDiagram
    %% ---------- F: factory-owned, cached read-only ----------
    ORG ||--o{ USER : has
    ORG ||--o{ MISSION : runs
    MISSION ||--o{ WORK_ORDER : "plans as modules"
    WORK_ORDER ||--|{ TERRITORY_RULE : "may touch"
    WORK_ORDER ||--|{ ACCEPTANCE_TEST : "is checked by"
    WORK_ORDER ||--o{ LEASE : "is taken as"
    USER ||--o{ LEASE : holds
    LEASE ||--o{ RECEIPT : "ends in"
    WORK_ORDER ||--o{ RECEIPT : "is proven by"
    USER ||--o{ RECEIPT : drove
    RECEIPT ||--|{ PROOF_FILE : hashes
    RECEIPT ||--|{ RECEIPT_AGENT : "names who drove"
    RECEIPT ||--o{ RECEIPT_OPENED_READ : "lists reads allowed"
    RECEIPT_KEY ||--o{ RECEIPT : signs

    %% ---------- E: engine-owned ----------
    USER ||--o{ DEVICE : "signs in on"
    LEASE ||--o{ SESSION : "is worked in"
    ROOM ||--o{ SESSION : hosts
    SESSION ||--|{ EVENT : "logs (append-only)"
    SESSION ||--o{ AGENT_RUN : starts
    AGENT_PROFILE ||--o{ AGENT_RUN : "is started as"
    AGENT_RUN ||--o{ PLAN_STEP : plans
    SESSION ||--o{ COMMAND : "ledger of"
    EVENT ||--o{ COMMAND : "starts and ends"
    BLOB ||--o{ SUGGESTION : "holds the patch of"
    AGENT_RUN ||--o{ COMMAND : issues
    AGENT_RUN ||--o{ SUGGESTION : proposes
    SESSION ||--o{ DECISION : raises
    AGENT_RUN |o--o{ DECISION : "stops for"
    DECISION ||--|{ CHOICE : offers
    AGENT_RUN ||--o{ BOUNDARY_ATTEMPT : tries
    SESSION ||--o{ CHECK_RUN : "pre-flights"
    CHECK_RUN ||--|{ CHECK_RESULT : reports
    CHECK_RUN ||--o{ TEST_RESULT : runs
    ACCEPTANCE_TEST ||--o{ TEST_RESULT : "result of"
    SESSION ||--o{ HIDDEN_PREFLIGHT : asks
    SESSION ||--o{ REVIEW : requests
    AGENT_RUN ||--o{ REVIEW : "advisor writes"
    REVIEW ||--o{ REVIEW_FINDING : lists
    SESSION ||--o{ HAND_BACK : "hands back"
    CHECK_RUN ||--o{ HAND_BACK : "cleared by"
    HAND_BACK |o--o| RECEIPT : "answered by"
    RECEIPT ||--o{ RECEIPT_CHECK : "checked here"
    RECEIPT_KEY ||--o{ RECEIPT_CHECK : "checked with"
    USER |o--o{ SUGGESTION : resolves
    USER |o--o{ DECISION : answers
    USER |o--o{ BOUNDARY_ATTEMPT : answers
    USER ||--o{ REVIEW : "asks for"

    ORG {
        uuid id PK
        string name
        instant fetchedAt
    }
    USER {
        uuid id PK
        uuid orgId FK
        string name
        string email
        instant fetchedAt
    }
    MISSION {
        uuid id PK
        uuid orgId FK
        string name "Northwind booking"
        instant fetchedAt
    }
    WORK_ORDER {
        uuid moduleId PK
        uuid missionId FK
        string ref "M4"
        string name "M4 Refunds"
        string goal
        string branch
        sha baseCommit
        int version "changes when owned or protected paths change"
        int holdoutsDeciding "count only: Gate 5's set, never asked about"
        int holdoutsAdvisory "count only: the set the ADE may ask about"
        int advisoryBudget "questions for the module's life"
        int advisoryRemaining
        int advisorySetVersion "rotated by the factory when spent"
        micros budgetLimit
        micros budgetSpent
        instant fetchedAt
    }
    TERRITORY_RULE {
        uuid moduleId PK,FK
        enum kind PK "owned | protected"
        string pattern PK "glob or path"
    }
    ACCEPTANCE_TEST {
        uuid moduleId PK,FK
        string id PK "M4-s2, unique within its module"
        string text
        string path "locked file"
    }
    LEASE {
        uuid id PK
        uuid moduleId FK
        uuid holderId FK
        enum mode "pair | agent"
        enum state "active | handed_back | released | expired"
        int fencingToken
        instant takenAt
        instant lastBeatAt
        instant expiresAt
        int rowVersion
    }
    RECEIPT {
        uuid id PK
        uuid moduleId FK
        uuid leaseId FK
        uuid drivenById FK
        string keyId FK
        sha commit
        enum verdict "verified | failed"
        enum trust "sealed | split | client_hosted"
        enum mode "pair | agent"
        sha256 eventLogHead
        int eventCount
        int lockedPassed
        int lockedTotal
        int hiddenPassed
        int hiddenFailed
        int refusedWrites
        sha256 digest
        string signature "Ed25519, base64url"
        instant createdAt
        instant fetchedAt
        json signedBody "exactly as received"
    }
    PROOF_FILE {
        uuid receiptId PK,FK
        int position PK "tests, hidden, checks, diff, log"
        string name
        string path
        sha256 sha256
    }
    RECEIPT_AGENT {
        uuid receiptId PK,FK
        int position PK
        enum harness
        string name
        string model
        string version
        enum role "driver | advisor"
        int promptDigestCount
    }
    RECEIPT_OPENED_READ {
        uuid receiptId PK,FK
        string path PK
    }
    RECEIPT_KEY {
        string keyId PK
        string alg "Ed25519"
        string spki "public key only"
        instant notBefore
        instant notAfter "null = open"
        instant revokedAt "null = not revoked"
        instant fetchedAt
    }

    DEVICE {
        uuid id PK
        uuid userId FK
        string name
        string keychainEntry "where the token is; never the token"
        instant approvedAt
        instant revokedAt
    }
    AGENT_PROFILE {
        uuid id PK
        enum harness "claude_code | codex | gemini_cli | acp"
        enum adapter "acp | stream_json"
        string persona "Iyo"
        string product "Claude Code"
        string model
        enum effort "normal | high"
        json character "body, eyes, top, colour"
        string command "how to start it"
        json args
        enum defaultRole "driver | advisor | off"
        instant addedAt
    }
    ROOM {
        uuid id PK
        enum kind "local | cloud"
        string worktreePath "local only"
        string remoteRoomId "cloud only"
        enum egress "audit_only | enforce"
        enum state "starting | ready | stopped | lost"
        instant createdAt
    }
    SESSION {
        uuid id PK
        uuid leaseId FK
        uuid roomId FK
        sha baseCommit
        enum state "active | lease_lost | handed_back | closed"
        int eventCount
        sha256 headHash
        instant startedAt
        instant endedAt
    }
    EVENT {
        uuid sessionId PK,FK
        int seq PK "0, 1, 2 with no gaps"
        uuid id UK
        string type "see section 4"
        enum actor "person | agent | engine | factory"
        sha256 prev "null on seq 0"
        sha256 hash "of this event, canonical JSON"
        json payload
        instant at
    }
    AGENT_RUN {
        uuid id PK
        uuid sessionId FK
        uuid profileId FK
        enum role "driver | advisor"
        enum state "plan | working | command | needs"
        bool paused
        string harnessSessionId "the agent's own id, for resume"
        enum endReason "finished | taken_over | stopped | failed"
        instant startedAt
        instant endedAt
    }
    PLAN_STEP {
        uuid runId PK,FK
        int n PK
        string title
        enum state "todo | doing | done | skipped"
        bool checkpoint "stop and ask here"
    }
    BLOB {
        sha256 sha256 PK
        int size
        string mediaType
        bytes bytes "null once pruned; the hash stays"
        instant createdAt
        instant lastUsedAt
        instant prunedAt
    }
    COMMAND {
        uuid id PK
        uuid sessionId FK
        uuid runId FK "null for engine work"
        enum kind "prompt | permission | apply_patch | run_checks | commit | factory_call"
        string idempotencyKey UK
        enum state "pending | sent | done | failed | lost"
        int attempts
        int issuedSeq FK "event that started it"
        int resultSeq FK "event that ended it"
        instant updatedAt
    }
    SUGGESTION {
        uuid id PK
        uuid runId FK
        string path
        string reason
        sha256 patchSha256 FK "the unified diff, in BLOB"
        sha256 baseSha256 "file as the agent read it"
        int added
        int removed
        enum state "open | accepted | rejected | superseded"
        uuid resolvedById FK
        instant createdAt
        instant resolvedAt
        int rowVersion
    }
    DECISION {
        uuid id PK
        uuid sessionId FK
        uuid runId FK "null when the factory raised it"
        enum origin "engine | factory"
        enum kind "two_way | one_way"
        enum state "open | answered | expired"
        string question
        string recommended FK "a CHOICE key"
        string answer FK "a CHOICE key, only when answered"
        uuid answeredById FK
        string note
        instant raisedAt
        instant expiresAt
        instant answeredAt
        int rowVersion
    }
    CHOICE {
        uuid decisionId PK,FK
        string key PK "A to H"
        string label
        string detail
    }
    BOUNDARY_ATTEMPT {
        uuid id PK
        uuid runId FK
        string path
        enum op "read | write"
        string reason "why the agent wanted it"
        enum answer "null | kept | opened (reads only, once)"
        uuid answeredById FK
        instant refusedAt
        instant answeredAt
    }
    CHECK_RUN {
        uuid id PK
        uuid sessionId FK
        sha256 treeHash "the code it checked"
        enum trigger "person | agent"
        enum state "running | done"
        bool passed
        instant startedAt
        instant finishedAt
    }
    CHECK_RESULT {
        uuid checkRunId PK,FK
        enum kind PK "typecheck | lint | locked_tests | boundary"
        enum state "pass | fail"
        string detail
    }
    TEST_RESULT {
        uuid checkRunId PK,FK
        uuid moduleId FK "with testId, the acceptance test"
        string testId PK,FK
        enum result "pass | fail | not_run"
        string message "expected refused, received refunded"
        string location "window.spec.ts:12"
    }
    HIDDEN_PREFLIGHT {
        uuid id PK
        uuid sessionId FK
        bool passed "pass or fail for the whole advisory set"
        int remaining "questions left for the module's life"
        int setVersion
        instant at
    }
    REVIEW {
        uuid id PK
        uuid sessionId FK
        uuid runId FK "the advisor's run"
        uuid requestedById FK
        sha256 treeHash
        bool agrees
        string summary
        instant requestedAt
        instant finishedAt
    }
    REVIEW_FINDING {
        uuid reviewId PK,FK
        int n PK
        string path
        int line
        enum severity "note | suggest | concern"
        string text
        enum state "open | taken | dismissed"
    }
    HAND_BACK {
        uuid id PK
        uuid sessionId FK
        uuid checkRunId FK "the passing pre-flight it relied on"
        uuid receiptId FK "null until issued"
        sha baseCommit
        sha commit
        sha256 treeHash "must match the pre-flight's"
        sha256 diffSha256
        int workOrderVersion "the owned and protected lists it was enforced against"
        int eventCount
        sha256 eventLogHead
        json handoverNote "checked and not checked, each line with who wrote it"
        enum state "confirmed | sent | accepted | receipt_issued | failed"
        instant sentAt
        instant acceptedAt
    }
    RECEIPT_CHECK {
        uuid id PK
        uuid receiptId FK
        string keyId FK
        bool digestOk
        bool signatureOk
        bool keyValidAtSigning
        bool matchesHandBack "commit, log head and count"
        enum result "checked | void"
        string reason
        instant at
    }
```

`SETTING` (key, JSON value: theme, glass, layout, `telemetry: false`) stands alone and links to nothing, so it's left
out of the drawing.

## 4. The event log

Every change on the device is one event, appended in the same transaction as the row it changes. Events are numbered
from 0 with no gaps, each carries the previous event's hash, and the last hash vouches for the whole log. An event's
time (`at`, and any time in its payload) is integer UTC milliseconds, so it hashes the same everywhere. The rows above
are the current state; the log is the history and the source for the hand-back bundle and its approvals.

| Event                         | Payload                                                                      | Written by | Changes                                          |
| ----------------------------- | ---------------------------------------------------------------------------- | ---------- | ------------------------------------------------ |
| `session.started`             | leaseId, roomId, baseCommit                                                  | sessions   | SESSION                                          |
| `session.resumed`             | after (`engine_restarted`, `room_restarted`, `device_slept`)                 | sessions   | SESSION                                          |
| `session.ended`               | state                                                                        | sessions   | SESSION                                          |
| `lease.taken`                 | leaseId, mode, fencingToken                                                  | factory    | LEASE (copy)                                     |
| `lease.mode_changed`          | leaseId, mode                                                                | factory    | LEASE (copy)                                     |
| `lease.lost`                  | leaseId, reason (`expired`, `taken_by_other`)                                | factory    | LEASE, SESSION → `lease_lost`                    |
| `lease.handed_back`           | leaseId                                                                      | factory    | LEASE, SESSION                                   |
| `run.started`                 | runId, profileId, role                                                       | agents     | AGENT_RUN                                        |
| `run.paused`, `run.resumed`   | runId, by                                                                    | agents     | AGENT_RUN                                        |
| `run.interrupted`             | runId, cause (see below)                                                     | agents     | AGENT_RUN, COMMAND → `lost`                      |
| `run.recovered`               | runId, after, how (`resume`, `load`, `recap`), tookMs, tries, resentCommands | agents     | AGENT_RUN, COMMAND                               |
| `run.stopped`                 | runId, endReason                                                             | agents     | AGENT_RUN                                        |
| `agent.state`                 | runId, state, text, count, command, decisionId                               | agents     | AGENT_RUN                                        |
| `agent.plan`                  | runId, steps                                                                 | agents     | PLAN_STEP                                        |
| `agent.message`               | runId, from (`person`, `agent`), by, text                                    | agents     | (log only)                                       |
| `agent.tool`                  | runId, tool (`read`, `run`, `edit`), target, detail, exitCode                | agents     | (log only)                                       |
| `agent.usage`                 | runId, inputTokens, outputTokens, costMicros (null when unknown)             | agents     | (log only; spend is read from here)              |
| `person.edit`                 | path, added, removed, by                                                     | workspace  | (log only)                                       |
| `person.command`              | command, exitCode, by                                                        | workspace  | (log only)                                       |
| `suggestion.proposed`         | runId, suggestionId, path                                                    | approvals  | SUGGESTION                                       |
| `suggestion.resolved`         | suggestionId, state, **by**                                                  | approvals  | SUGGESTION                                       |
| `decision.raised`             | decisionId, origin                                                           | approvals  | DECISION, CHOICE                                 |
| `decision.answered`           | decisionId, choice, by, confirmedAt (one-way only)                           | approvals  | DECISION                                         |
| `decision.expired`            | decisionId                                                                   | approvals  | DECISION                                         |
| `boundary.refused`            | attemptId, runId, path, op, reason                                           | fence      | BOUNDARY_ATTEMPT                                 |
| `boundary.kept`               | attemptId, by                                                                | fence      | BOUNDARY_ATTEMPT                                 |
| `boundary.opened`             | attemptId, path, op `read`, by                                               | fence      | BOUNDARY_ATTEMPT                                 |
| `preflight.local_finished`    | checkRunId, treeHash, passed                                                 | checks     | CHECK_RUN, CHECK_RESULT, TEST_RESULT             |
| `preflight.advisory_answered` | passed, remaining, setVersion                                                | factory    | HIDDEN_PREFLIGHT, WORK_ORDER (remaining)         |
| `review.requested`            | reviewId, runId, by                                                          | review     | REVIEW                                           |
| `review.finished`             | reviewId, agrees, findings                                                   | review     | REVIEW, REVIEW_FINDING                           |
| `code.committed`              | commit, parent, diffSha256                                                   | workspace  | (log only; the bundle's commit must appear here) |
| `code.synced`                 | commit, branch                                                               | factory    | (log only; the commit is on the module branch)   |
| `handback.sent`               | handBackId, commit, eventLogHead                                             | handback   | HAND_BACK                                        |
| `handback.accepted`           | handBackId, acceptedAt                                                       | handback   | HAND_BACK                                        |
| `receipt.issued`              | receiptId, verdict                                                           | receipts   | RECEIPT (copy), HAND_BACK                        |
| `receipt.checked`             | receiptId, result                                                            | receipts   | RECEIPT_CHECK                                    |

The COMMAND ledger tracks delivery (pending, sent, done), so its in-between steps aren't events; where a command
starts and ends is (`issuedSeq`, `resultSeq`). Records that don't belong to one session (the factory's copies, DEVICE,
AGENT_PROFILE, ROOM, SETTING) change outside the log: on fetch, in Settings, or when a room starts or stops. A room that drops mid-session still shows in
the log, as `run.interrupted` with cause `room_restarted`.

**Why a run was interrupted** (`run.interrupted` cause): `agent_killed` (the agent's process died), `agent_stalled`
(alive but silent too long while working, so the engine ended it), `session_failed` (the process lives but its session
is gone), `engine_restarted` (the engine itself stopped mid-run), `network_dropped` (the link to a remote agent closed) and
`room_restarted`. All but the last were tested in the spike. When a new session needs a recap, the engine logs it as `agent.message` with
`from: 'engine'`, `kind: 'recap'`, a digest of what it sent (not the text), its size, how many messages it kept and
left out, and how many times it was halved to fit.

**Approvals are read from the log, not stored twice.** The bundle's four approval kinds come from
`suggestion.resolved` (accepted), `decision.answered`, `boundary.opened` and `review.requested`.

## 5. Rules the data must keep

| Rule                                                                                                                          | Where it's enforced                                                             |
| ----------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| A session's events are numbered 0…n with no gap, and each `prev` is the hash of the one before                                | The log's append (one writer per session) and a chain check on start            |
| Only `verified` on a factory receipt that passes RECEIPT_CHECK makes anything read "verified"                                 | `receipts`; the UI has no other source for the word                             |
| A receipt counts only when it matches the hand back that was sent: same commit, log head and event count                      | RECEIPT_CHECK `matchesHandBack`                                                 |
| Hand back needs a CHECK_RUN that passed on the same `treeHash` as the commit being sent                                       | `handback`; a newer edit makes the pre-flight stale                             |
| An answer exists exactly when a decision is `answered`, and it's one of its choices                                           | DECISION checks (SQLite CHECK and the schema)                                   |
| A boundary attempt can be opened only for a read, and only once                                                               | `fence`                                                                         |
| A protected path is never written on the device, by a person or an agent, even inside the owned files                         | `fence`, from the work order's list; the hand back names the work order version |
| A commit reaches the module branch only through the factory, with the lease's fencing token                                   | `factory` (`lease.syncCommit`), as a COMMAND                                    |
| The deciding holdouts are never asked about; advisory questions never go past the module's budget                             | The factory; the ADE shows the remaining count it's given                       |
| Every factory write carries the lease's fencing token; a lost lease stops writes and moves the session to `lease_lost`        | `factory`                                                                       |
| Every write to the factory, and every command to an agent, is a COMMAND row first, with an idempotency key; a retry reuses it | `sessions` (the ledger), used by `factory`, `agents` and `handback`             |
| Nothing is deleted. Ending is a state (`closed`, `superseded`, `expired`)                                                     | All tables; foreign keys refuse deletes                                         |
| Ids are UUIDv7, times are UTC instants, money is whole micros                                                                 | Schemas, at the boundary                                                        |
| No hidden test content, no signing key and no other tool's credentials in any table                                           | Schema review, and a test that scans the database after a full demo session     |

## 6. Gaps found, and how they're fixed

I checked the Dec 12 contract draft against the screens, CR-64's ten rules and the factory's questions for the ADE
side. Each gap below is fixed in the diagram and the event list above.

| #   | Gap                                                                                                                          | Fix                                                                                                              |
| --- | ---------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------- |
| 1   | `SessionId` was used everywhere, but no session record existed                                                               | SESSION, with `session.started`, `session.resumed` and `session.ended`                                           |
| 2   | Agent runs, suggestions, notes and pause or resume were factory routes, but the agent runs on this device                    | They move to the engine's own API. The factory sees them only through the log and the bundle                     |
| 3   | The person's own edits and commands weren't logged, so the log couldn't say who wrote what                                   | `person.edit` and `person.command`                                                                               |
| 4   | The commit being handed back never appeared in the log                                                                       | `code.committed`; the bundle's commit must match one                                                             |
| 5   | One `preflight.finished` event meant both the local checks and the factory's hidden pre-flight                               | Split into `preflight.local_finished` and the factory's answer (now `preflight.advisory_answered`)               |
| 6   | Local pre-flight results had no shape, and nothing tied them to the code they checked                                        | CHECK_RUN (with `treeHash`), CHECK_RESULT, TEST_RESULT. Stale when the tree hash differs                         |
| 7   | The advisor's review had a request but no result                                                                             | REVIEW and REVIEW_FINDING, with `review.requested` and `review.finished`                                         |
| 8   | The plan had only counts (`done`, `total`), but the pane shows named steps and checkpoints                                   | PLAN_STEP and `agent.plan`                                                                                       |
| 9   | CR-64's durable command log (rule 6) had no shape, so resuming couldn't know what was in flight                              | COMMAND, the ledger: pending, sent, done, failed or lost, with an idempotency key                                |
| 10  | The run's life had one event (`run.recovered`), with no start, stop, pause or interruption                                   | `run.started`, `run.paused`, `run.resumed`, `run.interrupted`, `run.stopped`                                     |
| 11  | The lease's life had one event (mode changed); a lost lease mid-session wasn't modelled (one of the factory's questions)     | `lease.taken`, `lease.lost`, `lease.handed_back`; session state `lease_lost`                                     |
| 12  | `suggestion.resolved` didn't say who resolved it, yet approvals are built from it                                            | It carries `by`                                                                                                  |
| 13  | "Keep blocked" on a boundary question had no event, and the question's state lived nowhere                                   | BOUNDARY_ATTEMPT and `boundary.kept`                                                                             |
| 14  | Decisions had no time raised, no expiry time (though `expired` is a state), and no origin                                    | `raisedAt`, `expiresAt`, `origin`                                                                                |
| 15  | A receipt named the commit but not the log or the mode, so it couldn't be matched to what was sent                           | The receipt gains `leaseId`, `mode`, `eventLogHead` and `eventCount`; RECEIPT_CHECK compares them with HAND_BACK |
| 16  | No names for the breadcrumb or "driven by": only ids                                                                         | USER, ORG and MISSION carry names; the work order carries its mission                                            |
| 17  | Device sign-in and where the token lives weren't covered                                                                     | DEVICE, with the keychain entry's name only                                                                      |
| 18  | How to start each agent wasn't stored anywhere                                                                               | AGENT_PROFILE (a command, never credentials)                                                                     |
| 19  | Rooms (CR-64 rule 4) weren't modelled                                                                                        | ROOM: local worktree or cloud room, with its egress policy                                                       |
| 20  | The work order has a budget, but nothing reported an agent's usage                                                           | `agent.usage`; spend is summed from it. See open question 1                                                      |
| 21  | A hand back had no local record, so a restart mid-send could send twice or lose it                                           | HAND_BACK, with the pre-flight it relied on; the send itself is a COMMAND with an idempotency key                |
| 22  | The CHECKED or VOID result of checking a receipt wasn't kept                                                                 | RECEIPT_CHECK                                                                                                    |
| 23  | Approvals could have been stored as rows and as events, two sources that could disagree                                      | Approvals are read from the log only                                                                             |
| 24  | An agent profile named the product but not how AVEL talks to it, which the setup screen asks for                             | `AGENT_PROFILE.adapter` (`acp`, `stream_json`)                                                                   |
| 25  | Nothing showed that a one-way decision was confirmed a second time                                                           | `decision.answered` carries `confirmedAt` for one-way decisions                                                  |
| 26  | Early hidden runs were counted per hour, so over time they could find a failing hidden test, and they asked the deciding set | An advisory set only, with a budget for the module's life and a set version (`factory-alignment.md`, R1)         |
| 27  | Only locked test files were listed, not the rest of what Gate 3 refuses (fixtures, config, the runner's setup)               | TERRITORY_RULE kind `protected`; the work order's `version` goes on the hand back                                |
| 28  | Committed work lived only on the device until hand back, so a lost lease could strand it                                     | Each commit goes to the module branch through the factory, with the fencing token; `code.synced`                 |

## 7. Every screen, mapped

Each thing the desk shows, and where it comes from. If a screen needs something not in this list, the model has a gap.

| On screen                                             | From                                                          |
| ----------------------------------------------------- | ------------------------------------------------------------- |
| Breadcrumb (Northwind booking › M4 Refunds)           | MISSION.name, WORK_ORDER.name                                 |
| Who drives (Pair, Agent drives)                       | LEASE.mode                                                    |
| Tabs, file tree, locked marks                         | ROOM working tree, TERRITORY_RULE                             |
| Iyo's idea, old and new, Accept, Reject               | SUGGESTION                                                    |
| Agent picker, roles                                   | AGENT_PROFILE, AGENT_RUN.role                                 |
| Run line (running, paused, stopped, waiting on you)   | AGENT_RUN.state, paused                                       |
| Plan and checkpoints, the decision card               | PLAN_STEP, DECISION, CHOICE                                   |
| Conversation and the "worked for" steps               | EVENT (`agent.message`, `agent.tool`)                         |
| Brennan's review                                      | REVIEW, REVIEW_FINDING                                        |
| "Iyo tried to change…", Keep blocked, Allow read-only | BOUNDARY_ATTEMPT                                              |
| Terminal                                              | EVENT (`agent.tool` run, `person.command`)                    |
| Problems, Tests, warning lights                       | latest CHECK_RUN, TEST_RESULT, open BOUNDARY_ATTEMPT, budget  |
| "6 sealed"                                            | WORK_ORDER.hiddenTestCount                                    |
| Pre-flight tab, PRE lamp, stale warning               | CHECK_RUN, CHECK_RESULT (stale when `treeHash` differs)       |
| Log tab, "1,284 events · head a91f…"                  | EVENT, SESSION.eventCount, headHash                           |
| "Recovered by itself 10:12"                           | EVENT `run.recovered`                                         |
| Hand back: what gets sent                             | HAND_BACK, derived approvals                                  |
| Factory stages                                        | HAND_BACK.state, `receipt.issued`                             |
| Receipt ticket, CHECKED or VOID                       | RECEIPT, PROOF_FILE, RECEIPT_AGENT, RECEIPT_CHECK             |
| Settings and settings.json                            | SETTING, AGENT_PROFILE                                        |
| Sign in (device code)                                 | DEVICE, through `auth.startDeviceLogin`                       |
| Missions, module states, "Waiting on you"             | MISSION, WORK_ORDER, LEASE copies; `needsYou.list`            |
| Take a module: brief, where the code lives, steps     | WORK_ORDER, TERRITORY_RULE, ACCEPTANCE_TEST, ROOM             |
| Add a coding agent, Test it                           | AGENT_PROFILE (harness, adapter, command)                     |
| The second yes on a one-way choice                    | DECISION.kind `one_way`; `decision.answered` confirmedAt      |
| "No longer driving" banner                            | EVENT `lease.lost`, SESSION.state `lease_lost`                |
| "Can't reach the factory", "needs an update"          | the engine's connection to the factory (live, not stored)     |
| "The log's record is broken"                          | the chain check on start: the first EVENT whose hash fails    |
| "Stopped unexpectedly, recovering"                    | EVENT `run.interrupted`, COMMAND `lost`, then `run.recovered` |
| Advisory questions left for the module                | WORK_ORDER.advisoryRemaining, HIDDEN_PREFLIGHT                |
| A commit on the module branch                         | EVENT `code.synced`; the sync is a COMMAND                    |
| Protected files in the tree                           | TERRITORY_RULE kind `protected`                               |

## 8. How it's stored

One SQLite file per device, written only by the engine. The storage decisions (transactions, triggers, ids,
migrations, retention, encryption, cloud rooms) are in [`database.md`](database.md), sections 1 and 2.

## 9. Open questions

1. **Spend with your own subscriptions.** When people bring their own model subscriptions (CR-64 rule 8), an agent may
   report tokens but not dollars. Is the budget in dollars, in tokens, or only for AVEL-paid parts such as cloud rooms?
   Until it's decided, `costMicros` is null when unknown and the desk shows tokens.
2. **Which harnesses report a resumable session id.** Where an agent can't reload its own session, recovery starts a
   new run with a summary built from the log.
3. **Lease length and heartbeat**, which set how quickly a dropped session turns `lease_lost` (CR-64).

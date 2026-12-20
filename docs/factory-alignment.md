# Spec: aligning the factory with the ADE

**Status: Proposed, Dec 17 2026.** For the factory repo (`Avel-org/factory`) and this repo. It updates the factory's
docs so they match the ADE as now designed, settles who owns what between the two products, and lists improvements for
each. Nothing here is accepted until CR-64 is amended to include it; file it as a change request under the next free
CR number.

**Sources.** The factory side is taken from the Dec 15 factory spec bundle ("00 START HERE – factory spec and ADE
alignment", `build-order.md` Phase 7, `factory-workflow.md` §3, `backend-spec-dec10.md` §8, CR-61, CR-64, CR-80,
CR-84). The ADE side is this repo's [`backend-modules.md`](backend-modules.md), [`data-model.md`](data-model.md),
[`database.md`](database.md) and [`frontend-modules.md`](frontend-modules.md). Where the factory has moved on since
Dec 15, its newer docs win and this spec is updated.

**Dec 17 update.** The four disagreements found in the first draft now have resolutions (R1–R4, right after
section 1), designed and built on the ADE side and waiting for the factory's sign-off. The rest of the spec follows
them.

**How to use it.** Section 1 and R1–R4 settle the split and the four disagreements. Sections 2–3 settle the words and
the connection. Section 4 answers the factory's six questions.
Section 5 walks the factory's 15-row alignment checklist again with a resolution for each row. Sections 6–8 are the
contract changes. Section 9 lists improvements for each side. Sections 10–12 are the decisions, the exact doc edits,
and when this is done.

---

## 1. The split: the factory proves, the ADE builds and records

One sentence each:

- **The factory** defines the work, holds the tests that decide it, reruns everything in its own rooms, and is the only
  signer. It is the system of record for work and verdicts.
- **The ADE** is where a person (with agents) does the work on their own device. It enforces the module's limits
  locally, records everything that happened in a hash-chained log, and hands back a commit and that record. It never
  decides and never signs.

### 1.1 Who owns what

| Area                           | Factory                                                       | ADE                                                                                             | Shared, through the contract                          |
| ------------------------------ | ------------------------------------------------------------- | ----------------------------------------------------------------------------------------------- | ----------------------------------------------------- |
| Accounts, orgs, people         | Owns                                                          | Reads a copy                                                                                    | Device login                                          |
| Devices                        | Approves and revokes                                          | Keeps its token in the OS keychain, stores only the entry's name                                | Device login, device list, revoke                     |
| Missions, modules, work orders | Owns, writes                                                  | Reads a copy (offline, fast restart)                                                            | Module list, work order                               |
| Owned files (territory)        | Defines; Gate 3 refuses a diff outside it                     | Enforces before any write, logs refusals                                                        | The same path list on both sides (section 9, F1)      |
| Locked tests                   | Writes, locks, stores by fingerprint (CR-84)                  | Shows and runs them; never writes them                                                          | Test list and content                                 |
| Holdouts (hidden tests)        | Writes, keeps sealed; only Gate 5 runs them (CR-61)           | Never sees content; at most an advisory pass or fail (row 6)                                    | A count, and the early-run answer if kept             |
| Leases                         | Grants, fences, expires, returns the module to the queue      | Takes, beats, switches mode, asks the holder, hands back; stops writes when lost                | Lease routes and events, fencing token                |
| Agents for driven work         | —                                                             | Starts and supervises them on the device over ACP; one driver, an advisor from another provider | The receipt names them (`drivenBy`)                   |
| Agents for factory-built work  | Runs them in its own rooms (harness, ACP)                     | —                                                                                               | One event format, so logs compare (row 10)            |
| The record of a driven session | Checks it on hand back                                        | Writes it: append-only, hash-chained, canonical JSON                                            | The log head, count and format version on the receipt |
| Pre-flight                     | Ignores it for the verdict                                    | Runs it locally, labels it "not verified", ties it to the tree hash                             | A count on the receipt                                |
| Decisions                      | Raises factory decisions (`ask_decision`) and records answers | Raises the agent's own decisions locally; mirrors factory decisions and sends the answer        | Decision stream and answer route                      |
| Verdicts and signing           | Only signer (Ed25519 over RFC 8785 canonical JSON)            | Never signs, never says "verified" on its own                                                   | —                                                     |
| Checking a receipt             | `avel verify`, offline, for anyone                            | Checks it on the device (digest, signature, key validity, match with what was sent)             | Receipt and key routes                                |
| Money                          | Bills factory checks and receipts; spend caps                 | Records tokens always, dollars when reported (people may use their own subscriptions)           | Usage on the receipt, when known                      |
| Screens                        | The control room (the operator's)                             | The desk (the builder's)                                                                        | The Drive button opens a module in the ADE            |

### 1.2 Never, on either side

- The ADE never signs, never holds a signing key, and never shows "verified" except from a checked factory receipt.
- Holdout content never leaves Gate 5's room, and is never requested or cached by the ADE.
- Nothing the ADE's own checks say counts toward a verdict.
- Neither side reads another tool's credentials. Agents sign in with their own tools.

---

## The four resolutions

Each resolution says what was wrong, what we weighed, what we chose, what's left, and what changes on each side. The
ADE side of each is designed and on screen with demo data; the factory side needs its sign-off (section 10).

### R1. Early hidden-test runs: an advisory set, with a budget for the module's life

**What was wrong.** `preflight_hidden` answered pass or fail for the whole holdout set, 4 times an hour. Two problems:

1. **It leaks.** Each answer is one bit about the deciding tests. A builder can change the code to break one half of
   the behaviour, ask, and repeat: about log2(N) questions find a failing test among N. A per-hour limit doesn't stop
   this; it only slows it, and over a module's life the hours add up.
2. **It contradicts CR-61**, which says only Gate 5 runs holdouts.

**Options weighed.** Keep it (leaks, contradicts CR-61). Drop it (safe, but the builder loses an early warning that's
useful when the locked tests miss an edge case). **Split the holdouts** (chosen).

**The resolution.**

- When the factory writes holdouts, it writes two sets from the same intent: the **deciding set**, which only Gate 5
  runs and nothing can ask about, and a separate, smaller **advisory set**, which never counts toward a verdict.
- The ADE may ask whether **the whole advisory set** passes. The answer is pass or fail, the questions left, and the
  set's version. Never which test.
- The budget is **for the module's life**, not per hour, and the factory sets it **below log2 of the advisory set's
  size**, so even every answer together can't single out one failing test. (Demo: 8 advisory tests, 2 questions.)
- When the budget is spent, the factory may write a fresh advisory set (a new set version) or not. That's its call.
- A budget of 0 is the factory turning the feature off; the ADE then hides it.

**What's left.** The two sets test the same requirements, so passing the advisory set suggests the deciding set will
pass too. That's the useful signal, and it says nothing about any one deciding test.

**ADE side (done, demo):**

- Pre-flight shows "Ask the factory" and "2 of 2 questions left for this module".
- The answers read "Not all advisory hidden tests pass. Which one stays hidden" and "All 8 advisory hidden tests pass.
  Gate 5's 6 deciding tests still run only at hand back".
- Engine call `preflight.askAdvisory`; event `preflight.advisory_answered`; work order fields `holdoutsDeciding`,
  `holdoutsAdvisory`, `advisoryBudget`, `advisoryRemaining`, `advisorySetVersion` (`data-model.md` gap 26).

**Factory side (to sign off):**

- CR-61 amended with the two sets.
- `test-design.md` §6's probing policy replaced by this.
- The work order carries the counts and the budget.
- One route for the advisory question.
- The holdout writer writes both sets.

### R2. The engine is the only thing on the device that talks to the factory

**What was wrong.** The Factory MCP tools (`get_work_order`, `run_checks`, `hand_back`, …) were meant for agents. An
agent on the device calling them directly would act outside the ADE's log, its owned-files check and its command
ledger. It could hand back or race the engine on the lease, and it would need a factory token in its environment,
where it can end up in the agent's own transcripts.

**Options weighed.** Agents use the Factory MCP (the problems above). The engine proxies the Factory MCP to agents
(every call logged, but agents still drive lease actions). **The engine is the only client, and agents get local read
tools** (chosen).

**The resolution.**

- The ADE's engine holds the factory token (from the shell, in memory) and the lease's fencing token. Neither goes to
  an agent.
- An agent starts with an environment that has no AVEL or factory token and no Factory MCP configured.
- Instead, the engine serves one local MCP server over stdio with AVEL's tools:
  - `work_order`
  - `locked_tests`
  - `file_rules` (owned and protected paths)
  - `run_preflight` (local checks)
  - `ask_decision` (raises a decision for the person)
- Each tool call is logged as `agent.tool`, and file access goes through `fence`.
- **Defence in depth:**
  - every lease-scoped factory call needs the fencing token, which only the engine has (F7);
  - in a cloud room, the egress policy leaves out the factory's host.
- The Factory MCP stays the tool surface for agents the factory runs itself, and for `avel drive` from the CLI (people
  driving without the ADE).

**What's left.** In a local room, an agent can still make network calls; without a token, the factory refuses anything
that matters.

**ADE side (done, demo):** Settings › Coding agents shows "What agents can reach", including "Not the factory".
`backend-modules.md` (`agents`, `factory`) has the design.

**Factory side (to sign off):**

- Build order 7.3 says who the MCP is for (F9).
- Lease-scoped routes require the fencing token (F7).

### R3. Protected paths come from the work order, one list with Gate 3

**What was wrong.** The ADE knew only the locked test files. Gate 3 refuses a diff that touches tests, fixtures, test
config or the runner's setup (CR-80). With two lists, work could pass on the device and fail at Gate 3, or the ADE
could block something Gate 3 allows.

**The resolution.**

- The work order carries two glob lists, **owned** and **protected**, and a **version** that changes when either list
  changes.
- One glob dialect: `**` is any depth, `*` stays within one folder, and there's no leading `/` and no `..`. A shared
  file of test cases runs on both sides.
- `fence` refuses any write to a protected path, by a person or an agent, even inside the owned files. Reads are
  allowed.
- The hand back carries the work order version. Gate 3 checks the diff against that version's lists, and refuses a
  version mismatch with a clear reason.
- If the factory changes the lists mid-lease, it raises the version and says so on the event stream. The ADE fetches
  the new lists and rechecks local changes.

**ADE side (done, demo):**

- Taking a module shows **Owned files** and **Protected** (`tests/**`, `vitest.config.ts`, `.github/workflows/**`).
- The file tree marks protected files from the list, using `lib/glob.ts`, which has its own tests.
- TERRITORY_RULE kinds are `owned | protected`, and HAND_BACK carries `workOrderVersion` (`data-model.md` gap 27).

**Factory side (to sign off):**

- The work order DTO gains the protected list and the version.
- CR-80 points to it.
- Gate 3 checks the version named on the hand back.

### R4. Each commit goes to the module branch as it's made

**What was wrong.** Commits stayed on the device until hand back. When a lease was lost, the factory returned the
module to the queue with a branch that didn't have the work, and the next holder started without it.

**Options weighed.**

- `git push` from the device. It needs write access to the client's repo on the device and the person's git
  credentials, and it bypasses the fencing token.
- Sync only at hand back (the status quo).
- **Sync through the factory with the fencing token** (chosen).

**The resolution.**

- After `workspace` writes `code.committed`, the engine's `factory` module sends the new commits as a git bundle with
  the fencing token and an idempotency key (`lease.syncCommit`). The send is a COMMAND, so a crash resends it safely.
- The factory fast-forwards the module branch and answers with the branch head.
- If the push isn't a fast-forward, the factory refuses it and says why, and the ADE rebases. With a stale fence, it
  refuses too.
- `code.synced` records each commit that reached the branch. Offline, commits wait in the ledger and go when the
  factory is back.
- **On a lost lease,** every synced commit is on the branch. Commits not yet synced and edits not yet committed stay on
  the device, and the banner says so.
- **On re-taking,** the ADE rebases them onto the branch and shows any conflicts. If someone else has carried the
  module on, their branch wins, and the ADE keeps the local work as a local branch for the person to decide on.

**What's left.** More traffic to the factory, and the factory stores intermediate commits (they're on the branch anyway).

**ADE side (done, demo):**

- After Commit, Changes shows "Sending it to the module branch…" then "committed and on the module branch".
- While the factory can't be reached, it shows "waiting to go to the module branch".
- The lost-lease banner says commits are on the branch and uncommitted edits stay on the device.
- Data: `code.synced` (`data-model.md` gap 28).

**Factory side (to sign off):**

- The `lease.syncCommit` route: fast-forward only, fencing token, idempotency key.
- A branch-moved event on the stream.
- `factory-workflow.md` §3's "lease lost" text: the branch has the work.

---

## 2. One set of words

The two repos use different words for the same things. Each row picks one; the other side's docs and code follow.

| Thing                       | Factory says                   | ADE says today               | Use                                                                                                          | Who changes                    |
| --------------------------- | ------------------------------ | ---------------------------- | ------------------------------------------------------------------------------------------------------------ | ------------------------------ |
| Tests only the factory runs | holdouts                       | sealed tests, hidden tests   | **holdouts** in docs and code; "hidden tests" on screen                                                      | ADE (A2)                       |
| Files a module may change   | owned files                    | territory                    | **owned files** on screen and in the contract; `territory` stays as the ADE module's internal name (`fence`) | ADE screens (A2)               |
| Local checks                | pre-flight (not verified)      | pre-flight                   | **pre-flight (not verified)** wherever a result is shown                                                     | ADE (A1)                       |
| The receipt's outcome       | verdict: verified, pass, fail  | verdict, and CHECKED or VOID | **verdict** for the factory's outcome; **CHECKED / VOID** only for whether the signature and digest check    | Both docs (F8, A6)             |
| Holding a module            | lease, claim (backend spec §8) | lease                        | **lease**                                                                                                    | Factory (backend spec §8)      |
| Modes                       | pair, solo, agent              | Pair, Agent drives           | **pair, agent**. The ADE dropped `solo` on Dec 19 (`LeaseMode`); the factory spec should drop it too         | Factory (open)                 |
| What the ADE sends back     | submission bundle              | hand-back bundle             | **hand-back bundle** for driven work; **submission bundle** for outside work (CR-65); one shape (section 7)  | Both                           |
| A second agent that reviews | reviewer (Brennan, Zane)       | advisor                      | **advisor** in the ADE (read-only, during the work); **reviewer** in the factory (at the gates)              | — (different roles, keep both) |

---

## 3. How the two connect

```mermaid
flowchart LR
  subgraph Device["The builder's device"]
    UI["ADE UI"] <--> Engine["ADE engine"]
    Engine <--> Agents["Agents (ACP)"]
    Engine --> Log[("Hash-chained log")]
  end
  subgraph Factory["AVEL factory"]
    API["Contract routes (@avel/contract)"]
    MCP["Factory MCP (for agents the factory runs, and avel drive)"]
    Gates["Gate 3 and Gate 5 rooms"]
    Signer["Signer"]
    CR["Control room"]
  end
  Engine <-- "the only factory client on the device" --> API
  CR -- "Drive button opens the module in the ADE" --> UI
  API --> Gates --> Signer
```

**Proposal: the ADE's engine is the only thing on the device that talks to the factory, and it uses the contract's
routes, not the Factory MCP.** If an agent on the device called the Factory MCP directly, its calls would skip the
engine's log and its owned-files check, and the hand back couldn't account for them. The engine can still offer agents a
few read tools of its own (the work order, the locked tests, the owned files), logged and fenced like any other tool.
The Factory MCP stays the tool surface for agents the factory runs itself, and for `avel drive` from the CLI.

---

## 4. Answers to the factory's six questions

1. **Does the ADE's event log have a stable, hashable form for the receipt?** Yes. Each session's events are numbered
   from 0 with no gaps; each carries the previous event's hash; each hash is SHA-256 over the event's RFC 8785 canonical
   JSON (the same canonicalisation the factory signs receipts with). The head hash and count vouch for the whole log.
   Proposed export: NDJSON, one event per line, with a `logFormat` version (section 8).
2. **How does it protect locked test paths, and what does it show when a write is refused?** The ADE's `fence` module
   sits in front of every file write, by a person or an agent. Writes outside the owned files and any write to a locked
   path are refused, recorded as `boundary.refused`, and shown in the agent pane. Reads outside the owned files need the
   person's yes, once (`boundary.opened`). The counts go to the factory in the bundle. It needs the factory's list of
   protected paths (F1) to match Gate 3 exactly.
3. **Can it live without `preflight_hidden`, or with an advisory set and a budget?** Yes, either. R1 proposes the
   advisory set with a budget for the module's life, and the ADE is built for it; a budget of 0 turns it off.
4. **How does it handle a lost lease mid-session?** On a failed heartbeat, `STALE_FENCE` or `LEASE_EXPIRED`, the
   engine records `lease.lost`, stops every write to the factory, pauses the agents, and moves the session to
   `lease_lost`. Every commit is already on the module branch (R4); edits not yet committed stay on the device and the
   banner says so. The person can ask the holder for it back; on re-taking, local work is rebased onto the branch.
5. **Does it speak ACP to every agent, and what's the shared event format?** ACP first, through the ACP SDK's client
   side, with a `stream-json` adapter for agents that don't speak ACP. The ADE's event list is in `data-model.md` §4;
   section 8 proposes one envelope both logs can use.
6. **What does it need from the contract first?** In order: device login; the module list; the lease routes and the
   fencing token; the work order with the owned and protected paths; the locked tests; the hand-back route and bundle;
   receipts and keys; a per-person event stream. Section 6 has the full list.

---

## 5. The 15-row checklist, resolved

The factory's alignment checklist (Dec 15), with the ADE's answer and a proposed resolution for each row.

| #   | Touchpoint           | Status        | Resolution                                                                                                                                                                                                                                                              |
| --- | -------------------- | ------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 1   | Leases               | Agreed, plus  | Heartbeat every minute, one holder, fencing token on every write; each commit syncs to the branch (R4). For conflicts: **first come, then a request to the holder**, which the ADE already shows (Ask Dana…); the factory adds `lease.request` and an answer event (F3) |
| 2   | Factory MCP tools    | Resolved (R2) | The ADE engine is the only factory client and uses the contract's routes; agents get local, logged AVEL tools. The MCP stays for factory-run agents and `avel drive`; its tool shapes still go in the contract for those uses                                           |
| 3   | Owned files          | Agreed        | The ADE refuses before the write, never works around it, and sends the refusal counts in the bundle                                                                                                                                                                     |
| 4   | Locked tests         | Resolved (R3) | Owned and protected lists and a version in the work order; the ADE refuses protected writes; the hand back names the version Gate 3 checks                                                                                                                              |
| 5   | Holdouts             | Agreed        | The ADE never requests or caches holdout content; it shows a count only                                                                                                                                                                                                 |
| 6   | `preflight_hidden`   | Resolved (R1) | Replaced by an advisory set with a budget for the module's life, below log2 of its size; the deciding set is never asked about. The per-hour count is gone on both sides                                                                                                |
| 7   | Hand-back            | Agreed        | The ADE sends the commit and the bundle, never a verdict                                                                                                                                                                                                                |
| 8   | Outside work         | Proposed      | One bundle shape for driven work and outside work (section 7)                                                                                                                                                                                                           |
| 9   | Who drove it         | Proposed      | `drivenBy` on the receipt, plus the log head, count and format (section 8); needs the receipt change (2.9) and CR-64 amended                                                                                                                                            |
| 10  | Agent protocol       | Agreed, plus  | One event envelope for both logs (section 8)                                                                                                                                                                                                                            |
| 11  | Separation of duties | Agreed        | The ADE's UI already never says verified on its own; it adds "not verified" to every pre-flight result (A1)                                                                                                                                                             |
| 12  | Sign-in and trust    | Agreed        | Device login; the token in the OS keychain; no reading other tools' credentials. The ADE's own one-way decisions use an in-app second yes, not a system prompt (decided Dec 17); device login's step-up is the factory's and unchanged                                  |
| 13  | Contract version     | Agreed        | `X-Contract-Version` on every call; a major mismatch shows "update the ADE" (already a desk state)                                                                                                                                                                      |
| 14  | Money                | Open          | Unchanged: free local mode is a proposal; spend can be unknown with people's own subscriptions (tokens always recorded)                                                                                                                                                 |
| 15  | When                 | Agreed        | Phase 7 after the ADE's spike: an agent killed mid-turn resumes from the log with nothing sent twice                                                                                                                                                                    |

---

## 6. Contract delta: what the factory's contract needs for the ADE

Route and error names are the factory contract's to choose; these are the operations, with what each carries. "ADE call" is the
engine call in `backend-modules.md` that uses it.

| Operation                        | Request                                                         | Response                                                                                                                                  | Errors that matter                                | ADE call                               |
| -------------------------------- | --------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | -------------------------------------- |
| Device login start, poll         | device name                                                     | code, expiry; then a token                                                                                                                | expired code                                      | `auth.startDeviceLogin`                |
| Devices, revoke                  | — ; device id                                                   | the person's devices; revoked                                                                                                             | —                                                 | `auth.devices`, `auth.revoke`          |
| Modules for me                   | —                                                               | missions and modules with state, lease holder, locked test pass counts, receipt ids                                                       | —                                                 | `module.list`                          |
| Work order                       | module id                                                       | branch, base commit, **version**, owned and **protected** paths (R3), locked test ids, holdout counts, advisory budget (R1), spend budget | not found, not allowed                            | `module.open`                          |
| Locked tests                     | module id                                                       | test ids, paths, content, fingerprints                                                                                                    | —                                                 | `module.open`                          |
| Take lease                       | module id, mode, idempotency key                                | lease id, fencing token, expiry                                                                                                           | `LEASE_HELD` (with holder), not allowed           | `module.open`                          |
| Heartbeat                        | lease id, fencing token                                         | new expiry                                                                                                                                | `STALE_FENCE`, `LEASE_EXPIRED`                    | (job in `factory`)                     |
| Set mode                         | lease id, token, mode                                           | mode                                                                                                                                      | `STALE_FENCE`                                     | `lease.setMode`                        |
| **Request lease** (new)          | module id, message                                              | request id                                                                                                                                | not held                                          | `lease.request`                        |
| **Answer request** (new)         | request id, yes or no                                           | if yes: the lease moves at the holder's next checkpoint                                                                                   | —                                                 | (the holder's ADE or control room)     |
| Advisory holdout question (R1)   | lease id, token, commit, idempotency key                        | pass or fail for the whole advisory set, questions left, set version                                                                      | budget spent, `STALE_FENCE`                       | `preflight.askAdvisory`                |
| **Sync commits** (R4, new)       | lease id, token, git bundle of the new commits, idempotency key | the branch head                                                                                                                           | not a fast-forward (with the head), `STALE_FENCE` | `lease.syncCommit` (in `factory`)      |
| Factory decisions                | (stream) ; decision id, choice, idempotency key                 | decision with origin, choices, raised and expiry times; answered                                                                          | expired, already answered                         | `decision.answer` (origin factory)     |
| Hand back                        | lease id, token, bundle, idempotency key                        | hand-back id, accepted                                                                                                                    | `STALE_FENCE`, bundle invalid (with which check)  | `handback.confirm`                     |
| Receipt                          | receipt id, or module id                                        | the signed receipt                                                                                                                        | not ready                                         | `receipt.get`                          |
| **Receipt keys** (with validity) | —                                                               | public keys with `validFrom`, `validTo`, `revokedAt`                                                                                      | —                                                 | `receipt.check`                        |
| **My events** (new stream)       | since cursor                                                    | lease lost, lease request and answer, decision raised, receipt issued, work order changed                                                 | —                                                 | `session.subscribe` (fed by `factory`) |

Every write carries an idempotency key; every lease-scoped write carries the fencing token. Every call sends
`X-Contract-Version`.

---

## 7. The hand-back bundle (proposed, v1)

One shape for driven work (Phase 7) and outside work (CR-65). The factory reruns everything; the bundle only says what
to check and what happened.

| Field                   | What it is                                                                                                                                                                    |
| ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `bundleFormat`          | `1`                                                                                                                                                                           |
| `moduleId`, `leaseId`   | Which module, under which lease (absent for outside work)                                                                                                                     |
| `workOrderVersion`      | The owned and protected lists the ADE enforced (R3); Gate 3 checks against the same version                                                                                   |
| `commit`, `parent`      | The commit to check and its parent on the module branch                                                                                                                       |
| `diffSha256`            | SHA-256 of the diff from the work order's base commit                                                                                                                         |
| `log`                   | `{ logFormat, sessionIds, headHash, eventCount }` for each session in the lease                                                                                               |
| `codeCommittedSeq`      | Where the commit appears in the log as `code.committed` (the factory can check it's there)                                                                                    |
| `drivenBy`              | Section 8                                                                                                                                                                     |
| `preflight`             | `{ runs, lastPassedTreeHash }`: counts only; nothing here counts toward the verdict                                                                                           |
| `boundary`              | `{ writesRefused, readsOpened, readsKept }`                                                                                                                                   |
| `approvals`             | Counts of the four approval kinds, read from the log: suggestions accepted, decisions answered, reads opened, reviews requested                                               |
| `advisoryQuestionsUsed` | Questions asked about the advisory holdouts (R1), with the set version                                                                                                        |
| `usage`                 | Tokens per agent; cost in micros where reported, null where not                                                                                                               |
| `handoverNote`          | `{ checked: [{ text, by }], notChecked: [{ text, by }] }`: the driver's claims and the person's (`by` null); advice for reviewers and test writers, never part of the verdict |

**Factory checks on receipt of a bundle** (F6): the commit is on the module branch; the diff hash matches; and, when the
log is sent, the chain verifies and `code.committed` names this commit. A bundle that fails says which check failed.

---

## 8. `drivenBy` and the shared event envelope

### 8.1 On the receipt

```json
{
  "drivenBy": {
    "person": "user id",
    "mode": "pair",
    "agents": [
      { "name": "Iyo", "role": "driver", "provider": "…", "model": "…" },
      { "name": "Brennan", "role": "advisor", "provider": "…", "model": "…" }
    ],
    "leaseId": "…",
    "log": { "logFormat": 1, "headHash": "…", "eventCount": 1284 }
  }
}
```

The ADE's data model already adds `leaseId`, `mode`, `eventLogHead` and `eventCount` to its copy of the receipt so a
receipt can be matched to what was sent (`data-model.md` gap 15). The example values are illustrative.

### 8.2 One event envelope for both logs

```json
{
  "logFormat": 1,
  "sessionId": "…",
  "seq": 41,
  "at": "2026-12-17T19:20:05.120Z",
  "type": "suggestion.resolved",
  "actor": { "kind": "person", "id": "…" },
  "payload": { "…": "…" },
  "prev": "sha256 hex of event 40",
  "hash": "sha256 hex of this event"
}
```

- `hash` is SHA-256 over the RFC 8785 canonical JSON of the event without `hash`.
- `seq` starts at 0 per session with no gaps; `prev` is absent at 0.
- Large content (patches, output) is referenced by SHA-256, never inlined.
- Event types are namespaced (`lease.*`, `run.*`, `agent.*`, `suggestion.*`, `decision.*`, `boundary.*`,
  `preflight.*`, `review.*`, `code.*`, `handback.*`, `receipt.*`). The ADE's list is `data-model.md` §4; the factory's
  harness uses the same envelope for its own runs so the two can be compared.

---

## 9. Improvements

Status after R1–R4: F1, F2, F7 and F9 are the factory's half of R1–R3. A1, A2, A4 and A6 are done in the ADE (demo).
A3 and A7 are designed (R4, R2).

### 9.1 For the factory

| #   | Improvement                                                                                                                 | Why                                                                                                                               | Where                                           |
| --- | --------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------- |
| F1  | Put **protected paths** in the work order next to owned paths                                                               | The ADE and Gate 3 then enforce one list; today the ADE would have to guess what Gate 3 refuses                                   | Contract work order DTO; CR-80; build order 7.2 |
| F2  | Settle `preflight_hidden` (D1), and if kept, return the remaining budget with every answer                                  | The current rule leaks a failing holdout in about log2(N) questions and contradicts CR-61                                         | CR-61, `test-design.md` §6, backend spec §8     |
| F3  | Add **lease request and answer** routes and events                                                                          | Row 1's "request to holder" needs a route; the ADE already has the screen                                                         | Contract; build order 7.2                       |
| F4  | Add a **per-person event stream** (lease lost, requests, decisions, receipts, work order changes)                           | Without it the ADE polls, and a lost lease is noticed late                                                                        | Contract; `factory-workflow.md` §3              |
| F5  | Serve **receipt keys with validity and revocation**                                                                         | "Valid when signed and not revoked" can't be checked from a bare key, on the device or in `avel verify`                           | Contract; CR-59                                 |
| F6  | Write the **bundle DTO** (section 7) and check it before Gate 3                                                             | Row 8 says the format isn't written; checking the commit against the log closes a gap between "what was done" and "what was sent" | Contract; CR-64 with CR-65                      |
| F7  | Require **idempotency keys** on every write and the **fencing token** on every lease-scoped write                           | The ADE's retries after a crash rely on both; without them a resend can double a hand back                                        | `data-and-state.md` (API rules)                 |
| F8  | **Sign the plain-words lines** of the receipt and keep `verdict` separate from any "checked" wording                        | Decision 6 in the factory bundle; unsigned text on a receipt can be changed without detection                                     | Receipt (2.9), CR-59                            |
| F9  | Say plainly that the **Factory MCP is for factory-run agents and `avel drive`**, and the ADE uses contract routes           | Removes row 2's ambiguity; keeps every action on the device inside the ADE's log                                                  | Build order 7.3, `factory-workflow.md` §3       |
| F10 | Give **factory decisions** an origin, raised time and expiry, and accept answers with an idempotency key                    | The ADE mirrors them and has to show when they expire                                                                             | Contract decision DTO                           |
| F11 | Adopt the **event envelope** (section 8.2) for the factory's harness                                                        | Row 10: logs from both sides become comparable, and one checker verifies both                                                     | Harness (2.5), events module                    |
| F12 | Add a **"driven" path through the gates' tests**: a fake ADE that takes a lease, hands back a bundle and checks the receipt | Phase 7's "done when" becomes testable before a real ADE exists                                                                   | Build order 7.6, `test-design.md`               |

### 9.2 For the ADE

| #   | Improvement                                                                                                           | Why                                                                                         | Where (this repo)                                            |
| --- | --------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| A1  | Show **"pre-flight (not verified)"** on every pre-flight result                                                       | The factory's wording (rows 6 and 11); removes any reading of a local pass as a verdict     | `editor/output-panes.tsx`, `handback/hand-back.tsx`, top bar |
| A2  | Use the factory's words: **holdouts** in code and docs, "hidden tests" on screen; **owned files** on screen           | One vocabulary across both products (section 2)                                             | `demo/`, `editor/`, `start/`, docs                           |
| A3  | **Push each commit** to the module branch as it's made                                                                | A lost lease then leaves the work on the branch the factory keeps, not only on the device   | `workspace` (`git.commit`), `backend-modules.md`             |
| A4  | Take the **advisory budget** from the factory's work order (done: the per-hour count is gone)                         | One number, owned by the factory                                                            | `demo/m4.ts`, `factory` module                               |
| A5  | **Export the log** as NDJSON in the shared envelope, and check it with the same code the factory uses                 | The receipt's log hash is only useful if both sides compute it the same way                 | `sessions`, a shared package later                           |
| A6  | Show the receipt's **verdict** and the **CHECKED / VOID** check as two things                                         | "CHECKED" means the signature holds; the verdict may still be pass or fail                  | `handback/ticket.tsx`, `start/receipt-page.tsx`              |
| A7  | Keep the **engine as the only factory client**; give agents a few local, logged read tools instead of the Factory MCP | Every agent action stays in the log and behind the owned-files check                        | `agents`, `fence`                                            |
| A8  | On re-taking a lost lease, **rebase local edits** onto the branch and show any conflicts                              | Work done after a lost lease isn't silently dropped or forced in                            | `workspace`, desk states                                     |
| A9  | **Mirror factory decisions** with their expiry, and answer them with an idempotency key                               | The factory's decisions and the agent's decisions then look and behave the same on the desk | `approvals`                                                  |
| A10 | Show **who drove it** and, once CR-80's fields exist, **test strength** on the receipt view                           | The receipt's new fields are only useful if a person can read them                          | `start/receipt-page.tsx`                                     |
| A11 | Send **refusal and approval counts** in the bundle exactly as section 7 says, read from the log                       | The receipt reports them; one source avoids two numbers that disagree                       | `handback`                                                   |
| A12 | Add a **fake factory** built from `@avel/contract` that serves this spec's operations                                 | The ADE's engine can be tested against the real shapes before Phase 7 ships                 | engine tests                                                 |

---

## 10. Decisions to make

| #   | Decision                                                 | Options                                                  | Recommended                                    | Owner                    |
| --- | -------------------------------------------------------- | -------------------------------------------------------- | ---------------------------------------------- | ------------------------ |
| D1  | `preflight_hidden`                                       | Keep as is; advisory set with a lifetime budget; drop    | R1: advisory set, budget for the module's life | Factory (ADE side built) |
| D2  | Does the ADE use the Factory MCP or the contract routes? | MCP; routes                                              | R2: routes, the engine as the only client      | Both (ADE side built)    |
| D3  | Lease conflicts                                          | First come only; first come plus a request to the holder | First come plus a request                      | Factory                  |
| D4  | The bundle shape for driven and outside work             | Two shapes; one shape                                    | One shape (section 7)                          | Both                     |
| D5  | The receipt's `drivenBy` and log fields                  | As in section 8.1; a smaller set                         | Section 8.1                                    | Factory                  |
| D6  | One event envelope for both logs                         | Separate formats; one envelope                           | One envelope (section 8.2)                     | Both                     |
| D7  | Vocabulary                                               | Section 2                                                | Section 2                                      | Both                     |
| D8  | Commits to the branch as they're made                    | `git push`; through the factory; at hand back only       | R4: through the factory, on each commit        | Both (ADE side built)    |
| D9  | Protected paths                                          | Locked tests only; one list in the work order            | R3: owned and protected lists with a version   | Factory (ADE side built) |

---

## 11. The doc edits

### 11.1 In the factory repo

| File                                             | Section                 | Edit                                                                                                                                            |
| ------------------------------------------------ | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/design/CR-64 …`                            | new amendment           | Sections 1, 3, 7 and 8 of this spec: the split, the connection rule, the bundle, `drivenBy` and the envelope                                    |
| `docs/engineering/build-order.md`                | Phase 7                 | 7.2 adds lease request and answer and the event stream; 7.3 says who the MCP is for (F9); 7.6 adds bundle checks (F6) and a fake-ADE test (F12) |
| `docs/engineering/factory-workflow.md`           | §3 (the ADE connection) | Replace with sections 1 and 3; "What the receipt says about driven work" points to section 8                                                    |
| `control-room-docs/backend-spec-dec10.md`        | §8 (drive one module)   | "claim" becomes "lease"; the operations in section 6; the MCP note (F9)                                                                         |
| `docs/engineering/test-design.md`                | §6 (probing policy)     | Replace with R1: deciding and advisory sets, a budget for the module's life below log2 of the advisory set's size                               |
| `docs/design/CR-61 …`                            | holdouts                | R1: the holdout writer writes a deciding set (Gate 5 only) and an advisory set                                                                  |
| `docs/design/CR-59 …` and the receipt (2.9)      | receipt fields, keys    | `drivenBy` and log fields (section 8.1); keys with validity and revocation (F5); signed plain-words lines (F8)                                  |
| `docs/design/CR-80 …`                            | protected paths         | R3: owned and protected lists with a version in the work order; Gate 3 checks the version named on the hand back                                |
| `docs/engineering/factory-workflow.md`           | §3 lease lost           | R4: the branch has every synced commit; `lease.syncCommit` is fast-forward only, with the fencing token                                         |
| `docs/engineering/data-and-state.md`             | API rules               | Idempotency keys on every write; fencing tokens on lease-scoped writes (F7)                                                                     |
| `docs/decisions.md`                              | new rows                | D1–D8 once made                                                                                                                                 |
| `packages/contract`                              | routes and DTOs         | Section 6 operations; the bundle DTO (section 7); the decision DTO fields (F10)                                                                 |
| "00 START HERE – factory spec and ADE alignment" | §4 and §6               | Point the checklist to section 5 here; mark the six questions answered (section 4)                                                              |

### 11.2 In this repo

| File                       | Edit                                                                                                                                           |
| -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------- |
| `docs/backend-modules.md`  | `factory`: the section 6 operations and the event stream; `workspace`: push on commit (A3); `agents`: local read tools instead of the MCP (A7) |
| `docs/data-model.md`       | The envelope's `logFormat` and `actor` fields; the bundle (section 7) as the HAND_BACK payload; D1's outcome                                   |
| `docs/frontend-modules.md` | A1, A2, A6, A10 on the screens they touch                                                                                                      |
| `docs/dev-guide.md`        | Part 1's words follow section 2; part 3.8 shows the bundle checks                                                                              |
| `src/`                     | A1, A2, A4 and A6 are small screen changes that can be made now                                                                                |

---

### 11.3 How alignment is kept

Alignment is checked by tests, not remembered:

- **One copy of every shared shape.** `src/contract/factory.ts` holds the work order, the hand-back bundle (with the
  handover note), the operations of section 6 and the contract version the ADE was built against. The demo data is
  typed against it with `satisfies`, so a change in a shape breaks the build until every use catches up. When the
  factory publishes `@avel/contract`, it replaces this file.
- **A map the tests read.** `src/contract/alignment.ts` lists each feature, the factory modules it depends on, the
  operations it uses and what must match. `src/alignment.test.ts` fails when a feature is missing from the map, an
  important factory module (platform, plan, factory, rules, gate, integrator, events, knowledge, metering) has no
  counterpart, an operation is unused, a shared shape is written outside the contract folder, or "verified" appears
  outside the files that mean a receipt.
- **Pinned versions on the work order.** Each work order names its library release and rules version; the ADE's
  agents and pre-flight use the same ones, and the hand-back bundle carries them back.
- **Still to do (factory side):** run the ADE's expectations in the factory's checks, and generate the ADE's stand-in
  factory from the contract once it's published.

## 12. Done when

- CR-64's amendment is accepted with D1–D8 decided and recorded in the factory's `decisions.md`.
- The factory's contract has every operation in section 6, the bundle DTO and the receipt fields.
- Both repos' docs use the words in section 2.
- A fake ADE (factory side) and a fake factory (ADE side) exercise the same operations, and a driven module's bundle
  passes the factory's bundle checks in a test.
- Phase 7's "done when" holds: a module driven in the ADE comes back, passes Gates 3 and 5 in AVEL's rooms, and gets a
  receipt that names who drove it, with a log hash the ADE can match.

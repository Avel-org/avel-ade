# AVEL ADE modes: grades, fixes and pitch

Status: **Proposed.** Written 2026-12-19. Working copy: [the Claude Doc](https://claude.ai/artifact/GRcLGEc7paG9umntKVKrK3), which the founder marks up. This file is a snapshot of it for the dev team.

## Summary

Every module gets one plan, and the three modes only change who does each step. That single change lifts all three modes; the rest is a short list of fixes per mode, not new agent features.

| Mode         | Who writes the code            | Grade now | Target | Biggest gap today                           |
| ------------ | ------------------------------ | --------- | ------ | ------------------------------------------- |
| Solo         | You, with the agent guiding    | D         | A      | The agent does nothing visible; no plan     |
| Pair         | The agent proposes, you accept | B−        | A      | Suggestions aren't tied to a step or a test |
| Agent drives | The agent, within limits       | B+        | A      | The plan starts without your approval       |

The factory sends everything a module needs (spec, owned and protected files, tests, rules, library), so no mode has to hunt for context.

**What all three modes share:** agents only change the module's owned files; protected files are read-only; agents can't reach the factory; everything goes in the log; only the person runs the final pre-flight and hands back.

## The shared plan

The plan belongs to the module, not to a mode. Today only Agent drives has one, and it starts running without asking.

1. **It comes from the work order.** The spec, owned and protected files, tests, rules and library are all in it.
2. **The plan is a list of steps.** Each step names the files it touches and the test it should turn green.
3. **You approve it before any code changes.** You can edit, reorder or delete steps first.
4. **The mode decides who does each step.** You can switch modes halfway; the plan and its progress stay.
5. **A step ticks off when its test passes,** not when anyone says it's done.
6. **When every step is green,** the desk says so and points to pre-flight. Only you hand back.

The plan's progress can feed the handover note: green steps are what was checked; steps with no test are what wasn't.

## Solo: you write it, the agent guides

**Grade now: D.** Solo is "agent off". The pill says the agent is watching, but nothing it sees reaches you.

- **Guide panel.** For the current plan step, the agent shows the code beside the editor, read-only. You pick how much: a hint, an outline or the full code. You type it or paste it.
- **Unstuck, two ways.** When a test fails or you're stuck:
  - _Show me where_: it jumps to the file and line causing it, with one sentence on why.
  - _Show me the fix_: it puts the solution in the guide panel.
- **The plan as your checklist.** Steps tick as their tests go green.
- **The agent never edits files.** Everything goes through your hands.
- **No credit tracking.** Pasting from the guide is just pasting; the receipt records the module's mode, not who typed each line.

**Pitch:** "Write it yourself. Never get stuck."

## Pair: the agent proposes, you decide

**Grade now: B−.** The suggestion bar, old/new toggle, Accept and Reject, and the advisor's review work. Each suggestion arrives without context, and the next one is a surprise.

- **Every suggestion names its step and test.** For example: "Step 3 · makes window.spec.ts:12 pass."
- **Edit before accept.**
- **A visible queue.** "2 more for this step."
- **Tests rerun on accept,** with the result on the bar.
- **Nothing reaches disk without your yes.** You can still type at any time.

**Pitch:** "Every line is your call."

## Agent drives: hand it off, step in when it matters

**Grade now: B+.** The plan's switches, the decision stop with a second yes, and pause or take over are solid. The plan starts the moment you switch.

- **Approve the plan before it runs.** The biggest fix.
- **Changes grouped by step.**
- **The advisor checks each finished step,** not only the end.
- **A time budget per step.** If a step overruns, the agent stops and asks.
- **It stops for anything one-way** (a new dependency, a deleted file, a boundary) and waits for your decision.
- **When it finishes:** "Plan done, tests green, run pre-flight." It never hands back by itself.

**Pitch:** "Hand it off. You're only called for what matters."

**Switching rules:** going to Solo pauses the agent; going to Agent drives starts by showing the plan; every switch is logged (the lease records the mode).

## Multi-agent: one module per agent

- **Inside a module (built):** one driver, and at most one advisor who reviews but never edits.
- **Across modules (to build):** hold several modules at once, each with its own driver.
  - **Fleet view:** every module you hold, its agent's mood, its plan progress and whether it needs you, with one key to jump there.
  - **Desktop notifications** when something needs you and the app isn't in front.
- **Delegation** means handing a module to an agent: Agent drives.

**Left out on purpose:** two drivers in one module; agents that start or control other agents through an API; more than one advisor, chains of agents, scheduled runs; building for sub-agents inside a tool (show them in the run line if the tool reports them).

## Build order

1. The shared plan.
2. Solo's guide panel and Unstuck.
3. Agent drives: plan approval, changes grouped by step, advisor checks per step, step budgets.
4. Pair: step and test on each suggestion, edit before accept, the queue, tests rerun on accept.
5. Fleet view and desktop notifications.
6. Write the mode definitions into `dev-guide.md` and `frontend-modules.md`.

## Open questions

- [ ] Does the factory send the plan's steps in the work order, or only the spec and tests?
- [ ] Can a step without a test be in the plan, and how does it tick off?
- [ ] Default time budget per step in Agent drives?
- [ ] How many modules can one builder hold at once?

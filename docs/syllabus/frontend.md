# Syllabus: the desktop app (frontend), module by module

**Status: Proposed, Dec 19 2026.** For junior developers working on the UI. It doesn't replace
[`frontend-modules.md`](../frontend-modules.md) (what each module is) or
[`dev-guide.md`](../dev-guide.md) (why the system is built the way it is). It adds the senior view: **why** each
module exists, **how to approach** working on it, and **what will go wrong** so you test for it first.

## How to use this syllabus

- Do **Lesson 0** before touching any feature. Every other lesson assumes it.
- Then take the lesson for the feature you're assigned. Read its **Read first** list, run the app on the states it
  names (`?demo=…`), and write tests for its **Expected failures** before changing behaviour.
- A change is finished when its **Done when** list is true, `npm run check` passes, `npx prettier --check .` is clean,
  and you've looked at screenshots in Signal dark and light.
- When something breaks that isn't on a list, add it here with the fix, in the same pull request.

## The six rules behind every lesson

1. **Build from `components/ui`.** No raw `<button>`, `<input>`, `<textarea>` or `<table>` in a feature; no hand-typed
   text sizes. `primitives.test.ts` enforces it.
2. **Features don't import features.** Shared code goes in `components/`, `lib/` or `contract/`.
   `structure.test.ts` enforces it.
3. **Amber means "needs you", nowhere else.** `accent.test.ts` enforces it.
4. **Motion comes from the motion tokens.** No raw durations, no pulsing. `motion.test.ts` enforces it.
5. **The app never says "verified"** unless a factory receipt checked on this device says so. Local pre-flight is
   never verified.
6. **The UI shows what the engine says.** It never invents state the log doesn't have. Today that's demo data; later
   it's the engine.

## Build order

The lessons below are grouped by module, for learning. The **build** follows `frontend-modules.md` §9, and the
engine has to keep pace: each frontend step needs the backend steps named here (see the
[backend syllabus](backend.md)).

| Step | Build                             | Status                                  | Lessons     | Needs from the backend                                |
| ---- | --------------------------------- | --------------------------------------- | ----------- | ----------------------------------------------------- |
| 1    | Every screen on demo data         | **Done**                                | 0–10        | nothing                                               |
| 2    | Tauri shell                       | **Done** (development, stand-in engine) | 12          | an engine binary to start (backend Lesson 0 onward)   |
| 3    | Engine client and live events     | Not started                             | 11          | the engine API and `session.subscribe` (Lessons 2, 6) |
| 4    | Start screens on the engine       | Not started                             | 2, 11       | auth and factory (Lessons 10, 11)                     |
| 5    | Desk, editor, agent on the engine | Not started                             | 3, 4, 5, 11 | workspace, fence, agents, approvals, checks (4–9)     |
| 6    | Settings on the engine            | Not started                             | 7, 11       | settings, agents, auth (3, 7, 11)                     |
| 7    | Remove `src/demo` from the app    | Not started                             | 11          | handback and receipts (12, 13)                        |

Two things this means in practice: the Tauri shell (Lesson 12) is built second, not last; and Lesson 11 (moving off
demo data) is done once per feature, as each backend module lands.

## Lesson map

| #   | Lesson                                      | Code                                                                  |
| --- | ------------------------------------------- | --------------------------------------------------------------------- |
| 0   | Foundations: tokens, primitives, rule tests | `src/styles/app.css`, `src/components/ui`, `src/lib`, `src/*.test.ts` |
| 1   | The presence and characters                 | `components/presence.tsx`, `components/brand`                         |
| 2   | start                                       | `features/start`                                                      |
| 3   | desk                                        | `features/desk`                                                       |
| 4   | editor                                      | `features/editor`                                                     |
| 5   | agent                                       | `features/agent`                                                      |
| 6   | handback                                    | `features/handback`                                                   |
| 7   | settings                                    | `features/settings`                                                   |
| 8   | lease                                       | `features/lease`                                                      |
| 9   | backdrop and themes                         | `features/glass`, `features/themes`                                   |
| 10  | The contract                                | `src/contract`                                                        |
| 11  | Moving off demo data                        | `src/demo` → `src/engine`                                             |
| 12  | The Tauri shell                             | `src-tauri` (to come)                                                 |

---

## Lesson 0. Foundations: tokens, primitives and the rule tests

**What it is.** The design tokens (colour, type scale, heights, motion, depth) in `app.css`; the primitives in
`components/ui`; `cn()` in `lib/utils.ts`; and the rule tests in `src/`.

**Why it's needed.** Polish comes from the parts screens are made of, not from styling each screen. Get the parts
right once and every screen improves; skip them and every screen drifts.

**Read first.** `frontend-modules.md` §4 (rules); the same section's design system: tokens, the accent rule, transitions and primitives; `src/styles/app.css` (the
`@theme inline` block).

**Approach.**

1. Learn the scales: text `label` 11 (uppercase mono only), `xs` 12 (the smallest size for words), `ui` 13, `sm` 14;
   control heights 28, 32, 36 (`size` on Button, Input and Select).
2. Before building anything, look for the primitive: Button, Input, Textarea, Select, Choice, RowButton, Field, Well,
   Meter, Table, Alert, EmptyState, Kbd, Keycap, Lcd.
3. Missing a primitive? Add it to `components/ui` with its tokens, use it in a feature (knip flags unused exports), and
   document it in `frontend-modules.md`.
4. Run the rule tests often: `npx vitest run src/*.test.ts`.

**Expected failures.**

| What goes wrong                                           | Why                                                              | Catch it with                                       |
| --------------------------------------------------------- | ---------------------------------------------------------------- | --------------------------------------------------- |
| A `text-ui` in a className silently drops the text colour | Without our config, tailwind-merge reads custom sizes as colours | `cn()` is configured; `lib/utils.test.ts`           |
| A button wrapped in `asChild` crashes                     | A Slot needs exactly one child; extra spinner elements break it  | Button renders children alone with `asChild`; tests |
| A new raw `<button>` sneaks into a feature                | It's quicker than finding the primitive                          | `primitives.test.ts`                                |
| Amber used for decoration                                 | It looks nice                                                    | `accent.test.ts`                                    |
| A transition with a raw `200ms`                           | Copied from somewhere                                            | `motion.test.ts`                                    |
| A new primitive nobody uses                               | Built "for later"                                                | knip                                                |
| Text below 12px for words                                 | Squeezing a layout                                               | `primitives.test.ts` refuses typed sizes; review    |

**Done when.** You can name the primitive for any control on the desk, and the rule tests pass on your branch.

---

## Lesson 1. The presence and agent characters

**What it is.** How AVEL shows what an agent is doing: the A for large spots, the LED ring for small ones, the pill in
words, and each agent's character with its mood.

**Why it's needed.** People glance, they don't read. One look should say whether an agent is idle, working, waiting
on you, done or paused, and every drawing must say the same thing.

**Read first.** `frontend-modules.md` → The presence and Agent characters; `features/agent/presence.ts` (`presenceOf`).

**Approach.** State comes from `presenceOf()` only. Drawings are `aria-hidden`; the pill (an `output`) carries the
words. Motion is CSS under the Motion setting.

**Expected failures.**

| What goes wrong                                 | Why                                                              | Catch it with                                                 |
| ----------------------------------------------- | ---------------------------------------------------------------- | ------------------------------------------------------------- |
| The A, the ring and the pill disagree           | One of them computes its own state                               | Everything reads `presenceOf()`; a test per state             |
| A screen reader announces every animation frame | The drawing isn't hidden, or the pill re-renders text constantly | `aria-hidden` drawings; the pill changes only on state change |
| A local pass looks like a verification          | The ringed tick used for pre-flight                              | The ring is only for a checked factory receipt                |
| Motion keeps running in Still or reduced motion | An animation outside the motion tokens                           | `motion.test.ts`; a screenshot with reduced motion            |
| An agent's character uses amber                 | A new colour added to the list                                   | The colour list excludes amber; a test                        |

**Done when.** Each of the five states looks and reads the same in the A, the ring, the pill and the character.

---

## Lesson 2. start

**What it is.** Everything before the desk: welcome, sign in, the agent scan, Missions, take a module, receipts, and
the practice mission.

**Why it's needed.** It's the first impression and the first-run path. A new builder who gets lost here never reaches
the desk.

**Read first.** `frontend-modules.md` → start; `?demo=empty`, `?demo=loading`, `?demo=error` on `/`.

**Approach.** Each screen has its loading, empty and error state, made from `EmptyState` and `Alert`. Large empty
screens carry the A and one sentence that says what the thing is. The practice mission keeps its banner and never
sends anything.

**Expected failures.**

| What goes wrong                              | Why                                             | Catch it with                                       |
| -------------------------------------------- | ----------------------------------------------- | --------------------------------------------------- |
| First-run screens show again on every start  | The "seen" flags aren't kept, or storage throws | Wrap storage in try/catch; a flow test              |
| Missions shows a blank page while loading    | No loading state                                | `?demo=loading` placeholders shaped like the list   |
| An error says nothing useful                 | A generic "Something went wrong"                | Say what's safe and offer Try again (`?demo=error`) |
| The practice mission looks like real work    | Banner removed or hand-back allowed to send     | A flow test that practice ends with no receipt      |
| The agent scan reads another tool's sign-ins | Trying to show more detail                      | The scan asks only for versions; code review rule   |

**Done when.** Each start screen works in its normal, loading, empty and error states, with flow tests.

---

## Lesson 3. desk

**What it is.** The shell around one module: layout, top bar, workspace sidebar, status bar, the command palette,
banners, the YOU lamp and the Needs you drawer.

**Why it's needed.** It's where builders spend their day. Every other desk feature lives inside it, and its banners
are how the app says the lease is lost, the device is offline or recovery is under way.

**Read first.** `frontend-modules.md` → desk; every `?demo=` desk state (`lease-lost`, `offline`, `update`, `chain`,
`recovering`, `no-agents`, `loading`, `agent-failed`, `preflight-error`).

**Approach.** The palette runs the same function as each button, never a copy. Banners can't be dismissed; they go
when the state does. Under 1100px the side panels float over the editor, one at a time.

**Expected failures.**

| What goes wrong                                 | Why                                       | Catch it with                                           |
| ----------------------------------------------- | ----------------------------------------- | ------------------------------------------------------- |
| The palette and the button do different things  | The palette got its own copy of the logic | Both call one function; `flows.test.tsx`                |
| A shortcut fights Monaco's                      | Both listen for the same keys             | Check Monaco's bindings; a test with the editor focused |
| A banner is dismissed while the problem remains | A close button was added                  | No close on state banners; a flow test                  |
| The YOU lamp lights for nothing                 | It counts closed items                    | It reads only "needs you" items; a test                 |
| The layout breaks on a narrow window            | A fixed width                             | Screenshots at 1024 and 900 wide                        |
| Focus is lost after closing a sheet             | Focus not returned to the trigger         | Radix handles it; a keyboard test                       |

**Done when.** Every desk `?demo=` state shows correctly; the palette and buttons share code; narrow windows work.

---

## Lesson 4. editor

**What it is.** Monaco and the output panel: Terminal, Changes, Problems, Tests, Pre-flight and Log.

**Why it's needed.** It's where the code is read and changed, and where pre-flight explains itself. Protected files
must look and behave read-only here, or builders try to edit tests.

**Read first.** `frontend-modules.md` → editor; `features/editor/code-view.tsx`.

**Approach.** Protected files open read-only and are marked in the tree. "Couldn't run" is its own pre-flight state,
not a fail. A commit reads as on the branch only after `code.synced`.

**Expected failures.**

| What goes wrong                           | Why                                     | Catch it with                                        |
| ----------------------------------------- | --------------------------------------- | ---------------------------------------------------- |
| Memory grows as files are opened          | Monaco models aren't disposed           | Dispose models on close; watch the heap in dev tools |
| A protected file can be edited            | Read-only set on the tab, not the model | A test that typing into a locked file does nothing   |
| Pre-flight "passed" shown on changed code | Stale state not shown                   | Show stale after any edit; a flow test               |
| The terminal output floods the page       | Thousands of lines rendered at once     | Virtualize or cap the lines shown                    |
| A commit shown as synced before it is     | UI marks it on click                    | Wait for `code.synced`                               |

**Done when.** All six tabs work on demo data; locked files can't be edited; stale pre-flight is shown.

---

## Lesson 5. agent

**What it is.** The agent pane: driver and advisor tabs, the plan, the keypad picker, the composer, the boundary card,
and the second yes on a one-way choice.

**Why it's needed.** It's how a person works with an agent without losing control. The modes (Solo, Pair, Agent
drives) live mostly here.

**Read first.** `frontend-modules.md` → agent; [`modes.md`](../modes.md) (the planned shared plan and mode changes).

**Approach.** One driver, at most one advisor who never edits. A one-way choice asks once more in the app. Models and
effort list only what the agent's own tool offers.

**Expected failures.**

| What goes wrong                                     | Why                                             | Catch it with                                        |
| --------------------------------------------------- | ----------------------------------------------- | ---------------------------------------------------- |
| The second yes can be skipped                       | Enter submits the first dialog straight through | A keyboard flow test on the one-way choice           |
| The advisor shows an edit button                    | Copied from the driver tab                      | A test that the advisor tab has no write actions     |
| The plan says "done" when a step's test didn't pass | Ticking on the agent's word                     | Steps tick from test results (see modes.md)          |
| The composer sends twice                            | Enter and click both fire                       | A double-send test                                   |
| A model is offered that the tool doesn't support    | A hard-coded model list                         | Lists come from the agent's own tool (`agents.tune`) |

**Done when.** Every mode works on demo data; the second yes, advisor read-only and double-send tests pass.

---

## Lesson 6. handback

**What it is.** The hand-back sheet (what gets sent, the handover note, two-step confirm, the factory's stages) and
the receipt ticket.

**Why it's needed.** It's the moment work leaves the builder. Nothing may be sent without a clear confirm, and the
receipt must never look checked when it isn't.

**Read first.** `frontend-modules.md` → handback; `src/contract/factory.ts` (`HandBackBundle`).

**Approach.** Nothing is sent until the person confirms. The handover note locks at confirm; the agent's lines can't be
removed. The ticket's check runs on this device with the factory's public key; the demo signer never ships.

**Expected failures.**

| What goes wrong                                | Why                                             | Catch it with                                   |
| ---------------------------------------------- | ----------------------------------------------- | ----------------------------------------------- |
| Sent with one click                            | The confirm step skipped on a fast double click | A flow test with two quick clicks               |
| The agent's "not checked" line can be deleted  | A remove button added to every line             | `flows.test.tsx` covers it                      |
| The ticket shows CHECKED for a changed receipt | Only the signature checked                      | Receipt tests: changed field, wrong key → VOID  |
| The demo signer ships in a build               | Imported outside the demo                       | A build check that `demo-factory` isn't bundled |
| A failed send loses the bundle                 | Error state clears the sheet                    | "Nothing was sent; try again" keeps everything  |

**Done when.** Hand-back works end to end on demo data; offline fails safely; the ticket's VOID cases are tested.

---

## Lesson 7. settings

**What it is.** Appearance (theme, Motion, panels), Coding agents, This device, Shortcuts and settings.json.

**Why it's needed.** It holds two promises: no key or password field anywhere, and an agent can't be added until its
test passes.

**Read first.** `frontend-modules.md` → settings; `settings/parts.tsx` (`Group` and `Row`).

**Approach.** Every tab is built from `Group` and `Row`. Agents are added by command and tested before saving. The
Shortcuts tab is the one list of keys.

**Expected failures.**

| What goes wrong                         | Why                         | Catch it with                                             |
| --------------------------------------- | --------------------------- | --------------------------------------------------------- |
| A key or password field appears         | "Just to make setup easier" | Code review rule; a test that no input is `type=password` |
| An untested agent is saved              | Add enabled before the test | A flow test                                               |
| Headings skip levels                    | An untitled group           | axe heading-order                                         |
| Shortcuts listed in two places disagree | A copy kept in the palette  | One source for the list                                   |

**Done when.** Every tab works; axe finds no violations; no secret field exists.

---

## Lesson 8. lease

**What it is.** Asking whoever holds a module for it, from Missions and from the lost-lease banner.

**Why it's needed.** Leases keep two people or agents off the same files. Asking politely for a taken module is how
work moves without fights.

**Read first.** `frontend-modules.md` → lease.

**Approach.** A dialog built from `Field` and `Input`; the answer arrives later as a live event.

**Expected failures.**

| What goes wrong                           | Why                                    | Catch it with                     |
| ----------------------------------------- | -------------------------------------- | --------------------------------- |
| The person thinks the request was granted | The dialog closes with no "sent" state | Show "asked, waiting"             |
| Requests sent twice                       | Double submit                          | Disable while sending (`loading`) |

**Done when.** A request can be sent from both places, and its waiting state shows.

---

## Lesson 9. backdrop and themes

**What it is.** 14 themes; the backdrop (Background: Solid or Image, one image under the whole window, with Fit the
theme and your own image); the Motion setting, lamps and the start backdrop.

**Why it's needed.** Builders look at this all day. Readability must hold on every image and theme, which is why the
overlay over the image is solved, not chosen by eye.

**Read first.** `frontend-modules.md` → glass and themes; `src/features/glass/glass.ts` (the idea and the constants),
`contrast.ts` (the solver), `use-glass.ts` (`needFor`, `lookFor`, `fitTheme`).

**Approach.** A theme is a few colours and one picture. One overlay of the theme's background sits on the image; its
strength is the weakest at which body text keeps 7:1 and every other text colour 4.5:1 over the image's brightest and
darkest parts, toning the image first when that lets the overlay be weaker. The built-in images are solved ahead of
time (`npm run glass`; a test fails when the table is stale); your own image is measured on the device by the same
solver. Panels don't paint: lines, keys and wells are the text colour at low alpha. The strength slider stops where the
solver says. Light and dark are one tone each; parts stand out by hairline and shadow, not a second grey.

**Expected failures.**

| What goes wrong                             | Why                                                 | Catch it with                                         |
| ------------------------------------------- | --------------------------------------------------- | ----------------------------------------------------- |
| Text unreadable on one image                | A new image or colour added without rebuilding      | The backdrop table test; screenshots per image        |
| A colour in the solver differs from the CSS | `OWN_INKS` or `TEXT_COLOURS` not updated with it    | `glass.test.ts` compares them with `app.css`          |
| A panel paints over the image               | A solid `bg-*` on a surface instead of a text alpha | Screenshots with the image on; the backdrop CSS rules |
| Fit picks High contrast                     | The lowest overlay wins without the exclusion       | `glass.test.ts`                                       |
| Code colours fail contrast                  | A syntax colour picked by eye                       | Each `--syn-*` at least 4.5:1; the solver's inks      |
| A lamp pulses                               | An animation added for attention                    | No pulse anywhere; `motion.test.ts`                   |
| A brand mark used as decoration             | Provider icons used outside naming the tool         | Marks only name the tool or model                     |

**Done when.** Every theme passes the backdrop table test and contrast checks; the solved colours equal `app.css`;
screenshots look right with the image on and off.

------------------------------------------- | -------------------------------------------------- | ----------------------------------------------- |
| Text unreadable on one wallpaper | A new wallpaper added without rebuilding the table | The glass table test; screenshots per wallpaper |
| Code colours fail contrast in a light theme | A syntax colour picked by eye | Each `--syn-*` at least 4.5:1; a contrast check |
| A lamp pulses | An animation added for attention | No pulse anywhere; `motion.test.ts` |
| A brand mark used as decoration | Provider icons used outside naming the tool | Marks only name the tool or model |

**Done when.** Every theme passes the glass table test and contrast checks; screenshots look right.

---

## Lesson 10. The contract

**What it is.** `src/contract`: the factory contract's shapes (2.0.0) and the alignment map from features to factory
modules.

**Why it's needed.** It keeps the app and the factory talking about the same things with the same words. When the
contract changes, the alignment test says what in the app must change too.

**Read first.** `factory-alignment.md`; `src/contract/factory.ts`, `alignment.ts`; `src/alignment.test.ts`.

**Approach.** Shared shapes live only in `src/contract`. Demo data uses `satisfies` against them. Each new feature that
faces the factory gets a row in the alignment map.

**Expected failures.**

| What goes wrong                           | Why                   | Catch it with                       |
| ----------------------------------------- | --------------------- | ----------------------------------- |
| A shape is copied into a feature          | Faster than importing | `alignment.test.ts`                 |
| A new factory-facing feature isn't mapped | Forgotten             | `alignment.test.ts`                 |
| "verified" appears in a new file          | Copied wording        | The allowlist in the alignment test |

**Done when.** The alignment test passes with your feature mapped.

---

## Lesson 11. Moving off demo data

**What it is.** Replacing `src/demo` with the engine client, one feature at a time.

**Why it's needed.** It's how the app becomes real. Done carelessly, it's also how bugs and half-states slip in.

**Read first.** `frontend-modules.md` §7; `backend-modules.md` §6.

**Approach.** One typed client in `src/engine/`; TanStack Query for reads and mutations; live events reduced by type;
one feature at a time behind the same props; `?demo=` states become fixtures for the fake engine.

**Expected failures.**

| What goes wrong                              | Why                                             | Catch it with                                     |
| -------------------------------------------- | ----------------------------------------------- | ------------------------------------------------- |
| The UI invents state the engine doesn't have | Optimistic updates that never reconcile         | Reduce from events; refetch on `STALE_VERSION`    |
| Two sources of truth during the move         | Half a feature on demo data, half on the engine | Move a whole feature at once                      |
| Errors shown as raw text                     | The error shape isn't mapped                    | `retryable` → Try again; `LEASE_EXPIRED` → banner |
| Missed live events after a reconnect         | Subscribing from "now"                          | Resume from the last `seq`                        |

**Done when.** A feature runs on the fake engine with its tests, and its demo data is only in fixtures.

---

## Lesson 12. The Tauri shell

**What it is.** The thin Rust shell: the window, the keychain, and starting the engine.

**Why it's needed.** It turns the web UI into a desktop app and holds the token safely, so the engine never writes it to
disk.

**Read first.** `backend-modules.md` §1 and auth; `frontend-modules.md` §9 step 2.

**Approach.** Keep Rust thin: start the engine, pass the token on stdin and the port and token to the UI, nothing more.
Windows first.

**Expected failures.**

| What goes wrong                                  | Why                                    | Catch it with                                   |
| ------------------------------------------------ | -------------------------------------- | ----------------------------------------------- |
| The engine keeps running after the window closes | The sidecar isn't stopped              | Stop it on exit; a test that no process remains |
| The token appears in a command line              | Passed as an argument instead of stdin | Pass on stdin only                              |
| Logic creeps into Rust                           | "Just this one thing"                  | Review rule: features go in the engine          |

**Done when.** The app runs as a Windows app and the UI reaches the engine with the port and token the shell gave it.

---

## What's next after these lessons

The product work in [`modes.md`](../modes.md): the shared plan for every mode, Solo's guide panel, plan approval in Agent
drives, Pair's step links, and the fleet view. Each will get its own lesson here when it's built.

# Frontend: the app, module by module

**Status: Proposed, Dec 17 2026.** This is the frontend's half of [`backend-modules.md`](backend-modules.md): how the
React app is built, what each feature module owns, which engine calls it will use, and the order to finish it in.
Tables and events are in [`data-model.md`](data-model.md). Everything today runs on demo data; nothing here is a
promise about the engine's timing.

## 1. What the frontend is

A thin client (CR-64 rule 7). It shows what the engine says and sends what the person does. It decides nothing that
matters: it never marks anything verified, never signs, never sees hidden test content, keeps no secret, and sends no
telemetry. When the engine exists, every piece of state below comes from an engine call or a live event; today it
comes from `src/demo`.

```mermaid
flowchart LR
  subgraph App["React app (this repo)"]
    Routes["routes/ (thin: params, search, guards)"]
    Features["features/ (screens and their state)"]
    Shared["components/ · lib/ (no feature imports)"]
    Demo["demo/ (today's only data source)"]
    Client["engine/ (later: typed client + live events)"]
  end
  Engine["Engine (sidecar, engine API on 127.0.0.1)"]
  Routes --> Features --> Shared
  Features -. today .-> Demo
  Features -. later .-> Client
  Client <-- "oRPC calls · session.subscribe" --> Engine
```

## 2. Stack

Every version is pinned exact in `package.json`; `overrides` pins `dompurify`. `npm ci` must report 0 vulnerabilities.

| Part           | Choice                                                                   | Why                                                                      |
| -------------- | ------------------------------------------------------------------------ | ------------------------------------------------------------------------ |
| Build          | Vite 8, `@vitejs/plugin-react`                                           | Fast dev server; the Tauri shell loads the built files                   |
| UI             | React 19, TypeScript 7                                                   | The same language as the engine and the factory                          |
| Routing        | TanStack Router 1.171, file routes (`src/routes`), generated route tree  | Typed params and search; state worth sharing lives in the URL            |
| Styling        | Tailwind 4, CSS-first (`src/styles/app.css`), `tw-animate-css`           | Tokens in one file; themes are CSS variables, not components             |
| Components     | shadcn (new-york) on the unified `radix-ui` package, `cmdk`, `lucide`    | Accessible primitives we own and can read; one icon family               |
| Editor         | Monaco 0.58 through `@monaco-editor/react`, bundled locally              | The same editor people know; no CDN                                      |
| Fonts          | Geist and Geist Mono (`@fontsource-variable`)                            | Bundled; no network at runtime                                           |
| Signal accent  | `border-beam` 1.4.1                                                      | The beam on a state's edge in the Signal themes only (section 4, Motion) |
| Provider marks | `@lobehub/icons-static-svg` 1.107.0 (MIT)                                | The tools' and models' real marks, in colour (`provider-icon.tsx`)       |
| Tests          | Vitest 5, Testing Library, jsdom                                         | Tests next to the code, rendering the real routes                        |
| Lint, format   | oxlint (with jsx-a11y), Prettier with the Tailwind plugin                | Fast; class order settled by a tool, not review                          |
| Desktop shell  | Tauri 2.13 (`src-tauri/`, Rust, MSVC), WebView2; `keyring` for the token | A small app on the system's webview; Rust stays thin (section 9, step 2) |
| Later          | an oRPC client from `packages/engine-contract`, TanStack Query for calls | The factory's app uses the same pair, so people can move between repos   |

## 3. Repo layout (today)

The folder map is in the [README](../README.md#layout); the boundaries between folders are in section 4 below.

**The desktop shell** (`src-tauri/`, Proposed, built Dec 19 for development) does only what the shell is for: it opens
the window, reads the factory token from Windows Credential Manager, starts the engine, and hands the engine's port and
a per-launch token to the UI. Its contract with the engine:

- the shell writes one JSON line on the engine's stdin, `{ apiToken, factoryToken }`; tokens never go on the command
  line or in the environment;
- the engine listens on 127.0.0.1 only and prints one line, `{ port }`;
- the engine answers only with the per-launch token, and exits when its stdin closes. On exit the shell closes stdin,
  then kills the engine if it's still there, so no process is left behind.

The UI asks the shell once (`engine_info`, in `src/engine/connection.ts`) and keeps the token in memory only. It calls
the engine through `src/engine/client.ts`, an oRPC client typed from `@avel/engine-contract`, and checks on connect that
the engine serves the contract it was built against. A failed call is read by `src/engine/errors.ts`: the UI decides
on its `code` and offers Try again only when `retryable` says so, never on the message. Development runs the engine
from source (`engine/src/main.ts --dev`).

The desk follows the engine's current session live (`src/engine/live.ts`, through `useDesk().live`): the log from its
first event, then each new one, folded in by type and in batches (one render per batch, so a long log replays
quickly). It asks which session is open every few seconds, so one that opens or changes later is picked up, and an
engine still starting is asked again. Payloads are read defensively until each type's schema joins the
contract. It stops only when the engine answers with a contract code that says retrying can't help; anything else is
the connection. A dropped stream resubscribes from the event after the last one received, so nothing is missed or repeated,
and each event's `prev` is checked against the one before. So far the Log tab reads it; the rest of the desk moves over
as the engine's write routes land. `src/test/fake-engine.ts` serves the real contract for tests. A release build runs the engine's own executable from beside the app's, so the installer waits for the engine.

## 4. Rules every module follows

**Files.** A feature is a folder of components, each file one screen or part, with its test beside it. Leave a file
out when it would be empty.

| File                    | Holds                                                                                            |
| ----------------------- | ------------------------------------------------------------------------------------------------ |
| `<screen>.tsx`          | One screen or part. Its default state and the demo it reads, until the engine client replaces it |
| `<feature>-context.tsx` | Shared state for the feature, when more than one part needs it (only `desk` has one today)       |
| `<thing>.ts`            | Pure logic with no React: rules, mapping, formatting (`fix.ts`, `preflight.ts`, `proof.ts`)      |
| `<feature>.test.tsx`    | Tests next to the code, through `renderApp`                                                      |

**Boundaries** (checked by `src/structure.test.ts`):

1. `components/`, `lib/` and `demo/` never import a feature.
2. Other features reach the desk only through `features/desk/desk-context.tsx`.
3. Route files hold no UI beyond calling one feature component.
4. Only `start/device.ts` knows how "signed in" is stored. Only `glass/` reads the backdrop table. Only `themes/` writes
   `data-theme`.

**State.** Choose the smallest home:

| Where           | For                                                                                              |
| --------------- | ------------------------------------------------------------------------------------------------ |
| The URL         | What a link should reopen: `?mode=`, `?demo=`, the mission and module                            |
| `useDesk()`     | What several parts of the desk share: open files, output tab, sheets, roles, commit, runs        |
| Component state | What one part needs: a form's text, a menu, a step in a short flow                               |
| `localStorage`  | Per-device look only: theme, background, layout. Wrapped in try/catch; moves to `settings` later |

Never keep a secret, a token or hidden-test content anywhere in the app.

**Data.** Today every screen reads `src/demo`. One fact lives in one place (the fix's lines in `editor/fix.ts`, the
modules in `demo/start.ts`). When the engine arrives, types come from `engine-contract`; no wire type is written by
hand. Values that change shown as numbers use tabular figures.

**Design system.**

- **Tokens only.** Colours, depth and radii come from `app.css` variables (`bg-card`, `shadow-raised`, `text-foreground-2`).
  No hex in components, except the receipt's paper inks, which don't follow the theme on purpose.
- **The accent rule.** The needs colour (`ring-needs`, `variant="needs"`, `text-needs-foreground`) means "waiting on
  you" and nothing else. `src/accent.test.ts` lists every file allowed to use it, with the reason.
- **Backdrop.** With Background: Image, one image lies under the whole window, under one overlay of the theme's
  background whose strength is solved so body text keeps 7:1 and every other text colour 4.5:1. Panels don't paint:
  their lines, keys, wells, hover and selection are the text colour at low alpha. Menus, popovers, sheets and the
  palette stay solid. A surface marks itself with `data-glass-surface`; never give it its own opacity or colour.
  Run `npm run glass` after changing any theme, image, text or code colour, or backdrop constant.
- **Hairlines** (after Warp). A line only where an edge does work: a dock's edge against the code, above the composer,
  the editor/output split, a sheet's header and footer. No lines between rows, under tab strips or around footers:
  group with space or a faint tint. Lines are `border-line-row`, never `border-border`. `src/hairlines.test.ts` holds
  each file to its count.
- **Theme hooks.** Themes style through attributes, not class names: `data-slot` (`panel`, `panel-header`, `lcd`, `led`,
  `badge`, `input`), `data-variant` on buttons, `data-role="send"`, `data-state` on LEDs.
- **Primitives.** Features are built from `components/ui`, never from raw controls: `Button` (with `loading`, and the
  `inline` size for a link or a word in a bar), `Input`, `Textarea` (`well` or `bare`), `Select`, `Choice` (a radio
  that looks like a key, a card or a row), `RowButton` (a whole row that does one thing), `Field` (label, control,
  hint), `Well` (the one recessed surface), `Meter`, `Table` with `TableHeaderRow` and `TableHead`, `Alert` (what stops
  the work, `role="alert"`) and `EmptyState`, `Kbd` and `Keycap`, and `Lcd` in `instruments.tsx`. Controls share one
  height scale: sm 28, default 32, lg 36 (`Button`, `Input` and `Select` take the same `size`), so a field and its
  button line up. `src/primitives.test.ts` fails on a raw `<button>`, `<input>`, `<textarea>` or `<table>` in a feature
  and lists the three that are their own kind (the Rocker, the warning lights and terminal prompt, the keypad's
  "set up" key). `cn()` knows the two custom sizes, so a `text-ui` in a className replaces a size
  and never a colour.
- **Typography** (the `better-typography` skill): Geist for UI, Geist Mono for code and readouts; one scale:
  `text-label` 11px (uppercase mono labels only), `text-xs` 12px (the smallest size for words), `text-ui` 13px (dense
  body: panels, tables, rows), `text-sm` 14px (body) and up. No size typed by hand; unitless line heights; headings `text-wrap: balance`, paragraphs `pretty`; uppercase
  labels `0.06em`; curly quotes, apostrophes and the ellipsis character in every rendered string.
- **Alignment** (the `alignment` skill): spacing on the 4px scale; a surface's padding is never smaller than the gap
  inside it; 2px less padding on an icon's side of a button; text in one row on one baseline; boxes on whole pixels.
- **Motion.** One meaning per motion. The Signal beam (the `beam-glow-states` skill) marks `waiting` (a decision),
  `working` (pre-flight running) and `focus` (the composer), one dominant beam per view, never the only cue, and off
  under reduced motion and in every other theme. Use `components/beam.tsx`, never `border-beam` directly.
- **Transitions.** One set of timings, the tokens at the top of `app.css`: `--motion-quick` 120 ms (hover, press, a
  pill's words, a popover), `--motion-move` 200 ms (a panel, sheet, dialog, page or notice arriving), `--motion-exit`
  140 ms (anything leaving: about two-thirds of move), with a decelerating curve for arrivals and an accelerating one
  for exits. Tailwind's default transition uses them; `motion-enter`, `motion-enter-quick` and `motion-exit` time
  tw-animate's `animate-in` and `animate-out`. A part that mounts and unmounts (the side panels, the output pane) uses
  `useEnterExit()` and `enterExitClass()` from `lib/motion.ts`, which keep it on screen while it leaves; docked panels
  travel 12 px, floating ones come from their edge. Pages fade in (`routes/__root.tsx`); notices slide down; collapsible
  content fades rather than growing. Nothing pulses. `src/motion.test.ts` keeps raw timings out of components; the
  one-time moments (the welcome's assembly, the blueprint, the stamp, the skeleton sheen, Signal's light) are named
  there and in `app.css`.

**Accessibility.** Every control has a visible or programmatic name; icon buttons have `aria-label`. Live results use
`aria-live="polite"` or `role="status"`; what stops the work uses `role="alert"`. Dialogs trap focus and Cancel comes
first. Keyboard reaches everything; Ctrl+K reaches every command. `prefers-reduced-motion` stops the sweep, the breathing
row and the beam. oxlint's jsx-a11y rules run in `npm run check`.

**Copy.** Plain words, the person's point of view, one idea per line. Never "verified" from the ADE: only a receipt says
that. Say what will happen before it happens, and what can't be undone.

## 5. The modules

Each block: what it's for, its screens, the engine calls it will use (from `backend-modules.md`), the states it must
show, and how it's tested.

### start

Everything before the desk.

- **Screens:** Welcome (`/welcome`, first launch: the A assembles), Sign in (`/sign-in`), Your coding agents
  (`/find-agents`, the first-run scan), Missions (`/`), Take a module (`/setup/$mission/$module`), Receipt
  (`/receipt/$mission/$module`).
- **First run:** welcome → sign in → the agent scan → Missions, each shown once. The scan only asks each known tool for
  its version (`agents.detect`); it never opens a tool's sign-ins. With no work, Missions offers the practice mission
  (`/missions/practice/M4`): the real desk on this device, with a banner, ending at hand back with no receipt.
- **Engine:** `auth.status`, `auth.startDeviceLogin`, `agents.detect`, `module.list`, `needsYou.list`, `module.open`, `receipt.get`,
  `receipt.check`, `lease.request`.
- **States:** signed out; waiting for approval; no work yet (`/?demo=empty`), with the practice mission; loading
  (`/?demo=loading`, placeholders the shape of the list); couldn't load (`/?demo=error`, what's safe and Try again);
  module taken by someone (ask them);
  taking a module, step by step; no receipt yet.
- **Rules:** Missions guards on sign-in today; with the engine, `auth.status` guards every route. Approving the device
  code happens on another device; "Approve (demo)" stands in for it. Large empty and waiting screens carry the A
  (see _The presence_ below) with one sentence that says what the thing is.

### desk

The shell around one module: layout, top bar (where you are, search, the docks, the next step), workspace sidebar,
the chips under the input (`desk-chips.tsx`), command palette, desk-wide banners, and `desk-context.tsx`.

- **Warp's layout:** the workspace on the left (Ctrl+B), the agent's stream in the middle with the one input at its
  foot (Ctrl+Alt+B; Option on a Mac, matched by the physical key), and the code on the right with the output panel under
  it (Ctrl+J). Ctrl+\ shows only the code; Esc leaves. There is no status bar: its parts are the chips under the input
  (who drives, who you're talking to, the branch, problems, what needs you, notices). With the agent hidden, the chips
  keep a thin bar of their own. No panel has a visible title; no lamps or characters on the desk. Each dock is resized from its edge (`components/ui/resize-handle.tsx`, the
  WAI-ARIA window splitter: drag, or Tab to it and use the arrows, Home, End and Enter). `use-layout.ts` keeps which
  docks are open and their sizes on this device, and `readLayout` keeps only values of the right kind, pulled into
  range. The top bar shows the docks as icons and one key for the next step: Run pre-flight, then Hand back once it
  passes (Hand back… stays in Ctrl+K throughout). Bars across the window carry `data-bar`; a test holds the desk to
  two (title, open files), three with the agent hidden.

- **Engine:** `session.current`, `session.subscribe` (live events), `lease.setMode`, `files.tree`.
- **States** (each visible with `?demo=`): `lease-lost`, `offline` (hand back then fails safely: nothing sent, Try
  again), `update`, `chain`, `recovering`, `no-agents`, `loading` (the desk's own shape as placeholders),
  `agent-failed` (said in the stream, with Try again and the terminal), `preflight-error` (couldn't run is not a
  fail: nothing was checked). Banners can't be dismissed; they go when the state does. The practice mission has its own
  banner.
- **Narrow windows:** under 1100 px the workspace and the agent float over the editor, one at a time (opening one
  closes the other), solid over an image; the top bar drops the project name; the chips and Missions drop their
  least-needed parts. The desktop app's smallest window is meant to be 900 × 600.
- **Screens:** the "2 need you" chip under the input (in the accent only while something here waits on you) and its
  Needs you drawer: Needs you, In progress and Closed, for this module, this mission or all (`needs.ts`,
  `needs-drawer.tsx`). The drawer only points: each item's key takes you to where you answer it.
- **Rules:** the palette runs the same function as each button, and shows only the commands with their icons: no group
  headings, key chips or placeholder (the input and an empty result are named for screen readers). The keys live in
  Settings › Shortcuts, which the palette's "Keyboard shortcuts…" opens. Past sessions open their receipts. The
  theme is chosen in Settings or the palette, not on the desk.

### editor

Monaco and the output panel.

- **Screens:** the code view with Iyo's suggestion bar (Pair), and the output tabs: Terminal (with a prompt), Changes
  (diff, commit, and the commit's sync to the module branch), Problems, Tests, Pre-flight (results marked "not verified", and the advisory holdout question), Log.
- **Engine:** `files.read`, `files.write`, `suggestion.accept`, `suggestion.reject`, `terminal.run`, `git.diff`,
  `git.commit` (then `lease.syncCommit` in the engine), `preflight.run`, `preflight.latest`, `preflight.askAdvisory`, `session.log`.
- **States:** suggestion open, accepted, rejected; pre-flight idle, running, passed, failed, stale; advisory question idle,
  running, pass, fail, none left, turned off (budget 0); nothing to commit; committed and syncing, queued while offline, on the branch.
- **Rules:** protected files (from the work order, the same list as Gate 3) are read-only and marked in the tree; an advisory question answers pass or fail for the whole set and never which test; a commit reads as on the branch only after `code.synced`.

### agent

The agent's stream (`stream.tsx`), as Warp shows an agent: one column of same-shape entries, not cards.

- **Screens:** the conversation: every entry has the same shape, an icon in the gutter, a quiet title line (title,
  note, where a result came from) and the content. Your message (a faint fill, the `›` prompt mark); the driver's reply
  (its tool's mark, its name) with its steps folded to one line ("4 steps · +2 −2", open for the dim mono lines); the
  test run and pre-flight (each tagged `local · not verified`; only the factory's rerun is signed, and each links to
  its output tab); the advisor's review (opened in place: Take it, Dismiss, Undo, Ask again); the boundary; the plan and
  its decision in Agent drives; and one quiet line saying what the driver is doing. It opens at its latest entry and
  scrolls only its own column. Under it, the input (`composer.tsx`): one line under a hairline, lined up with the
  entries, an arrow to send (Enter sends), and the chips, which never wrap (the branch drops first). The keypad (who
  drives, who advises, the model and effort) opens from the "Talking to Iyo" chip. The second yes on a one-way choice.
- **Engine:** `agents.list`, `agents.setRoles`, `agents.tune`, `run.start`, `run.pause`, `run.resume`, `run.note`, `run.takeOver`,
  `decision.answer`, `boundary.keep`, `boundary.allowRead`, `review.request`, `review.get`, `finding.take`,
  `finding.dismiss`.
- **States:** running, waiting on you, paused, passed, stopped and recovering, paused because the lease is gone, no
  agent yet, no advisor.
- **Rules:** one driver; at most one advisor, who never changes files. A one-way choice asks once more in the app.
  `presenceOf()` (`presence.ts`) is the one place the driver's state and words come from. A model or effort only lists what the agent's own tool offers (`agents.tune`).

### handback

- **Screens:** the hand-back sheet (what gets sent, the handover note, two-step confirm, the factory's stages) and the
  receipt ticket.
- **Handover note** (`handover-note.tsx`): what was checked on this device and what wasn't, written by the driver
  agent; the person adds lines of their own. The agent's lines can't be removed, so a gap it named can't be quietly
  dropped. It locks at the confirm step and goes in the bundle as `handoverNote`. Claims, not proof: nothing in it
  counts toward the verdict.
- **Engine:** `handback.preview`, `handback.confirm`, `receipt.get`, `receipt.check`.
- **States:** waiting on a passing pre-flight; confirm; sending; signed; CHECKED; VOID with the reason.
- **Rules:** nothing is sent until the person confirms. The ticket's check runs on this device with the factory's
  public key; `demo-factory.ts` is the demo's stand-in and must never ship as a real signer.

### settings

- **Screens:** Appearance (theme with its test panel, Motion: Live, Subtle or Still, and Background: Solid or
  Image), Coding agents (set up, add, test, and what agents can reach: their own account, the owned files, protected files read only, AVEL's tools, not the factory), This device (devices, sign out, revoke),
  Shortcuts (grouped: Find, Panels, Editing), settings.json (read only).
- **Layout:** every tab is built from two parts in `settings/parts.tsx`: a `Group` (an optional small heading and line,
  then its rows in one framed list) and a `Row` (label and hint on the left, the control on the right). The image, its
  strength and Fit the theme appear only once the background is Image; images are picked from thumbnails, or your own
  with Use your own image….
- **Engine:** `settings.get`, `settings.set`, `agents.add`, `agents.test`, `auth.devices`, `auth.revoke`,
  `auth.signOut`.
- **Rules:** an agent can't be added until its test passes. No key or password field anywhere: agents sign in with their
  own tools.

### lease

- **Screens:** Ask the holder for a module (a dialog, from Missions and from the lost-lease banner).
- **Engine:** `lease.request`; the answer arrives as a live event.

### glass and themes

- **Backdrop:** `glass/contrast.ts` is the solver, shared by the app and `scripts/glass/`: for each text colour it finds
  the weakest overlay of the theme's background that keeps it readable over the brightest and darkest parts of the
  image, trying the gentlest tone of the image first. `needFor()` looks the answer up for a built-in image (the table
  `npm run glass` builds; a test fails when it's stale), or solves your own image on this device, measured at 240 px
  wide. `lookFor()` turns it into the overlay in use: the image strength never goes past what the text allows, and the
  slider says so. `fitTheme()` picks the theme that shows the most of the image with its text readable, never High
  contrast; close calls go to your current light or dark, then to the background nearest the image. Paper and
  Datasheet can't reach full contrast over the bright images; Settings says so.
- **Motion:** `src/lib/motion.ts` puts the setting on `<html>` as `data-motion`. Live moves everything; Subtle stops
  what moves in the background (Signal's sweep, the breathing row, the A's idle settle and the working shuttle) and keeps
  changes of state, with panels fading in place instead of travelling; Still stops everything, as the system's reduce motion does (which always wins).
- **AVEL light and dark are one tone each**: one cool near-white (`#FAFBFC`) or one deep graphite (`#0F1216`) for the page,
  panels, keys and wells alike. Parts stand up or sink in by their hairline and shadow (`--depth-*`), never by a second
  grey; only a state (hover, selected, the current line) takes a tint. Light themes' code colours (`--syn-*`) are each at
  least 4.5:1 on the background and on the current line. Derived themes keep their own surfaces.
- **"Needs you" is a tuned violet** (`--needs`, since Dec 20): OKLCH hue 291, calmer than a stock violet so it belongs
  to the neutrals. Light: `#7559CB` for rings and lamps (5.0:1), `#5C40A8` for text (7.4:1). Dark: `#AC9AF9` (7.8:1),
  `#BBAEFC` for text (9.5:1). Every theme uses it, Signal included: it sits 100° or more from pass green, fail red and
  Claude Code's orange, and away from every theme's tint. Agent marks never use it.
- **Lamps** (`components/instruments.tsx`, drawn in app.css): a glass bead lit from inside with a soft, steady halo when
  on, recessed dark glass when off. No lamp pulses, anywhere: "needs you" is a request, not an alarm.
- **Provider and model marks** (`components/brand/provider-icon.tsx`): the real marks, in their own colours, of the
  tool an agent runs in (`ProviderIcon`: Claude Code, Codex, Gemini CLI, Qwen Code, Kimi CLI…) and of a model's maker
  (`ModelIcon`, from the model's name). From Lobe Icons (`@lobehub/icons-static-svg`, MIT); each mark stays its owner's
  trademark, used only to name the tool or model, and only the imported files are bundled. One-colour marks (OpenAI,
  Grok, Cursor) are drawn in the theme's ink.
- **Agents are shown by their tool** (`AgentMark` in `components/brand/avatar.tsx`): an agent is its name and its
  tool's mark in a small round well, nothing more: no avatar, face or character. People keep their initials
  (`PersonAvatar`), so a person and an agent never look alike.
- **The start backdrop** (`features/start/backdrop.tsx`): behind sign in, Missions, take a module and receipts, in
  themes without a background image: a dot grid fading to the edges, a blueprint of the A (its construction lines and real
  measurements) that draws itself in once in the bottom corner, and keycaps drifting in the margins. Ink at a few percent, CSS motion, still under the
  Motion setting's Subtle and Still.
- **Themes:** 14 themes. Signal dark and light are the second default: their own image (Signal Lines) turned on, a lit
  selected tab, porcelain panels in light, and the beam on states.

### The presence

How AVEL shows what the agent is doing (`components/presence.tsx`): the A and the pill, one set of states (`idle`,
`working`, `needs`, `done`, `paused`), worked out in one place (`presenceOf`):

- **The A**, AVEL's own mark assembled from its parts, for large spots (sign in, the empty Missions page, no agent yet,
  the empty Needs you drawer, the test panel). Not on the desk: there it would be decoration (Dec 19 redesign). The legs and
  crossbar are the modules and the tick is the proof: idle it rests (a small settle now and then in Live); working, the
  legs shift and the crossbar shuttles; when something needs you the crossbar slides out, leaving a gap only you can
  close, and its tick takes the accent; on a pass it locks home and the tick drops in green; paused, it comes apart and
  dims. A factory receipt checked on this device is `verified`: the same green tick with a ring stamped round it, so a
  local pass never looks like a verification.
- **The pill** says it in words, as an `output` so a change is read out once. The A is `aria-hidden`.

Both are dark instruments in every theme, like the terminal, and use only the theme's tokens. Motion follows the
Motion setting. Ideas taken from the MIOSA study (Dec 2026) and redrawn in AVEL's instrument look: the presence and its
pill, the keypad picker, the YOU lamp and its drawer, empty states that say what the thing is, the theme test panel,
the Motion setting and the Solid or Image background. Left out on purpose: a microphone that's always on, errors
laid over the work, free opacity sliders, agent brand colours, estimated costs and automatic permissions.

## 6. Every screen, and what feeds it

| Screen                      | Route or place                       | Engine calls                                                             |
| --------------------------- | ------------------------------------ | ------------------------------------------------------------------------ |
| Sign in                     | `/sign-in`                           | `auth.startDeviceLogin`, `auth.status`                                   |
| Missions, waiting on you    | `/`                                  | `module.list`, `needsYou.list`                                           |
| Ask for a taken module      | Missions, lost-lease banner          | `lease.request`                                                          |
| Take a module               | `/setup/$mission/$module`            | `module.open`                                                            |
| Receipt of a past module    | `/receipt/$mission/$module`, sidebar | `receipt.get`, `receipt.check`                                           |
| The desk, its three modes   | `/missions/$mission/$module?mode=`   | `session.current`, `session.subscribe`, `lease.setMode`                  |
| Desk states                 | `?demo=…` today; events later        | `lease.lost`, `run.interrupted`, the chain check, the factory connection |
| Code, suggestion            | editor                               | `files.read`, `files.write`, `suggestion.*`                              |
| Terminal                    | output › Terminal                    | `terminal.run`                                                           |
| Changes, commit             | output › Changes                     | `git.diff`, `git.commit`                                                 |
| Problems, tests, pre-flight | output tabs                          | `preflight.run`, `preflight.latest`                                      |
| Advisory holdout question   | output › Pre-flight                  | `preflight.askAdvisory`                                                  |
| Log                         | output › Log                         | `session.log`                                                            |
| Driver, plan, decisions     | agent stream                         | `run.*`, `decision.answer`                                               |
| Driver and advisor (keypad) | composer key, people button          | `agents.list`, `agents.setRoles`, `agents.tune`                          |
| Needs you drawer            | chips › N need you                   | `needsYou.list`, `session.subscribe`                                     |
| Review, take or dismiss     | agent stream › review block          | `review.*`, `finding.take`, `finding.dismiss`                            |
| Boundary                    | agent stream › boundary block        | `boundary.keep`, `boundary.allowRead`                                    |
| Hand back, receipt          | sheet                                | `handback.*`, `receipt.*`                                                |
| Settings                    | sheet                                | `settings.*`, `agents.add`, `agents.test`, `auth.devices`, `auth.revoke` |

## 7. Moving off demo data

The plan, when the engine's API exists (backend build order step 9):

1. **`src/engine/`** holds the client: one typed oRPC client generated from `packages/engine-contract`, made with the
   port and token the Tauri shell hands over, and one `session.subscribe` stream.
2. **Calls** go through TanStack Query: one `queryOptions` per read (`module.list`, `session.current`, `review.get`) and
   one mutation per action, each next to the feature that uses it (`features/agent/queries.ts`).
3. **Live events** are reduced into the desk's state by event type, the same types `data-model.md` lists. The UI never
   invents state the log doesn't have.
4. **Replace `src/demo` one feature at a time,** behind the same component props, so each step ships with its tests.
   `?demo=` states become fixtures for the fake engine.
5. **Errors** follow the engine's shape (`code`, `message`, `retryable`, `details`). `retryable` gets Try again;
   `STALE_VERSION` refetches; `LEASE_EXPIRED` shows the lost-lease banner.

**Demo stand-ins today**, each to be replaced by an engine call:

- "Approve (demo)" signs a device in; only Missions checks sign-in and first run (with the engine, `auth.status`
  guards every route).
- The terminal knows `git status`, `pnpm test` and `clear`. Advisory questions, commit sync and agent tests answer
  after a timer. Taking M5 opens the M4 desk.
- `handback/demo-factory.ts` signs receipts in the browser with a throwaway key, so the real check has something to
  check. It must never ship as a signer.

**Known look issues:** function names are coloured like other names (Monaco's TypeScript colouring can't tell them
apart); in Agent drives the code can show uncoloured for a moment on first load; Monaco's sticky scroll is off because
its header has no background of its own over a background image.

## 8. Testing and checks

| Check                  | What it proves                                                                                |
| ---------------------- | --------------------------------------------------------------------------------------------- |
| Flow tests per feature | Each screen's flow works through the real routes (`renderApp(url)`), as a person would use it |
| `structure.test.ts`    | The import boundaries in section 4                                                            |
| `accent.test.ts`       | The needs colour appears only where something waits on you                                    |
| `motion.test.ts`       | No raw timings: every transition uses the motion tokens                                       |
| `primitives.test.ts`   | Features use `components/ui`, not raw controls; text sizes come from the type scale           |
| `alignment.test.ts`    | Every factory-facing feature is mapped; shared shapes live only in `src/contract`             |
| Backdrop table test    | The precomputed table matches its inputs                                                      |
| `glass.test.ts`        | The pinned answer, the strength cap, Fit the theme, and the solved colours equal `app.css`    |
| `hairlines.test.ts`    | A one-sided line only where an edge does work, each file held to its count                    |
| Bar budget             | The desk has at most three bars (four with the output panel open)                             |
| oxlint (jsx-a11y)      | Names, roles and labels                                                                       |
| Alignment measurement  | `.claude/skills/alignment/measure.js` on Signal dark and light at 2x: no MEDIUM findings left |
| Screenshots            | Signal dark and light, and one other theme, for every screen a change touches                 |

The test setup pins a 1440 px window, so width queries mean the same on every machine. `proof.test.ts` checks that a
tampered copy fails; the receipt's "Try a tampered copy" shows it as VOID on screen.

`npm run check` runs typecheck, lint, tests and the build. The Stop hook runs the quick version after each Claude turn.

**Claude Code skills in this repo** (`.claude/skills`, pinned in `skills-lock.json`): `better-typography` for type,
`alignment` for measured alignment reviews (run by hand), `beam-glow-states` for the beam. They are third-party:
review an update before taking it.

## 9. Build order for the rest of the frontend

| Step                              | Done when                                                                                          |
| --------------------------------- | -------------------------------------------------------------------------------------------------- |
| 1. Every screen on demo data ✓    | Every engine call in section 6 has a screen, with tests                                            |
| 2. Tauri shell ✓ (development)    | The app runs as a Windows app; the shell passes the engine's port and token                        |
| 3. Engine client and live events  | `src/engine/` connects to the fake engine; the desk reads `session.subscribe`                      |
| 4. Start screens on the engine    | Sign in, Missions, take a module and receipts use real calls                                       |
| 5. Desk, editor, agent            | Files, terminal, changes, pre-flight, runs and decisions use real calls; `?demo=` becomes fixtures |
| 6. Settings on the engine         | Settings move off `localStorage`; agents and devices are real                                      |
| 7. Remove `src/demo` from the app | Demo data lives only in the fake engine and the tests                                              |

## 10. Open questions

1. Whether a module's desk should be one route with tabs for its past sessions, or a route per session.
2. How many modules a person can hold at once, and how the desk shows more than one.
3. Whether the phone client (approvals only) shares components with this app or only the engine API.
4. Whether `localStorage` keeps the look for speed at start, with `settings` as the source of truth.

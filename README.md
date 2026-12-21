# AVEL ADE

An agentic development environment: drive a module with a coding agent, check it with pre-flight, and hand it back to
the factory, which verifies it and signs a receipt. The ADE never marks work verified, never holds a signing key and
never sees hidden tests. It ships as a desktop app (Tauri, Windows); this repo is its front end.

**Status:** the whole desk works in the browser on demo data: every visible control does something. What waits for
the desktop app (Tauri) says so when you click it. The desktop shell (`src-tauri/`) runs on Windows in development,
with a stand-in for the engine; the installer waits for the engine. Demo data only: every project, person and number in `src/demo` is
invented.

## Requirements

- Node 22.18 or later (see `.nvmrc`) and npm. The engine uses Node's built-in SQLite, so there's no database to install
- Windows, macOS or Linux (WSL works)

## Run it

```sh
npm ci            # install exactly what package-lock.json pins
npm run dev       # http://localhost:1420
npm run check     # typecheck, lint, test, build: must pass before any change is handed back
npm run check:quick  # typecheck, lint, and the tests for what changed: a fast loop while working
npm run format    # Prettier, with Tailwind classes sorted
npm run glass     # rebuild the backdrop table after changing a theme, an image or a text colour
npm run db:dev    # create or upgrade the engine's dev database (engine/.data/dev.sqlite); -- --fresh starts empty
npm run db:schema # regenerate engine/src/db/schema.ts after adding a migration
npm run db:demo   # write the demo session into engine/.data/engine.sqlite, for the engine to serve
```

| Open                                     | You see                                                                     |
| ---------------------------------------- | --------------------------------------------------------------------------- |
| `/`                                      | Sign in; "Approve (demo)" signs you in, then Missions                       |
| `/setup/m-booking/M5`                    | Taking a module                                                             |
| `/missions/m-booking/M4`                 | The desk in Pair                                                            |
| `/missions/m-booking/M4?mode=agent`      | Agent drives, with a decision waiting                                       |
| `/missions/m-booking/M4?demo=lease-lost` | A desk state (also `offline`, `update`, `chain`, `recovering`, `no-agents`) |
| `/receipt/m-booking/M2`                  | A past module's receipt, checked on this device                             |
| Ctrl+K                                   | Every command, every theme, Show a state                                    |

### The desktop app (Windows)

The shell is Tauri 2: Rust with the MSVC toolchain, on WebView2. It builds on Windows, from a checkout on a Windows
drive (cargo doesn't build well over a `\\wsl$` path). Once per machine:

```powershell
winget install --id Rustlang.Rustup -e
winget install --id Microsoft.VisualStudio.2022.BuildTools -e --override "--wait --passive --add Microsoft.VisualStudio.Workload.VCTools --includeRecommended"
```

Then, in the Windows checkout:

```powershell
npm ci
npm run tauri dev   # starts Vite on 1420, builds the shell, opens the window
```

The shell starts the engine, gives it its tokens on stdin, and hands the engine's port and a token made for this launch
to the UI (Settings › This device shows the connection). The engine keeps the same contract as
`scripts/engine-stand-in.ts`, which development still runs until the shell is switched to `engine/src/main.ts --dev`
(`npm run engine`; it serves `engine.health` today, more with each backend lesson). A release build (`npm run tauri build`) looks for the engine's
own executable beside the app's, so it waits for the engine.

## Stack

| Part         | Choice                                                                                                     |
| ------------ | ---------------------------------------------------------------------------------------------------------- |
| Build        | Vite 8, TypeScript 7                                                                                       |
| Desktop      | Tauri 2 (`src-tauri/`, Rust, thin): the window, the keychain (`keyring`), starting the engine; WebView2    |
| UI           | React 19, shadcn (new-york) on Radix, lucide icons                                                         |
| Styling      | Tailwind 4, AVEL tokens under shadcn's names in `src/styles/app.css`                                       |
| Routing      | TanStack Router, file routes in `src/routes` (`/missions/$mission/$module?mode=pair`)                      |
| Editor       | Monaco, bundled with the app (works offline)                                                               |
| Motion       | `border-beam`, through `components/beam.tsx`, in the Signal themes only                                    |
| Marks        | `@lobehub/icons-static-svg` for the tools' and models' marks, through `components/brand/provider-icon.tsx` |
| Tests        | Vitest, Testing Library, jsdom                                                                             |
| Engine DB    | SQLite through Node's built-in `node:sqlite`, Drizzle 1.0 RC (pinned) for typed queries; in `engine/`      |
| Lint, format | oxlint, Prettier + prettier-plugin-tailwindcss                                                             |

Every dependency is pinned to an exact version. `npx shadcn add <component>` works: `components.json` is set up.

## Layout

```
src/
  routes/               file routes (routeTree.gen.ts is generated by the router plugin; keep it committed)
  features/             one folder per area of the app; tests sit next to the code
    start/              before the desk: sign in, missions (home), taking a module, a past module's receipt, the backdrop
    desk/               the shell: layout, top bar, workspace, the chips under the input, palette, banners, the Needs you drawer,
                        desk-context.tsx (shared state)
    editor/             the code view (Monaco), Iyo's suggestion, the output panel (terminal prompt, changes and commit)
    agent/              the agent's stream: driver, advisor, the keypad, plan, the input, the second yes, presenceOf(), its states
    handback/           pre-flight, hand back, the receipt check (proof.ts), and a stand-in factory for the demo
    settings/           the settings sheet: appearance (test panel, Motion), coding agents, this device
    lease/              asking the holder of a taken module for it
    glass/              the backdrop: the solver (contrast.ts), constants, the precomputed table, the hook, the controls
    themes/             themes and the theme hook
  components/           shared building blocks with no app state
    ui/                 shadcn components, restyled with AVEL tokens (add more with npx shadcn add)
    brand/              the AVEL mark, agent characters, the tools' and models' marks
    panel.tsx           the panel frame; instruments.tsx: lamps and LCD readouts; beam.tsx: Signal's state beam;
                        presence.tsx: the live A and the pill
  lib/                  cn() and the Motion setting (motion.ts)
  engine/               how the UI reaches the engine: the port and token from the shell (connection.ts)
  contract/             what the ADE shares with the factory, written once: factory.ts (shapes, operations, the
                        contract version) and alignment.ts (which feature depends on which factory module)
  demo/                 invented demo data: M4 Refunds, the missions list, and the desk states to show
  test/                 test setup, the Monaco stand-in, renderApp()
  styles/app.css        Tailwind entry and every token
scripts/glass/          works out the backdrop table (npm run glass)
scripts/engine-stand-in.ts  plays the engine for the shell until the engine exists (tokens on stdin, port on stdout)
src-tauri/              the desktop shell (Rust): src/lib.rs starts and stops the engine; tauri.conf.json, icons
engine/                 the engine (npm workspace @avel/engine). Built so far: src/db (migrations, the only write path
                        db.transact(), value lists, generated Drizzle schema), src/kernel (ids, clock, Result, logger,
                        canonical JSON, the bus), src/modules/sessions (the log, the command ledger, blobs) and the
                        replay check; src/spike is the throwaway ACP spike
docs/                   the dev guide, frontend, backend, factory alignment and database specs, the data model
```

**Which way imports point:** `components/`, `lib/` and `demo/` never import a feature. The desk composes the
features; other features reach the desk only through `desk-context.tsx`. `src/structure.test.ts` checks both.

## Docs

New here? Start with [`docs/dev-guide.md`](docs/dev-guide.md), the case study: how the whole system works end to
end and the engineering approach behind it. Every other spec (frontend, backend, factory alignment, database, data
model) is listed in [`docs/README.md`](docs/README.md). All are Proposed.

## How it fits together

- **Routes:** `/sign-in`; `/` is Missions (it sends a device that isn't signed in to sign in); `/setup/$mission/$module`
  takes a module; `/receipt/$mission/$module` shows a past module's receipt; `/missions/$mission/$module` is the desk, which reads `?mode=` and `?demo=` and renders `<Desk>`.
- **Every state can be seen.** `?demo=lease-lost`, `offline`, `update`, `chain`, `recovering` or `no-agents` on the
  desk (or Ctrl+K › Show a state), and `/?demo=empty` on Missions. The list is `demo/states.ts`; with the engine each
  one comes from an event instead.
- **Desk state lives in one context**, `features/desk/desk-context.tsx`: open files, the output tab, focus,
  notices, pre-flight and the advisory holdout question, which sheet is open, the palette, agents and their roles, the commit. Every part calls `useDesk()`, so a button, a palette command
  and a keyboard shortcut all do the same thing. Layout (`use-layout`), theme (`use-theme`) and background
  (`use-glass`) are remembered per device in localStorage.
- **Demo data is the only data source.** Everything reads `demo/m4.ts`, `demo/files.ts` and `demo/start.ts`. To connect the real
  thing, replace those reads; the components don't fetch anything themselves.
- **Plain logic sits in its feature, with its own tests**: `handback/preflight.ts` (what pre-flight reports),
  `handback/proof.ts` (checks a receipt's Ed25519 signature and SHA-256 digest with WebCrypto; it never signs),
  `themes/themes.ts`, `glass/glass.ts`.
- **The backdrop is worked out ahead of time.** `npm run glass` (`scripts/glass/`) renders each built-in image and
  finds, for every theme, the weakest overlay that keeps body text at 7:1 and every other text colour at 4.5:1, into
  `src/features/glass/glass-table.json`. The app looks the answer up; your own image is measured on the device by the
  same solver (`glass/contrast.ts`). A test fails if a theme, image or colour changes without rebuilding the table.
- **Tests** render the real app with `renderApp()` (`src/test/render.tsx`) and click through it as a user would.
  Monaco is swapped for a textarea in tests. `src/accent.test.ts` keeps the accent colour to the files allowed to use it. `src/primitives.test.ts` keeps
  features on the primitives in `components/ui` and the type scale.

## Using it

- **The way in:** sign in with a device code, pick a module on Missions, choose where its code lives (this PC or a
  cloud workspace), then the desk opens. Approving the code is a demo button for now.

- **Who drives:** Pair or Agent drives, in the chips under the input (both are you and one agent). It's in the URL, so a link opens the desk the way it was
  left.
- **Room for the code:** the desk is a stage. The workspace (Ctrl+B) and the output panel (Ctrl+J) start closed, the
  agent (Ctrl+Alt+B) open; drag a dock's edge (or Tab to it and use the arrows) to resize it, and Ctrl+\\ shows only the
  code. What you open, and how big, stays on this device.
- **Background:** Solid or Image, in Settings › Appearance. One image lies under the whole window, under one overlay
  of the theme's background that's only as strong as body text 7:1 and every other text colour 4.5:1 need
  (`npm run glass`). Pick a built-in image or your own, set its strength (it stops where the text needs it to), or let
  Fit the theme choose a theme for it. Images come from the original art in
  `art/` (`node scripts/wallpapers.mjs`). It stays solid when the system asks for less transparency.
- **Themes:** 14, in Settings and the palette, including Signal dark and Signal light: a late-2000s console dashboard in deep
  blue, with its own image (Signal Lines, turned on when you pick it), glassy keys, glowing instruments and a band of light on the row you're on. A theme never changes the signal colours, and the accent means "needs you" and
  nothing else.

## Roadmap

1. Shell and themes ✓
2. Code view and the agent's suggestion ✓
3. Agent pane: Agent drives with checkpoints and the plan, the advisor as a tab, a leaner pane ✓
4. Sheets: hand back (two-step, waits for pre-flight), settings, command palette (Ctrl+K), go to file (Ctrl+P) ✓
5. Instruments: output tabs (problems with the annunciator, tests, pre-flight, log), receipt ticket checked on this
   device (CHECKED / VOID) ✓
6. Before the desk and around it: sign in, Missions, taking a module, adding a coding agent, the second yes on
   one-way choices, and the desk's states (lost lease, offline, update, broken log, recovering, no agent, hidden runs left) ✓
7. A screen for every engine call: changes and commit, the terminal prompt, driver and advisor, review actions,
   receipts for past modules, the early hidden-test question, asking for a taken module, this device ✓
8. Aligned with the factory (`docs/factory-alignment.md`, R1–R4): advisory holdouts with a budget for the module's
   life, the engine as the only factory client, protected paths from the work order, each commit synced to the module
   branch; pre-flight marked "not verified" and the factory's words on screen ✓
9. Tauri wraps it for Windows (`src-tauri`): runs in development, reaching a stand-in engine; the installer waits
   for the engine

## Working here

Read `AGENTS.md` first: the house rules apply to people and agents alike. Continuous integration
(`.github/workflows/check.yml`) runs the format check and `npm run check` on every push to `main` and every pull
request.

Branch from `main`, one change per pull request, with screenshots for visual changes. Add dependencies with
`npm install --save-exact`, and keep `npm audit` at 0 vulnerabilities.

**With Claude Code.** `CLAUDE.md` loads `AGENTS.md`. `.claude/` holds what the whole team shares:

- `settings.json` blocks `git push` (only a person pushes) and reading `.env` files or other tools' credentials, and
  runs the quick check whenever Claude tries to finish a turn: if it fails, Claude gets the errors and keeps going.
- `rules/` holds rules that load only for certain files: UI, tests, docs.
- `skills/` holds three UI skills, pinned in `skills-lock.json`: `better-typography`, `alignment` (a measured
  alignment review, run by hand) and `beam-glow-states`. They're third-party: review an update before taking it.

Personal preferences go in `CLAUDE.local.md` and `.claude/settings.local.json`, which git ignores.

## License

None yet: all rights reserved. Keep the repository private until a license is chosen.

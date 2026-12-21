---
paths:
  - 'engine/**'
---

# Engine

- Write only through `db.transact()`. Store functions take its `Tx` (or a `Reader`), never the database.
- Time comes from the injected clock (`ctx.clock.now()`), ids from `kernel/ids.ts`. No `Date.now()` or hand-made ids in
  a module.
- Bad input from outside is a `Result`, not an exception. Every `switch` over a state ends with `assertNever`.
- Change the database with the next numbered migration, never by editing a shipped one, then `npm run db:schema`. A new
  value list goes in `values.ts`; `values.test.ts` checks it against the SQL.
- A module imports another only through its `index.ts`; `db/` and `kernel/` import no module (`modules/structure.test.ts`).
- Events go through `sessions.append()` inside the same transaction as the row they change. A module whose rows the
  log describes adds its projection to `modules/projections.ts`, and its tests end with `expectReplayMatches(db)`.
- Tests build their own rows (`src/db/fixtures.ts`) on an in-memory database. Invented values only.
- Nothing secret in any column or log line. The logger redacts, but don't rely on it.
- A route starts in `packages/engine-contract`, with any new error code in its catalog; `api/router.ts` implements it
  and turns a module's `Result` into an answer or `toWireError`. Nothing about a request's gates lives in a route.

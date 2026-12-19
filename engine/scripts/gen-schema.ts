// npm run db:schema: rewrites engine/src/db/schema.ts from the migrations. Run it after adding a migration.

import { writeFileSync } from 'node:fs'
import { fileURLToPath } from 'node:url'
import { openDatabase } from '../src/db/db.ts'
import { renderSchema } from '../src/db/render-schema.ts'

const target = fileURLToPath(new URL('../src/db/schema.ts', import.meta.url))
const db = openDatabase(':memory:')
writeFileSync(target, renderSchema(db.raw))
db.close()
console.log(`Wrote ${target}`)

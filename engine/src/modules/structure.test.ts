// The engine's boundaries (docs/backend-modules.md §4): a module reaches another only through its index.ts; db/ and
// kernel/ are shared by every module and import none; nothing outside the spike imports the spike.

import { readdirSync, readFileSync } from 'node:fs'
import { join, relative, resolve } from 'node:path'
import { fileURLToPath } from 'node:url'
import { describe, expect, it } from 'vitest'

const SRC = fileURLToPath(new URL('..', import.meta.url))

function files(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) =>
    entry.isDirectory() ? files(join(dir, entry.name)) : entry.name.endsWith('.ts') ? [join(dir, entry.name)] : [],
  )
}

/** Every relative import in the engine's source, as [importing file, imported file], both relative to src/. */
const imports = files(SRC).flatMap((file) =>
  [...readFileSync(file, 'utf8').matchAll(/(?:^|\n)\s*(?:import|export)[^'"]*?from\s+['"](\.[^'"]+)['"]/g)].map(
    (match) => [relative(SRC, file), relative(SRC, resolve(file, '..', match[1]!))] as const,
  ),
)
const area = (path: string) => path.split('/')[0]!
/** The module a file belongs to: a folder under modules/. Files directly in modules/ (the replay) are shared. */
const moduleOf = (path: string) => {
  const parts = path.split('/')
  return parts[0] === 'modules' && parts.length > 2 ? parts[1] : undefined
}

describe('engine boundaries', () => {
  it('finds the imports it checks', () => {
    expect(imports.length).toBeGreaterThan(20)
  })

  it('a module reaches another module only through its index.ts', () => {
    const crossing = imports.filter(([from, to]) => {
      const [a, b] = [moduleOf(from), moduleOf(to)]
      return b !== undefined && a !== b && !to.endsWith(`modules/${b}/index.ts`)
    })
    expect(crossing).toEqual([])
  })

  it('db/ and kernel/ import no module', () => {
    const wrong = imports.filter(([from, to]) => ['db', 'kernel'].includes(area(from)) && area(to) === 'modules')
    expect(wrong).toEqual([])
  })

  it('nothing outside the spike imports it', () => {
    const wrong = imports.filter(([from, to]) => area(to) === 'spike' && area(from) !== 'spike')
    expect(wrong).toEqual([])
  })
})

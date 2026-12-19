// Runs when Claude tries to finish a turn. If the quick check fails, it sends the failures back (on stderr, exit 2) and
// Claude keeps working until it passes. The full `npm run check` runs in CI.
import { spawnSync } from 'node:child_process'
import { existsSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..', '..')
// Without git, vitest can't tell what changed, so it runs every test.
const tests = existsSync(join(root, '.git')) ? 'test:changed' : 'test'
const steps = ['typecheck', 'lint', tests]

for (const step of steps) {
  const run = spawnSync('npm', ['run', '--silent', step], { cwd: root, encoding: 'utf8', shell: true })
  if (run.status !== 0) {
    const output = `${run.stdout ?? ''}${run.stderr ?? ''}`.trim().split('\n').slice(-60).join('\n')
    process.stderr.write(`The quick check failed at \`npm run ${step}\`. Fix it before finishing:\n\n${output}\n`)
    process.exit(2)
  }
}

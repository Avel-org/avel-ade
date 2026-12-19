// Pre-flight: the checks you can run here before handing back. Passing pre-flight never means "verified": only the
// factory's signed receipt does that, and only the factory opens the hidden tests.
export type CheckState = 'pass' | 'fail' | 'hidden'

export interface Check {
  id: 'type' | 'lint' | 'tests' | 'hidden' | 'boundary'
  label: string
  state: CheckState
  detail: string
}

/** What each check finds, given whether the locked test's fix is in. */
export function preflightChecks(fixed: boolean): Check[] {
  return [
    { id: 'type', label: 'Typecheck', state: 'pass', detail: 'no errors' },
    { id: 'lint', label: 'Lint', state: 'pass', detail: 'no warnings' },
    fixed
      ? { id: 'tests', label: 'Locked tests', state: 'pass', detail: '3 of 3 pass' }
      : {
          id: 'tests',
          label: 'Locked tests',
          state: 'fail',
          detail: '2 of 3 pass · a refund 24h + 1 min after booking is still refunded (window.spec.ts:12)',
        },
    { id: 'hidden', label: 'Hidden tests', state: 'hidden', detail: '6 decide at Gate 5 · only the factory runs them' },
    {
      id: 'boundary',
      label: 'Boundary',
      state: 'pass',
      detail: 'nothing written outside src/api/refunds/** or to a protected file',
    },
  ]
}

export const passed = (checks: Check[]) => checks.every((c) => c.state !== 'fail')

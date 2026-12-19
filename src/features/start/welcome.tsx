import { useNavigate } from '@tanstack/react-router'

import { AvelA } from '@/components/presence'
import { Button } from '@/components/ui/button'
import { Keycap } from '@/components/ui/kbd'

import { setWelcomed } from './device'
import { StartFrame } from './start-frame'

const STEPS = [
  { key: '1', text: 'Sign in this device', note: 'with a code, no password' },
  { key: '2', text: 'Find your coding agents', note: 'the ones already installed' },
  { key: '3', text: 'Take a module', note: 'or try a practice one first' },
]

/** First launch: AVEL's A assembles itself, one line on what AVEL does, and the three steps ahead. Shown once. */
export function Welcome() {
  const navigate = useNavigate()
  const start = () => {
    setWelcomed()
    void navigate({ to: '/sign-in' })
  }
  return (
    <StartFrame className="grid place-items-center p-6">
      <section aria-labelledby="welcome-h" className="flex w-[min(520px,100%)] flex-col items-center gap-6 text-center">
        <AvelA state="idle" size={120} assemble />
        <div className="space-y-2">
          <h1 id="welcome-h" className="text-2xl font-semibold tracking-tight">
            Welcome to AVEL
          </h1>
          <p className="text-foreground-2">
            Drive a module with a coding agent, check it with pre-flight, and hand it back to the factory, which
            verifies it and signs a receipt.
          </p>
        </div>
        <ol className="grid w-full gap-2 text-left sm:grid-cols-3">
          {STEPS.map((s) => (
            <li key={s.key} className="flex items-start gap-3 rounded-lg p-3 shadow-raised">
              <Keycap aria-hidden="true">{s.key}</Keycap>
              <span className="min-w-0">
                <span className="block text-ui font-medium">{s.text}</span>
                <span className="block text-xs text-muted-foreground">{s.note}</span>
              </span>
            </li>
          ))}
        </ol>
        <Button variant="primary" size="lg" onClick={start}>
          Get started
        </Button>
      </section>
    </StartFrame>
  )
}

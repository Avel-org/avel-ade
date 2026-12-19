import { useNavigate } from '@tanstack/react-router'
import { ShieldCheck } from 'lucide-react'
import { useEffect, useState } from 'react'

import { ProviderIcon } from '@/components/brand/provider-icon'
import { Led } from '@/components/instruments'
import { Button } from '@/components/ui/button'
import { DETECTED } from '@/demo/start'

import { setScanned } from './device'
import { StartCard, StartFrame } from './start-frame'

/**
 * First run, after sign in: AVEL looks for the coding agents already on this computer (agents.detect). Each tool lights
 * up as it's checked: its mark and version when it's there, a dark lamp when it isn't. It only asks each program for its
 * version; it never opens their sign-ins. Then on to Missions.
 */
export function FindAgents() {
  const navigate = useNavigate()
  const [checked, setChecked] = useState(0)
  useEffect(() => {
    if (checked >= DETECTED.length) return
    const t = setTimeout(() => setChecked((n) => n + 1), 550)
    return () => clearTimeout(t)
  }, [checked])
  const done = checked >= DETECTED.length
  const found = DETECTED.filter((d) => d.version)
  const go = () => {
    setScanned()
    void navigate({ to: '/' })
  }
  return (
    <StartFrame className="grid place-items-center p-6">
      <StartCard aria-labelledby="find-h" className="w-[min(480px,100%)] space-y-5">
        <div className="space-y-1.5">
          <h1 id="find-h" className="text-xl font-semibold">
            Your coding agents
          </h1>
          <p className="text-foreground-2">
            AVEL works with the agents you already use, each signed in with its own tool.
          </p>
        </div>
        <ul aria-live="polite" className="divide-y divide-line-row">
          {DETECTED.map((d, i) => {
            const state = i < checked ? (d.version ? 'found' : 'missing') : i === checked ? 'looking' : 'waiting'
            return (
              <li key={d.tool} className={state === 'waiting' ? 'opacity-50' : undefined}>
                <div className="flex items-center gap-3 py-2.5">
                  <ProviderIcon
                    tool={d.tool}
                    size={22}
                    className={state === 'missing' ? 'opacity-40 grayscale' : undefined}
                  />
                  <span className="min-w-0 flex-1">
                    <span className="block font-medium">{d.tool}</span>
                    <span className="block font-mono text-xs text-muted-foreground">{d.command}</span>
                  </span>
                  <span className="flex items-center gap-2 text-xs text-muted-foreground">
                    <Led state={state === 'found' ? 'ok' : state === 'looking' ? 'live' : 'off'} className="size-2" />
                    {state === 'found'
                      ? `Found · ${d.version}`
                      : state === 'missing'
                        ? 'Not installed'
                        : state === 'looking'
                          ? 'Looking…'
                          : ''}
                  </span>
                </div>
              </li>
            )
          })}
        </ul>
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <ShieldCheck aria-hidden="true" className="mt-px size-4 shrink-0" />
          AVEL only checks which programs are installed and their versions. It never opens their sign-ins.
        </p>
        <div className="flex items-center justify-between gap-3">
          <output className="text-ui text-foreground-2">
            {done ? `${found.length} ready. Pick a driver and an advisor in the desk.` : 'Looking…'}
          </output>
          <Button variant="primary" disabled={!done} onClick={go}>
            Continue
          </Button>
        </div>
      </StartCard>
    </StartFrame>
  )
}

import { useNavigate } from '@tanstack/react-router'
import { Cpu, Laptop, LogOut, Smartphone } from 'lucide-react'
import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { DEVICES } from '@/demo/start'
import { checkEngine, type EngineStatus } from '@/engine/connection'
import { useDesk } from '@/features/desk/desk-context'
import { setSignedIn } from '@/features/start/device'

import { Group, Row } from './parts'

/**
 * Settings › This device: who is signed in here, and every device on the account. Revoking a device signs it out
 * the next time it talks to the factory. The sign-in itself stays in Windows Credential Manager, never in settings.
 */
export function DeviceSection() {
  const { notify } = useDesk()
  const navigate = useNavigate()
  const [revoked, setRevoked] = useState<string[]>([])
  const signOut = () => {
    setSignedIn(false)
    void navigate({ to: '/sign-in' })
  }
  return (
    <div className="space-y-6">
      <Group title="Signed in">
        <Row
          lead={
            <span className="grid size-7 shrink-0 place-items-center rounded-full bg-key text-label font-semibold shadow-key">
              OP
            </span>
          }
          label="Operator"
          hint="Owner of Northwind booking · signed in on this PC with a device code"
        >
          <Button size="sm" variant="ghost" onClick={signOut}>
            <LogOut aria-hidden="true" /> Sign out
          </Button>
        </Row>
      </Group>

      <EngineRow />

      <Group
        title="Your devices"
        list
        description="Revoking a device signs it out the next time it talks to the factory. AVEL keeps no password here and reads no other tool’s sign-in."
      >
        {DEVICES.map((d) => {
          const gone = revoked.includes(d.id)
          const Icon = d.name === 'Phone' ? Smartphone : Laptop
          return (
            <Row
              as="li"
              key={d.id}
              lead={<Icon aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />}
              label={
                <>
                  {d.name}
                  {d.current ? <span className="ml-2 text-xs font-normal text-muted-foreground">this one</span> : null}
                </>
              }
              hint={
                <span className="block truncate">
                  {gone ? 'Revoked · signs out the next time it connects' : `${d.detail} · seen ${d.lastSeen}`}
                </span>
              }
            >
              {d.current ? null : (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={gone}
                  onClick={() => {
                    setRevoked((r) => [...r, d.id])
                    notify(`${d.name} is revoked. Its agents stop at their next step.`)
                  }}
                >
                  {gone ? 'Revoked' : 'Revoke'}
                </Button>
              )}
            </Row>
          )
        })}
      </Group>
    </div>
  )
}

/** The engine on this device: started by the desktop app, reached with the port and token it was given. */
function EngineRow() {
  const [status, setStatus] = useState<EngineStatus>({ state: 'connecting' })
  useEffect(() => {
    let live = true
    void checkEngine().then((s) => live && setStatus(s))
    return () => {
      live = false
    }
  }, [])
  const hint = {
    browser: 'Not running here: in a browser the desk runs on demo data. The desktop app starts the engine.',
    connecting: 'Checking…',
    connected:
      status.state === 'connected'
        ? `Running on this device at 127.0.0.1:${status.port} (${status.engine} ${status.version}). ${
            status.factoryToken ? 'Signed in to the factory.' : 'Not signed in to the factory yet.'
          }`
        : '',
    outdated:
      status.state === 'outdated'
        ? `Engine ${status.engine} serves contract ${status.served}; this app expects ${status.expected}. Update the app or the engine.`
        : '',
    failed: status.state === 'failed' ? `Not reachable: ${status.reason}` : '',
  }[status.state]
  return (
    <Group title="Engine">
      <Row
        lead={<Cpu aria-hidden="true" className="size-4 shrink-0 text-muted-foreground" />}
        label={
          status.state === 'connected'
            ? 'Connected'
            : status.state === 'failed'
              ? 'Not connected'
              : status.state === 'outdated'
                ? 'Needs an update'
                : 'Engine'
        }
        hint={<output aria-live="polite">{hint}</output>}
      />
    </Group>
  )
}

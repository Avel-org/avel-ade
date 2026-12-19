import { useNavigate } from '@tanstack/react-router'
import { Laptop, LogOut, Smartphone } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { DEVICES } from '@/demo/start'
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

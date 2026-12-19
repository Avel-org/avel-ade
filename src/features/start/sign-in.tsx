import { useNavigate } from '@tanstack/react-router'
import { Check, Copy, ShieldCheck } from 'lucide-react'
import { useState } from 'react'

import { Lcd } from '@/components/instruments'
import { AvelA, PresencePill } from '@/components/presence'
import { Button } from '@/components/ui/button'
import { DEVICE } from '@/demo/start'

import { setSignedIn } from './device'
import { StartCard, StartFrame } from './start-frame'

/**
 * Signing this device in to the factory with a device code: the person approves the code on any signed-in device. No
 * password is typed here, and the ADE never reads another tool's credentials.
 */
export function SignIn() {
  const navigate = useNavigate()
  const [copied, setCopied] = useState(false)
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(DEVICE.code)
      setCopied(true)
      setTimeout(() => setCopied(false), 1800) // the check shows for a moment, then the key is ready again
    } catch {
      /* no clipboard: the code is on screen */
    }
  }
  const approve = () => {
    setSignedIn(true)
    void navigate({ to: '/' })
  }
  return (
    <StartFrame className="grid place-items-center p-6">
      <StartCard aria-labelledby="sign-in-h" className="w-[min(440px,100%)] space-y-5">
        <AvelA state="needs" size={64} />
        <div className="space-y-1.5">
          <h1 id="sign-in-h" className="text-xl font-semibold">
            Sign in this device
          </h1>
          <p className="text-foreground-2">
            Open <span className="font-mono text-ui">{DEVICE.url}</span> on any device where you’re signed in to AVEL,
            and enter this code.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <output aria-label="Device code" className="flex-1">
            <Lcd className="h-auto w-full justify-center py-3 text-2xl tracking-[0.2em]">{DEVICE.code}</Lcd>
          </output>
          <Button variant="ghost" size="icon" aria-label={copied ? 'Copied' : 'Copy the code'} onClick={copy}>
            {copied ? <Check className="text-ok-foreground" /> : <Copy />}
          </Button>
        </div>
        <p className="text-xs text-muted-foreground" aria-live="polite">
          {copied ? 'Copied.' : `The code works for ${DEVICE.expiresMinutes} minutes, once.`}
        </p>

        {/* With the engine, auth.startDeviceLogin shows the code and this screen moves on by itself once it's approved. */}
        <Button variant="primary" onClick={approve}>
          Approve (demo)
        </Button>

        <div className="border-t border-line-row pt-4">
          <PresencePill state="needs">Waiting for you to approve it…</PresencePill>
        </div>
        <p className="flex items-start gap-2 text-xs text-muted-foreground">
          <ShieldCheck aria-hidden="true" className="mt-px size-4 shrink-0" />
          The sign-in is kept in Windows Credential Manager. AVEL doesn’t read other tools’ sign-ins and sends no
          telemetry.
        </p>
      </StartCard>
    </StartFrame>
  )
}

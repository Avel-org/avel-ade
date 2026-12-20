import { useNavigate } from '@tanstack/react-router'
import { Check, X } from 'lucide-react'
import { type ReactNode, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from '@/components/ui/sheet'
import { Alert } from '@/components/ui/notice'
import { FACTORY_STAGES, factorySign } from './demo-factory'
import { M4 } from '@/demo/m4'
import { setPracticeDone } from '@/lib/practice'
import type { SignedReceipt } from './proof'
import type { HandBackBundle } from '@/contract/factory'
import { HandoverNote, type NoteLine } from './handover-note'
import { Ticket } from './ticket'
import { cn } from '@/lib/utils'

import { useDesk } from '@/features/desk/desk-context'

type Step = 'review' | 'confirm' | 'sending' | 'signed' | 'failed'

/**
 * Hand back: what gets sent, a two-step confirm that waits for pre-flight, the factory's stages, then its receipt.
 * The ADE never marks anything verified: the receipt does, and this device only checks its signature.
 */
export function HandBack() {
  const { sheet, openSheet, preflight, runPreflight, mode, demo, practice, notify } = useDesk()
  const navigate = useNavigate()
  const [step, setStep] = useState<Step>('review')
  const [stage, setStage] = useState(0)
  const [proof, setProof] = useState<{ signed: SignedReceipt; key: ArrayBuffer } | null>(null)
  // The handover note: the driver's lines and the ones you add.
  const [own, setOwn] = useState<NoteLine[]>([])
  const driver = 'Iyo'
  const agentLines: NoteLine[] = driver
    ? [
        ...M4.handover.checked.map((text, i) => ({ id: `a-c${i}`, list: 'checked' as const, text, by: driver })),
        ...M4.handover.notChecked.map((text, i) => ({ id: `a-n${i}`, list: 'notChecked' as const, text, by: driver })),
      ]
    : []
  const note = [...agentLines, ...own]
  // The whole bundle, in the factory's shape: what the rows below show is what gets sent.
  const line = ({ text, by }: NoteLine) => ({ text, by: by ?? null })
  const bundle: HandBackBundle = {
    ...M4.handBack,
    drivenBy: { person: 'Operator', agent: driver ?? null, mode },
    handoverNote: {
      checked: note.filter((l) => l.list === 'checked').map(line),
      notChecked: note.filter((l) => l.list === 'notChecked').map(line),
    },
  }
  const approvals = Object.values(bundle.approvals).reduce((a, b) => a + b, 0)
  // Words in the UI face; only identifiers (commit, branch, hash, versions) in mono.
  const mono = (s: string | number) => <span className="font-mono text-xs">{s}</span>
  const rows: [string, ReactNode][] = [
    [
      'Commit',
      <>
        {mono(bundle.commit)} on {mono(M4.branch)}
      </>,
    ],
    [
      'Log',
      <>
        <span className="tabular-nums">{bundle.log.eventCount.toLocaleString('en-US')}</span> events · head{' '}
        {mono(bundle.log.headHash)}
      </>,
    ],
    ['Approvals', `${approvals}, all in the log`],
    ['Driven by', `You, with ${driver} (Claude Code · Sonnet 5.5)${mode === 'agent' ? ', driving' : ''}`],
    ['Boundary', `${bundle.boundary.writesRefused} write outside the module, blocked`],
    [
      'Work order',
      <>
        {mono(`v${bundle.workOrderVersion}`)} · rules {mono(`v${bundle.rulesVersion}`)} · library{' '}
        {mono(bundle.libraryRelease)}
      </>,
    ],
  ]

  const send = async () => {
    setStep('sending')
    setStage(0)
    // Can't reach the factory: nothing leaves this device, and hand back can simply be tried again.
    if (demo === 'offline') {
      await new Promise((r) => setTimeout(r, 700))
      setStep('failed')
      return
    }
    for (let i = 1; i <= FACTORY_STAGES.length; i++) {
      await new Promise((r) => setTimeout(r, 450))
      setStage(i)
    }
    const { signed, publicKey } = await factorySign()
    setProof({ signed, key: publicKey })
    setStep('signed')
  }

  const close = () => {
    openSheet(null)
    if (step === 'confirm') setStep('review') // an unconfirmed hand back starts over next time
  }

  const ready = preflight.passed
  const finishPractice = () => {
    setPracticeDone()
    openSheet(null)
    notify('Practice done. When the factory gives you a module, it shows up in Missions.')
    void navigate({ to: '/' })
  }
  return (
    <Sheet open={sheet === 'handback'} onOpenChange={(open) => !open && close()}>
      <SheetContent aria-describedby="handback-desc">
        <SheetHeader>
          <SheetTitle>Hand back {M4.module}</SheetTitle>
          <SheetDescription id="handback-desc">
            The factory reruns everything in its own room. Only its signed receipt makes this verified.
          </SheetDescription>
        </SheetHeader>

        <div className="min-h-0 flex-1 space-y-7 overflow-auto p-6">
          {practice ? (
            // Practice ends here, honestly: no factory, so no hidden tests and no receipt.
            <p role="note" className="rounded-lg bg-accent p-3 text-ui leading-5">
              <span className="font-semibold">Practice ends here.</span> In a real mission, the bundle below goes to the
              factory, which reruns everything in its own room, runs the hidden tests and signs a receipt. A practice
              has no factory, so it never gets a receipt and is never verified.
            </p>
          ) : null}
          <section aria-labelledby="sent-h" className="space-y-2">
            <h3 id="sent-h" className="tracking-label text-xs text-muted-foreground">
              WHAT GETS SENT
            </h3>
            <dl className="grid grid-cols-[8rem_1fr] gap-x-4 gap-y-2 text-ui">
              {rows.map(([k, v]) => (
                <div key={k} className="contents">
                  <dt className="text-muted-foreground">{k}</dt>
                  <dd>{v}</dd>
                </div>
              ))}
              <dt className="text-muted-foreground">Handover note</dt>
              <dd>
                {bundle.handoverNote.checked.length} checked · {bundle.handoverNote.notChecked.length} not checked
              </dd>
              <dt className="text-muted-foreground">Not sent</dt>
              <dd>Your editor state, other files, anything outside {mono(M4.owned)}</dd>
            </dl>
          </section>

          <HandoverNote
            lines={note}
            locked={step !== 'review'}
            onAdd={(list, text) => setOwn((ls) => [...ls, { id: `p${Date.now()}-${ls.length}`, list, text }])}
            onRemove={(id) => setOwn((ls) => ls.filter((l) => l.id !== id))}
          />

          {step === 'review' || step === 'confirm' ? (
            <section aria-labelledby="pf-h" className="space-y-2">
              <h3 id="pf-h" className="tracking-label text-xs text-muted-foreground">
                PRE-FLIGHT
              </h3>
              <output className={cn('flex items-center gap-2', !ready && 'text-foreground-2')}>
                {ready ? (
                  <>
                    <Check aria-hidden="true" className="size-4 text-ok-foreground" /> Passed on this code (not
                    verified).
                  </>
                ) : preflight.state === 'running' ? (
                  'Running…'
                ) : preflight.stale ? (
                  'The code changed since the last run. Run it again.'
                ) : preflight.state === 'done' ? (
                  <>
                    <X aria-hidden="true" className="size-4 text-destructive-foreground" /> Failed (not verified): a
                    locked test still fails. Fix it, then run again.
                  </>
                ) : (
                  'Not run yet. Hand back waits for a passing pre-flight.'
                )}
              </output>
              {!ready ? (
                <Button size="sm" onClick={runPreflight} disabled={preflight.state === 'running'}>
                  Run pre-flight
                </Button>
              ) : null}
            </section>
          ) : (
            <section aria-labelledby="stages-h" className="space-y-2">
              <h3 id="stages-h" className="tracking-label text-xs text-muted-foreground">
                IN THE FACTORY
              </h3>
              <ol className="space-y-2" aria-live="polite">
                {FACTORY_STAGES.map((s, i) => (
                  <li key={s.label} className={cn('flex items-start gap-2', i >= stage && 'text-muted-foreground')}>
                    {i < stage ? (
                      <Check aria-label="done" className="mt-0.5 size-4 shrink-0 text-ok-foreground" />
                    ) : (
                      <span aria-label="waiting" className="mt-1.5 ml-1 size-2 shrink-0 rounded-full bg-lamp-off" />
                    )}
                    <span className="w-28 shrink-0 font-medium">{s.label}</span>
                    <span className="text-muted-foreground">{s.detail}</span>
                  </li>
                ))}
              </ol>
              <p className="text-xs text-muted-foreground">
                Demo: a stand-in factory runs in this page and signs with a throwaway key. The real one holds its key in
                its own vault; this app never does.
              </p>
            </section>
          )}

          {step === 'failed' ? (
            <Alert layout="inline" title="Couldn’t reach the factory" className="p-0">
              <p>
                Nothing was sent: the bundle, the log and your commits stay on this device. Try again when it’s back; it
                starts over from the same bundle.
              </p>
            </Alert>
          ) : null}

          {proof ? <Ticket signed={proof.signed} publicKey={proof.key} /> : null}
        </div>

        <SheetFooter>
          {step === 'signed' ? (
            <Button onClick={close}>Done</Button>
          ) : step === 'failed' ? (
            <>
              <Button onClick={close}>Back to the desk</Button>
              <Button variant="primary" onClick={send}>
                Try again
              </Button>
            </>
          ) : practice ? (
            <>
              <span className="mr-auto text-xs text-muted-foreground">
                {ready ? 'Nothing is sent: this is practice.' : 'Waiting on a passing pre-flight.'}
              </span>
              <Button variant="primary" disabled={!ready} onClick={finishPractice}>
                Finish practice
              </Button>
            </>
          ) : step === 'sending' ? (
            <Button loading>Sending…</Button>
          ) : step === 'confirm' ? (
            <>
              <Button onClick={() => setStep('review')}>Back</Button>
              <Button variant="primary" onClick={send}>
                Send to the factory
              </Button>
            </>
          ) : (
            <>
              <span className="mr-auto text-xs text-muted-foreground">
                {ready ? 'Nothing is sent until you confirm.' : 'Waiting on a passing pre-flight.'}
              </span>
              <Button variant="primary" disabled={!ready} onClick={() => setStep('confirm')}>
                Hand back…
              </Button>
            </>
          )}
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}

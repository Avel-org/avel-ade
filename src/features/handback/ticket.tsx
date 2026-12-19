import { Lock } from 'lucide-react'
import { useState } from 'react'

import { AvelA } from '@/components/presence'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

import { tamper } from './demo-factory'
import { checkReceipt, type ProofCheck, type SignedReceipt } from './proof'

/**
 * The factory's receipt as a paper ticket, with the check this device can run: the signature against the factory's
 * public key, and the digest against the receipt. Shown after hand back and for any module handed back before.
 */
export function Ticket({ signed, publicKey }: { signed: SignedReceipt; publicKey: ArrayBuffer }) {
  const [result, setResult] = useState<{ copy: 'original' | 'tampered'; check: ProofCheck } | null>(null)
  const [busy, setBusy] = useState(false)
  const run = async (copy: 'original' | 'tampered') => {
    setBusy(true)
    const check = await checkReceipt(copy === 'original' ? signed : tamper(signed), publicKey).catch(() => ({
      digest: false,
      signature: false,
      ok: false,
    }))
    setResult({ copy, check })
    setBusy(false)
  }
  const r = signed.receipt
  const rows: [string, string][] = [
    ['Receipt', r.id],
    ['Module', r.module],
    ['Commit', result?.copy === 'tampered' ? tamper(signed).receipt.commit : r.commit],
    ['Verdict', r.verdict],
    ['Locked tests', r.lockedTests],
    ['Hidden tests', r.hiddenTests],
    ['Reviewers', String(r.reviewers)],
    ['Signed by', r.signedBy],
    ['Digest', signed.digest.slice(0, 16) + '…'],
  ]
  return (
    <section aria-labelledby="ticket-h" className="space-y-3">
      <h2 id="ticket-h" className="tracking-label text-xs text-muted-foreground">
        RECEIPT
      </h2>
      {/* The ticket: paper, so it reads as a document the factory issued, not as part of this app. */}
      <div className="receipt-ticket relative rounded-md p-4 font-mono text-xs leading-5">
        <dl className="grid grid-cols-[7rem_1fr] gap-x-3">
          {rows.map(([k, v]) => (
            <div key={k} className="contents">
              <dt className="opacity-70">{k}</dt>
              <dd className="break-all">{v}</dd>
            </div>
          ))}
        </dl>
        {result ? (
          <output
            className={cn(
              'absolute top-4 right-4 -rotate-12 rounded-sm border-2 px-2 py-0.5 text-sm font-bold tracking-[0.2em]',
              // Ink colours fixed for the paper, whatever the app's theme.
              result.check.ok ? 'border-(--stamp-ok) text-(--stamp-ok)' : 'border-(--stamp-bad) text-(--stamp-bad)',
            )}
          >
            {result.check.ok ? 'CHECKED' : 'VOID'}
          </output>
        ) : null}
      </div>
      {/* Two different things: the factory's verdict, and this device's check that this copy is genuine. */}
      <p className="text-xs leading-5 text-muted-foreground">
        The verdict, <span className="font-medium text-foreground">{r.verdict}</span>, is the factory’s. CHECKED or VOID
        is this device’s check that this copy is the one the factory signed.
      </p>
      {result ? (
        <p className="flex items-center gap-3 text-ui">
          {/* Only a factory receipt that checks out stamps the A: a pass on this device alone never does. */}
          {result.check.ok ? <AvelA state="verified" size={36} /> : null}
          <span>
            {result.check.ok
              ? 'The signature matches the factory’s key and the digest matches the receipt. Checked on this device.'
              : `This copy fails: ${!result.check.signature ? 'the signature doesn’t match' : ''}${!result.check.signature && !result.check.digest ? ' and ' : ''}${!result.check.digest ? 'the digest doesn’t match' : ''}. Someone changed it after signing.`}
          </span>
        </p>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button size="sm" onClick={() => run('original')} disabled={busy}>
          <Lock />
          Check the proof on this device
        </Button>
        <Button size="sm" variant="ghost" onClick={() => run('tampered')} disabled={busy}>
          Try a tampered copy
        </Button>
      </div>
    </section>
  )
}

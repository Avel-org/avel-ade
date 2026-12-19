import { GitCommitHorizontal } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Well } from '@/components/ui/well'
import { useDesk } from '@/features/desk/desk-context'
import { cn } from '@/lib/utils'

import { hunk, WINDOW } from './fix'

const mark = { same: ' ', del: '−', add: '+' }

/**
 * Changes: what's different from the last commit on the module's branch (git.diff), and committing it (git.commit).
 * Only the module's owned files can change; protected files (the tests and their setup) never do.
 */
export function ChangesPane() {
  const { fixed, committed, commit, openFile, sync } = useDesk()
  const [message, setMessage] = useState('Compare exact times in canRefund')
  if (!fixed || committed)
    return (
      <p className="p-4 text-ui text-muted-foreground" aria-live="polite">
        {committed
          ? sync === 'synced'
            ? 'Everything is committed and on the module branch: 3f2c91e on m4-refunds. If the lease is lost, it stays there.'
            : sync === 'queued'
              ? 'Committed 3f2c91e. It’s waiting to go to the module branch until the factory can be reached.'
              : 'Committed 3f2c91e. Sending it to the module branch…'
          : 'No changes since the last commit, 9b1e7c2. Accept a suggestion or edit a file to see it here.'}
      </p>
    )
  const lines = hunk()
  return (
    <div className="space-y-3 p-3">
      <Well as="section" aria-labelledby="diff-h" className="overflow-hidden">
        <h3 id="diff-h" className="flex items-center gap-2 border-b border-line-row px-3 py-2 text-ui">
          <Button variant="link" size="inline" onClick={() => openFile(WINDOW, 13)} className="font-mono font-normal">
            {WINDOW}
          </Button>
          <span className="ml-auto font-mono text-xs tabular-nums">
            <span className="text-ok-foreground">+2</span> <span className="text-destructive-foreground">−2</span>
          </span>
        </h3>
        <pre className="overflow-x-auto py-1 font-mono text-xs leading-6">
          {lines.map((l, i) => (
            <div
              key={i}
              className={cn(
                'grid grid-cols-[3rem_1.25rem_1fr] pr-3',
                l.kind === 'add' && 'bg-ok/12',
                l.kind === 'del' && 'bg-destructive/12 text-foreground-2',
              )}
            >
              <span className="pr-2 text-right text-muted-foreground tabular-nums select-none">{l.n}</span>
              <span aria-hidden="true" className="text-center text-muted-foreground select-none">
                {mark[l.kind]}
              </span>
              <span>
                <span className="sr-only">{l.kind === 'add' ? 'added: ' : l.kind === 'del' ? 'removed: ' : ''}</span>
                {l.text}
              </span>
            </div>
          ))}
        </pre>
      </Well>
      <form
        className="flex items-center gap-2"
        onSubmit={(e) => {
          e.preventDefault()
          if (message.trim()) commit(message.trim())
        }}
      >
        <label htmlFor="commit-msg" className="sr-only">
          Commit message
        </label>
        <Input id="commit-msg" value={message} onChange={(e) => setMessage(e.target.value)} />
        <Button type="submit" size="sm" disabled={!message.trim()}>
          <GitCommitHorizontal aria-hidden="true" /> Commit
        </Button>
      </form>
    </div>
  )
}

import { Check, Eye, Lightbulb, RefreshCw } from 'lucide-react'
import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { M4 } from '@/demo/m4'
import { useDesk } from '@/features/desk/desk-context'

const icon = { Checked: Check, Suggests: Lightbulb, Read: Eye }

type Fate = 'open' | 'taken' | 'dismissed'

/**
 * The advisor's review in full (opened from its block in the stream): what it checked by running it, what it only read, and what it suggests. A suggestion
 * can be taken (sent to the driver as a note) or dismissed; both can be undone until the driver acts on it.
 */
export function AdvisorReview() {
  const { roles, notify } = useDesk()
  const advisor = roles.advisor ?? 'The advisor'
  const r = M4.review
  const [fate, setFate] = useState<Record<string, Fate>>({})
  const [asked, setAsked] = useState(false)
  const decide = (text: string, f: Fate) => {
    setFate((all) => ({ ...all, [text]: f }))
    if (f === 'taken') notify(`Sent to ${roles.driver} as a note: “${text}”`)
  }
  return (
    <div className="space-y-4">
      <ul className="space-y-3">
        {r.notes.map((n) => {
          const Icon = icon[n.kind as keyof typeof icon]
          const f = fate[n.text] ?? 'open'
          return (
            <li key={n.text} className="flex gap-2.5 text-ui leading-5">
              <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 flex-1 space-y-2">
                <span className={f === 'dismissed' ? 'block text-muted-foreground line-through' : 'block'}>
                  <span className="font-medium">{n.kind}.</span> <span className="text-foreground-2">{n.text}</span>
                </span>
                {n.kind === 'Suggests' ? (
                  f === 'open' ? (
                    <span className="flex gap-2">
                      <Button size="sm" onClick={() => decide(n.text, 'taken')}>
                        Take it
                      </Button>
                      <Button size="sm" variant="ghost" onClick={() => decide(n.text, 'dismissed')}>
                        Dismiss
                      </Button>
                    </span>
                  ) : (
                    <span className="flex items-center gap-2 text-xs text-muted-foreground">
                      {f === 'taken' ? `Sent to ${roles.driver}.` : 'Dismissed.'}
                      <Button size="sm" variant="ghost" onClick={() => decide(n.text, 'open')}>
                        Undo
                      </Button>
                    </span>
                  )
                ) : null}
              </span>
            </li>
          )
        })}
      </ul>
      <div className="flex items-center gap-3 pt-3">
        <Button
          size="sm"
          variant="ghost"
          disabled={asked}
          onClick={() => {
            setAsked(true)
            notify(`${advisor} is reviewing the latest change. Its review lands here.`)
          }}
        >
          <RefreshCw aria-hidden="true" /> {asked ? 'Review asked for' : `Ask ${advisor} to review again`}
        </Button>
      </div>
    </div>
  )
}

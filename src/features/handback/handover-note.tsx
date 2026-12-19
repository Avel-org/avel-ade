import { CircleDashed, ListChecks, X } from 'lucide-react'
import { useState } from 'react'

import { AgentAvatar } from '@/components/brand/avatar'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'

export type NoteList = 'checked' | 'notChecked'
export interface NoteLine {
  id: string
  list: NoteList
  text: string
  /** the agent that wrote it, or undefined for the person handing back */
  by?: string
}

const LISTS: { id: NoteList; title: string; add: string; Icon: typeof ListChecks }[] = [
  { id: 'checked', title: 'Checked here', add: 'Add something you checked', Icon: ListChecks },
  { id: 'notChecked', title: 'Not checked', add: 'Add something nobody checked', Icon: CircleDashed },
]

/**
 * The handover note: what was checked on this device and what wasn't, written by the driver and added to by the person
 * handing back. Claims, not proof: nothing here counts toward the verdict, but the factory's reviewers and test writers
 * read it to know where to look. The agent's lines can't be removed, so a gap it named can't be quietly dropped; the
 * person's own lines can. Once hand back is confirmed the note is locked, because it's part of the bundle.
 */
export function HandoverNote({
  lines,
  locked,
  onAdd,
  onRemove,
}: {
  lines: NoteLine[]
  locked: boolean
  onAdd: (list: NoteList, text: string) => void
  onRemove: (id: string) => void
}) {
  return (
    <section aria-labelledby="note-h" className="space-y-3">
      <div>
        <h3 id="note-h" className="tracking-label text-xs text-muted-foreground">
          HANDOVER NOTE
        </h3>
        <p className="mt-1 text-xs leading-5 text-muted-foreground">
          Claims, not proof: the factory reruns everything. It goes with the bundle so reviewers know where to look.
        </p>
      </div>
      {LISTS.map(({ id, title, add, Icon }) => {
        const mine = lines.filter((l) => l.list === id)
        return (
          <div key={id} className="space-y-1.5">
            <h4 id={`note-${id}`} className="text-ui font-medium">
              {title}
            </h4>
            {mine.length ? (
              <ul aria-labelledby={`note-${id}`} className="space-y-1">
                {mine.map((l) => (
                  <li key={l.id} className="flex items-start gap-2 text-ui leading-5">
                    <Icon aria-hidden="true" className="mt-0.5 size-4 shrink-0 text-muted-foreground" />
                    <span className="min-w-0 flex-1">{l.text}</span>
                    <span className="flex shrink-0 items-center gap-1 text-xs text-muted-foreground">
                      {l.by ? <AgentAvatar name={l.by} size={16} /> : null}
                      {l.by ?? 'You'}
                    </span>
                    {!l.by && !locked ? (
                      <Button
                        variant="ghost"
                        size="icon-xs"
                        aria-label={`Remove “${l.text}”`}
                        onClick={() => onRemove(l.id)}
                        className="-my-0.5 text-muted-foreground hover:text-foreground"
                      >
                        <X aria-hidden="true" className="size-3.5" />
                      </Button>
                    ) : null}
                  </li>
                ))}
              </ul>
            ) : (
              <p className="text-xs text-muted-foreground">
                {id === 'notChecked'
                  ? 'Nothing listed. If you know of a gap, add it: it’s the most useful line here.'
                  : 'Nothing listed yet.'}
              </p>
            )}
            {locked ? null : <AddLine label={add} onAdd={(text) => onAdd(id, text)} />}
          </div>
        )
      })}
    </section>
  )
}

function AddLine({ label, onAdd }: { label: string; onAdd: (text: string) => void }) {
  const [text, setText] = useState('')
  return (
    <form
      className="flex gap-2"
      onSubmit={(e) => {
        e.preventDefault()
        if (!text.trim()) return
        onAdd(text.trim())
        setText('')
      }}
    >
      <Input aria-label={label} placeholder={label} value={text} onChange={(e) => setText(e.target.value)} size="sm" />
      <Button type="submit" size="sm" disabled={!text.trim()}>
        Add
      </Button>
    </form>
  )
}

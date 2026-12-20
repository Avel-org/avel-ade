import { ArrowUp } from 'lucide-react'
import type * as React from 'react'
import { useEffect, useId, useLayoutEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Textarea } from '@/components/ui/textarea'
import { cn } from '@/lib/utils'

/** The look of the input's lead: who you're writing to, as a round pill inside the capsule. */
export const PILL = 'h-9 gap-1.5 rounded-full px-3 text-ui font-normal ring-1 ring-line-row ring-inset'

/**
 * The input, as a capsule: a rounded bar at the foot of the thread with who you're writing to on its left, the text in
 * the middle and a round Send key on its right. What tunes the message (who drives, the model, where the agent works)
 * sits on a quiet line under it, and suggested replies above it while it's empty. It grows with what you type (up to
 * six lines, then scrolls inside). Enter sends, Shift+Enter starts a new line, ↑ in an empty input brings back what you
 * sent last; the key fills in once there's something to send.
 */
export function Composer({
  placeholder,
  lead,
  tools,
  meta,
  suggestions,
  seed,
  draft,
  onDraft,
  recall,
  onSend,
  mentions,
  onMention,
}: {
  placeholder: string
  /** inside the capsule, on the left: who you're writing to */
  lead?: React.ReactNode
  /** the quiet line under the capsule: what tunes the message (who drives, the model) */
  tools?: React.ReactNode
  /** the quiet line's context after the tools (where the agent works) */
  meta?: React.ReactNode
  /** replies to offer while the input is empty: a click puts one in, to send or change */
  suggestions?: string[]
  /** text put in from outside (Reply quotes an entry); a new `n` puts it in again */
  seed?: { text: string; n: number }
  /** what was typed here before, kept while you were in another thread */
  draft?: string
  /** told what's left in the input when it goes (another thread opens), not on every key */
  onDraft?: (text: string) => void
  /** what you sent here last: ↑ in an empty input puts it back to change and send again */
  recall?: string
  /** what to do with a message (the text is cleared after) */
  onSend?: (text: string) => void
  /** names to offer after @, each with its tool's mark and what it does here */
  mentions?: { name: string; mark: React.ReactNode; note?: string }[]
  /** an @name was picked */
  onMention?: (name: string) => void
}) {
  const [text, setText] = useState(draft ?? '')
  // The draft goes back to the thread when the input goes, so typing doesn't redraw the desk on every key.
  const latest = useRef({ text, onDraft })
  useEffect(() => {
    latest.current = { text, onDraft }
  })
  useEffect(
    () => () => {
      const { text: t, onDraft: keep } = latest.current
      keep?.(t)
    },
    [],
  )
  // @ at the end of the text, with what's typed after it: the names that start with it, one of them active
  const at = mentions ? /(^|\s)@(\w*)$/.exec(text) : null
  const [shut, setShut] = useState<string | null>(null)
  const options =
    at && shut !== text ? mentions!.filter((m) => m.name.toLowerCase().startsWith(at[2]!.toLowerCase())) : []
  // the highlighted name; back to the first whenever what's typed after @ changes
  const [active, setActiveRaw] = useState({ at: '', i: 0 })
  const query = at?.[2] ?? ''
  const current = options.length ? (active.at === query ? active.i : 0) % options.length : 0
  const setActive = (i: number) => setActiveRaw({ at: query, i })
  const pick = (name: string) => {
    fill(text.slice(0, text.length - at![2]!.length - 1) + '@' + name + ' ')
    onMention?.(name)
  }
  const ref = useRef<HTMLTextAreaElement>(null)
  const id = useId()
  const listId = `${id}-mentions`
  const ready = !!text.trim()
  const fill = (t: string) => {
    setText(t)
    requestAnimationFrame(() => {
      const el = ref.current
      if (!el) return
      el.focus()
      el.setSelectionRange(t.length, t.length)
    })
  }
  // A new seed replaces the text (while rendering, not in an effect), then the cursor goes to its end.
  const [seedN, setSeedN] = useState(seed?.n)
  if (seed && seed.n !== seedN) {
    setSeedN(seed.n)
    setText(seed.text)
  }
  const placed = useRef(seed?.n)
  useEffect(() => {
    const el = ref.current
    if (!seed || seed.n === placed.current || !el) return
    placed.current = seed.n
    el.focus()
    el.setSelectionRange(seed.text.length, seed.text.length)
  }, [seed])

  // One line, it's a capsule. Once the text wraps it opens into a card: the text across the whole width, the pill and
  // Send on a row under it, so long text never squeezes in beside them. It closes again once the input is empty.
  const form = useRef<HTMLFormElement>(null)
  useLayoutEffect(() => {
    const el = ref.current
    const box = form.current
    if (!el || !box) return
    if (!text) box.dataset.tall = 'false'
    el.style.height = 'auto'
    if (text.includes('\n') || el.scrollHeight > 40) box.dataset.tall = 'true'
    el.style.height = Math.min(el.scrollHeight, 6 * 20 + 16) + 'px'
  }, [text])

  return (
    <div className="px-3 pt-1 pb-2">
      {suggestions?.length && !text ? (
        <div role="group" aria-label="Suggested replies" className="flex flex-wrap gap-1.5 px-1 pb-2">
          {suggestions.map((t) => (
            <Button
              key={t}
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => fill(t)}
              className="h-6 rounded-full bg-card px-2.5 font-normal text-muted-foreground ring-1 ring-line-row ring-inset hover:text-foreground"
            >
              {t}
            </Button>
          ))}
        </div>
      ) : null}
      <form
        ref={form}
        data-slot="composer"
        // the whole capsule is the field: a click anywhere outside a control puts the cursor in the text
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) {
            e.preventDefault()
            ref.current?.focus()
          }
        }}
        className="group/cap @container relative flex flex-wrap items-end gap-1.5 rounded-3xl bg-card p-1.5 shadow-popover transition-shadow focus-within:ring-3 focus-within:ring-ring/15"
        onSubmit={(e) => {
          e.preventDefault()
          if (text.trim()) onSend?.(text.trim())
          setText('')
        }}
      >
        {options.length ? (
          // the agents to mention, over the input; ↑ ↓ to choose, Enter or Tab to take, Esc to close
          <div
            id={listId}
            role="listbox"
            aria-label="Agents"
            className="absolute bottom-full left-2 mb-2 w-60 animate-in rounded-xl bg-popover p-1 shadow-popover fade-in-0 motion-enter"
          >
            {options.map((m, i) => (
              <div
                key={m.name}
                id={`${listId}-${i}`}
                role="option"
                tabIndex={-1}
                aria-selected={i === current}
                onMouseDown={(e) => {
                  e.preventDefault()
                  pick(m.name)
                }}
                className="flex h-8 cursor-default items-center gap-2 rounded-lg px-2 text-ui aria-selected:bg-accent"
              >
                {m.mark}
                {m.name}
                {m.note ? <span className="ml-auto text-xs text-muted-foreground">{m.note}</span> : null}
              </div>
            ))}
          </div>
        ) : null}
        {lead ? <div className="flex h-9 shrink-0 items-center">{lead}</div> : null}
        <label htmlFor={id} className="sr-only">
          {placeholder}
        </label>
        <Textarea
          variant="bare"
          ref={ref}
          id={id}
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          role={mentions ? 'combobox' : undefined}
          aria-autocomplete={mentions ? 'list' : undefined}
          aria-expanded={mentions ? options.length > 0 : undefined}
          aria-controls={options.length ? listId : undefined}
          aria-activedescendant={options.length ? `${listId}-${current}` : undefined}
          onKeyDown={(e) => {
            if (options.length) {
              if (e.key === 'ArrowDown' || e.key === 'ArrowUp') {
                e.preventDefault()
                setActive((current + (e.key === 'ArrowDown' ? 1 : options.length - 1)) % options.length)
                return
              }
              if (e.key === 'Enter' || e.key === 'Tab') {
                e.preventDefault()
                pick(options[current]!.name)
                return
              }
              if (e.key === 'Escape') {
                e.preventDefault()
                e.stopPropagation()
                setShut(text)
                return
              }
            }
            if (e.key === 'ArrowUp' && !text && recall) {
              e.preventDefault()
              fill(recall)
              return
            }
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              e.currentTarget.form?.requestSubmit()
            }
          }}
          placeholder={placeholder}
          className={cn(
            'min-h-9 min-w-0 flex-1 overscroll-contain py-2 text-sm leading-5',
            lead ? 'px-1.5' : 'px-3',
            // as a card: the text first, across the whole width
            'group-data-[tall=true]/cap:order-first group-data-[tall=true]/cap:basis-full group-data-[tall=true]/cap:px-3 group-data-[tall=true]/cap:pt-2.5',
          )}
        />
        <Button
          size="icon"
          variant={ready ? 'primary' : 'ghost'}
          type="submit"
          aria-label="Send"
          title="Send (Enter). Shift+Enter for a new line"
          data-role="send"
          disabled={!ready}
          className="ml-auto size-9 shrink-0 rounded-full disabled:opacity-40"
        >
          <ArrowUp />
        </Button>
      </form>
      {tools || meta ? (
        <div className="@container flex min-h-8 min-w-0 items-center gap-1 px-1 pt-1">
          {tools}
          {meta}
          <span className="min-w-2 flex-1" />
          {/* the key to press, once there's something to send and room to say it */}
          {ready ? (
            <span
              aria-hidden="true"
              className="flex shrink-0 items-center gap-1 pr-2 text-label whitespace-nowrap text-muted-foreground @max-[36rem]:hidden"
            >
              <Kbd>↵</Kbd> send
            </span>
          ) : null}
        </div>
      ) : null}
    </div>
  )
}

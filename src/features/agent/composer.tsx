import { ArrowUp } from 'lucide-react'
import type * as React from 'react'
import { useLayoutEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Textarea } from '@/components/ui/textarea'

/** The input's three rows of chips, given by the desk. */
export type ComposerParts = {
  /** above the text: where your words land (branch, owned files) and the last notice */
  context?: React.ReactNode
  /** under the text, on the left: who drives, who you're talking to */
  tools?: React.ReactNode
  /** under the text, on the right: what's true now (checks, what needs you) */
  status?: React.ReactNode
}

/**
 * The input, as one block, after Warp's: a raised card at the foot of the stream with where your words land above the
 * text, and the controls under it. It grows with what you type (up to six lines). Enter sends, Shift+Enter starts a
 * new line; the round key sends for the mouse and fills in once there's something to send.
 */
export function Composer({ placeholder, parts }: { placeholder: string; parts?: ComposerParts }) {
  const [text, setText] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)
  const ready = !!text.trim()

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 6 * 22 + 8) + 'px'
  }, [text])

  return (
    <div className="px-3 pt-1 pb-3">
      <form
        data-slot="composer"
        // the whole card is the field: a click anywhere outside a control puts the cursor in the text
        onMouseDown={(e) => {
          if (e.target === e.currentTarget) {
            e.preventDefault()
            ref.current?.focus()
          }
        }}
        className="@container rounded-xl border border-line-row bg-card shadow-raised transition-[border-color,box-shadow] focus-within:border-ring/60"
        onSubmit={(e) => {
          e.preventDefault()
          setText('')
        }}
      >
        {parts?.context ? (
          <div className="flex min-w-0 items-center gap-1.5 px-3.5 pt-2.5 text-label text-muted-foreground">
            {parts.context}
          </div>
        ) : null}
        <label htmlFor="ask" className="sr-only">
          {placeholder}
        </label>
        <Textarea
          variant="bare"
          ref={ref}
          id="ask"
          rows={1}
          value={text}
          onChange={(e) => setText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault()
              e.currentTarget.form?.requestSubmit()
            }
          }}
          placeholder={placeholder}
          className="min-h-9 w-full px-3.5 pt-2 pb-1.5 text-sm leading-normal"
        />
        <div className="flex min-w-0 items-center gap-1 px-1.5 pb-1.5">
          {parts?.tools}
          <span className="min-w-2 flex-1" />
          {parts?.status}
          {/* the key to press, once there's something to send and room to say it */}
          {ready ? (
            <span
              aria-hidden="true"
              className="flex items-center gap-1 pr-1 pl-1.5 text-label whitespace-nowrap text-muted-foreground @max-[40rem]:hidden"
            >
              <Kbd>↵</Kbd> send
            </span>
          ) : null}
          <Button
            size="icon-sm"
            variant={ready ? 'primary' : 'ghost'}
            type="submit"
            aria-label="Send"
            title="Send (Enter). Shift+Enter for a new line"
            data-role="send"
            disabled={!ready}
            className="rounded-full disabled:opacity-40"
          >
            <ArrowUp />
          </Button>
        </div>
      </form>
    </div>
  )
}

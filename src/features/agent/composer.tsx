import { ArrowUp } from 'lucide-react'
import type * as React from 'react'
import { useLayoutEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Textarea } from '@/components/ui/textarea'

/**
 * The input, as one block, after Warp's: a raised card at the foot of the stream, the text on top and under it only
 * what changes the message (who drives, who you're talking to) and Send. Status lives in the top bar, so the row fits
 * at any width. It grows with what you type (up to six lines). Enter sends, Shift+Enter starts a new line; the round
 * key sends for the mouse and fills in once there's something to send.
 */
export function Composer({ placeholder, tools }: { placeholder: string; tools?: React.ReactNode }) {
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
          className="min-h-10 w-full px-3.5 pt-3 pb-1.5 text-sm leading-normal"
        />
        <div className="flex min-w-0 items-center gap-1 px-1.5 pb-1.5">
          {tools}
          <span className="min-w-2 flex-1" />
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

import { ArrowUp } from 'lucide-react'
import type * as React from 'react'
import { useLayoutEffect, useRef, useState } from 'react'

import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'

/**
 * The input, as Warp's: one line on the window itself under a single hairline, growing with what you type (up to six
 * lines), with a row of small chips under it (mode, who you're talking to, branch, checks, what needs you). It lines up
 * with the entries above: the prompt mark sits in their icon column. Enter sends, Shift+Enter starts a new line; the
 * arrow sends for the mouse.
 */
export function Composer({
  placeholder,
  chips,
}: {
  placeholder: string
  /** the row under the input */
  chips?: React.ReactNode
}) {
  const [text, setText] = useState('')
  const ref = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 6 * 22 + 8) + 'px'
  }, [text])

  return (
    <div className="border-t border-line-row px-3 pt-3 pb-3">
      <form
        className="flex items-end gap-3 px-3"
        onSubmit={(e) => {
          e.preventDefault()
          setText('')
        }}
      >
        <span aria-hidden="true" className="w-4 shrink-0 pb-1.5 text-center font-mono text-sm text-muted-foreground">
          ›
        </span>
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
          className="min-h-8 flex-1 px-0 py-1.5 text-sm leading-normal"
        />
        <Button
          size="icon-sm"
          variant="ghost"
          type="submit"
          aria-label="Send"
          title="Send (Enter)"
          data-role="send"
          disabled={!text.trim()}
        >
          <ArrowUp />
        </Button>
      </form>
      {chips ? (
        <div className="@container mt-2 flex min-w-0 items-center gap-1 overflow-hidden px-1.5">{chips}</div>
      ) : null}
    </div>
  )
}

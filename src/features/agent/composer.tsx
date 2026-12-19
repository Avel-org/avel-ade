import type * as React from 'react'
import { useLayoutEffect, useRef, useState } from 'react'

import { Beam } from '@/components/beam'
import { Button } from '@/components/ui/button'
import { Kbd } from '@/components/ui/kbd'
import { Textarea } from '@/components/ui/textarea'

/**
 * The composer: one line to start, growing with what you type (up to six lines). Suggested questions show only
 * while it's empty, so they never crowd what you're writing. The agent key sits inside the well, so who you're talking
 * to is part of what you write.
 */
export function Composer({
  placeholder,
  prompts,
  agentKey,
  onSend,
}: {
  /** after a message goes: the agent's character hops (it was asked to do something) */
  onSend?: () => void
  placeholder: string
  prompts: string[]
  /** the key inside the well that says who you're talking to, and changes it */
  agentKey?: React.ReactNode
}) {
  const [text, setText] = useState('')
  const [focused, setFocused] = useState(false)
  const ref = useRef<HTMLTextAreaElement>(null)

  useLayoutEffect(() => {
    const el = ref.current
    if (!el) return
    el.style.height = 'auto'
    el.style.height = Math.min(el.scrollHeight, 6 * 22 + 8) + 'px'
  }, [text])

  return (
    <div className="space-y-2 border-t border-line-row p-3">
      {text.trim() === '' && prompts.length ? (
        <div className="-mx-3 flex [scrollbar-width:none] gap-2 overflow-x-auto px-3" aria-label="Suggested questions">
          {prompts.map((p) => (
            <Button key={p} size="sm" className="font-normal" onClick={() => setText(p)}>
              {p}
            </Button>
          ))}
        </div>
      ) : null}
      <Beam state={focused ? 'focus' : 'idle'} className="block rounded-2xl">
        <form
          onFocusCapture={() => setFocused(true)}
          onBlurCapture={(e) => {
            if (!e.currentTarget.contains(e.relatedTarget as Node | null)) setFocused(false)
          }}
          className="flex flex-col gap-1.5 rounded-2xl bg-key bg-linear-to-b from-transparent from-50% to-black/[0.035] p-2 shadow-raised dark:to-black/25"
          onSubmit={(e) => {
            e.preventDefault()
            if (text.trim()) onSend?.()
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
            className="min-h-8 px-1.5 py-1.5 text-sm leading-normal"
          />
          <div className="flex items-center justify-between gap-2">
            {agentKey ?? <span />}
            <Button size="sm" type="submit" data-role="send" disabled={!text.trim()} className="rounded-sm">
              Send
            </Button>
          </div>
        </form>
      </Beam>
      <p className="flex items-center gap-1.5 px-1 text-xs text-muted-foreground">
        <span className="flex-1">Supervised</span>
        <Kbd>↵</Kbd> send <Kbd>⇧↵</Kbd> new line
      </p>
    </div>
  )
}

import { type ComponentProps, useRef } from 'react'

import { Button } from './button'

/**
 * A key that picks a file: a Button that opens a hidden file input. The input stays out of the tab order; the key is
 * what you reach and press.
 */
export function FileButton({
  accept,
  onFile,
  children,
  ...props
}: Omit<ComponentProps<typeof Button>, 'onClick'> & { accept?: string; onFile: (file: File) => void }) {
  const input = useRef<HTMLInputElement>(null)
  return (
    <>
      <Button {...props} onClick={() => input.current?.click()}>
        {children}
      </Button>
      <input
        ref={input}
        type="file"
        accept={accept}
        hidden
        tabIndex={-1}
        aria-hidden="true"
        onChange={(e) => {
          const file = e.target.files?.[0]
          e.target.value = '' // the same file can be picked again
          if (file) onFile(file)
        }}
      />
    </>
  )
}

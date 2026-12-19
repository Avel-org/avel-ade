import { useState } from 'react'

import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'
import { Input } from '@/components/ui/input'
import { Field } from '@/components/ui/field'

/**
 * Asking whoever holds a module's lease to hand it over (lease.request). They answer on their device; nobody can
 * take a lease without the holder saying yes, or the lease running out.
 */
export function AskForLease({
  open,
  onOpenChange,
  holder,
  module,
  onSent,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  holder: string
  module: string
  onSent: (message: string) => void
}) {
  const [message, setMessage] = useState(`Could I take ${module} for an hour?`)
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>
          Ask {holder} for {module}
        </DialogTitle>
        <DialogDescription>
          {holder} gets this on their device. If they say yes, the lease moves to you and their agents stop at the next
          checkpoint. Their work stays in the log.
        </DialogDescription>
        <form
          className="space-y-4"
          onSubmit={(e) => {
            e.preventDefault()
            onOpenChange(false)
            onSent(message.trim())
          }}
        >
          <Field id="lease-msg" label="Message (optional)">
            <Input id="lease-msg" value={message} onChange={(e) => setMessage(e.target.value)} />
          </Field>
          <div className="flex justify-end gap-2">
            <DialogClose asChild>
              <Button type="button" variant="ghost">
                Cancel
              </Button>
            </DialogClose>
            <Button type="submit" variant="primary">
              Ask {holder}
            </Button>
          </div>
        </form>
      </DialogContent>
    </Dialog>
  )
}

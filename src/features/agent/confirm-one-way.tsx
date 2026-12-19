import { Button } from '@/components/ui/button'
import { Dialog, DialogClose, DialogContent, DialogDescription, DialogTitle } from '@/components/ui/dialog'

/**
 * A second, explicit yes before a choice that can't be undone (a one-way decision). In the app only: no system
 * prompt, no password. Cancel comes first, so it's where focus starts and Enter doesn't allow it by accident.
 */
export function ConfirmOneWay({
  open,
  onOpenChange,
  title,
  what,
  confirm,
  onConfirm,
}: {
  open: boolean
  onOpenChange: (open: boolean) => void
  title: string
  /** what will happen, as a short sentence */
  what: string
  /** the label of the key that goes ahead */
  confirm: string
  onConfirm: () => void
}) {
  return (
    <Dialog open={open} onOpenChange={onOpenChange}>
      <DialogContent>
        <DialogTitle>{title}</DialogTitle>
        <DialogDescription>{what} AVEL can’t undo this automatically.</DialogDescription>
        <div className="flex justify-end gap-2 pt-1">
          <DialogClose asChild>
            <Button variant="ghost">Cancel</Button>
          </DialogClose>
          <Button
            variant="destructive"
            onClick={() => {
              onOpenChange(false)
              onConfirm()
            }}
          >
            {confirm}
          </Button>
        </div>
      </DialogContent>
    </Dialog>
  )
}

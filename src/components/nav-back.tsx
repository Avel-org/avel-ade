import { useCanGoBack, useNavigate, useRouter } from '@tanstack/react-router'
import { ArrowLeft } from 'lucide-react'

import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

/**
 * Back, as a desktop app needs it: there's no browser bar in the window. It goes to the screen you came from, and when
 * there's none (the window opened straight here) it goes up to `up` instead, so it never does nothing.
 */
export function NavBack({ up = '/', label = 'Back', className }: { up?: string; label?: string; className?: string }) {
  const router = useRouter()
  const navigate = useNavigate()
  const canGoBack = useCanGoBack()
  return (
    <Button
      variant="ghost"
      size="icon-sm"
      aria-label={label}
      title={label}
      onClick={() => (canGoBack ? router.history.back() : void navigate({ to: up }))}
      className={cn('text-muted-foreground hover:text-foreground', className)}
    >
      <ArrowLeft />
    </Button>
  )
}

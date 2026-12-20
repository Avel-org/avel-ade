import { Link } from '@tanstack/react-router'

import { Button } from '@/components/ui/button'

import { StartCard, StartFrame } from './start-frame'

/** A link that leads nowhere: say so, and give the two ways out (back, or missions), never a blank page. */
export function NotFound() {
  return (
    <StartFrame className="grid place-items-center p-6" back="/">
      <StartCard className="w-[min(440px,100%)] space-y-3">
        <h1 className="text-lg font-semibold">This page doesn’t exist</h1>
        <p className="text-ui text-foreground-2">
          The link may be old, or the module may have been handed back. Your work is where you left it.
        </p>
        <Button asChild variant="primary" size="sm">
          <Link to="/">Go to missions</Link>
        </Button>
      </StartCard>
    </StartFrame>
  )
}

import { cn } from '@/lib/utils'

import { ProviderIcon } from './provider-icon'

// An agent is its name and its tool's mark: no face, no character. People keep their initials, so the two never get
// confused.
export function AgentMark({ tool, size = 24, className }: { tool?: string; size?: number; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn('inline-grid shrink-0 place-items-center rounded-full bg-well shadow-inset', className)}
      style={{ width: size, height: size }}
    >
      <ProviderIcon tool={tool} size={Math.round(size * 0.55)} />
    </span>
  )
}

export function PersonAvatar({ initials, className }: { initials: string; className?: string }) {
  return (
    <span
      aria-hidden="true"
      className={cn(
        // pt-0.5: Geist's capitals sit about 1px high in a circle; this centres their ink (measured).
        'inline-grid size-8 shrink-0 place-items-center rounded-full bg-well pt-0.5 text-xs font-semibold shadow-inset',
        className,
      )}
    >
      {initials}
    </span>
  )
}

import { createRootRoute, Outlet, useRouterState } from '@tanstack/react-router'

import { setCharacterDefaults } from '@/components/brand/character'
import { CHARACTERS } from '@/demo/m4'

// Demo: the known agents' characters. With the engine they come with each agent profile.
setCharacterDefaults(CHARACTERS)

// Each new page fades in (enter only: the old one is already gone). Keyed by path, so a change of ?demo= or a sheet
// opening doesn't replay it.
function Page() {
  const path = useRouterState({ select: (s) => s.location.pathname })
  return (
    <div key={path} className="h-full animate-in fade-in-0 motion-enter">
      <Outlet />
    </div>
  )
}

export const Route = createRootRoute({
  component: Page,
  notFoundComponent: () => <p className="p-6 text-muted-foreground">Nothing here.</p>,
})

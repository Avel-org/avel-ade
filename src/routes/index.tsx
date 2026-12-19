import { createFileRoute, redirect } from '@tanstack/react-router'

import { Home, HOME_STATES, type HomeState } from '@/features/start/home'
import { hasScanned, isSignedIn, isWelcomed } from '@/features/start/device'

// Home. First run goes welcome → sign in → find agents; after that, a device that isn't signed in goes to sign in.
// (The desk's routes don't check yet; with the engine, auth.status will guard every route.) ?demo= shows Missions with
// no work, still loading, or unable to load.
export const Route = createFileRoute('/')({
  validateSearch: (search: Record<string, unknown>): { demo?: HomeState } => ({
    demo: HOME_STATES.find((s) => s === search.demo),
  }),
  beforeLoad: () => {
    if (!isSignedIn()) throw redirect({ to: isWelcomed() ? '/sign-in' : '/welcome' })
    if (!hasScanned()) throw redirect({ to: '/find-agents' })
  },
  component: HomeRoute,
})

function HomeRoute() {
  const { demo } = Route.useSearch()
  return <Home state={demo ?? 'ready'} />
}

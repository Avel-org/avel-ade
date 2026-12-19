import { createFileRoute } from '@tanstack/react-router'

import { Setup } from '@/features/start/setup'

// Taking a module for the first time on this device.
export const Route = createFileRoute('/setup/$mission/$module')({ component: SetupRoute })

function SetupRoute() {
  const { mission, module } = Route.useParams()
  return <Setup missionId={mission} moduleId={module} />
}

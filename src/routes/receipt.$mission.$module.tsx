import { createFileRoute } from '@tanstack/react-router'

import { ReceiptPage } from '@/features/start/receipt-page'

// The receipt of a module handed back before.
export const Route = createFileRoute('/receipt/$mission/$module')({ component: ReceiptRoute })

function ReceiptRoute() {
  const { mission, module } = Route.useParams()
  return <ReceiptPage missionId={mission} moduleId={module} />
}

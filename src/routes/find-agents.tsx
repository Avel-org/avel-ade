import { createFileRoute } from '@tanstack/react-router'

import { FindAgents } from '@/features/start/find-agents'

export const Route = createFileRoute('/find-agents')({ component: FindAgents })

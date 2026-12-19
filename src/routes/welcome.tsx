import { createFileRoute } from '@tanstack/react-router'

import { Welcome } from '@/features/start/welcome'

export const Route = createFileRoute('/welcome')({ component: Welcome })

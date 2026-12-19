import { createFileRoute } from '@tanstack/react-router'

import { SignIn } from '@/features/start/sign-in'

export const Route = createFileRoute('/sign-in')({ component: SignIn })

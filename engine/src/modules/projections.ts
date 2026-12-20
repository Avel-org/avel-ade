// Every module's part in a replay. A module whose rows can be rebuilt from the log adds its projection here; the
// replay test then checks its live rows against the log on every run.

import { sessionProjection, type Projection } from './sessions/index.ts'

export const PROJECTIONS: readonly Projection[] = [sessionProjection]

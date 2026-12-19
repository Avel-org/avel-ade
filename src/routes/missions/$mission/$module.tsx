import { createFileRoute } from '@tanstack/react-router'

import { Desk } from '@/features/desk/desk'
import { MODES, type Mode } from '@/demo/m4'
import { type DeskState, isDeskState } from '@/demo/states'

// Who drives is in the URL (?mode=agent), so a link opens the desk the way it was left. ?demo= shows one of the desk's
// states (src/demo/states.ts).
export const Route = createFileRoute('/missions/$mission/$module')({
  validateSearch: (search: Record<string, unknown>): { mode?: Mode; demo?: DeskState } => ({
    mode: MODES.some((m) => m.id === search.mode) ? (search.mode as Mode) : undefined,
    demo: isDeskState(search.demo) ? search.demo : undefined,
  }),
  component: ModuleDesk,
})

function ModuleDesk() {
  const { mode = 'pair', demo } = Route.useSearch()
  const { mission } = Route.useParams()
  const navigate = Route.useNavigate()
  return (
    <Desk
      mode={mode}
      onMode={(m) => navigate({ search: (s) => ({ ...s, mode: m }), replace: true })}
      demo={demo}
      onDemo={(d) => navigate({ search: (s) => ({ ...s, demo: d }), replace: true })}
      practice={mission === 'practice'}
    />
  )
}

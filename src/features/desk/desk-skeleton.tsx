import { AvelA } from '@/components/presence'
import { Skeleton } from '@/components/ui/skeleton'
import { M4 } from '@/demo/m4'

// While the module opens (session.current and files.tree on their way), the desk keeps its shape: the same panels, in
// the same places, as placeholders. Nothing jumps when the real ones arrive.
const LINES = [62, 48, 0, 70, 54, 40, 0, 66, 58, 74, 36, 0, 52, 44]

export function DeskSkeleton({ workspace, agent }: { workspace: boolean; agent: boolean }) {
  return (
    <main
      aria-busy="true"
      aria-label={`Opening ${M4.module}`}
      className="desk-main flex min-h-0 flex-1 border-y border-line-row"
    >
      <h1 className="sr-only">Opening {M4.module}…</h1>
      {workspace ? (
        <div className="w-[clamp(220px,20vw,272px)] shrink-0 space-y-3 border-r border-line-row p-3">
          <Skeleton className="h-4 w-24" />
          {[80, 64, 72, 0, 56, 68, 60].map((w, i) =>
            w ? <Skeleton key={i} className="h-3.5" style={{ width: `${w}%` }} /> : <div key={i} className="h-2" />,
          )}
        </div>
      ) : null}
      <div className="min-w-0 flex-1 space-y-2.5 p-4 pt-14">
        {LINES.map((w, i) =>
          w ? (
            <div key={i} className="flex items-center gap-4">
              <Skeleton className="h-3 w-5" />
              <Skeleton className="h-3" style={{ width: `${w}%` }} />
            </div>
          ) : (
            <div key={i} className="h-3" />
          ),
        )}
      </div>
      {agent ? (
        <div className="w-[clamp(300px,26vw,360px)] shrink-0 space-y-4 border-l border-line-row p-3">
          <div className="flex items-center gap-3">
            <AvelA state="working" size={52} />
            <span className="text-ui text-muted-foreground">Opening {M4.module}…</span>
          </div>
          {[90, 76, 84, 0, 60, 70].map((w, i) =>
            w ? <Skeleton key={i} className="h-3.5" style={{ width: `${w}%` }} /> : <div key={i} className="h-2" />,
          )}
        </div>
      ) : null}
    </main>
  )
}

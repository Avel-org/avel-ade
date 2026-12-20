import { Link } from '@tanstack/react-router'
import { useEffect, useState } from 'react'

import { Button } from '@/components/ui/button'
import { MISSIONS, PAST_RECEIPTS } from '@/demo/start'
import { factorySign } from '@/features/handback/demo-factory'
import type { SignedReceipt } from '@/features/handback/proof'
import { Ticket } from '@/features/handback/ticket'

import { StartCard, StartFrame } from './start-frame'

/**
 * A module handed back before: its receipt from the factory (receipt.get) and the check this device can run on it
 * (receipt.check). Reached from Missions and from the workspace's list of sessions.
 */
export function ReceiptPage({ missionId, moduleId }: { missionId: string; moduleId: string }) {
  const mission = MISSIONS.find((m) => m.id === missionId)
  const past = PAST_RECEIPTS[moduleId]
  const [proof, setProof] = useState<{ signed: SignedReceipt; key: ArrayBuffer } | null>(null)

  useEffect(() => {
    if (!past) return
    let live = true
    // Demo: the stand-in factory signs it now. The engine fetches the stored receipt instead.
    void factorySign({
      id: past.id,
      module: past.module,
      commit: past.commit,
      lockedTests: past.lockedTests,
      hiddenTests: past.hiddenTests,
      createdAt: past.createdAt,
    }).then(({ signed, publicKey }) => live && setProof({ signed, key: publicKey }))
    return () => {
      live = false
    }
  }, [past])

  return (
    <StartFrame className="p-6" back="/">
      <div className="mx-auto w-[min(560px,100%)] space-y-5">
        <nav aria-label="Breadcrumb" className="text-ui text-muted-foreground">
          <Link to="/" className="hover:text-foreground hover:underline">
            Missions
          </Link>{' '}
          › {mission?.name ?? missionId}
        </nav>
        {past ? (
          <>
            <div className="space-y-1">
              <h1 className="text-xl font-semibold text-balance">Receipt for {past.module}</h1>
              <p className="text-ui text-muted-foreground">{past.session}</p>
            </div>
            <StartCard className="p-5">
              {proof ? (
                <Ticket signed={proof.signed} publicKey={proof.key} />
              ) : (
                <p className="text-ui text-muted-foreground" aria-live="polite">
                  Fetching the receipt…
                </p>
              )}
            </StartCard>
          </>
        ) : (
          <StartCard className="space-y-2">
            <h1 className="text-lg font-semibold">No receipt yet</h1>
            <p className="text-foreground-2">
              This module hasn’t been handed back, so the factory hasn’t signed anything.
            </p>
            <Button asChild size="sm" variant="primary">
              <Link to="/">Go to missions</Link>
            </Button>
          </StartCard>
        )}
      </div>
    </StartFrame>
  )
}

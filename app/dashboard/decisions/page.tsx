'use client'

import { useState, useEffect } from 'react'
import { DecisionLineageBoard } from '@/components/DecisionLineageBoard'
import type { ActionItem, DecisionWithMeeting } from '@/lib/types'
import { toast } from 'sonner'

export default function DecisionsPage() {
  const [decisions, setDecisions] = useState<DecisionWithMeeting[]>([])
  const [zombieTasks, setZombieTasks] = useState<
    Array<ActionItem & { meeting_title?: string; stale_streak: number }>
  >([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/decisions')
      .then((res) => {
        if (!res.ok) throw new Error('Failed to load decisions')
        return res.json()
      })
      .then((data) => {
        setDecisions(data.decisions ?? [])
        setZombieTasks(data.zombieTasks ?? [])
      })
      .catch(() => toast.error('Failed to load decision ledger'))
      .finally(() => setLoading(false))
  }, [])

  return (
    <div className="p-5 sm:p-8 lg:p-10 flex flex-col min-h-full gap-8">
      <div>
        <h1 className="text-[26px] sm:text-[32px] font-bold tracking-tight leading-none mb-2" style={{ color: 'var(--text-1)' }}>
          Decision Ledger
        </h1>
        <p className="text-[14px] font-medium" style={{ color: 'var(--text-2)' }}>
          Cross-meeting architectural decisions, drift alerts, ADR exports &amp; zombie tasks
        </p>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2, 3].map((i) => (
            <div key={i} className="h-32 rounded-2xl shimmer border" style={{ borderColor: 'var(--border)' }} />
          ))}
        </div>
      ) : (
        <DecisionLineageBoard decisions={decisions} zombieTasks={zombieTasks} />
      )}
    </div>
  )
}

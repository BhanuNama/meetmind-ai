'use client'

import { useState } from 'react'
import Link from 'next/link'
import { motion } from 'framer-motion'
import {
  GitBranch,
  AlertTriangle,
  CheckCircle2,
  History,
  FileDown,
  Clock,
  ArrowUpRight,
  Skull,
  Copy,
} from 'lucide-react'
import { toast } from 'sonner'
import type { ActionItem, DecisionStatus, DecisionWithMeeting } from '@/lib/types'
import { formatTimestamp } from '@/lib/verify/spanGrounder'
import { buildGitHubIssueTemplate, downloadADRMarkdown } from '@/lib/export/artifacts'
import { SpotlightCard, AnimatedNumber } from '@/components/ui/motion-primitives'

interface DecisionLineageBoardProps {
  decisions: DecisionWithMeeting[]
  zombieTasks: Array<ActionItem & { meeting_title?: string; stale_streak: number }>
}

const STATUS_STYLE: Record<DecisionStatus, { bg: string; color: string; border: string }> = {
  ACTIVE: { bg: 'var(--success-bg)', color: 'var(--success)', border: 'var(--success-border)' },
  CONFLICTING: { bg: 'var(--danger-bg)', color: 'var(--danger)', border: 'var(--danger-border)' },
  SUPERSEDED: { bg: 'var(--warning-bg)', color: 'var(--warning)', border: 'var(--warning-border)' },
}

export function DecisionLineageBoard({ decisions, zombieTasks }: DecisionLineageBoardProps) {
  const [filter, setFilter] = useState<'ALL' | DecisionStatus>('ALL')

  const activeCount = decisions.filter((d) => (d.status ?? 'ACTIVE') === 'ACTIVE').length
  const conflictCount = decisions.filter((d) => d.status === 'CONFLICTING').length
  const supersededCount = decisions.filter((d) => d.status === 'SUPERSEDED').length

  const filtered =
    filter === 'ALL' ? decisions : decisions.filter((d) => (d.status ?? 'ACTIVE') === filter)

  const copyIssue = async (item: ActionItem & { meeting_title?: string }) => {
    const md = buildGitHubIssueTemplate(item)
    await navigator.clipboard.writeText(md)
    toast.success('GitHub Issue template copied to clipboard')
  }

  return (
    <div className="space-y-7 pb-10">
      {/* KPI Summary Cards */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Active Decisions', val: activeCount, sub: 'source of truth', icon: CheckCircle2, color: 'var(--success)' },
          { label: 'Drift Alerts', val: conflictCount, sub: 'contradictions', icon: AlertTriangle, color: 'var(--danger)' },
          { label: 'Superseded', val: supersededCount, sub: 'refined choices', icon: History, color: 'var(--warning)' },
          { label: 'Zombie Tasks', val: zombieTasks.length, sub: '>= 3 meetings', icon: Skull, color: 'var(--accent)' },
        ].map((card) => {
          const Icon = card.icon
          return (
            <SpotlightCard key={card.label} className="p-5 flex flex-col justify-between min-h-[120px]">
              <div className="flex items-center justify-between mb-3">
                <span className="text-[12.5px] font-bold" style={{ color: 'var(--text-2)' }}>
                  {card.label}
                </span>
                <Icon className="w-4 h-4" style={{ color: card.color }} />
              </div>
              <div className="flex items-baseline gap-2">
                <span className="text-[32px] font-black leading-none" style={{ color: 'var(--text-1)' }}>
                  <AnimatedNumber value={card.val} />
                </span>
                <span className="text-[11.5px] font-semibold" style={{ color: 'var(--text-3)' }}>
                  {card.sub}
                </span>
              </div>
            </SpotlightCard>
          )
        })}
      </div>

      {/* Filter Pills */}
      <div
        className="inline-flex flex-wrap items-center gap-1 p-1.5 rounded-2xl border"
        style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
      >
        {(['ALL', 'ACTIVE', 'CONFLICTING', 'SUPERSEDED'] as const).map((status) => (
          <button
            key={status}
            onClick={() => setFilter(status)}
            className="relative px-4 py-1.5 rounded-xl text-[12.5px] font-bold transition-colors"
            style={{ color: filter === status ? 'var(--text-1)' : 'var(--text-3)' }}
          >
            {filter === status && (
              <motion.div
                layoutId="decision-filter-pill"
                transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                className="absolute inset-0 rounded-xl border shadow-sm"
                style={{ background: 'var(--surface)', borderColor: 'var(--accent-border)' }}
              />
            )}
            <span className="relative z-10">
              {status === 'ALL' ? `All (${decisions.length})` : status}
            </span>
          </button>
        ))}
      </div>

      {/* Decision Lineage Timeline */}
      {filtered.length === 0 ? (
        <div className="studio-card flex flex-col items-center py-16 text-center">
          <GitBranch className="h-8 w-8 mb-3" style={{ color: 'var(--text-3)' }} />
          <p className="text-[16px] font-bold" style={{ color: 'var(--text-1)' }}>
            No decisions in this view
          </p>
          <p className="text-[13.5px] mt-1 max-w-md" style={{ color: 'var(--text-2)' }}>
            Process meetings to build your engineering decision ledger and detect cross-meeting drift.
          </p>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((d, idx) => {
            const status = (d.status ?? 'ACTIVE') as DecisionStatus
            const sStyle = STATUS_STYLE[status] ?? STATUS_STYLE.ACTIVE
            const ts = formatTimestamp(d.start_seconds)

            return (
              <motion.div
                key={d.id}
                initial={{ opacity: 0, y: 8 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ delay: idx * 0.03 }}
                className="studio-card p-6"
              >
                <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-4">
                  <div className="space-y-2.5 flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-2">
                      <span
                        className="text-[10.5px] font-black px-2.5 py-0.5 rounded-full border"
                        style={{ background: sStyle.bg, color: sStyle.color, borderColor: sStyle.border }}
                      >
                        {status}
                      </span>
                      <Link
                        href={`/dashboard/meetings/${d.meeting_id}`}
                        className="inline-flex items-center gap-1 text-[12px] font-bold px-2.5 py-1 rounded-lg border transition-colors"
                        style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text-2)' }}
                      >
                        {d.meeting_title ?? 'Meeting'}
                        {ts && (
                          <span className="inline-flex items-center gap-1 ml-1" style={{ color: 'var(--accent)' }}>
                            <Clock className="h-3 w-3" /> {ts}
                          </span>
                        )}
                        <ArrowUpRight className="h-3 w-3" />
                      </Link>
                      <span className="text-[12px] font-medium" style={{ color: 'var(--text-3)' }}>
                        {new Date(d.created_at).toLocaleDateString()}
                      </span>
                    </div>

                    <p className="text-[16px] font-bold leading-snug" style={{ color: 'var(--text-1)' }}>
                      {d.decision_text}
                    </p>

                    {d.source_quote && (
                      <p
                        className="text-[13px] italic px-3.5 py-2.5 rounded-xl border"
                        style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text-2)' }}
                      >
                        &ldquo;{d.source_quote}&rdquo;
                      </p>
                    )}

                    {(d.superseded_decision || d.drift_reason) && (
                      <div
                        className="mt-2 p-3.5 rounded-xl border space-y-1.5"
                        style={{ background: 'var(--danger-bg)', borderColor: 'var(--danger-border)' }}
                      >
                        <div className="flex items-center gap-1.5 text-[12px] font-bold" style={{ color: 'var(--danger)' }}>
                          <GitBranch className="h-3.5 w-3.5" />
                          Decision Drift Lineage
                        </div>
                        {d.drift_reason && (
                          <p className="text-[13px] font-medium" style={{ color: 'var(--text-1)' }}>
                            {d.drift_reason}
                          </p>
                        )}
                        {d.superseded_decision && (
                          <Link
                            href={`/dashboard/meetings/${d.superseded_decision.meeting_id}`}
                            className="inline-flex items-center gap-1.5 text-[12px] font-semibold hover:underline"
                            style={{ color: 'var(--danger)' }}
                          >
                            Prior decision ({d.superseded_decision.meeting_title}): &ldquo;
                            {d.superseded_decision.decision_text}&rdquo;
                          </Link>
                        )}
                      </div>
                    )}
                  </div>

                  <button
                    onClick={() => {
                      downloadADRMarkdown(d, idx)
                      toast.success(`Exported ADR-${String(idx + 1).padStart(3, '0')}.md`)
                    }}
                    className="shrink-0 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-[12px] font-bold border transition-colors"
                    style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text-1)' }}
                  >
                    <FileDown className="h-3.5 w-3.5" /> Export ADR
                  </button>
                </div>
              </motion.div>
            )
          })}
        </div>
      )}

      {/* Zombie Action-Item Detector */}
      {zombieTasks.length > 0 && (
        <div
          className="p-6 rounded-2xl border space-y-4"
          style={{ background: 'var(--accent-light)', borderColor: 'var(--accent-border)' }}
        >
          <div className="flex items-center gap-2.5">
            <Skull className="h-5 w-5" style={{ color: 'var(--accent)' }} />
            <div>
              <h4 className="text-[15.5px] font-bold" style={{ color: 'var(--text-1)' }}>
                Zombie Action Items ({zombieTasks.length})
              </h4>
              <p className="text-[12.5px]" style={{ color: 'var(--text-2)' }}>
                Open tasks recurring unfinished across 3 or more chronological meetings
              </p>
            </div>
          </div>

          <div className="space-y-2.5">
            {zombieTasks.map((task) => (
              <div
                key={task.id}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 p-4 rounded-xl border"
                style={{ background: 'var(--surface)', borderColor: 'var(--border)' }}
              >
                <div className="space-y-1">
                  <div className="flex items-center gap-2">
                    <span
                      className="text-[11px] font-black px-2 py-0.5 rounded-full"
                      style={{ background: 'var(--accent-light)', color: 'var(--accent-text)' }}
                    >
                      {task.stale_streak}x Stale Streak
                    </span>
                    {task.owner && (
                      <span className="text-[12px] font-semibold" style={{ color: 'var(--text-3)' }}>
                        Owner: {task.owner}
                      </span>
                    )}
                  </div>
                  <p className="text-[14px] font-semibold" style={{ color: 'var(--text-1)' }}>
                    {task.task}
                  </p>
                </div>
                <button
                  onClick={() => copyIssue(task)}
                  className="btn-accent shrink-0 inline-flex items-center gap-1.5 h-8 px-3 rounded-lg text-[12px] font-bold"
                >
                  <Copy className="h-3.5 w-3.5" /> Copy GitHub Issue
                </button>
              </div>
            ))}
          </div>
        </div>
      )}
    </div>
  )
}

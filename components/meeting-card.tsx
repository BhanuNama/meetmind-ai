'use client'

import { useRouter } from 'next/navigation'
import { Calendar, Clock, Trash2, ArrowUpRight, Loader2, Mic2 } from 'lucide-react'
import { SpotlightCard } from '@/components/ui/motion-primitives'
import type { Meeting } from '@/lib/types'

const STATUS = {
  done: {
    label: 'Processed',
    bg: 'var(--success-bg)',
    color: 'var(--success)',
    border: 'var(--success-border)',
  },
  processing: {
    label: 'Processing…',
    bg: 'var(--accent-light)',
    color: 'var(--accent)',
    border: 'var(--accent-border)',
  },
  pending: {
    label: 'Pending',
    bg: 'var(--warning-bg)',
    color: 'var(--warning)',
    border: 'var(--warning-border)',
  },
  failed: {
    label: 'Failed',
    bg: 'var(--danger-bg)',
    color: 'var(--danger)',
    border: 'var(--danger-border)',
  },
} as const

interface Props {
  meeting: Meeting
  onDelete: (id: string) => void
}

export function MeetingCard({ meeting, onDelete }: Props) {
  const router = useRouter()
  const s = STATUS[meeting.status as keyof typeof STATUS] ?? STATUS.pending

  const formattedDate = new Date(meeting.created_at).toLocaleDateString('en-US', {
    month: 'short',
    day: 'numeric',
  })
  const duration = meeting.duration_seconds
    ? `${Math.max(1, Math.round(meeting.duration_seconds / 60))}m`
    : null

  return (
    <SpotlightCard
      onClick={() => router.push(`/dashboard/meetings/${meeting.id}`)}
      className="group cursor-pointer px-5 py-4"
    >
      <div className="flex flex-col sm:flex-row sm:items-center gap-4">
        <div
          className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border"
          style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
        >
          <Mic2 className="h-4.5 w-4.5" style={{ color: 'var(--accent)' }} />
        </div>

        <div className="flex-1 min-w-0">
          <div className="flex items-center gap-2 mb-1.5">
            <p className="text-[15px] font-bold truncate" style={{ color: 'var(--text-1)' }}>
              {meeting.title}
            </p>
            {(meeting.status === 'processing' || meeting.status === 'pending') && (
              <Loader2 className="h-3.5 w-3.5 shrink-0 animate-spin" style={{ color: 'var(--accent)' }} />
            )}
          </div>

          <div className="flex items-center gap-3 flex-wrap">
            <span
              className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-0.5 rounded-full border"
              style={{ background: s.bg, color: s.color, borderColor: s.border }}
            >
              <span className="h-1.5 w-1.5 rounded-full bg-current" />
              {s.label}
            </span>
            <span className="flex items-center gap-1 text-[12px] font-medium" style={{ color: 'var(--text-3)' }}>
              <Calendar className="h-3.5 w-3.5" />
              {formattedDate}
            </span>
            {duration && (
              <span className="flex items-center gap-1 text-[12px] font-medium" style={{ color: 'var(--text-3)' }}>
                <Clock className="h-3.5 w-3.5" />
                {duration}
              </span>
            )}
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0">
          <button
            className="h-9 w-9 rounded-xl flex items-center justify-center border transition-colors hover:border-rose-200 hover:bg-rose-50"
            style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text-3)' }}
            onClick={(e) => {
              e.stopPropagation()
              onDelete(meeting.id)
            }}
            title="Delete Meeting"
          >
            <Trash2 className="h-4 w-4 hover:text-rose-600 transition-colors" />
          </button>

          <div
            className="h-9 w-9 rounded-xl flex items-center justify-center border transition-transform group-hover:translate-x-0.5"
            style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text-2)' }}
          >
            <ArrowUpRight className="h-4 w-4 group-hover:text-blue-600 transition-colors" />
          </div>
        </div>
      </div>
    </SpotlightCard>
  )
}

'use client'

import { BarChart3, Clock, MessageSquare } from 'lucide-react'
import type { SpeakerSegment } from '@/lib/types'

interface TalkTimeTelemetryProps {
  segments: SpeakerSegment[] | null | undefined
  durationSeconds?: number | null
  transcriptText?: string
}

interface SpeakerStat {
  label: string
  seconds: number
  words: number
  sharePct: number
  longestTurnSeconds: number
}

export function TalkTimeTelemetry({
  segments,
  durationSeconds,
  transcriptText,
}: TalkTimeTelemetryProps) {
  if (!segments || segments.length === 0) {
    return null
  }

  const bySpeaker = new Map<string, { seconds: number; words: number; longest: number }>()

  for (const seg of segments) {
    const speaker = seg.speaker || 'Speaker 1'
    const dur = Math.max(0.2, (seg.end ?? 0) - (seg.start ?? 0))
    const words = seg.words?.length ?? seg.text.trim().split(/\s+/).filter(Boolean).length
    const prev = bySpeaker.get(speaker) ?? { seconds: 0, words: 0, longest: 0 }
    bySpeaker.set(speaker, {
      seconds: prev.seconds + dur,
      words: prev.words + words,
      longest: Math.max(prev.longest, dur),
    })
  }

  const totalSpokenSeconds = Array.from(bySpeaker.values()).reduce((a, b) => a + b.seconds, 0)
  const totalWords =
    Array.from(bySpeaker.values()).reduce((a, b) => a + b.words, 0) ||
    (transcriptText ? transcriptText.trim().split(/\s+/).filter(Boolean).length : 0)

  const stats: SpeakerStat[] = Array.from(bySpeaker.entries())
    .map(([label, v]) => ({
      label,
      seconds: v.seconds,
      words: v.words,
      sharePct: totalSpokenSeconds > 0 ? Math.round((v.seconds / totalSpokenSeconds) * 100) : 100,
      longestTurnSeconds: v.longest,
    }))
    .sort((a, b) => b.seconds - a.seconds)

  const effectiveDuration = durationSeconds || Math.round(totalSpokenSeconds)
  const wpm = effectiveDuration > 0 ? Math.round((totalWords / effectiveDuration) * 60) : 0
  const maxTurn = Math.max(...stats.map((s) => s.longestTurnSeconds), 0)

  const barColors = ['#818cf8', '#34d399', '#fbbf24', '#fb7185', '#22d3ee']

  return (
    <div className="studio-card p-6 sm:p-8 space-y-5">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div
            className="p-2 rounded-xl border"
            style={{ background: 'var(--accent-light)', borderColor: 'var(--accent-border)' }}
          >
            <BarChart3 className="h-4.5 w-4.5" style={{ color: 'var(--accent)' }} />
          </div>
          <div>
            <p className="text-[16px] font-bold" style={{ color: 'var(--text-1)' }}>
              Talk-Time &amp; Cadence Telemetry
            </p>
            <p className="text-[12.5px] font-medium" style={{ color: 'var(--text-3)' }}>
              Derived from Whisper word &amp; segment timestamps
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2.5 text-[12px] font-bold">
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border"
            style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text-1)' }}
          >
            <MessageSquare className="h-3.5 w-3.5" style={{ color: 'var(--accent)' }} />
            {wpm} WPM
          </span>
          <span
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border"
            style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text-1)' }}
          >
            <Clock className="h-3.5 w-3.5" style={{ color: 'var(--warning)' }} />
            Longest turn: {Math.round(maxTurn)}s
          </span>
        </div>
      </div>

      <div className="h-3 w-full rounded-full overflow-hidden flex" style={{ background: 'var(--surface-2)' }}>
        {stats.map((s, i) => (
          <div
            key={s.label}
            className="h-full transition-all"
            style={{
              width: `${Math.max(4, s.sharePct)}%`,
              background: barColors[i % barColors.length],
            }}
            title={`${s.label}: ${s.sharePct}%`}
          />
        ))}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
        {stats.map((s, i) => (
          <div
            key={s.label}
            className="flex items-center justify-between p-3.5 rounded-xl border"
            style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
          >
            <div className="flex items-center gap-2.5 min-w-0">
              <span
                className="h-2.5 w-2.5 rounded-full shrink-0"
                style={{ background: barColors[i % barColors.length] }}
              />
              <div className="min-w-0">
                <p className="text-[13px] font-bold truncate" style={{ color: 'var(--text-1)' }}>
                  {s.label}
                </p>
                <p className="text-[11px] font-medium" style={{ color: 'var(--text-3)' }}>
                  {s.words} words · {Math.round(s.seconds)}s
                </p>
              </div>
            </div>
            <span className="text-[14px] font-black" style={{ color: 'var(--text-1)' }}>
              {s.sharePct}%
            </span>
          </div>
        ))}
      </div>
    </div>
  )
}

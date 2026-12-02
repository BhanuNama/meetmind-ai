'use client'

import { useState, useEffect, useCallback } from 'react'
import Link from 'next/link'
import { Plus, Search, Briefcase, Mic2, GitBranch, CheckCircle2, Clock, Radio } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { useUser } from '@clerk/nextjs'
import { MeetingCard } from '@/components/meeting-card'
import { UploadMeetingModal } from '@/components/upload-meeting-modal'
import { SearchBox } from '@/components/search-box'
import { SpotlightCard, AnimatedNumber } from '@/components/ui/motion-primitives'
import { toast } from 'sonner'
import type { Meeting } from '@/lib/types'

const SkeletonCard = () => (
  <div className="h-[74px] rounded-2xl shimmer border" style={{ borderColor: 'var(--border)' }} />
)

export default function DashboardPage() {
  const { user } = useUser()
  const [meetings, setMeetings] = useState<Meeting[]>([])
  const [loading, setLoading] = useState(true)
  const [uploadOpen, setUploadOpen] = useState(false)
  const [tab, setTab] = useState<'meetings' | 'search'>('meetings')

  const loadMeetings = useCallback(async () => {
    try {
      const res = await fetch('/api/meetings')
      if (!res.ok) throw new Error()
      setMeetings(await res.json())
    } catch {
      toast.error('Failed to load meetings')
    } finally {
      setLoading(false)
    }
  }, [])

  useEffect(() => {
    loadMeetings()
  }, [loadMeetings])

  useEffect(() => {
    const busy = meetings.filter((m) => m.status === 'processing' || m.status === 'pending')
    if (!busy.length) return
    const t = setInterval(loadMeetings, 3000)
    return () => clearInterval(t)
  }, [meetings, loadMeetings])

  const handleDelete = (id: string) => {
    const meeting = meetings.find((m) => m.id === id)
    toast(`Delete "${meeting?.title ?? 'this meeting'}"?`, {
      description: 'This will permanently remove the meeting and all its data.',
      action: {
        label: 'Delete',
        onClick: async () => {
          setMeetings((p) => p.filter((m) => m.id !== id))
          try {
            await fetch(`/api/meetings/${id}`, { method: 'DELETE' })
            toast.success('Meeting deleted')
          } catch {
            toast.error('Failed to delete')
            loadMeetings()
          }
        },
      },
      cancel: { label: 'Cancel', onClick: () => {} },
    })
  }

  const done = meetings.filter((m) => m.status === 'done').length
  const processing = meetings.filter((m) => m.status === 'processing' || m.status === 'pending').length
  const totalMins = Math.round(meetings.reduce((acc, m) => acc + (m.duration_seconds || 0), 0) / 60)

  return (
    <div className="p-5 sm:p-8 lg:p-10 flex flex-col min-h-full gap-8">
      {/* Header */}
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25 }}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div>
          <h1 className="text-[26px] sm:text-[32px] font-bold tracking-tight leading-none mb-2" style={{ color: 'var(--text-1)' }}>
            Welcome back, {user?.firstName || 'Engineer'}
          </h1>
          <p className="text-[14px] font-medium" style={{ color: 'var(--text-2)' }}>
            Capture live meetings, track decision drift, and query your team memory.
          </p>
        </div>

        <div className="flex items-center gap-2.5">
          <button
            onClick={() => setTab('search')}
            className="hidden sm:flex items-center gap-2 h-10 px-4 rounded-xl text-[13px] font-medium border transition-colors"
            style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-2)' }}
          >
            <Search className="w-4 h-4" />
            <span>Quick search…</span>
          </button>
          <button
            onClick={() => setUploadOpen(true)}
            className="btn-primary h-10 px-5 rounded-xl text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 w-full sm:w-auto"
          >
            <Plus className="w-4 h-4" />
            New Capture
          </button>
        </div>
      </motion.div>

      {/* KPI Row with SpotlightCard & AnimatedNumber */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Meetings', val: meetings.length, suffix: '', icon: Briefcase, color: 'var(--accent)' },
          { label: 'Processed', val: done, suffix: '', icon: CheckCircle2, color: 'var(--success)' },
          { label: 'In Pipeline', val: processing, suffix: '', icon: Radio, color: 'var(--warning)' },
          { label: 'Audio Indexed', val: totalMins, suffix: 'm', icon: Clock, color: 'var(--text-1)' },
        ].map((s, idx) => {
          const Icon = s.icon
          return (
            <motion.div
              key={s.label}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: idx * 0.05, type: 'spring', stiffness: 360, damping: 28 }}
            >
              <SpotlightCard className="p-5 flex flex-col justify-between min-h-[120px]">
                <div className="flex items-center justify-between mb-3">
                  <span className="text-[12.5px] font-bold tracking-tight" style={{ color: 'var(--text-2)' }}>
                    {s.label}
                  </span>
                  <div
                    className="p-1.5 rounded-lg border"
                    style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
                  >
                    <Icon className="w-4 h-4" style={{ color: s.color }} />
                  </div>
                </div>
                <span className="text-[32px] font-black tracking-tight leading-none" style={{ color: 'var(--text-1)' }}>
                  <AnimatedNumber value={s.val} suffix={s.suffix} />
                </span>
              </SpotlightCard>
            </motion.div>
          )
        })}
      </div>

      {/* Main Workspace Split */}
      <div className="flex-1 flex flex-col lg:flex-row gap-6">
        <div className="flex-1 flex flex-col min-w-0">
          <div className="flex items-center justify-between mb-5">
            <div
              className="inline-flex p-1 rounded-xl border"
              style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
            >
              {([
                { id: 'meetings', label: 'Meeting Activity' },
                { id: 'search', label: 'Hybrid RRF Search' },
              ] as const).map((t) => (
                <button
                  key={t.id}
                  onClick={() => setTab(t.id)}
                  className="relative px-4 py-1.5 rounded-lg text-[13px] font-bold transition-colors"
                  style={{ color: tab === t.id ? 'var(--text-1)' : 'var(--text-3)' }}
                >
                  {tab === t.id && (
                    <motion.div
                      layoutId="dashboard-tab-pill"
                      transition={{ type: 'spring', stiffness: 450, damping: 34 }}
                      className="absolute inset-0 rounded-lg border shadow-xs"
                      style={{ background: 'var(--surface)', borderColor: 'var(--border-2)' }}
                    />
                  )}
                  <span className="relative z-10">{t.label}</span>
                </button>
              ))}
            </div>
          </div>

          <AnimatePresence mode="wait">
            {tab === 'meetings' ? (
              <motion.div
                key="meetings"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
              >
                {loading ? (
                  <div className="space-y-3">
                    {[1, 2, 3].map((i) => (
                      <SkeletonCard key={i} />
                    ))}
                  </div>
                ) : meetings.length === 0 ? (
                  <div
                    className="flex flex-col items-center justify-center p-12 text-center rounded-2xl border border-dashed"
                    style={{ background: 'var(--surface)', borderColor: 'var(--border-2)' }}
                  >
                    <div
                      className="w-12 h-12 rounded-xl flex items-center justify-center mb-4 border"
                      style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
                    >
                      <Mic2 className="w-5 h-5" style={{ color: 'var(--accent)' }} />
                    </div>
                    <h3 className="text-[16.5px] font-bold mb-1.5" style={{ color: 'var(--text-1)' }}>
                      No meetings recorded yet
                    </h3>
                    <p className="text-[13.5px] max-w-sm mb-6 leading-relaxed" style={{ color: 'var(--text-2)' }}>
                      Capture a live Chrome tab / mic or upload audio to generate grounded transcripts, decisions, and action items.
                    </p>
                    <button
                      onClick={() => setUploadOpen(true)}
                      className="btn-primary px-6 py-2.5 rounded-xl text-[13.5px] font-semibold inline-flex items-center gap-2"
                    >
                      <Plus className="w-4 h-4" /> Start First Capture
                    </button>
                  </div>
                ) : (
                  <div className="space-y-3 pb-10">
                    <AnimatePresence>
                      {meetings.map((m, i) => (
                        <motion.div
                          key={m.id}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, x: -12 }}
                          transition={{ delay: i * 0.03, type: 'spring', stiffness: 400, damping: 30 }}
                        >
                          <MeetingCard meeting={m} onDelete={handleDelete} />
                        </motion.div>
                      ))}
                    </AnimatePresence>
                  </div>
                )}
              </motion.div>
            ) : (
              <motion.div
                key="search"
                initial={{ opacity: 0, y: 6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.18 }}
                className="pb-10"
              >
                <SearchBox />
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Right: Quick Actions */}
        <div className="w-full lg:w-[248px] grid grid-cols-1 sm:grid-cols-3 lg:grid-cols-1 gap-3.5 shrink-0 auto-rows-max">
          <SpotlightCard onClick={() => setUploadOpen(true)} className="p-4.5 cursor-pointer group">
            <div className="flex items-center gap-3.5">
              <div
                className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border transition-transform group-hover:scale-105"
                style={{ background: 'var(--accent-light)', borderColor: 'var(--accent-border)' }}
              >
                <Radio className="w-5 h-5" style={{ color: 'var(--accent)' }} />
              </div>
              <div>
                <p className="text-[14px] font-bold" style={{ color: 'var(--text-1)' }}>
                  Live VAD Capture
                </p>
                <p className="text-[12px]" style={{ color: 'var(--text-3)' }}>
                  Tab + Mic or Upload
                </p>
              </div>
            </div>
          </SpotlightCard>

          <Link href="/dashboard/decisions">
            <SpotlightCard className="p-4.5 cursor-pointer group">
              <div className="flex items-center gap-3.5">
                <div
                  className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border transition-transform group-hover:scale-105"
                  style={{ background: 'var(--danger-bg)', borderColor: 'var(--danger-border)' }}
                >
                  <GitBranch className="w-5 h-5" style={{ color: 'var(--danger)' }} />
                </div>
                <div>
                  <p className="text-[14px] font-bold" style={{ color: 'var(--text-1)' }}>
                    Decision Ledger
                  </p>
                  <p className="text-[12px]" style={{ color: 'var(--text-3)' }}>
                    Drift &amp; ADR Exports
                  </p>
                </div>
              </div>
            </SpotlightCard>
          </Link>

          <Link href="/dashboard/search">
            <SpotlightCard className="p-4.5 cursor-pointer group">
              <div className="flex items-center gap-3.5">
                <div
                  className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border transition-transform group-hover:scale-105"
                  style={{ background: 'var(--success-bg)', borderColor: 'var(--success-border)' }}
                >
                  <Search className="w-5 h-5" style={{ color: 'var(--success)' }} />
                </div>
                <div>
                  <p className="text-[14px] font-bold" style={{ color: 'var(--text-1)' }}>
                    Hybrid Search
                  </p>
                  <p className="text-[12px]" style={{ color: 'var(--text-3)' }}>
                    BM25 + pgvector RRF
                  </p>
                </div>
              </div>
            </SpotlightCard>
          </Link>
        </div>
      </div>

      <UploadMeetingModal
        open={uploadOpen}
        onOpenChange={setUploadOpen}
        onMeetingCreated={() => loadMeetings()}
      />
    </div>
  )
}

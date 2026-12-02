'use client'

import { useState, useEffect, useCallback } from 'react'
import { Plus, Mic2 } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { MeetingCard } from '@/components/meeting-card'
import { UploadMeetingModal } from '@/components/upload-meeting-modal'
import { toast } from 'sonner'
import type { Meeting } from '@/lib/types'

const SkeletonCard = () => (
  <div className="h-[80px] rounded-2xl shimmer border" style={{ borderColor: 'var(--border)' }} />
)

export default function MeetingsPage() {
  const [meetings, setMeetings] = useState<Meeting[]>([])
  const [loading, setLoading] = useState(true)
  const [uploadOpen, setUploadOpen] = useState(false)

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

  return (
    <div className="p-5 sm:p-8 lg:p-10 flex flex-col min-h-full gap-8">
      <motion.div
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
      >
        <div>
          <h1 className="text-[26px] sm:text-[32px] font-bold tracking-tight leading-none mb-2" style={{ color: 'var(--text-1)' }}>
            All Meetings
          </h1>
          <p className="text-[14px] font-medium" style={{ color: 'var(--text-2)' }}>
            Manage recorded and uploaded engineering sessions
          </p>
        </div>
        <button
          onClick={() => setUploadOpen(true)}
          className="btn-primary h-10 px-5 rounded-xl text-[13.5px] font-semibold inline-flex items-center justify-center gap-2 w-full sm:w-auto"
        >
          <Plus className="w-4 h-4" /> New Meeting
        </button>
      </motion.div>

      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total', val: meetings.length, color: 'var(--text-1)' },
          { label: 'Processed', val: done, color: 'var(--success)' },
          { label: 'Processing', val: processing, color: 'var(--accent)' },
        ].map((s) => (
          <div key={s.label} className="studio-card p-5 flex flex-col justify-between min-h-[112px]">
            <span className="text-[12.5px] font-bold" style={{ color: 'var(--text-3)' }}>
              {s.label}
            </span>
            <span className="text-[32px] font-black leading-none" style={{ color: s.color }}>
              {s.val}
            </span>
          </div>
        ))}
      </div>

      <div className="flex-1 studio-card overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b" style={{ borderColor: 'var(--border)' }}>
          <h2 className="font-bold text-[14px]" style={{ color: 'var(--text-1)' }}>
            Recording History
          </h2>
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          <AnimatePresence mode="wait">
            {loading ? (
              <motion.div key="loading" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3">
                {[1, 2, 3, 4].map((i) => (
                  <SkeletonCard key={i} />
                ))}
              </motion.div>
            ) : meetings.length === 0 ? (
              <motion.div
                key="empty"
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
                className="flex flex-col items-center justify-center p-12 text-center"
              >
                <div
                  className="w-14 h-14 rounded-2xl flex items-center justify-center mb-4 border"
                  style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
                >
                  <Mic2 className="h-6 w-6" style={{ color: 'var(--accent)' }} />
                </div>
                <h3 className="text-[17px] font-bold mb-1.5" style={{ color: 'var(--text-1)' }}>
                  No meetings yet
                </h3>
                <p className="text-[13.5px] max-w-sm mb-6 leading-relaxed" style={{ color: 'var(--text-2)' }}>
                  Upload or capture your first recording to generate transcripts, decisions, and action items.
                </p>
                <button
                  onClick={() => setUploadOpen(true)}
                  className="btn-accent px-6 py-2.5 rounded-xl text-[13.5px] font-semibold inline-flex items-center gap-2"
                >
                  <Plus className="w-4 h-4" /> Upload Audio
                </button>
              </motion.div>
            ) : (
              <motion.div key="list" initial={{ opacity: 0 }} animate={{ opacity: 1 }} exit={{ opacity: 0 }} className="space-y-3 pb-10">
                <AnimatePresence>
                  {meetings.map((m, i) => (
                    <motion.div
                      key={m.id}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, x: -12 }}
                      transition={{ delay: i * 0.03, duration: 0.2 }}
                    >
                      <MeetingCard meeting={m} onDelete={handleDelete} />
                    </motion.div>
                  ))}
                </AnimatePresence>
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      </div>

      <UploadMeetingModal open={uploadOpen} onOpenChange={setUploadOpen} onMeetingCreated={() => loadMeetings()} />
    </div>
  )
}

'use client'

import { useState, useEffect } from 'react'
import { CheckSquare, Calendar, User, Clock, Copy } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import type { ActionItem } from '@/lib/types'
import { buildGitHubIssueTemplate } from '@/lib/export/artifacts'

type ActionWithMeeting = ActionItem & { meeting_title?: string; meeting_id: string }

export default function ActionItemsPage() {
  const [actions, setActions] = useState<ActionWithMeeting[]>([])
  const [loading, setLoading] = useState(true)

  useEffect(() => {
    fetch('/api/action-items')
      .then((res) => res.json())
      .then((data) => {
        if (!Array.isArray(data)) throw new Error('Invalid response')
        setActions(data)
      })
      .catch(() => toast.error('Failed to load action items'))
      .finally(() => setLoading(false))
  }, [])

  const toggleComplete = async (action: ActionWithMeeting) => {
    const isCompleted = !action.completed
    setActions(actions.map((a) => (a.id === action.id ? { ...a, completed: isCompleted } : a)))
    try {
      const res = await fetch(`/api/meetings/${action.meeting_id}/action-items`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: action.id, completed: isCompleted }),
      })
      if (!res.ok) throw new Error()
    } catch {
      toast.error('Failed to update status')
      setActions(actions.map((a) => (a.id === action.id ? { ...a, completed: action.completed } : a)))
    }
  }

  const completedCount = actions.filter((a) => a.completed).length
  const pendingCount = actions.length - completedCount

  return (
    <div className="p-5 sm:p-8 lg:p-10 flex flex-col min-h-full gap-8">
      <div>
        <h1 className="text-[26px] sm:text-[32px] font-bold tracking-tight leading-none mb-2" style={{ color: 'var(--text-1)' }}>
          Action Items
        </h1>
        <p className="text-[14px] font-medium" style={{ color: 'var(--text-2)' }}>
          Track tasks assigned across all meetings and export GitHub Issues
        </p>
      </div>

      <div className="grid grid-cols-3 gap-4">
        {[
          { label: 'Total Tasks', val: actions.length, color: 'var(--text-1)' },
          { label: 'Pending', val: pendingCount, color: 'var(--danger)' },
          { label: 'Completed', val: completedCount, color: 'var(--success)' },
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

      <div className="studio-card flex-1 overflow-hidden flex flex-col">
        <div className="px-6 py-4 border-b" style={{ borderColor: 'var(--border)' }}>
          <h2 className="font-bold text-[14px]" style={{ color: 'var(--text-1)' }}>
            Task Queue
          </h2>
        </div>
        <div className="flex-1 overflow-y-auto p-5">
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((i) => (
                <div key={i} className="h-16 rounded-xl shimmer" />
              ))}
            </div>
          ) : actions.length === 0 ? (
            <div className="flex flex-col items-center justify-center p-12 text-center">
              <CheckSquare className="w-7 h-7 mb-3" style={{ color: 'var(--text-3)' }} />
              <h3 className="text-[16px] font-bold mb-1" style={{ color: 'var(--text-1)' }}>
                No tasks yet
              </h3>
              <p className="text-[13.5px] max-w-sm" style={{ color: 'var(--text-2)' }}>
                Capture meetings and AI will automatically extract tasks with owners and due dates.
              </p>
            </div>
          ) : (
            <div className="space-y-3">
              <AnimatePresence>
                {actions.map((item, i) => (
                  <motion.div
                    key={item.id}
                    initial={{ opacity: 0, y: 6 }}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ delay: i * 0.025 }}
                    className={`flex items-start gap-4 p-4 rounded-2xl border transition-opacity ${
                      item.completed ? 'opacity-55' : 'opacity-100'
                    }`}
                    style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
                  >
                    <button
                      onClick={() => toggleComplete(item)}
                      className="shrink-0 mt-0.5 w-6 h-6 rounded-lg border-2 flex items-center justify-center transition-colors"
                      style={{
                        background: item.completed ? 'var(--success)' : 'transparent',
                        borderColor: item.completed ? 'var(--success)' : 'var(--border-2)',
                        color: '#fff',
                      }}
                    >
                      {item.completed && <CheckSquare className="w-3.5 h-3.5" />}
                    </button>

                    <div className="flex-1 min-w-0">
                      <p
                        className={`text-[14.5px] font-semibold mb-2 ${item.completed ? 'line-through' : ''}`}
                        style={{ color: item.completed ? 'var(--text-3)' : 'var(--text-1)' }}
                      >
                        {item.task}
                      </p>
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-[12px] font-medium">
                          {item.owner && (
                            <span
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border"
                              style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-2)' }}
                            >
                              <User className="w-3.5 h-3.5" /> {item.owner}
                            </span>
                          )}
                          {item.due_date && (
                            <span
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border"
                              style={{ background: 'var(--danger-bg)', borderColor: 'var(--danger-border)', color: 'var(--danger)' }}
                            >
                              <Calendar className="w-3.5 h-3.5" /> {item.due_date}
                            </span>
                          )}
                          <span
                            className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border truncate max-w-[220px]"
                            style={{ background: 'var(--accent-light)', borderColor: 'var(--accent-border)', color: 'var(--accent-text)' }}
                          >
                            <Clock className="w-3.5 h-3.5 shrink-0" /> {item.meeting_title}
                          </span>
                        </div>

                        <button
                          onClick={async () => {
                            await navigator.clipboard.writeText(buildGitHubIssueTemplate(item))
                            toast.success('GitHub Issue template copied')
                          }}
                          className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-lg border"
                          style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-2)' }}
                        >
                          <Copy className="h-3 w-3" /> GitHub Issue
                        </button>
                      </div>
                    </div>
                  </motion.div>
                ))}
              </AnimatePresence>
            </div>
          )}
        </div>
      </div>
    </div>
  )
}

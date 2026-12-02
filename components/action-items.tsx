'use client'

import { useState } from 'react'
import { CheckCircle2, Circle, User, Calendar, CheckSquare, Copy } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import type { ActionItem } from '@/lib/types'
import { buildGitHubIssueTemplate } from '@/lib/export/artifacts'

interface Props {
  meetingId: string
  actionItems: ActionItem[]
  onUpdate: (items: ActionItem[]) => void
}

export function ActionItems({ meetingId, actionItems, onUpdate }: Props) {
  const [toggling, setToggling] = useState<Set<string>>(new Set())

  const toggle = async (item: ActionItem) => {
    if (toggling.has(item.id)) return
    setToggling((p) => new Set(p).add(item.id))
    const updated = actionItems.map((a) =>
      a.id === item.id ? { ...a, completed: !a.completed } : a
    )
    onUpdate(updated)
    try {
      const res = await fetch(`/api/meetings/${meetingId}/action-items`, {
        method: 'PATCH',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ actionItemId: item.id, completed: !item.completed }),
      })
      if (!res.ok) throw new Error()
      if (!item.completed) toast.success('Marked complete')
    } catch {
      onUpdate(actionItems)
      toast.error('Failed to update')
    } finally {
      setToggling((p) => {
        const n = new Set(p)
        n.delete(item.id)
        return n
      })
    }
  }

  if (!actionItems.length) {
    return (
      <div className="flex flex-col items-center py-16 text-center">
        <CheckSquare className="h-7 w-7 mb-3" style={{ color: 'var(--text-3)' }} />
        <p className="text-[16px] font-bold mb-1" style={{ color: 'var(--text-1)' }}>
          No action items extracted
        </p>
        <p className="text-[13.5px] max-w-sm" style={{ color: 'var(--text-2)' }}>
          AI found no clear tasks assigned in this meeting.
        </p>
      </div>
    )
  }

  const done = actionItems.filter((a) => a.completed).length
  const pending = actionItems.length - done

  return (
    <div className="space-y-5">
      <div className="flex items-center justify-between">
        <p className="text-[12.5px] font-bold uppercase tracking-wider" style={{ color: 'var(--text-3)' }}>
          {done}/{actionItems.length} completed
        </p>
        <p
          className="text-[12.5px] font-bold"
          style={{ color: pending > 0 ? 'var(--accent)' : 'var(--success)' }}
        >
          {pending > 0 ? `${pending} remaining` : 'All done!'}
        </p>
      </div>

      <div className="h-2 rounded-full overflow-hidden" style={{ background: 'var(--surface-2)' }}>
        <motion.div
          className="h-full rounded-full"
          style={{ background: 'var(--accent)' }}
          initial={{ width: 0 }}
          animate={{ width: `${(done / actionItems.length) * 100}%` }}
          transition={{ duration: 0.4, ease: 'easeOut' }}
        />
      </div>

      <div className="space-y-3">
        <AnimatePresence>
          {actionItems.map((item, i) => (
            <motion.div
              key={item.id}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: i * 0.03 }}
              onClick={() => toggle(item)}
              className={`group flex items-start gap-4 p-4 rounded-2xl cursor-pointer border transition-all ${
                item.completed ? 'opacity-55' : 'opacity-100'
              }`}
              style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
            >
              <div className="shrink-0 pt-0.5">
                {item.completed ? (
                  <CheckCircle2 className="h-5 w-5" style={{ color: 'var(--success)' }} />
                ) : (
                  <Circle className="h-5 w-5" style={{ color: 'var(--text-3)' }} />
                )}
              </div>

              <div className="flex-1 min-w-0">
                <p
                  className={`text-[14.5px] font-semibold leading-relaxed mb-2.5 ${item.completed ? 'line-through' : ''}`}
                  style={{ color: item.completed ? 'var(--text-3)' : 'var(--text-1)' }}
                >
                  {item.task}
                </p>

                <div className="flex items-center justify-between gap-2 flex-wrap">
                  <div className="flex items-center gap-2 flex-wrap">
                    {item.owner && (
                      <span
                        className="inline-flex items-center gap-1.5 text-[11.5px] font-bold px-2.5 py-1 rounded-lg border"
                        style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-2)' }}
                      >
                        <User className="h-3.5 w-3.5" /> {item.owner}
                      </span>
                    )}
                    {item.due_date && (
                      <span
                        className="inline-flex items-center gap-1.5 text-[11.5px] font-bold px-2.5 py-1 rounded-lg border"
                        style={{ background: 'var(--danger-bg)', borderColor: 'var(--danger-border)', color: 'var(--danger)' }}
                      >
                        <Calendar className="h-3.5 w-3.5" /> {item.due_date}
                      </span>
                    )}
                    {(item.stale_streak ?? 1) >= 3 && !item.completed && (
                      <span
                        className="text-[11px] font-black px-2.5 py-1 rounded-lg"
                        style={{ background: 'var(--accent-light)', color: 'var(--accent-text)' }}
                      >
                        {item.stale_streak}x Zombie Task
                      </span>
                    )}
                  </div>

                  <button
                    type="button"
                    onClick={async (e) => {
                      e.stopPropagation()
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
    </div>
  )
}

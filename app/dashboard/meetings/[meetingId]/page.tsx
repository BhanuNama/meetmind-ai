'use client'

import { useState, useEffect, useCallback } from 'react'
import { useParams, useRouter } from 'next/navigation'
import {
  ArrowLeft,
  Mic2,
  Calendar,
  Clock,
  User,
  FileText,
  Users,
  Zap,
  Lightbulb,
  AlertTriangle,
  Loader2,
  Trash2,
  RotateCcw,
  Mail,
  Sparkles,
  FileDown,
} from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import { toast } from 'sonner'
import { ActionItems } from '@/components/action-items'
import { TalkTimeTelemetry } from '@/components/TalkTimeTelemetry'
import { downloadADRMarkdown } from '@/lib/export/artifacts'
import { formatTimestamp } from '@/lib/verify/spanGrounder'
import type { Meeting, Transcript, ActionItem, MeetingExtraction, MeetingAttendee, Decision } from '@/lib/types'

type Tab = 'summary' | 'actions' | 'decisions' | 'transcript' | 'attendees'
interface AttendeeInput { name: string; email: string }

export default function MeetingDetailPage() {
  const { meetingId } = useParams<{ meetingId: string }>()
  const router = useRouter()

  const [meeting, setMeeting] = useState<Meeting | null>(null)
  const [transcript, setTranscript] = useState<Transcript | null>(null)
  const [extraction, setExtraction] = useState<MeetingExtraction | null>(null)
  const [decisions, setDecisions] = useState<Decision[]>([])
  const [actions, setActions] = useState<ActionItem[]>([])
  const [attendees, setAttendees] = useState<MeetingAttendee[]>([])
  const [loading, setLoading] = useState(true)
  const [tab, setTab] = useState<Tab>('summary')
  const [sendingEmail, setSendingEmail] = useState(false)
  const [retrying, setRetrying] = useState(false)
  const [newAttendee, setNewAttendee] = useState<AttendeeInput>({ name: '', email: '' })
  const [addingAttendee, setAddingAttendee] = useState(false)

  const load = useCallback(async () => {
    try {
      const res = await fetch(`/api/meetings/${meetingId}`)
      if (!res.ok) {
        router.push('/dashboard')
        return
      }
      const data = await res.json()
      const { transcript: t, action_items, decisions: rawDecisions, extraction: ext, attendees: att, ...meetingFields } = data
      setMeeting(meetingFields as Meeting)
      setTranscript(t ?? null)
      setExtraction(ext ?? null)
      setActions(action_items ?? [])
      const normalizedDecisions: Decision[] = (rawDecisions ?? [])
        .map((d: Decision | string, idx: number) =>
          typeof d === 'string'
            ? { id: String(idx), meeting_id: meetingId, decision_text: d, context: null, created_at: meetingFields.created_at }
            : d
        )
        .filter((d: Decision) => Boolean(d.decision_text))
      setDecisions(normalizedDecisions)
      setAttendees(att ?? [])
    } catch {
      toast.error('Failed to load meeting')
    } finally {
      setLoading(false)
    }
  }, [meetingId, router])

  useEffect(() => {
    load()
  }, [load])

  useEffect(() => {
    if (!meeting || (meeting.status !== 'processing' && meeting.status !== 'pending')) return
    const t = setInterval(load, 3000)
    return () => clearInterval(t)
  }, [meeting, load])

  const sendEmail = async () => {
    setSendingEmail(true)
    try {
      const res = await fetch(`/api/meetings/${meetingId}/email`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Failed to send')
      toast.success(`Email sent to ${data.sent} attendee${data.sent !== 1 ? 's' : ''}!`, {
        description: data.emails?.join(', '),
      })
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to send email')
    } finally {
      setSendingEmail(false)
    }
  }

  const retryProcessing = async () => {
    setRetrying(true)
    try {
      const res = await fetch(`/api/meetings/${meetingId}/retry`, { method: 'POST' })
      const data = await res.json()
      if (!res.ok) throw new Error(data.error ?? 'Retry failed')
      toast.success('Reprocessing started', {
        description: 'AI is re-transcribing and extracting insights.',
      })
      load()
    } catch (err: unknown) {
      toast.error(err instanceof Error ? err.message : 'Failed to retry')
    } finally {
      setRetrying(false)
    }
  }

  const addAttendee = async () => {
    if (!newAttendee.name || !newAttendee.email) return
    setAddingAttendee(true)
    try {
      const res = await fetch(`/api/meetings/${meetingId}/attendees`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(newAttendee),
      })
      if (!res.ok) throw new Error()
      setNewAttendee({ name: '', email: '' })
      toast.success('Attendee added')
      load()
    } catch {
      toast.error('Failed to add attendee')
    } finally {
      setAddingAttendee(false)
    }
  }

  const removeAttendee = async (id: string) => {
    try {
      await fetch(`/api/meetings/${meetingId}/attendees`, {
        method: 'DELETE',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ attendeeId: id }),
      })
      toast.success('Attendee removed')
      load()
    } catch {
      toast.error('Failed to remove')
    }
  }

  const deleteMeeting = () => {
    toast(`Delete "${meeting?.title ?? 'this meeting'}"?`, {
      description: 'This will permanently remove the meeting and all its data.',
      action: {
        label: 'Delete',
        onClick: async () => {
          try {
            await fetch(`/api/meetings/${meetingId}`, { method: 'DELETE' })
            toast.success('Meeting deleted')
            router.push('/dashboard')
          } catch {
            toast.error('Failed to delete meeting')
          }
        },
      },
      cancel: { label: 'Cancel', onClick: () => {} },
    })
  }

  if (loading) {
    return (
      <div className="p-5 sm:p-8 lg:p-10 space-y-6">
        <div className="h-8 w-36 rounded-xl shimmer" />
        <div className="h-44 w-full rounded-3xl shimmer" />
        <div className="h-10 w-96 rounded-xl shimmer" />
        <div className="h-64 w-full rounded-3xl shimmer" />
      </div>
    )
  }

  if (!meeting) return null

  const statusMeta = {
    done: { label: 'Processed', bg: 'var(--success-bg)', color: 'var(--success)', border: 'var(--success-border)' },
    processing: { label: 'Processing…', bg: 'var(--accent-light)', color: 'var(--accent)', border: 'var(--accent-border)' },
    failed: { label: 'Failed', bg: 'var(--danger-bg)', color: 'var(--danger)', border: 'var(--danger-border)' },
    pending: { label: 'Pending', bg: 'var(--warning-bg)', color: 'var(--warning)', border: 'var(--warning-border)' },
  }[meeting.status] ?? { label: 'Pending', bg: 'var(--surface-2)', color: 'var(--text-2)', border: 'var(--border)' }

  const dur = meeting.duration_seconds
    ? `${Math.floor(meeting.duration_seconds / 60)}m ${meeting.duration_seconds % 60}s`
    : null

  const tabs: { id: Tab; label: string; count?: number }[] = [
    { id: 'summary', label: 'Summary' },
    { id: 'actions', label: 'Actions', count: actions.length },
    { id: 'decisions', label: 'Decisions', count: decisions.length },
    { id: 'transcript', label: 'Transcript' },
    { id: 'attendees', label: 'Attendees', count: attendees.length },
  ]

  return (
    <div className="p-5 sm:p-8 lg:p-10 flex flex-col min-h-full gap-7">
      {/* Top Bar */}
      <div className="flex items-center justify-between gap-3">
        <button
          onClick={() => router.push('/dashboard/meetings')}
          className="inline-flex items-center gap-2 text-[13px] font-bold px-3.5 py-2 rounded-xl border transition-colors"
          style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-2)' }}
        >
          <ArrowLeft className="h-4 w-4" /> Back to Meetings
        </button>
        <button
          onClick={deleteMeeting}
          className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-[13px] font-bold border transition-colors"
          style={{ background: 'var(--danger-bg)', borderColor: 'var(--danger-border)', color: 'var(--danger)' }}
        >
          <Trash2 className="h-3.5 w-3.5" /> Delete
        </button>
      </div>

      {/* Hero Card */}
      <div className="studio-card overflow-hidden">
        <div
          className="h-1 w-full"
          style={{ background: 'var(--accent)' }}
        />
        <div className="p-6 sm:p-8">
          <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-6">
            <div className="flex items-start gap-4">
              <div
                className="h-12 w-12 rounded-2xl flex items-center justify-center shrink-0 border"
                style={{ background: 'var(--accent-light)', borderColor: 'var(--accent-border)' }}
              >
                <Mic2 className="h-5 w-5" style={{ color: 'var(--accent)' }} />
              </div>
              <div>
                <h1 className="text-[24px] sm:text-[30px] font-bold tracking-tight leading-tight mb-3" style={{ color: 'var(--text-1)' }}>
                  {meeting.title}
                </h1>
                <div className="flex items-center gap-2.5 flex-wrap">
                  <span
                    className="inline-flex items-center gap-1.5 text-[12px] font-semibold px-3 py-1 rounded-lg border"
                    style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text-2)' }}
                  >
                    <Calendar className="h-3.5 w-3.5" />
                    {new Date(meeting.created_at).toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })}
                  </span>
                  {dur && (
                    <span
                      className="inline-flex items-center gap-1.5 text-[12px] font-semibold px-3 py-1 rounded-lg border"
                      style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text-2)' }}
                    >
                      <Clock className="h-3.5 w-3.5" />
                      {dur}
                    </span>
                  )}
                  <span
                    className="inline-flex items-center gap-1.5 text-[12px] font-bold px-3 py-1 rounded-lg border"
                    style={{ background: statusMeta.bg, color: statusMeta.color, borderColor: statusMeta.border }}
                  >
                    <span className="h-1.5 w-1.5 rounded-full bg-current" />
                    {statusMeta.label}
                  </span>
                </div>
              </div>
            </div>

            <div className="flex items-center gap-3">
              {meeting.status === 'done' && (
                <button
                  onClick={sendEmail}
                  disabled={sendingEmail || attendees.length === 0}
                  className="btn-accent flex items-center gap-2 h-10 px-5 rounded-xl text-[13.5px] font-semibold disabled:opacity-50"
                  title={attendees.length === 0 ? 'Add attendees first' : 'Send email summary'}
                >
                  {sendingEmail ? <Loader2 className="h-4 w-4 animate-spin" /> : <Mail className="h-4 w-4" />}
                  {sendingEmail ? 'Sending…' : 'Email Summary'}
                </button>
              )}
              {meeting.status === 'failed' && (
                <button
                  onClick={retryProcessing}
                  disabled={retrying}
                  className="flex items-center gap-2 h-10 px-5 rounded-xl text-[13.5px] font-bold border transition-colors"
                  style={{ background: 'var(--warning-bg)', borderColor: 'var(--warning-border)', color: 'var(--warning)' }}
                >
                  {retrying ? <Loader2 className="h-4 w-4 animate-spin" /> : <RotateCcw className="h-4 w-4" />}
                  {retrying ? 'Retrying…' : 'Retry AI Processing'}
                </button>
              )}
            </div>
          </div>

          {meeting.status === 'done' && (
            <div className="grid grid-cols-3 gap-4 mt-7 pt-6 border-t" style={{ borderColor: 'var(--border)' }}>
              {[
                { n: actions.length, l: 'Action Items' },
                { n: decisions.length, l: 'Key Decisions' },
                { n: attendees.length, l: 'Attendees' },
              ].map(({ n, l }) => (
                <div
                  key={l}
                  className="p-4 rounded-2xl border"
                  style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
                >
                  <p className="text-[11px] font-bold uppercase tracking-wider mb-1" style={{ color: 'var(--text-3)' }}>
                    {l}
                  </p>
                  <p className="text-[28px] font-black leading-none" style={{ color: 'var(--text-1)' }}>
                    {n}
                  </p>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Failed State */}
      {meeting.status === 'failed' && (
        <motion.div
          className="flex items-start gap-4 p-6 rounded-2xl border"
          style={{ background: 'var(--danger-bg)', borderColor: 'var(--danger-border)' }}
          initial={{ opacity: 0, y: 4 }}
          animate={{ opacity: 1, y: 0 }}
        >
          <AlertTriangle className="h-6 w-6 shrink-0 mt-0.5" style={{ color: 'var(--danger)' }} />
          <div className="flex-1 min-w-0">
            <p className="text-[15px] font-bold" style={{ color: 'var(--danger)' }}>
              Processing failed
            </p>
            {meeting.error_message && (
              <p
                className="text-[12.5px] mt-2 font-mono break-all p-3 rounded-xl border"
                style={{ background: 'var(--surface)', borderColor: 'var(--danger-border)', color: 'var(--text-2)' }}
              >
                {meeting.error_message}
              </p>
            )}
          </div>
        </motion.div>
      )}

      {/* Processing State */}
      {meeting.status === 'processing' && (
        <motion.div
          className="flex items-center gap-4 p-6 rounded-2xl border"
          style={{ background: 'var(--accent-light)', borderColor: 'var(--accent-border)' }}
          animate={{ opacity: [1, 0.7, 1] }}
          transition={{ duration: 2, repeat: Infinity }}
        >
          <Loader2 className="h-6 w-6 animate-spin shrink-0" style={{ color: 'var(--accent)' }} />
          <div>
            <p className="text-[15px] font-bold" style={{ color: 'var(--text-1)' }}>
              AI is processing your meeting
            </p>
            <p className="text-[13px] mt-0.5" style={{ color: 'var(--text-2)' }}>
              Transcribing audio, detecting decision drift, and indexing Hybrid RRF chunks. Auto-refreshing…
            </p>
          </div>
        </motion.div>
      )}

      {/* Tabs */}
      {meeting.status === 'done' && (
        <>
          <div
            className="inline-flex flex-wrap items-center gap-1 p-1.5 rounded-2xl border self-start"
            style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
          >
            {tabs.map(({ id, label, count }) => (
              <button
                key={id}
                onClick={() => setTab(id)}
                className="relative flex items-center gap-2 px-4 py-2 text-[13px] font-bold rounded-xl transition-colors"
                style={{ color: tab === id ? 'var(--text-1)' : 'var(--text-3)' }}
              >
                {tab === id && (
                  <motion.div
                    layoutId="meeting-detail-tab"
                    transition={{ type: 'spring', stiffness: 420, damping: 32 }}
                    className="absolute inset-0 rounded-xl border shadow-sm"
                    style={{ background: 'var(--surface)', borderColor: 'var(--accent-border)' }}
                  />
                )}
                <span className="relative z-10">{label}</span>
                {count !== undefined && count > 0 && (
                  <span
                    className="relative z-10 text-[11px] font-black px-2 py-0.5 rounded-full"
                    style={{ background: 'var(--accent-light)', color: 'var(--accent-text)' }}
                  >
                    {count}
                  </span>
                )}
              </button>
            ))}
          </div>

          <AnimatePresence mode="wait">
            <motion.div
              key={tab}
              initial={{ opacity: 0, y: 8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -4 }}
              transition={{ duration: 0.2 }}
              className="pb-10"
            >
              {tab === 'summary' && (
                <div className="space-y-6">
                  {extraction?.summary ? (
                    <div className="studio-card p-6 sm:p-8">
                      <div className="flex items-center gap-3 mb-4">
                        <div
                          className="p-2 rounded-xl border"
                          style={{ background: 'var(--accent-light)', borderColor: 'var(--accent-border)' }}
                        >
                          <Sparkles className="h-4.5 w-4.5" style={{ color: 'var(--accent)' }} />
                        </div>
                        <p className="text-[17px] font-bold" style={{ color: 'var(--text-1)' }}>
                          AI Executive Summary
                        </p>
                      </div>
                      <p className="text-[15.5px] leading-[1.8]" style={{ color: 'var(--text-2)' }}>
                        {extraction.summary}
                      </p>
                    </div>
                  ) : (
                    <div className="studio-card p-12 text-center">
                      <Zap className="h-6 w-6 mx-auto mb-2" style={{ color: 'var(--text-3)' }} />
                      <p className="text-[15px] font-bold" style={{ color: 'var(--text-1)' }}>
                        No summary available
                      </p>
                    </div>
                  )}

                  {extraction?.blockers && (extraction.blockers as string[]).length > 0 && (
                    <div
                      className="p-6 sm:p-8 rounded-2xl border"
                      style={{ background: 'var(--danger-bg)', borderColor: 'var(--danger-border)' }}
                    >
                      <div className="flex items-center gap-2.5 mb-4">
                        <AlertTriangle className="h-5 w-5" style={{ color: 'var(--danger)' }} />
                        <p className="text-[16px] font-bold" style={{ color: 'var(--danger)' }}>
                          Key Blockers
                        </p>
                      </div>
                      <ul className="space-y-2.5">
                        {(extraction.blockers as string[]).map((b, i) => (
                          <li
                            key={i}
                            className="flex items-start gap-3 text-[14px] p-3.5 rounded-xl border"
                            style={{ background: 'var(--surface)', borderColor: 'var(--border)', color: 'var(--text-1)' }}
                          >
                            <span className="h-2 w-2 rounded-full mt-1.5 shrink-0" style={{ background: 'var(--danger)' }} />
                            {b}
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}

                  <TalkTimeTelemetry
                    segments={transcript?.speakers_json}
                    durationSeconds={meeting.duration_seconds}
                    transcriptText={transcript?.content}
                  />
                </div>
              )}

              {tab === 'actions' && (
                <div className="studio-card p-6 sm:p-8">
                  <ActionItems meetingId={meetingId} actionItems={actions} onUpdate={setActions} />
                </div>
              )}

              {tab === 'decisions' && (
                <div className="space-y-4">
                  {decisions.length > 0 ? (
                    decisions.map((d, i) => {
                      const status = d.status ?? 'ACTIVE'
                      const ts = formatTimestamp(d.start_seconds)
                      const sMeta =
                        status === 'CONFLICTING'
                          ? { bg: 'var(--danger-bg)', color: 'var(--danger)', border: 'var(--danger-border)' }
                          : status === 'SUPERSEDED'
                            ? { bg: 'var(--warning-bg)', color: 'var(--warning)', border: 'var(--warning-border)' }
                            : { bg: 'var(--success-bg)', color: 'var(--success)', border: 'var(--success-border)' }

                      return (
                        <motion.div
                          key={d.id || i}
                          initial={{ opacity: 0, y: 8 }}
                          animate={{ opacity: 1, y: 0 }}
                          transition={{ delay: i * 0.04 }}
                          className="studio-card p-6 flex flex-col sm:flex-row sm:items-start justify-between gap-4"
                        >
                          <div className="flex items-start gap-4 flex-1 min-w-0">
                            <div
                              className="h-10 w-10 rounded-xl flex items-center justify-center shrink-0 border"
                              style={{ background: 'var(--warning-bg)', borderColor: 'var(--warning-border)' }}
                            >
                              <Lightbulb className="h-5 w-5" style={{ color: 'var(--warning)' }} />
                            </div>
                            <div className="space-y-2 flex-1 min-w-0">
                              <div className="flex items-center gap-2 flex-wrap">
                                <span
                                  className="text-[10px] font-black px-2.5 py-0.5 rounded-full border"
                                  style={{ background: sMeta.bg, color: sMeta.color, borderColor: sMeta.border }}
                                >
                                  {status}
                                </span>
                                {ts && (
                                  <span
                                    className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-md"
                                    style={{ background: 'var(--accent-light)', color: 'var(--accent-text)' }}
                                  >
                                    <Clock className="h-3 w-3" /> {ts}
                                  </span>
                                )}
                              </div>
                              <p className="text-[15.5px] font-semibold leading-relaxed" style={{ color: 'var(--text-1)' }}>
                                {d.decision_text}
                              </p>
                              {d.source_quote && (
                                <p
                                  className="text-[13px] italic p-3 rounded-xl border"
                                  style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text-2)' }}
                                >
                                  &ldquo;{d.source_quote}&rdquo;
                                </p>
                              )}
                              {d.drift_reason && (
                                <p
                                  className="text-[13px] font-semibold p-3 rounded-xl border"
                                  style={{ background: 'var(--danger-bg)', borderColor: 'var(--danger-border)', color: 'var(--danger)' }}
                                >
                                  Drift Alert: {d.drift_reason}
                                </p>
                              )}
                            </div>
                          </div>

                          <button
                            onClick={() => {
                              downloadADRMarkdown({ ...d, meeting_title: meeting.title }, i)
                              toast.success(`Exported ADR-${String(i + 1).padStart(3, '0')}.md`)
                            }}
                            className="shrink-0 inline-flex items-center gap-1.5 h-9 px-3.5 rounded-xl text-[12px] font-bold border transition-colors"
                            style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text-1)' }}
                          >
                            <FileDown className="h-3.5 w-3.5" /> Export ADR
                          </button>
                        </motion.div>
                      )
                    })
                  ) : (
                    <div className="studio-card p-14 text-center">
                      <Lightbulb className="h-7 w-7 mx-auto mb-3" style={{ color: 'var(--text-3)' }} />
                      <p className="text-[16px] font-bold" style={{ color: 'var(--text-1)' }}>
                        No decisions extracted
                      </p>
                    </div>
                  )}
                </div>
              )}

              {tab === 'transcript' && (
                <div className="studio-card p-6 sm:p-8 max-h-[620px] overflow-y-auto">
                  <div className="flex items-center gap-3 mb-5">
                    <FileText className="h-5 w-5" style={{ color: 'var(--accent)' }} />
                    <p className="text-[17px] font-bold" style={{ color: 'var(--text-1)' }}>
                      Raw Transcript
                    </p>
                  </div>
                  {transcript?.content ? (
                    <p
                      className="text-[13.5px] leading-[2] whitespace-pre-wrap font-mono p-5 rounded-2xl border"
                      style={{ background: 'var(--surface-2)', borderColor: 'var(--border)', color: 'var(--text-2)' }}
                    >
                      {transcript.content}
                    </p>
                  ) : (
                    <p className="text-[14px]" style={{ color: 'var(--text-3)' }}>
                      No transcript available
                    </p>
                  )}
                </div>
              )}

              {tab === 'attendees' && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-6 items-start">
                  <div className="studio-card p-6 sm:p-7">
                    <p className="text-[16px] font-bold mb-5 flex items-center gap-2" style={{ color: 'var(--text-1)' }}>
                      <Users className="w-4.5 h-4.5" style={{ color: 'var(--accent)' }} /> Add Attendee
                    </p>
                    <div className="flex flex-col gap-3.5">
                      <input
                        className="input-base h-11 px-4 text-[14px]"
                        placeholder="Full Name"
                        value={newAttendee.name}
                        onChange={(e) => setNewAttendee((p) => ({ ...p, name: e.target.value }))}
                      />
                      <input
                        className="input-base h-11 px-4 text-[14px]"
                        placeholder="Email Address"
                        type="email"
                        value={newAttendee.email}
                        onChange={(e) => setNewAttendee((p) => ({ ...p, email: e.target.value }))}
                      />
                      <button
                        onClick={addAttendee}
                        disabled={addingAttendee}
                        className="btn-accent h-11 w-full rounded-xl text-[14px] font-bold flex items-center justify-center mt-1 disabled:opacity-50"
                      >
                        {addingAttendee ? <Loader2 className="h-4 w-4 animate-spin" /> : 'Save Attendee'}
                      </button>
                    </div>
                  </div>

                  <div className="space-y-3">
                    {attendees.length > 0 ? (
                      attendees.map((a) => (
                        <div key={a.id} className="studio-card group flex items-center justify-between p-4">
                          <div className="flex items-center gap-3.5">
                            <div
                              className="h-10 w-10 rounded-xl flex items-center justify-center border"
                              style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
                            >
                              <User className="h-4.5 w-4.5" style={{ color: 'var(--text-3)' }} />
                            </div>
                            <div>
                              <p className="text-[14.5px] font-bold" style={{ color: 'var(--text-1)' }}>
                                {a.name}
                              </p>
                              <p className="text-[12.5px]" style={{ color: 'var(--text-3)' }}>
                                {a.email}
                              </p>
                            </div>
                          </div>
                          <button
                            onClick={() => removeAttendee(a.id)}
                            className="opacity-0 group-hover:opacity-100 h-8 px-3 rounded-lg text-[12px] font-bold border transition-all"
                            style={{ background: 'var(--danger-bg)', borderColor: 'var(--danger-border)', color: 'var(--danger)' }}
                          >
                            Remove
                          </button>
                        </div>
                      ))
                    ) : (
                      <div className="studio-card p-12 text-center">
                        <Users className="h-6 w-6 mx-auto mb-2" style={{ color: 'var(--text-3)' }} />
                        <p className="text-[15px] font-bold" style={{ color: 'var(--text-1)' }}>
                          No attendees yet
                        </p>
                        <p className="text-[13px] mt-1" style={{ color: 'var(--text-3)' }}>
                          Add attendees to include them in the email summary list.
                        </p>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </motion.div>
          </AnimatePresence>
        </>
      )}
    </div>
  )
}

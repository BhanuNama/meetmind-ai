import { NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { createServiceClient } from '@/lib/supabase/server'
import { calculateZombieStreaks } from '@/lib/verify/spanGrounder'

export async function GET() {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const supabase = createServiceClient()

  const { data: meetings, error: meetingsErr } = await supabase
    .from('meetings')
    .select('id, title, created_at')
    .eq('user_id', userId)
    .order('created_at', { ascending: false })

  if (meetingsErr) return NextResponse.json({ error: meetingsErr.message }, { status: 500 })
  if (!meetings || meetings.length === 0) {
    return NextResponse.json({ decisions: [], zombieTasks: [] })
  }

  type MeetingRow = { id: string; title: string; created_at: string }
  type DecisionRow = {
    id: string
    meeting_id: string
    decision_text: string
    supersedes_decision_id?: string | null
    created_at: string
  }

  const typedMeetings = meetings as MeetingRow[]
  const meetingMap = new Map<string, MeetingRow>(
    typedMeetings.map((m) => [m.id, m])
  )
  const meetingIds = typedMeetings.map((m) => m.id)

  const [decisionsRes, actionsRes] = await Promise.all([
    supabase
      .from('decisions')
      .select('*')
      .in('meeting_id', meetingIds)
      .order('created_at', { ascending: false }),
    supabase
      .from('action_items')
      .select('*')
      .in('meeting_id', meetingIds)
      .order('created_at', { ascending: true }),
  ])

  if (decisionsRes.error) {
    return NextResponse.json({ error: decisionsRes.error.message }, { status: 500 })
  }

  const rawDecisions = (decisionsRes.data ?? []) as DecisionRow[]
  const decisionById = new Map<string, DecisionRow>(rawDecisions.map((d) => [d.id, d]))

  const decisions = rawDecisions.map((d) => {
    const meeting = meetingMap.get(d.meeting_id)
    const superseded = d.supersedes_decision_id
      ? decisionById.get(d.supersedes_decision_id)
      : undefined
    const supersededMeeting = superseded ? meetingMap.get(superseded.meeting_id) : undefined

    return {
      ...d,
      meeting_title: meeting?.title ?? 'Untitled Meeting',
      meeting_created_at: meeting?.created_at,
      superseded_decision: superseded
        ? {
            id: superseded.id,
            decision_text: superseded.decision_text,
            meeting_id: superseded.meeting_id,
            meeting_title: supersededMeeting?.title ?? 'Previous Meeting',
            created_at: superseded.created_at,
          }
        : null,
    }
  })

  const rawActions = (actionsRes.data ?? []).map((a: {
    id: string
    meeting_id: string
    task: string
    owner: string | null
    due_date: string | null
    completed: boolean
    created_at: string
  }) => ({
    ...a,
    meeting_title: meetingMap.get(a.meeting_id)?.title ?? 'Untitled Meeting',
    meeting_created_at: meetingMap.get(a.meeting_id)?.created_at,
  }))

  const withStreaks = calculateZombieStreaks(rawActions)
  const zombieTasks = withStreaks.filter((t) => t.is_zombie)

  return NextResponse.json({ decisions, zombieTasks })
}

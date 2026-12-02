import type { ActionItem, DecisionWithMeeting } from '@/lib/types'
import { formatTimestamp } from '@/lib/verify/spanGrounder'

export function buildADRMarkdown(decision: DecisionWithMeeting, index: number): string {
  const adrNumber = String(index + 1).padStart(3, '0')
  const dateStr = new Date(decision.created_at).toISOString().slice(0, 10)
  const ts = formatTimestamp(decision.start_seconds)
  const status = decision.status ?? 'ACTIVE'

  const lines: string[] = [
    `# ADR-${adrNumber}: ${decision.decision_text.slice(0, 80)}${decision.decision_text.length > 80 ? '...' : ''}`,
    '',
    `- **Status:** ${status}`,
    `- **Date:** ${dateStr}`,
    `- **Source Meeting:** ${decision.meeting_title ?? decision.meeting_id}${ts ? ` (${ts})` : ''}`,
  ]

  if (decision.superseded_decision) {
    lines.push(
      `- **Supersedes / Conflicts With:** "${decision.superseded_decision.decision_text}" (${decision.superseded_decision.meeting_title ?? 'Previous Meeting'})`
    )
  }

  lines.push('', '## Decision', '', decision.decision_text)

  if (decision.drift_reason || decision.context) {
    lines.push('', '## Context & Drift Analysis', '', decision.drift_reason ?? decision.context ?? '')
  }

  if (decision.source_quote) {
    lines.push('', '## Grounded Transcript Evidence', '', `> "${decision.source_quote}"`)
  }

  lines.push('')
  return lines.join('\n')
}

export function downloadADRMarkdown(decision: DecisionWithMeeting, index: number): void {
  const adrNumber = String(index + 1).padStart(3, '0')
  const content = buildADRMarkdown(decision, index)
  const blob = new Blob([content], { type: 'text/markdown;charset=utf-8' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `ADR-${adrNumber}.md`
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}

export function buildGitHubIssueTemplate(
  item: ActionItem & { meeting_title?: string },
): string {
  const lines: string[] = [
    `### Action Item`,
    item.task,
    '',
    `- **Owner:** ${item.owner ?? 'Unassigned'}`,
    `- **Due Date:** ${item.due_date ?? 'Not specified'}`,
    `- **Source Meeting:** ${item.meeting_title ?? item.meeting_id}`,
  ]

  if ((item.stale_streak ?? 1) >= 3) {
    lines.push(`- **Zombie Task Alert:** Carried over unfinished across ${item.stale_streak} meetings`)
  }

  lines.push(
    '',
    '### Acceptance Criteria',
    `- [ ] ${item.task}`,
    ''
  )

  return lines.join('\n')
}

import Groq from 'groq-sdk'
import { z } from 'zod'
import { createServiceClient } from '@/lib/supabase/server'
import { embedTexts } from '@/lib/ai/embed'
import { groundClaimInTranscript } from '@/lib/verify/spanGrounder'
import type { TranscriptSegment } from '@/lib/ai/transcribe'

function getGroq() {
  return new Groq({ apiKey: process.env.GROQ_API_KEY })
}

const DriftNLIResultSchema = z.object({
  relation: z.enum(['NEW', 'CONFIRMS', 'CONTRADICTS', 'REFINES']),
  target_decision_id: z.string().nullable(),
  reason: z.string(),
})

export interface CandidateDecision {
  id: string
  meeting_id: string
  decision_text: string
  status: string
  created_at: string
  meeting_title: string
  similarity: number
}

/**
 * Uses LLaMA 3.3 70B as a strict JSON NLI judge to classify whether a newly extracted
 * decision confirms, refines, contradicts, or is independent of active past decisions.
 */
async function judgeDecisionDrift(
  newDecision: string,
  candidates: CandidateDecision[]
): Promise<z.infer<typeof DriftNLIResultSchema>> {
  if (candidates.length === 0) {
    return { relation: 'NEW', target_decision_id: null, reason: 'No prior related active decisions.' }
  }

  const candidateList = candidates
    .map(
      (c, idx) =>
        `${idx + 1}. [id=${c.id}] (Meeting: "${c.meeting_title}", sim=${c.similarity.toFixed(2)}): "${c.decision_text}"`
    )
    .join('\n')

  const prompt = `You are an engineering architecture NLI judge.
Compare the NEW DECISION against the existing ACTIVE PAST DECISIONS below.

NEW DECISION:
"${newDecision}"

ACTIVE PAST DECISIONS:
${candidateList}

Classify the relationship as ONE of:
- "CONTRADICTS": The new decision reverses, overrides, or directly conflicts with one of the past decisions.
- "REFINES": The new decision narrows, updates, or replaces a past decision with a newer version.
- "CONFIRMS": The new decision reaffirms an existing active decision without changing it.
- "NEW": The new decision is about a different topic or does not meaningfully interact with the listed past decisions.

If relation is "CONTRADICTS", "REFINES", or "CONFIRMS", set target_decision_id to the exact UUID string from [id=...]. Otherwise set target_decision_id to null.
Provide a concise 1-sentence reason.
Respond ONLY with valid JSON: { "relation": "...", "target_decision_id": "..." | null, "reason": "..." }`

  const response = await getGroq().chat.completions.create({
    model: process.env.GROQ_LLM_MODEL || 'openai/gpt-oss-120b',
    messages: [{ role: 'user', content: prompt }],
    temperature: 0.0,
    response_format: { type: 'json_object' },
  })

  const raw = response.choices[0]?.message?.content ?? '{}'
  const parsed = DriftNLIResultSchema.safeParse(JSON.parse(raw))
  if (!parsed.success) {
    return { relation: 'NEW', target_decision_id: null, reason: 'Could not parse NLI classification.' }
  }

  // Ensure returned target_decision_id actually exists in candidates
  const validIds = new Set(candidates.map((c) => c.id))
  if (parsed.data.target_decision_id && !validIds.has(parsed.data.target_decision_id)) {
    return { relation: 'NEW', target_decision_id: null, reason: 'No matching candidate ID.' }
  }

  return parsed.data
}

/**
 * Algorithm 2: Cross-Meeting Decision Drift & Contradiction Engine.
 * Embeds newly extracted decisions, grounds them in the transcript, checks against
 * active past decisions of the same user, and links contradictions/refinements.
 */
export async function storeDecisionsWithDrift(
  meetingId: string,
  userId: string,
  decisions: string[],
  transcript: string,
  segments?: TranscriptSegment[]
): Promise<{
  insertedCount: number
  driftAlerts: Array<{ newDecision: string; relation: string; targetDecisionId: string; reason: string }>
}> {
  if (decisions.length === 0) {
    return { insertedCount: 0, driftAlerts: [] }
  }

  const supabase = createServiceClient()
  const embeddings = await embedTexts(decisions)
  const driftAlerts: Array<{ newDecision: string; relation: string; targetDecisionId: string; reason: string }> = []

  for (let i = 0; i < decisions.length; i++) {
    const decisionText = decisions[i]
    const embedding = embeddings[i]
    const grounded = groundClaimInTranscript(decisionText, transcript, segments)

    // Find candidate active past decisions for this user
    let candidates: CandidateDecision[] = []
    const { data: rpcCandidates, error: rpcErr } = await supabase.rpc('match_active_decisions', {
      query_embedding: embedding,
      filter_user_id: userId,
      exclude_meeting_id: meetingId,
      match_threshold: 0.72,
      match_count: 5,
    })

    if (!rpcErr && Array.isArray(rpcCandidates)) {
      candidates = rpcCandidates
    }

    let status: 'ACTIVE' | 'SUPERSEDED' | 'CONFLICTING' = 'ACTIVE'
    let supersedesDecisionId: string | null = null
    let driftReason: string | null = null

    if (candidates.length > 0) {
      const nli = await judgeDecisionDrift(decisionText, candidates)

      if ((nli.relation === 'CONTRADICTS' || nli.relation === 'REFINES') && nli.target_decision_id) {
        status = nli.relation === 'CONTRADICTS' ? 'CONFLICTING' : 'ACTIVE'
        supersedesDecisionId = nli.target_decision_id
        driftReason = nli.reason

        // Update the older decision's status
        const oldStatus = nli.relation === 'CONTRADICTS' ? 'CONFLICTING' : 'SUPERSEDED'
        await supabase
          .from('decisions')
          .update({
            status: oldStatus,
            drift_reason: nli.reason,
          })
          .eq('id', nli.target_decision_id)

        driftAlerts.push({
          newDecision: decisionText,
          relation: nli.relation,
          targetDecisionId: nli.target_decision_id,
          reason: nli.reason,
        })
      }
    }

    const { error: insertErr } = await supabase.from('decisions').insert({
      meeting_id: meetingId,
      decision_text: decisionText,
      status,
      supersedes_decision_id: supersedesDecisionId,
      drift_reason: driftReason,
      source_quote: grounded.quote,
      start_seconds: grounded.startSeconds,
      embedding,
    })

    if (insertErr) {
      // Graceful fallback if 002 migration columns haven't been applied yet
      await supabase.from('decisions').insert({
        meeting_id: meetingId,
        decision_text: decisionText,
      })
    }
  }

  return { insertedCount: decisions.length, driftAlerts }
}

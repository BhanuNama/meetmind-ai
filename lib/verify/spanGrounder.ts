import type { SearchResult, GroundedCitation } from '@/lib/types'
import type { TranscriptSegment } from '@/lib/ai/transcribe'

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have',
  'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should',
  'that', 'this', 'these', 'those', 'it', 'its', 'we', 'they', 'he', 'she',
])

export function normalizeText(text: string): string {
  return text
    .toLowerCase()
    .replace(/[^a-z0-9#\s]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
}

export function tokenize(text: string, removeStopWords = true): string[] {
  const tokens = normalizeText(text).split(' ').filter(Boolean)
  if (!removeStopWords) return tokens
  const filtered = tokens.filter((t) => !STOP_WORDS.has(t))
  return filtered.length > 0 ? filtered : tokens
}

/**
 * Deterministic token-overlap / containment score in [0, 1].
 * Checks exact normalized substring first, then token containment of claim in source.
 */
export function computeSpanOverlap(claim: string, source: string): number {
  const normClaim = normalizeText(claim)
  const normSource = normalizeText(source)

  if (!normClaim || !normSource) return 0
  if (normSource.includes(normClaim)) return 1.0

  const claimTokens = tokenize(claim, true)
  const sourceTokens = new Set(tokenize(source, true))
  if (claimTokens.length === 0) return 0

  let hits = 0
  for (const token of claimTokens) {
    if (sourceTokens.has(token)) hits++
  }
  return hits / claimTokens.length
}

export function formatTimestamp(seconds: number | null | undefined): string | null {
  if (seconds === null || seconds === undefined || Number.isNaN(seconds)) return null
  const total = Math.max(0, Math.floor(seconds))
  const mins = Math.floor(total / 60)
  const secs = total % 60
  return `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
}

export interface GroundedSpan {
  quote: string | null
  startSeconds: number | null
  overlapScore: number
  grounded: boolean
}

/**
 * Verifies an extracted decision or claim against transcript segments/chunks.
 * Marks grounded=true when overlap >= 0.80 (or best segment match when >= 0.55).
 */
export function groundClaimInTranscript(
  claim: string,
  transcript: string,
  segments?: TranscriptSegment[]
): GroundedSpan {
  if (segments && segments.length > 0) {
    let bestScore = 0
    let bestSeg: TranscriptSegment | null = null

    for (const seg of segments) {
      const score = computeSpanOverlap(claim, seg.text)
      if (score > bestScore) {
        bestScore = score
        bestSeg = seg
      }
    }

    if (bestSeg && bestScore >= 0.5) {
      return {
        quote: bestSeg.text.trim(),
        startSeconds: bestSeg.start,
        overlapScore: Number(bestScore.toFixed(3)),
        grounded: bestScore >= 0.8,
      }
    }
  }

  // Fallback to sentence/window matching in raw transcript
  const sentences = transcript
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 12)

  let bestScore = 0
  let bestSentence: string | null = null

  for (const s of sentences) {
    const score = computeSpanOverlap(claim, s)
    if (score > bestScore) {
      bestScore = score
      bestSentence = s
    }
  }

  return {
    quote: bestSentence,
    startSeconds: null,
    overlapScore: Number(bestScore.toFixed(3)),
    grounded: bestScore >= 0.8,
  }
}

/**
 * Verifies RAG retrieved chunks against the generated answer so UI can display
 * deterministic citation grounding badges and [Meeting · mm:ss] links.
 */
export function verifyCitations(
  answer: string,
  chunks: SearchResult[]
): {
  citations: GroundedCitation[]
  citationAccuracy: number
} {
  if (chunks.length === 0) {
    return { citations: [], citationAccuracy: 0 }
  }

  const answerSentences = answer
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter((s) => s.length > 15)

  const citations: GroundedCitation[] = chunks.map((chunk) => {
    let maxOverlap = computeSpanOverlap(answer, chunk.chunk_text)
    for (const sent of answerSentences) {
      const sOverlap = computeSpanOverlap(sent, chunk.chunk_text)
      if (sOverlap > maxOverlap) maxOverlap = sOverlap
    }

    // A chunk is considered deterministically grounded if at least 0.45 of a claim sentence
    // or 0.80 exact span matches, or it contributed directly via BM25/RRF
    const grounded = maxOverlap >= 0.45 || (chunk.bm25_score ?? 0) > 0.05

    return {
      meetingId: chunk.meeting_id,
      meetingTitle: chunk.meeting_title,
      meetingCreatedAt: chunk.meeting_created_at,
      chunk: chunk.chunk_text.slice(0, 220) + (chunk.chunk_text.length > 220 ? '...' : ''),
      similarity: chunk.similarity,
      rrfScore: chunk.rrf_score,
      denseSimilarity: chunk.dense_similarity,
      bm25Score: chunk.bm25_score,
      startSeconds: chunk.start_seconds ?? null,
      timestampLabel: formatTimestamp(chunk.start_seconds),
      overlapScore: Number(maxOverlap.toFixed(3)),
      grounded,
    }
  })

  const groundedCount = citations.filter((c) => c.grounded).length
  const citationAccuracy = Math.round((groundedCount / citations.length) * 100)

  return { citations, citationAccuracy }
}

export interface ChronologicalActionItem {
  id: string
  meeting_id: string
  task: string
  completed: boolean
  created_at: string
  meeting_created_at?: string
}

/**
 * Algorithm 4b: Deterministic Zombie Action-Item Detector.
 * Flags any OPEN action item whose task description recurs unfinished across >= 3
 * chronological meetings (stale_streak >= 3).
 */
export function calculateZombieStreaks<T extends ChronologicalActionItem>(
  items: T[],
  similarityThreshold = 0.65
): Array<T & { stale_streak: number; is_zombie: boolean }> {
  // Sort oldest to newest
  const sorted = [...items].sort((a, b) => {
    const tA = new Date(a.meeting_created_at ?? a.created_at).getTime()
    const tB = new Date(b.meeting_created_at ?? b.created_at).getTime()
    return tA - tB
  })

  // Track distinct meeting IDs where a matching open task appeared
  const openClusters: Array<{
    canonicalTokens: Set<string>
    meetingIds: Set<string>
  }> = []

  const streakById = new Map<string, number>()

  for (const item of sorted) {
    if (item.completed) {
      streakById.set(item.id, 0)
      continue
    }

    const tokens = new Set(tokenize(item.task, true))
    let matchedCluster: (typeof openClusters)[number] | null = null

    for (const cluster of openClusters) {
      const intersection = [...tokens].filter((t) => cluster.canonicalTokens.has(t)).length
      const union = new Set([...tokens, ...cluster.canonicalTokens]).size
      const jaccard = union > 0 ? intersection / union : 0

      if (jaccard >= similarityThreshold) {
        matchedCluster = cluster
        break
      }
    }

    if (matchedCluster) {
      matchedCluster.meetingIds.add(item.meeting_id)
      streakById.set(item.id, matchedCluster.meetingIds.size)
    } else {
      const newCluster = {
        canonicalTokens: tokens,
        meetingIds: new Set([item.meeting_id]),
      }
      openClusters.push(newCluster)
      streakById.set(item.id, 1)
    }
  }

  return items.map((item) => {
    const streak = streakById.get(item.id) ?? 1
    return {
      ...item,
      stale_streak: streak,
      is_zombie: !item.completed && streak >= 3,
    }
  })
}

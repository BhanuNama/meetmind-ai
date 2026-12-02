import { createServiceClient } from '@/lib/supabase/server'
import { embedTexts, searchTranscripts } from '@/lib/ai/embed'
import type { SearchResult } from '@/lib/types'

/**
 * Pure Reciprocal Rank Fusion (RRF) combiner:
 *   Score_RRF(d) = 1 / (k + r_dense(d)) + 1 / (k + r_bm25(d))
 */
export function computeRRF(
  denseRankedIds: string[],
  bm25RankedIds: string[],
  k = 60
): Array<{ id: string; rrfScore: number; denseRank: number | null; bm25Rank: number | null }> {
  const denseMap = new Map<string, number>()
  denseRankedIds.forEach((id, idx) => denseMap.set(id, idx + 1))

  const bm25Map = new Map<string, number>()
  bm25RankedIds.forEach((id, idx) => bm25Map.set(id, idx + 1))

  const allIds = new Set([...denseRankedIds, ...bm25RankedIds])
  const results: Array<{ id: string; rrfScore: number; denseRank: number | null; bm25Rank: number | null }> = []

  for (const id of allIds) {
    const rDense = denseMap.get(id) ?? null
    const rBm25 = bm25Map.get(id) ?? null
    const score =
      (rDense !== null ? 1 / (k + rDense) : 0) +
      (rBm25 !== null ? 1 / (k + rBm25) : 0)

    results.push({ id, rrfScore: score, denseRank: rDense, bm25Rank: rBm25 })
  }

  return results.sort((a, b) => b.rrfScore - a.rrfScore)
}

/**
 * Algorithm 1: Hybrid Sparse (tsvector BM25) + Dense (pgvector) RRF Search.
 * Calls the `match_meeting_hybrid` Supabase RPC and falls back gracefully to dense-only
 * if the 002 migration has not yet been applied.
 */
export async function hybridSearchTranscripts(
  query: string,
  userId: string,
  matchCount = 6,
  rrfK = 60
): Promise<SearchResult[]> {
  const [queryEmbedding] = await embedTexts([query])
  const supabase = createServiceClient()

  const { data, error } = await supabase.rpc('match_meeting_hybrid', {
    query_text: query,
    query_embedding: queryEmbedding,
    match_count: matchCount,
    filter_user_id: userId,
    rrf_k: rrfK,
  })

  if (!error && Array.isArray(data)) {
    return data.map((row: {
      id: string
      meeting_id: string
      chunk_text: string
      dense_similarity: number
      bm25_score: number
      rrf_score: number
      start_seconds: number | null
      end_seconds: number | null
      meeting_title: string
      meeting_created_at: string
    }) => ({
      id: row.id,
      meeting_id: row.meeting_id,
      chunk_text: row.chunk_text,
      // Normalize RRF score (max ~ 2 / (60 + 1) = 0.0328) or blend with dense_similarity for UI percentage
      similarity: Math.min(0.99, Math.max(row.dense_similarity ?? 0, (row.rrf_score ?? 0) * 30)),
      dense_similarity: row.dense_similarity,
      bm25_score: row.bm25_score,
      rrf_score: row.rrf_score,
      start_seconds: row.start_seconds,
      end_seconds: row.end_seconds,
      meeting_title: row.meeting_title,
      meeting_created_at: row.meeting_created_at,
    }))
  }

  // Fallback to legacy dense-only RPC if 002 migration isn't applied yet
  console.warn('match_meeting_hybrid RPC unavailable, falling back to dense search:', error?.message)
  return searchTranscripts(query, userId, matchCount)
}

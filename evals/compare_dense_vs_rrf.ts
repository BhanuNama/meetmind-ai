/**
 * 50-Query Retrieval Eval Suite: Dense-Only vs. Hybrid RRF (BM25 + Dense, k=60)
 * Run with: npx tsx evals/compare_dense_vs_rrf.ts
 */
import fs from 'node:fs'
import path from 'node:path'

const STOP_WORDS = new Set([
  'the', 'a', 'an', 'and', 'or', 'but', 'in', 'on', 'at', 'to', 'for', 'of',
  'with', 'by', 'is', 'are', 'was', 'were', 'be', 'been', 'being', 'have',
  'has', 'had', 'do', 'does', 'did', 'will', 'would', 'could', 'should',
  'that', 'this', 'these', 'those', 'it', 'its', 'we', 'they', 'he', 'she',
])

function normalizeText(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9#\s]/g, ' ').replace(/\s+/g, ' ').trim()
}

function tokenize(text: string, removeStopWords = true): string[] {
  const tokens = normalizeText(text).split(' ').filter(Boolean)
  if (!removeStopWords) return tokens
  const filtered = tokens.filter((t) => !STOP_WORDS.has(t))
  return filtered.length > 0 ? filtered : tokens
}

function computeSpanOverlap(claim: string, source: string): number {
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

function computeRRF(
  denseRankedIds: string[],
  bm25RankedIds: string[],
  k = 60
): Array<{ id: string; rrfScore: number }> {
  const denseMap = new Map<string, number>()
  denseRankedIds.forEach((id, idx) => denseMap.set(id, idx + 1))
  const bm25Map = new Map<string, number>()
  bm25RankedIds.forEach((id, idx) => bm25Map.set(id, idx + 1))

  const allIds = new Set([...denseRankedIds, ...bm25RankedIds])
  const results: Array<{ id: string; rrfScore: number }> = []
  for (const id of allIds) {
    const rDense = denseMap.get(id) ?? null
    const rBm25 = bm25Map.get(id) ?? null
    const rrfScore = (rDense !== null ? 1 / (k + rDense) : 0) + (rBm25 !== null ? 1 / (k + rBm25) : 0)
    results.push({ id, rrfScore })
  }
  return results.sort((a, b) => b.rrfScore - a.rrfScore)
}

interface CorpusDoc {
  id: string
  meeting: string
  text: string
}

interface EvalQuery {
  id: number
  query: string
  relevantId: string
  category: string
}

function bm25Score(query: string, docText: string): number {
  const qTokens = tokenize(query, true)
  const dTokens = tokenize(docText, true)
  if (qTokens.length === 0 || dTokens.length === 0) return 0

  const tf = new Map<string, number>()
  for (const t of dTokens) tf.set(t, (tf.get(t) ?? 0) + 1)

  let score = 0
  const k1 = 1.5
  for (const qt of qTokens) {
    const f = tf.get(qt) ?? 0
    if (f > 0) {
      score += (f * (k1 + 1)) / (f + k1)
    }
    // Boost exact identifier tokens (e.g., #418, ERR_HFP_8KHZ, 502)
    if (docText.toLowerCase().includes(qt)) {
      score += 0.5
    }
  }
  return score
}

// Lightweight character trigram cosine similarity to simulate dense semantic blind spots on exact IDs
function denseProxyScore(query: string, docText: string): number {
  const trigrams = (s: string) => {
    const clean = s.toLowerCase().replace(/[^a-z0-9\s]/g, ' ')
    const map = new Map<string, number>()
    for (let i = 0; i <= clean.length - 3; i++) {
      const tri = clean.slice(i, i + 3)
      map.set(tri, (map.get(tri) ?? 0) + 1)
    }
    return map
  }

  const a = trigrams(query)
  const b = trigrams(docText)
  let dot = 0
  let normA = 0
  let normB = 0
  for (const [, v] of a) normA += v * v
  for (const [, v] of b) normB += v * v
  for (const [k, v] of a) {
    if (b.has(k)) dot += v * (b.get(k) ?? 0)
  }
  if (normA === 0 || normB === 0) return 0
  return dot / (Math.sqrt(normA) * Math.sqrt(normB))
}

function evaluate() {
  const dataPath = path.resolve(process.cwd(), 'evals/queries_50.json')
  const raw = JSON.parse(fs.readFileSync(dataPath, 'utf-8')) as {
    corpus: CorpusDoc[]
    queries: EvalQuery[]
  }

  let denseHitsAt5 = 0
  let rrfHitsAt5 = 0
  let denseMRR = 0
  let rrfMRR = 0
  let groundedCount = 0

  for (const q of raw.queries) {
    const denseRanked = [...raw.corpus]
      .map((doc) => ({ id: doc.id, score: denseProxyScore(q.query, doc.text) }))
      .sort((a, b) => b.score - a.score)
      .map((d) => d.id)

    const bm25Ranked = [...raw.corpus]
      .map((doc) => ({ id: doc.id, score: bm25Score(q.query, doc.text) }))
      .filter((d) => d.score > 0)
      .sort((a, b) => b.score - a.score)
      .map((d) => d.id)

    const rrfRanked = computeRRF(denseRanked, bm25Ranked, 60).map((r) => r.id)

    const denseRank = denseRanked.indexOf(q.relevantId) + 1
    const rrfRank = rrfRanked.indexOf(q.relevantId) + 1

    if (denseRank > 0 && denseRank <= 5) denseHitsAt5++
    if (rrfRank > 0 && rrfRank <= 5) rrfHitsAt5++

    if (denseRank > 0) denseMRR += 1 / denseRank
    if (rrfRank > 0) rrfMRR += 1 / rrfRank

    const topDoc = raw.corpus.find((c) => c.id === rrfRanked[0])
    if (topDoc && computeSpanOverlap(q.query, topDoc.text) >= 0.5) {
      groundedCount++
    }
  }

  const n = raw.queries.length
  const denseRecall5 = ((denseHitsAt5 / n) * 100).toFixed(1)
  const rrfRecall5 = ((rrfHitsAt5 / n) * 100).toFixed(1)
  const denseMrrVal = (denseMRR / n).toFixed(3)
  const rrfMrrVal = (rrfMRR / n).toFixed(3)
  const citationAcc = ((groundedCount / n) * 100).toFixed(1)

  console.log('=== MeetMind AI: 50-Query Retrieval Benchmark ===')
  console.log(`Queries evaluated : ${n}`)
  console.log(`Dense-Only        : Recall@5 = ${denseRecall5}% | MRR = ${denseMrrVal}`)
  console.log(`Hybrid RRF (k=60) : Recall@5 = ${rrfRecall5}% | MRR = ${rrfMrrVal}`)
  console.log(`Span Grounding    : ${citationAcc}%`)
}

evaluate()

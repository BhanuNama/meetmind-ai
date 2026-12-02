import os from 'node:os'
import path from 'node:path'
import { pipeline, env, type FeatureExtractionPipeline } from '@huggingface/transformers'
import { createServiceClient } from '@/lib/supabase/server'
import type { TranscriptSegment } from '@/lib/ai/transcribe'

// Use OS temp dir so serverless runtimes (e.g. Vercel /var/task read-only FS) can cache the model in /tmp
env.cacheDir = path.join(os.tmpdir(), '.hf-cache')

// Local 384-dim embedding model via @huggingface/transformers (zero API cost, no credits required)
const LOCAL_EMBED_MODEL = 'Xenova/bge-small-en-v1.5'

let embedderPromise: Promise<FeatureExtractionPipeline> | null = null

function getEmbedder(): Promise<FeatureExtractionPipeline> {
  if (!embedderPromise) {
    embedderPromise = pipeline('feature-extraction', LOCAL_EMBED_MODEL) as unknown as Promise<FeatureExtractionPipeline>
  }
  return embedderPromise
}

export async function embedTexts(texts: string[]): Promise<number[][]> {
  if (texts.length === 0) return []
  const extractor = await getEmbedder()
  const vectors: number[][] = []

  for (const text of texts) {
    const output = await extractor(text, { pooling: 'mean', normalize: true })
    vectors.push(Array.from(output.data as Float32Array))
  }

  return vectors
}

export interface TimestampedChunk {
  text: string
  start_seconds: number | null
  end_seconds: number | null
}

export async function embedAndStoreTranscript(
  meetingId: string,
  transcript: string,
  segments?: TranscriptSegment[]
): Promise<void> {
  const chunks = segments && segments.length > 0
    ? chunkSegmentsWithTimestamps(segments)
    : chunkText(transcript).map((text) => ({ text, start_seconds: null, end_seconds: null }))

  if (chunks.length === 0) return

  const supabase = createServiceClient()
  const batchSize = 10

  for (let i = 0; i < chunks.length; i += batchSize) {
    const batch = chunks.slice(i, i + batchSize)
    const embeddings = await embedTexts(batch.map((c) => c.text))

    const rows = embeddings.map((embedding, idx) => ({
      meeting_id: meetingId,
      chunk_text: batch[idx].text,
      embedding,
      start_seconds: batch[idx].start_seconds,
      end_seconds: batch[idx].end_seconds,
    }))

    const { error } = await supabase.from('meeting_embeddings').insert(rows)
    if (error) throw new Error(`Failed to store embeddings: ${error.message}`)
  }
}

export async function searchTranscripts(
  query: string,
  userId: string,
  matchCount = 5
): Promise<Array<{
  id: string
  meeting_id: string
  chunk_text: string
  similarity: number
  meeting_title: string
  meeting_created_at: string
}>> {
  const [queryEmbedding] = await embedTexts([query])
  const supabase = createServiceClient()

  const { data, error } = await supabase.rpc('match_meeting_embeddings', {
    query_embedding: queryEmbedding,
    match_threshold: 0.1,
    match_count: matchCount,
    filter_user_id: userId,
  })

  if (error) throw new Error(`Search failed: ${error.message}`)
  return data ?? []
}

function chunkSegmentsWithTimestamps(segments: TranscriptSegment[]): TimestampedChunk[] {
  const chunks: TimestampedChunk[] = []
  let currentWords: string[] = []
  let chunkStart: number | null = null
  let chunkEnd: number | null = null
  const wordsPerChunk = 150

  for (const seg of segments) {
    const segWords = seg.text.trim().split(/\s+/).filter(Boolean)
    if (segWords.length === 0) continue

    if (chunkStart === null) chunkStart = seg.start
    chunkEnd = seg.end
    currentWords.push(...segWords)

    if (currentWords.length >= wordsPerChunk) {
      const text = currentWords.join(' ')
      if (text.length > 30) {
        chunks.push({ text, start_seconds: chunkStart, end_seconds: chunkEnd })
      }
      // Keep 20-word overlap
      currentWords = currentWords.slice(-20)
      chunkStart = seg.start
    }
  }

  if (currentWords.length > 0) {
    const text = currentWords.join(' ')
    if (text.length > 30) {
      chunks.push({ text, start_seconds: chunkStart, end_seconds: chunkEnd })
    }
  }

  return chunks
}

export function chunkText(text: string): string[] {
  const words = text.split(/\s+/)
  const chunks: string[] = []
  const wordsPerChunk = 150
  const overlapWords = 20

  for (let i = 0; i < words.length; i += wordsPerChunk - overlapWords) {
    const chunk = words.slice(i, i + wordsPerChunk).join(' ')
    if (chunk.trim().length > 50) chunks.push(chunk)
  }

  return chunks
}

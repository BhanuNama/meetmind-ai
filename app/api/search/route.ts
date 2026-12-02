import { NextRequest, NextResponse } from 'next/server'
import { auth } from '@clerk/nextjs/server'
import { hybridSearchTranscripts } from '@/lib/rag/hybridSearch'
import { answerFromChunks } from '@/lib/ai/answer'
import { verifyCitations } from '@/lib/verify/spanGrounder'

export const maxDuration = 60

export async function POST(req: NextRequest) {
  const { userId } = await auth()
  if (!userId) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })

  const body = await req.json()
  const { query } = body

  if (!query || typeof query !== 'string' || query.trim().length === 0) {
    return NextResponse.json({ error: 'Query is required' }, { status: 400 })
  }

  const trimmed = query.trim()
  const chunks = await hybridSearchTranscripts(trimmed, userId, 6)
  const answer = await answerFromChunks(trimmed, chunks)
  const { citations, citationAccuracy } = verifyCitations(answer, chunks)

  return NextResponse.json({
    answer,
    citationAccuracy,
    sources: citations,
  })
}

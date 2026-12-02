'use client'

import { useState } from 'react'
import { Search, Sparkles, Loader2, Brain, ShieldCheck, Clock } from 'lucide-react'
import { motion, AnimatePresence } from 'framer-motion'
import Link from 'next/link'
import { toast } from 'sonner'
import type { GroundedCitation } from '@/lib/types'

interface SearchResponse {
  answer: string
  citationAccuracy?: number
  sources: GroundedCitation[]
}

export function SearchBox() {
  const [query, setQuery] = useState('')
  const [loading, setLoading] = useState(false)
  const [result, setResult] = useState<SearchResponse | null>(null)

  const search = async () => {
    if (!query.trim()) return
    setLoading(true)
    setResult(null)
    try {
      const res = await fetch('/api/search', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ query }),
      })
      if (!res.ok) {
        const e = await res.json()
        throw new Error(e.error ?? 'Search failed')
      }
      setResult(await res.json())
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Search failed'
      toast.error(msg)
    } finally {
      setLoading(false)
    }
  }

  const pct = (s: number) => `${Math.round(s * 100)}%`

  return (
    <div className="space-y-6 w-full max-w-4xl mx-auto">
      <div className="relative flex flex-col sm:flex-row gap-3">
        <div className="relative flex-1">
          <Search
            className="absolute left-4 top-1/2 -translate-y-1/2 h-[18px] w-[18px]"
            style={{ color: 'var(--text-3)' }}
          />
          <input
            className="input-base w-full h-12 pl-11 pr-4 text-[14.5px] font-medium"
            placeholder="Ask anything… e.g. 'Why did we switch from Redis?' or 'ERR_HFP_8KHZ'"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            onKeyDown={(e) => e.key === 'Enter' && search()}
          />
        </div>
        <button
          onClick={search}
          disabled={loading || !query.trim()}
          className="btn-primary h-12 px-7 rounded-xl text-[14px] font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
        >
          {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Sparkles className="h-4 w-4" />}
          {loading ? 'Searching…' : 'Search'}
        </button>
      </div>

      <AnimatePresence>
        {result && (
          <motion.div
            key="results"
            initial={{ opacity: 0, y: 12 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0 }}
            className="space-y-6"
          >
            {result.answer && (
              <div className="studio-card overflow-hidden">
                <div
                  className="flex items-center justify-between gap-2 px-5 py-3.5 border-b"
                  style={{ background: 'var(--surface-2)', borderColor: 'var(--border)' }}
                >
                  <div className="flex items-center gap-2">
                    <Brain className="h-4.5 w-4.5" style={{ color: 'var(--accent)' }} />
                    <p className="text-[14px] font-bold" style={{ color: 'var(--text-1)' }}>
                      AI Answer (Hybrid RRF)
                    </p>
                  </div>
                  {typeof result.citationAccuracy === 'number' && result.sources.length > 0 && (
                    <span
                      className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full border"
                      style={{ background: 'var(--success-bg)', borderColor: 'var(--success-border)', color: 'var(--success)' }}
                    >
                      <ShieldCheck className="h-3.5 w-3.5" />
                      {result.citationAccuracy}% Span Grounded
                    </span>
                  )}
                </div>
                <div className="p-5 sm:p-6">
                  <p className="text-[15px] leading-[1.75] font-medium" style={{ color: 'var(--text-2)' }}>
                    {result.answer}
                  </p>
                </div>
              </div>
            )}

            {result.sources.length > 0 && (
              <div>
                <p
                  className="text-[11px] font-bold uppercase tracking-[0.14em] mb-3.5 pl-1"
                  style={{ color: 'var(--text-3)' }}
                >
                  {result.sources.length} Verified Context Source{result.sources.length > 1 ? 's' : ''}
                </p>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {result.sources.map((src, i) => (
                    <motion.div
                      key={i}
                      initial={{ opacity: 0, y: 8 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ delay: i * 0.04 }}
                      className="studio-card p-5 flex flex-col"
                    >
                      <div className="flex items-center justify-between mb-2 gap-2">
                        <Link
                          href={`/dashboard/meetings/${src.meetingId}`}
                          className="flex items-center gap-1.5 hover:underline min-w-0"
                        >
                          <p className="text-[14px] font-bold line-clamp-1" style={{ color: 'var(--text-1)' }}>
                            {src.meetingTitle}
                          </p>
                          {src.timestampLabel && (
                            <span
                              className="inline-flex items-center gap-1 text-[11px] font-bold px-1.5 py-0.5 rounded shrink-0"
                              style={{ background: 'var(--accent-light)', color: 'var(--accent-text)' }}
                            >
                              <Clock className="h-3 w-3" />
                              {src.timestampLabel}
                            </span>
                          )}
                        </Link>
                        <span
                          className="text-[11px] font-black px-2.5 py-0.5 rounded-full shrink-0 border"
                          style={{ background: 'var(--accent-light)', borderColor: 'var(--accent-border)', color: 'var(--accent-text)' }}
                        >
                          {pct(src.similarity)} Match
                        </span>
                      </div>

                      <div className="flex items-center gap-1.5 mb-2.5 flex-wrap">
                        {src.grounded && (
                          <span
                            className="inline-flex items-center gap-1 text-[10px] font-bold px-2 py-0.5 rounded-full border"
                            style={{ background: 'var(--success-bg)', borderColor: 'var(--success-border)', color: 'var(--success)' }}
                          >
                            <ShieldCheck className="h-3 w-3" />
                            Grounded ({Math.round(src.overlapScore * 100)}%)
                          </span>
                        )}
                        {(src.bm25Score ?? 0) > 0 && (
                          <span
                            className="text-[10px] font-bold px-2 py-0.5 rounded-full border"
                            style={{ background: 'var(--warning-bg)', borderColor: 'var(--warning-border)', color: 'var(--warning)' }}
                          >
                            Exact Token BM25
                          </span>
                        )}
                      </div>

                      <p className="text-[13px] leading-[1.6] line-clamp-4 italic" style={{ color: 'var(--text-2)' }}>
                        &ldquo;{src.chunk}&rdquo;
                      </p>
                    </motion.div>
                  ))}
                </div>
              </div>
            )}
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  )
}

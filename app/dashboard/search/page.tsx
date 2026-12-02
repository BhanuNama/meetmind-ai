'use client'

import { SearchBox } from '@/components/search-box'
import { Sparkles, Search } from 'lucide-react'

export default function SearchPage() {
  return (
    <div className="p-5 sm:p-8 lg:p-10 flex flex-col min-h-full gap-8">
      <div>
        <h1 className="text-[26px] sm:text-[32px] font-bold tracking-tight leading-none mb-2" style={{ color: 'var(--text-1)' }}>
          Hybrid Search
        </h1>
        <p className="text-[14px] font-medium" style={{ color: 'var(--text-2)' }}>
          Reciprocal Rank Fusion combining 384-dim pgvector semantics + Postgres BM25 exact token matching
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
        <div className="studio-card p-5 flex flex-col justify-between min-h-[116px]">
          <div className="flex items-center gap-2 mb-2">
            <div className="p-1.5 rounded-lg border" style={{ background: 'var(--accent-light)', borderColor: 'var(--accent-border)' }}>
              <Sparkles className="w-4 h-4" style={{ color: 'var(--accent)' }} />
            </div>
            <span className="text-[12.5px] font-bold" style={{ color: 'var(--text-2)' }}>
              Semantic + Exact Token RRF
            </span>
          </div>
          <p className="text-[14px] font-medium leading-relaxed" style={{ color: 'var(--text-1)' }}>
            Finds both conceptual discussions and exact identifiers like PR numbers, HTTP codes, and endpoints.
          </p>
        </div>

        <div className="studio-card p-5 flex flex-col justify-between min-h-[116px]">
          <div className="flex items-center gap-2 mb-2">
            <div className="p-1.5 rounded-lg border" style={{ background: 'var(--success-bg)', borderColor: 'var(--success-border)' }}>
              <Search className="w-4 h-4" style={{ color: 'var(--success)' }} />
            </div>
            <span className="text-[12.5px] font-bold" style={{ color: 'var(--text-2)' }}>
              Deterministic Span Grounding
            </span>
          </div>
          <p className="text-[14px] font-medium leading-relaxed" style={{ color: 'var(--text-1)' }}>
            Every cited excerpt is verified against raw transcript chunks with timestamp links.
          </p>
        </div>
      </div>

      <div className="studio-card flex-1 p-5 sm:p-8">
        <SearchBox />
      </div>
    </div>
  )
}

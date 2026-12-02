import Link from 'next/link'
import { redirect } from 'next/navigation'
import { auth } from '@clerk/nextjs/server'
import {
  ArrowRight,
  Brain,
  GitBranch,
  Search,
  Radio,
  ShieldCheck,
  AlertTriangle,
  FileDown,
  CheckCircle2,
  Clock,
} from 'lucide-react'

export default async function HomePage() {
  const { userId } = await auth()
  if (userId) redirect('/dashboard')

  return (
    <div className="relative min-h-screen bg-[#f8f9fb] text-[#0f172a] overflow-hidden selection:bg-blue-100 selection:text-blue-950">
      {/* Subtle architectural dot grid */}
      <div className="pointer-events-none fixed inset-0 dot-grid opacity-60" />

      {/* Crisp Floating Header */}
      <header className="fixed top-5 inset-x-0 z-50 flex justify-center px-4">
        <div className="flex items-center justify-between w-full max-w-5xl px-4 py-2.5 rounded-2xl bg-white/90 backdrop-blur-md border border-slate-200/80 shadow-[0_4px_20px_-4px_rgba(15,23,42,0.06)]">
          <div className="flex items-center gap-2.5">
            <div className="h-8 w-8 rounded-xl bg-[#0f172a] flex items-center justify-center shadow-sm">
              <Brain className="h-4 w-4 text-white" />
            </div>
            <span className="font-bold text-[15px] tracking-tight text-[#0f172a]">MeetMind</span>
            <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-full bg-blue-50 text-blue-700 border border-blue-200/70">
              Ledger
            </span>
          </div>

          <nav className="hidden md:flex items-center gap-8 text-[13.5px] font-semibold text-slate-600">
            <Link href="#capabilities" className="hover:text-[#0f172a] transition-colors">
              Capabilities
            </Link>
            <Link href="#architecture" className="hover:text-[#0f172a] transition-colors">
              Architecture
            </Link>
          </nav>

          <div className="flex items-center gap-2.5">
            <Link
              href="/sign-in"
              className="hidden sm:inline-flex text-[13.5px] font-semibold text-slate-600 hover:text-[#0f172a] transition-colors px-3 py-1.5"
            >
              Sign in
            </Link>
            <Link href="/sign-up">
              <button className="btn-accent px-4 py-2 rounded-xl text-[13.5px] font-semibold inline-flex items-center gap-1.5">
                Get Started <ArrowRight className="h-3.5 w-3.5" />
              </button>
            </Link>
          </div>
        </div>
      </header>

      <main className="relative z-10 pt-36 sm:pt-44 pb-24 px-5">
        {/* Hero */}
        <section className="max-w-4xl mx-auto text-center">
          <div className="inline-flex items-center gap-2 px-3.5 py-1.5 rounded-full bg-white border border-slate-200/90 shadow-xs text-[12px] font-semibold text-slate-700 mb-7">
            <span className="h-2 w-2 rounded-full bg-blue-600" />
            Hybrid RRF · Decision Drift NLI · WebAudio VAD Capture
          </div>

          <h1 className="text-[44px] sm:text-[70px] font-bold tracking-[-0.035em] leading-[1.05] text-[#0f172a] mb-6">
            Engineering memory that catches{' '}
            <span className="text-blue-600">decision drift.</span>
          </h1>

          <p className="text-[16px] sm:text-[19px] max-w-2xl mx-auto mb-10 leading-[1.65] text-slate-600 font-medium">
            Capture live browser meetings or audio files, extract grounded decisions and action items,
            detect cross-sprint contradictions automatically, and export ADRs in one click.
          </p>

          <div className="flex flex-col sm:flex-row items-center justify-center gap-3.5">
            <Link href="/sign-up" className="w-full sm:w-auto">
              <button className="btn-primary w-full sm:w-auto h-12 px-7 rounded-xl text-[15px] font-semibold inline-flex items-center justify-center gap-2">
                Launch Workspace <ArrowRight className="h-4 w-4" />
              </button>
            </Link>
            <Link href="/sign-in" className="w-full sm:w-auto">
              <button className="w-full sm:w-auto h-12 px-7 rounded-xl text-[15px] font-semibold bg-white hover:bg-slate-50 border border-slate-200 text-slate-800 shadow-xs transition-colors">
                Sign in to Dashboard
              </button>
            </Link>
          </div>
        </section>

        {/* Crisp Light Studio Preview Window */}
        <section id="architecture" className="max-w-5xl mx-auto mt-16 sm:mt-24">
          <div className="rounded-[24px] bg-white border border-slate-200/90 shadow-[0_24px_64px_-16px_rgba(15,23,42,0.10)] overflow-hidden">
            <div className="px-6 py-3.5 border-b border-slate-100 flex items-center justify-between bg-[#f8f9fb]">
              <div className="flex items-center gap-2">
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
                <span className="h-2.5 w-2.5 rounded-full bg-slate-300" />
              </div>
              <span className="text-[12px] font-mono text-slate-500">
                meetmind://decision-ledger/sprint-sync
              </span>
              <span className="text-[11px] font-bold text-emerald-700 bg-emerald-50 border border-emerald-200 px-2.5 py-0.5 rounded-full flex items-center gap-1.5">
                <span className="h-1.5 w-1.5 rounded-full bg-emerald-500" />
                RRF + NLI Active
              </span>
            </div>

            <div className="p-6 sm:p-8 grid grid-cols-1 lg:grid-cols-2 gap-6 bg-white">
              {/* Left: Drift Alert Preview */}
              <div className="p-5 rounded-2xl bg-[#fff8f8] border border-rose-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-rose-100 text-rose-700">
                    <AlertTriangle className="h-3 w-3" />
                    CONFLICTING DECISION
                  </span>
                  <span className="text-[11px] font-mono text-slate-500 flex items-center gap-1">
                    <Clock className="h-3 w-3 text-blue-600" /> 14:22
                  </span>
                </div>
                <p className="text-[15px] font-bold text-slate-900 leading-snug">
                  Replace Redis Cluster with Postgres UNLOGGED tables &amp; pgvector HNSW
                </p>
                <p className="text-[12.5px] text-slate-600 bg-white p-3 rounded-xl border border-rose-100">
                  Overrides Sprint 1 decision: &ldquo;Use Redis Cluster on port 6379 for session caching&rdquo;
                </p>
              </div>

              {/* Right: Grounded Hybrid Search Preview */}
              <div className="p-5 rounded-2xl bg-[#f8f9fb] border border-slate-200/80 space-y-3">
                <div className="flex items-center justify-between">
                  <span className="inline-flex items-center gap-1.5 text-[11px] font-bold px-2.5 py-1 rounded-full bg-emerald-50 text-emerald-700 border border-emerald-200">
                    <ShieldCheck className="h-3 w-3" />
                    100% SPAN GROUNDED
                  </span>
                  <span className="text-[11px] font-bold text-amber-700 bg-amber-50 px-2.5 py-0.5 rounded-full border border-amber-200">
                    BM25 + Dense RRF
                  </span>
                </div>
                <p className="text-[13px] font-mono text-blue-700 font-semibold">
                  Query: &ldquo;ERR_HFP_8KHZ Bluetooth fallback&rdquo;
                </p>
                <p className="text-[13px] text-slate-600 leading-relaxed">
                  &ldquo;Bluetooth headsets triggered ERR_HFP_8KHZ fallback in Chrome WebAudio, degrading Whisper transcription accuracy.&rdquo;
                </p>
                <div className="flex items-center gap-2 text-[11px] font-semibold text-emerald-700">
                  <CheckCircle2 className="h-3.5 w-3.5" />
                  Verified against Sprint 3 Audio Pipeline · 04:18
                </div>
              </div>
            </div>
          </div>
        </section>

        {/* 4-Card Bento Grid */}
        <section id="capabilities" className="max-w-5xl mx-auto mt-16 grid grid-cols-1 sm:grid-cols-2 gap-5">
          {[
            {
              icon: Search,
              title: 'Hybrid BM25 + pgvector RRF',
              desc: 'Combines 384-dim local embeddings with Postgres tsvector full-text search so exact PR numbers, error codes, and endpoints never get lost.',
              badgeBg: 'bg-blue-50 text-blue-600 border-blue-100',
            },
            {
              icon: GitBranch,
              title: 'Decision Drift Ledger',
              desc: 'Every new decision is compared against active past decisions via NLI to surface contradictions, refinements, and zombie tasks.',
              badgeBg: 'bg-rose-50 text-rose-600 border-rose-100',
            },
            {
              icon: Radio,
              title: 'Zero-Upload WebAudio VAD',
              desc: 'Capture Chrome tab audio and microphone directly at natural speech pauses—no manual MP3 exports required.',
              badgeBg: 'bg-emerald-50 text-emerald-600 border-emerald-100',
            },
            {
              icon: FileDown,
              title: '1-Click ADR & Issue Exports',
              desc: 'Turn any grounded decision into a downloadable ADR-00X.md file and any action item into a formatted GitHub Issue template.',
              badgeBg: 'bg-slate-100 text-slate-700 border-slate-200',
            },
          ].map((item) => {
            const Icon = item.icon
            return (
              <div
                key={item.title}
                className="studio-card p-6"
              >
                <div className={`h-10 w-10 rounded-xl border flex items-center justify-center mb-4 ${item.badgeBg}`}>
                  <Icon className="h-5 w-5" />
                </div>
                <h3 className="text-[16.5px] font-bold text-slate-900 mb-2">{item.title}</h3>
                <p className="text-[14px] text-slate-600 leading-relaxed">{item.desc}</p>
              </div>
            )
          })}
        </section>
      </main>
    </div>
  )
}

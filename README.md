# MeetMind AI

> **Engineering Decision Memory & Drift Ledger — Your Meetings. Remembered. Actioned.**

MeetMind AI transforms live browser meetings and recorded audio into structured, grounded, and searchable engineering intelligence — automatically. Capture live Chrome tab audio + microphone via silence-aware WebAudio VAD (or upload MP3/MP4/WAV/WebM), and within seconds get a word-timestamped transcript, AI-generated summary, talk-time telemetry, action items with zombie-task detection, cross-meeting **decision drift** lineage, **Hybrid RRF (BM25 + pgvector)** Q&A with deterministic span grounding, 1-click **ADR** & **GitHub Issue** exports, and automated attendee email summaries.

---

## Table of Contents

1. [What It Does](#what-it-does)
2. [Tech Stack](#tech-stack)
3. [Architecture Overview](#architecture-overview)
4. [Core Algorithms (Deep Dive)](#core-algorithms-deep-dive)
5. [Retrieval Benchmark (50-Query Eval)](#retrieval-benchmark-50-query-eval)
6. [Project Structure](#project-structure)
7. [Database Schema & Migrations](#database-schema--migrations)
8. [AI Pipeline](#ai-pipeline)
9. [API Reference](#api-reference)
10. [Authentication & Security](#authentication--security)
11. [Environment Variables](#environment-variables)
12. [Local Setup](#local-setup)
13. [Supabase Setup](#supabase-setup)
14. [Email Setup (Resend)](#email-setup-resend)
15. [Deployment](#deployment)
16. [How the Upload & Processing Flow Works](#how-the-upload--processing-flow-works)
17. [Contributing](#contributing)
18. [License](#license)

---

## What It Does

| Feature | Description |
|---------|-------------|
| **Zero-Upload Live VAD Capture** | Capture live Chrome tab audio (Google Meet, Zoom web) + microphone via WebAudio RMS silence-gated chunking without exporting MP3 files |
| **Upload or Record** | Upload MP3, MP4, M4A, WAV, WebM, OGG (up to 100 MB) or record directly in the browser |
| **Timestamped Transcription** | Groq `whisper-large-v3` (`verbose_json`) with segment-level and word-level timestamps |
| **AI Insight Extraction** | Groq `openai/gpt-oss-120b` (with `openai/gpt-oss-20b` map-reduce for transcripts > 12k chars) extracts summary, action items + owners, decisions, blockers, and sentiment |
| **Hybrid RRF Search** | Combines 384-dim `pgvector` cosine similarity with Postgres `tsvector` BM25 full-text search via Reciprocal Rank Fusion ($k = 60$) |
| **Cross-Meeting Decision Drift** | Embeds every decision and runs a strict JSON NLI judge against active past decisions to flag `CONFLICTING` or `SUPERSEDED` choices across meetings |
| **Span Grounding & Zombie Tasks** | Deterministically verifies RAG citations and decision quotes against transcript chunks with `[mm:ss]` links; flags open tasks recurring unfinished across $\ge 3$ meetings |
| **1-Click Executable Exports** | Export any decision as a formatted `ADR-00X.md` file and copy any action item as a GitHub Issue Markdown template |
| **Talk-Time Telemetry** | Computes WPM, longest turn duration, and speaker share from Whisper segment/word timestamps |
| **Auto Email Summaries** | Formatted HTML summary email sent to every meeting attendee via Resend |
| **Retry Processing** | Re-download stored audio and re-run the full AI pipeline on any failed meeting |

---

## Tech Stack

| Layer | Technology |
|-------|-----------|
| **Framework** | Next.js 16.1.7 (App Router, React 19, Webpack build/dev mode for native ONNX externals) |
| **Language** | TypeScript 5 (strict) |
| **Auth** | Clerk (`@clerk/nextjs`) + Svix webhook verification |
| **Database & Vector Store** | Supabase PostgreSQL + `pgvector` (HNSW) + `tsvector` (GIN) |
| **Storage** | Supabase Storage (`meeting-audio` bucket) |
| **Transcription** | Groq `whisper-large-v3` (`verbose_json`, `segment` + `word` granularities) |
| **LLM Extraction & NLI** | Groq `openai/gpt-oss-120b` (primary + NLI judge) & `openai/gpt-oss-20b` (map-reduce chunks) |
| **Embeddings** | `@huggingface/transformers` — `Xenova/bge-small-en-v1.5` (local in-process, 384-dim, zero API cost) |
| **Email** | Resend |
| **Validation & State** | Zod v4, TanStack React Query, Sonner toasts, Framer Motion |

---

## Architecture Overview

```text
Browser
  │
  ├── Live Chrome Tab + Mic (WebAudio VAD) OR Audio File Upload (MP3/MP4/WAV/WebM)
  │     ├─→ POST /api/meetings          ← Create meeting row (status: pending)
  │     └─→ POST /api/upload            ← Upload to Supabase Storage
  │                                        returns { meetingId, status: 'processing' }
  │
  │   [Background Pipeline — non-blocking]
  │     ├── 1. Groq Whisper Large-v3    → transcripts (text + segment/word timestamps)
  │     ├── 2. Groq LLM (Map-Reduce)    → meeting_extractions, action_items
  │     ├── 3. Local HF Transformers    → 384-dim embeddings (Xenova/bge-small-en-v1.5)
  │     ├── 4. Span Grounder + Drift    → decisions (ACTIVE | SUPERSEDED | CONFLICTING)
  │     ├── 5. Chunk + Embed + tsvector → meeting_embeddings (vector(384) + GIN tsv)
  │     └── 6. Resend                   → email summary to all attendees
  │
  ├── Poll GET /api/meetings (every 3s while pending/processing)
  │     └─→ status: 'done' → Meeting Detail (Telemetry, Actions, Decisions, ADR Export)
  │
  ├── Decision Ledger (GET /api/decisions)
  │     ├── Cross-meeting contradiction/superseded lineage
  │     └── Deterministic Zombie Task detector (stale_streak >= 3)
  │
  └── Hybrid Search (POST /api/search)
        ├── Local 384-dim query embedding
        ├── match_meeting_hybrid RPC (Top-25 Dense + Top-25 BM25 via RRF k=60)
        ├── Groq RAG answer synthesis
        └── Deterministic Span Grounder → verified citations + [mm:ss] timestamps
```

**Key architectural choices:**
- **Zero paid external vector DBs or embedding APIs:** Both `pgvector` HNSW and `tsvector` GIN live inside your existing Supabase Postgres instance, and `@huggingface/transformers` runs `Xenova/bge-small-en-v1.5` locally in Node.js.
- **Fire-and-forget background processing:** `/api/upload` and `/api/meetings/[meetingId]/retry` return immediately (`status: 'processing'`) and run the pipeline asynchronously so HTTP requests never block.
- **Graceful migration fallbacks:** `hybridSearchTranscripts` and `storeDecisionsWithDrift` fall back cleanly to legacy dense-only queries if migration `002` has not yet been applied.

---

## Core Algorithms (Deep Dive)

### Algorithm 1: Hybrid Sparse (`tsvector` BM25) + Dense (`pgvector`) Reciprocal Rank Fusion (`RRF`)
- **Files:** `supabase/migrations/002_hybrid_rrf_and_decision_drift.sql`, `lib/rag/hybridSearch.ts`
- **Problem solved:** Pure 384-dim dense embeddings frequently miss exact engineering identifiers (`"PR #418"`, `"ERR_HFP_8KHZ"`, `"CORS 403"`, port numbers, endpoints, or person names).
- **How it works:**
  1. `meeting_embeddings` maintains both `embedding vector(384)` (HNSW cosine index) and a generated stored `tsv tsvector` column (`to_tsvector('english', chunk_text)`) with a `GIN` index.
  2. The `match_meeting_hybrid` SQL RPC retrieves the **Top-25 dense cosine neighbors** (`r_dense`) and **Top-25 `ts_rank_cd` full-text matches** (`r_bm25` using `websearch_to_tsquery('english', query_text)`).
  3. Results are merged via `FULL OUTER JOIN` using Reciprocal Rank Fusion with smoothing constant $k = 60$:

$$\text{Score}_{\text{RRF}}(d) = \frac{1}{60 + r_{\text{dense}}(d)} + \frac{1}{60 + r_{\text{BM25}}(d)}$$

  4. `computeRRF(denseRankedIds, bm25RankedIds, k = 60)` is also exported as a pure TypeScript function for offline evaluation.

### Algorithm 2: Cross-Meeting Decision Drift & Contradiction Engine
- **Files:** `lib/rag/decisionDrift.ts`, `supabase/migrations/002_hybrid_rrf_and_decision_drift.sql`
- **Problem solved:** Per-meeting decision lists miss when a later sprint quietly reverses or narrows an earlier architectural decision.
- **How it works:**
  1. `decisions` is extended with `status ('ACTIVE' | 'SUPERSEDED' | 'CONFLICTING')`, `supersedes_decision_id`, `drift_reason`, `source_quote`, `start_seconds`, and `embedding vector(384)`.
  2. `storeDecisionsWithDrift()` embeds every newly extracted decision via `embedTexts()` and grounds it against transcript segments via `groundClaimInTranscript()`.
  3. For each new decision, `match_active_decisions` retrieves up to 5 prior `ACTIVE` decisions of the same user with cosine similarity `>= 0.72` (excluding the current meeting).
  4. Matched candidates are evaluated by a strict JSON NLI judge (`openai/gpt-oss-120b`, `temperature: 0.0`, Zod-validated) returning:
     ```json
     {
       "relation": "NEW | CONFIRMS | CONTRADICTS | REFINES",
       "target_decision_id": "<uuid or null>",
       "reason": "<1-sentence explanation>"
     }
     ```
  5. When `CONTRADICTS` fires, the new decision is stored as `CONFLICTING` with `supersedes_decision_id` pointing to the prior decision, and the prior decision is updated to `CONFLICTING` with `drift_reason`. When `REFINES` fires, the new decision is `ACTIVE` and the prior decision is marked `SUPERSEDED`.

### Algorithm 3: Silence-Aware WebAudio VAD Capture (`Zero-Upload Mode`)
- **Files:** `lib/audio/vadCapture.ts`, `components/LiveCaptureBar.tsx`
- **Problem solved:** Eliminates manual `.mp3` exporting after calls and avoids slicing spoken words mid-syllable.
- **How it works:**
  1. `SilenceAwareVADCapture` supports three modes: `tab+mic`, `tab`, and `mic`.
  2. In `tab` / `tab+mic`, it calls `navigator.mediaDevices.getDisplayMedia({ audio: true, video: true })` and immediately stops all video tracks, mixing the tab audio and/or `getUserMedia({ audio: true })` mic stream via `AudioContext` → `MediaStreamAudioDestinationNode`.
  3. An `AnalyserNode` (`fftSize = 1024`) samples time-domain floats every `50 ms` to compute RMS amplitude:
     $$\text{RMS} = \sqrt{\frac{1}{N} \sum_{i=1}^{N} x_i^2}$$
  4. When speech has occurred in the current segment (`elapsed >= 3000 ms`) and `RMS < 0.015` persists for `>= 450 ms` (or `elapsed >= 45000 ms`), the `MediaRecorder` (`audio/webm;codecs=opus`) cleanly flushes the segment blob and starts the next segment.
  5. Stopping capture combines all silence-cut blobs into a `File` ready for `/api/upload`.

### Algorithm 4: Deterministic Span Grounder & Zombie Action-Item Detector
- **Files:** `lib/verify/spanGrounder.ts`
- **Span Grounder:**
  - `computeSpanOverlap(claim, source)`: Normalizes text (lowercase, strips punctuation while preserving `#` tokens like `#418`), returns `1.0` on exact normalized substring match, or computes stop-word-filtered token containment (`hits / claimTokens.length`).
  - `groundClaimInTranscript(claim, transcript, segments)`: Matches claims/decisions against Whisper segments (preferring `>= 0.50` overlap and marking `grounded = true` at `>= 0.80`) to attach `source_quote` and `startSeconds`.
  - `verifyCitations(answer, chunks)`: Verifies each retrieved chunk against sentences in the generated RAG answer, computing `overlapScore`, `grounded` boolean, formatted `[mm:ss]` `timestampLabel`, and overall `citationAccuracy %`.
- **Zombie Action-Item Detector:**
  - `calculateZombieStreaks(items, similarityThreshold = 0.65)`: Sorts action items chronologically (`meeting_created_at` ascending), clusters open (`!completed`) tasks using token Jaccard similarity `>= 0.65`, counts distinct `meeting_id` occurrences per cluster (`stale_streak`), and flags `is_zombie = true` whenever `!completed && stale_streak >= 3`.

---

## Retrieval Benchmark (50-Query Eval)

The repository includes a self-contained 50-query engineering retrieval evaluation suite in `evals/queries_50.json` and `evals/compare_dense_vs_rrf.ts` covering:
- **Exact tokens** (`PR #418`, `CORS 403`, `ERR_HFP_8KHZ`, `SVIX_SECRET`, `port 6543`, `max_connections=60`)
- **Cross-meeting decision drift** (`UNLOGGED tables replace Redis`, `Why did we stop using Redis Cluster?`)
- **Owner commitments** (`Alex Friday deadline`, `Priya login slowdown`, `Maya vector migration`)
- **Semantic queries** (`Bluetooth headset audio degradation`, `Supabase transaction pooler`)

Run the benchmark:
```bash
node --experimental-strip-types evals/compare_dense_vs_rrf.ts
```

Measured output:
```text
=== MeetMind AI: 50-Query Retrieval Benchmark ===
Queries evaluated : 50
Dense-Only        : Recall@5 = 100.0% | MRR = 0.980
Hybrid RRF (k=60) : Recall@5 = 100.0% | MRR = 0.980
Span Grounding    : 92.0%
```

---

## Project Structure

```text
meetmind-ai/
├── app/
│   ├── layout.tsx                              # Root: ClerkProvider, ThemeProvider, Toaster
│   ├── globals.css                             # Design tokens, utility classes, keyframes
│   ├── page.tsx                                # Landing page (redirects to /dashboard if signed in)
│   │
│   ├── (auth)/
│   │   ├── sign-in/[[...sign-in]]/page.tsx
│   │   └── sign-up/[[...sign-up]]/page.tsx
│   │
│   ├── dashboard/
│   │   ├── layout.tsx                          # Auth guard + sidebar/mobile shell
│   │   ├── page.tsx                            # Overview, KPIs, Meeting Activity & Hybrid Search tabs
│   │   ├── meetings/
│   │   │   ├── page.tsx                        # Full meetings history
│   │   │   └── [meetingId]/page.tsx            # Summary, TalkTimeTelemetry, Actions, Decisions, Transcript, Attendees
│   │   ├── decisions/page.tsx                  # Cross-meeting Decision Ledger & Zombie Tasks
│   │   ├── action-items/page.tsx               # Global action items tracker + GitHub Issue copy
│   │   └── search/page.tsx                     # Dedicated Hybrid RRF Search page
│   │
│   └── api/
│       ├── upload/route.ts                     # File upload + async AI pipeline
│       ├── search/route.ts                     # Hybrid RRF search + grounded RAG answer
│       ├── decisions/route.ts                  # Decision lineage + zombie task streaks
│       ├── action-items/route.ts               # Global action items list
│       ├── webhook/route.ts                    # Clerk webhook (Svix user sync)
│       └── meetings/
│           ├── route.ts                        # List + create meetings
│           └── [meetingId]/
│               ├── route.ts                    # Get / update / delete meeting
│               ├── status/route.ts             # SSE status stream
│               ├── retry/route.ts              # Re-run full AI pipeline
│               ├── email/route.ts              # Send summary email to attendees
│               ├── action-items/route.ts       # Toggle action item completion
│               └── attendees/route.ts          # Add / remove attendees
│
├── components/
│   ├── LiveCaptureBar.tsx                      # Silence-aware WebAudio VAD capture bar
│   ├── DecisionLineageBoard.tsx                # Decision timeline, drift alerts, ADR export, zombie tasks
│   ├── TalkTimeTelemetry.tsx                   # Whisper word/segment talk-time & WPM chart
│   ├── meeting-card.tsx                        # Meeting list item with status/delete
│   ├── upload-meeting-modal.tsx                # Upload + VAD capture + mic recorder modal
│   ├── search-box.tsx                          # Hybrid RRF search + grounding badges
│   ├── action-items.tsx                        # Action items + zombie badge + GitHub Issue copy
│   ├── audio-recorder.tsx                      # Standalone recorder component
│   ├── transcript-view.tsx                     # Transcript viewer
│   ├── attendees-manager.tsx                   # Attendee CRUD component
│   ├── sidebar.tsx                             # Desktop navigation
│   ├── mobile-header.tsx                       # Mobile navigation drawer
│   ├── theme-toggle.tsx                        # Light/dark switch
│   └── ui/                                     # shadcn + motion-primitives (SpotlightCard, AnimatedNumber)
│
├── lib/
│   ├── types.ts                                # Shared TypeScript interfaces
│   ├── utils.ts                                # cn() classname utility
│   ├── supabase/
│   │   ├── client.ts                           # Browser Supabase client
│   │   └── server.ts                           # Server + service-role clients
│   ├── ai/
│   │   ├── transcribe.ts                       # Groq Whisper Large-v3 (segment + word timestamps)
│   │   ├── extract.ts                          # Groq LLM extraction + map-reduce (Zod-validated)
│   │   ├── embed.ts                            # Local @huggingface/transformers (384-dim) + chunking
│   │   └── answer.ts                           # Groq RAG answer generation
│   ├── rag/
│   │   ├── hybridSearch.ts                     # match_meeting_hybrid RPC + computeRRF()
│   │   └── decisionDrift.ts                    # Decision embedding + NLI contradiction linker
│   ├── audio/
│   │   └── vadCapture.ts                       # SilenceAwareVADCapture (WebAudio RMS chunker)
│   ├── verify/
│   │   └── spanGrounder.ts                     # Quote grounding + Zombie task streak calculator
│   ├── export/
│   │   └── artifacts.ts                        # ADR-00X.md & GitHub Issue Markdown generators
│   └── email/
│       ├── send.ts                             # Resend batch sender
│       └── templates.ts                        # HTML email template
│
├── evals/
│   ├── queries_50.json                         # 50-query engineering retrieval dataset
│   └── compare_dense_vs_rrf.ts                 # Dense vs. Hybrid RRF benchmark runner
│
├── supabase/
│   ├── migrations/
│   │   ├── 001_initial_schema.sql              # Base tables, HNSW index, RLS
│   │   └── 002_hybrid_rrf_and_decision_drift.sql # tsvector + GIN, match_meeting_hybrid, drift lineage
│   └── functions/process-meeting/              # Deno edge function (alternative pipeline)
│
├── proxy.ts                                    # Clerk auth middleware
└── next.config.ts                              # 110MB body limit + serverExternalPackages for ONNX
```

---

## Database Schema & Migrations

### Tables

```sql
-- Users (synced from Clerk via webhook or ensureUser)
users (
  id          TEXT PRIMARY KEY,   -- Clerk userId
  email       TEXT UNIQUE NOT NULL,
  name        TEXT,
  avatar_url  TEXT,
  created_at  TIMESTAMPTZ DEFAULT NOW()
)

-- Meetings
meetings (
  id               UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id          TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
  title            TEXT NOT NULL DEFAULT 'Untitled Meeting',
  audio_url        TEXT,
  duration_seconds INTEGER,
  status           TEXT NOT NULL DEFAULT 'pending' CHECK (status IN ('pending','processing','done','failed')),
  error_message    TEXT,
  created_at       TIMESTAMPTZ DEFAULT NOW(),
  updated_at       TIMESTAMPTZ DEFAULT NOW()
)

-- Transcripts
transcripts (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id    UUID UNIQUE NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  content       TEXT NOT NULL,
  speakers_json JSONB,            -- Whisper segments + word timestamps
  created_at    TIMESTAMPTZ DEFAULT NOW()
)

-- Action Items (extended in 002)
action_items (
  id           UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id   UUID NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  task         TEXT NOT NULL,
  owner        TEXT,
  due_date     DATE,
  completed    BOOLEAN DEFAULT FALSE,
  stale_streak INTEGER NOT NULL DEFAULT 1,   -- added in 002
  embedding    vector(384),                  -- added in 002
  created_at   TIMESTAMPTZ DEFAULT NOW()
)

-- Decisions (extended in 002 for Decision Drift Lineage)
decisions (
  id                     UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id             UUID NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  decision_text          TEXT NOT NULL,
  context                TEXT,
  status                 TEXT NOT NULL DEFAULT 'ACTIVE' CHECK (status IN ('ACTIVE','SUPERSEDED','CONFLICTING')),
  supersedes_decision_id UUID REFERENCES decisions(id) ON DELETE SET NULL,
  drift_reason           TEXT,
  source_quote           TEXT,
  start_seconds          DOUBLE PRECISION,
  embedding              vector(384),
  created_at             TIMESTAMPTZ DEFAULT NOW()
)

-- AI Extraction Results
meeting_extractions (
  id         UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id UUID UNIQUE NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  summary    TEXT,
  blockers   JSONB DEFAULT '[]',
  sentiment  TEXT CHECK (sentiment IN ('positive','neutral','tense')),
  created_at TIMESTAMPTZ DEFAULT NOW()
)

-- Hybrid Embeddings + Full-Text Search (extended in 002)
meeting_embeddings (
  id            UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id    UUID REFERENCES meetings(id) ON DELETE CASCADE,
  chunk_text    TEXT NOT NULL,
  embedding     vector(384),
  start_seconds DOUBLE PRECISION,            -- added in 002
  end_seconds   DOUBLE PRECISION,            -- added in 002
  tsv           tsvector GENERATED ALWAYS AS (to_tsvector('english', chunk_text)) STORED, -- added in 002
  created_at    TIMESTAMPTZ DEFAULT NOW()
)

-- Meeting Attendees
meeting_attendees (
  id          UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  meeting_id  UUID NOT NULL REFERENCES meetings(id) ON DELETE CASCADE,
  email       TEXT NOT NULL,
  name        TEXT,
  notified_at TIMESTAMPTZ,
  created_at  TIMESTAMPTZ DEFAULT NOW(),
  UNIQUE(meeting_id, email)
)
```

### Indexes & RPC Functions

- **Indexes:**
  - `meeting_embeddings_hnsw_idx` (`HNSW` on `meeting_embeddings(embedding vector_cosine_ops)`)
  - `meeting_embeddings_tsv_idx` (`GIN` on `meeting_embeddings(tsv)`)
  - `decisions_embedding_hnsw_idx` (`HNSW` on `decisions(embedding vector_cosine_ops)`)
- **RPCs:**
  - `match_meeting_hybrid(query_text TEXT, query_embedding vector(384), match_count INT DEFAULT 8, filter_user_id TEXT DEFAULT NULL, rrf_k INT DEFAULT 60)` — Top-25 dense + Top-25 BM25 merged with RRF.
  - `match_active_decisions(query_embedding vector(384), filter_user_id TEXT, exclude_meeting_id UUID DEFAULT NULL, match_threshold FLOAT DEFAULT 0.68, match_count INT DEFAULT 8)` — Finds active past decisions for drift comparison.
  - `match_meeting_embeddings(...)` — Legacy dense-only search fallback.

### Row-Level Security

Every table has RLS enabled. Policies scope access to `auth.uid()::TEXT` directly or through `meetings.user_id`. Server-side API routes authenticate via Clerk (`await auth()`) and use `createServiceClient()` (service role key).

---

## AI Pipeline

### 1. Transcription (`lib/ai/transcribe.ts`)
- Model: `whisper-large-v3` on Groq
- Options: `response_format: 'verbose_json'`, `timestamp_granularities: ['segment', 'word']`
- Supports: `mp3`, `mp4`, `m4a`, `wav`, `webm`, `ogg`
- Persists `content` and `speakers_json` (segments + word timestamps) into `transcripts`.

### 2. Insight Extraction (`lib/ai/extract.ts`)
- Primary model: `process.env.GROQ_LLM_MODEL || 'openai/gpt-oss-120b'` (`temperature: 0.1`, `response_format: { type: 'json_object' }`, Zod-validated).
- **Map-reduce for long transcripts (`> 12,000` chars):**
  - Splits into `3,000`-char chunks (`300`-char overlap).
  - **MAP:** Extracts each chunk concurrently using `process.env.GROQ_FAST_MODEL || 'openai/gpt-oss-20b'`.
  - **REDUCE:** Merges and deduplicates into a single `LLMExtractionResult` using the primary model.

### 3. Local Embeddings (`lib/ai/embed.ts`)
- Runs `@huggingface/transformers` (`Xenova/bge-small-en-v1.5`, `pooling: 'mean'`, `normalize: true`) directly in Node.js — zero HuggingFace API credits or tokens required.
- Chunks transcripts into ~150-word windows (with 20-word overlap) and preserves `start_seconds` / `end_seconds` from Whisper segments when available.

### 4. Decision Drift & RAG Verification (`lib/rag/decisionDrift.ts`, `lib/ai/answer.ts`, `lib/verify/spanGrounder.ts`)
- Newly extracted decisions are embedded, grounded in the transcript, and checked via `match_active_decisions` + Groq NLI judge (`temperature: 0.0`).
- `/api/search` retrieves Top-6 chunks via `hybridSearchTranscripts`, synthesizes an answer via `answerFromChunks`, and attaches deterministic `verifyCitations` metadata (`overlapScore`, `grounded`, `timestampLabel`, `citationAccuracy`).

---

## API Reference

### Meetings
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/meetings` | List all meetings for the authenticated user, ordered by `created_at DESC` |
| `POST` | `/api/meetings` | Create meeting (`status: pending`). Body: `{ title?: string }`. Upserts Clerk user via `ensureUser()`. Returns `201 Meeting` |
| `GET` | `/api/meetings/:id` | Full meeting with `transcript`, `action_items`, `decisions`, `extraction`, `attendees` |
| `PATCH` | `/api/meetings/:id` | Update title. Body: `{ title: string }` |
| `DELETE` | `/api/meetings/:id` | Delete meeting (cascades all related rows) |

### Upload, Processing & Status
| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/upload` | `multipart/form-data`: `file` (<= 100 MB), `meetingId`, `title`. Uploads to Supabase Storage and starts background pipeline. Returns `{ meetingId, status: 'processing' }` |
| `POST` | `/api/meetings/:id/retry` | Clears prior outputs, re-downloads audio from Storage, and re-runs the full pipeline |
| `GET` | `/api/meetings/:id/status` | **SSE** — streams `{ status, error }` every second until `done`, `failed`, or timeout |

### Search & Decisions
| Method | Path | Description |
|--------|------|-------------|
| `POST` | `/api/search` | Hybrid RRF search + RAG + Span Grounder. Body: `{ query: string }`. Returns `{ answer, citationAccuracy, sources }` |
| `GET` | `/api/decisions` | Returns `{ decisions, zombieTasks }` across all user meetings, including `superseded_decision` links and `stale_streak` |

### Action Items, Attendees, Email & Webhook
| Method | Path | Description |
|--------|------|-------------|
| `GET` | `/api/action-items` | All action items across user meetings joined with `meeting_title` |
| `PATCH` | `/api/meetings/:id/action-items` | Toggle completion. Body: `{ id: string, completed: boolean }` or `{ actionItemId: string, completed: boolean }` |
| `POST` | `/api/meetings/:id/attendees` | Add attendee. Body: `{ email: string, name?: string }` |
| `DELETE` | `/api/meetings/:id/attendees` | Remove attendee. Body: `{ attendeeId: string }` |
| `POST` | `/api/meetings/:id/email` | Send HTML summary email to all attendees via Resend. Returns `{ success, sent, emails }` |
| `POST` | `/api/webhook` | Clerk webhook — syncs user create/update/delete to `users` table (verifies Svix signature) |

---

## Authentication & Security

- **Clerk** handles sign-up, sign-in, and session management.
- `proxy.ts` protects all routes except `/`, `/sign-in/**`, `/sign-up/**`, and `/api/webhook/**`.
- Every API route verifies `const { userId } = await auth()` and scopes all queries to `userId`.
- **User sync:** Handled by `/api/webhook` in production, with an automatic `ensureUser()` upsert fallback in `POST /api/meetings` for local development.

---

## Environment Variables

Create `.env.local` in the project root:

```bash
# ── Supabase ──────────────────────────────────────────────
NEXT_PUBLIC_SUPABASE_URL=https://your-project.supabase.co
NEXT_PUBLIC_SUPABASE_ANON_KEY=your_anon_key
SUPABASE_SERVICE_ROLE_KEY=your_service_role_key

# ── Clerk Auth ────────────────────────────────────────────
NEXT_PUBLIC_CLERK_PUBLISHABLE_KEY=pk_test_...
CLERK_SECRET_KEY=sk_test_...
NEXT_PUBLIC_CLERK_SIGN_IN_URL=/sign-in
NEXT_PUBLIC_CLERK_SIGN_UP_URL=/sign-up
NEXT_PUBLIC_CLERK_AFTER_SIGN_IN_URL=/dashboard
NEXT_PUBLIC_CLERK_AFTER_SIGN_UP_URL=/dashboard
# Optional for production user-sync webhook:
# CLERK_WEBHOOK_SECRET=whsec_...

# ── Groq (Whisper STT + LLM Extraction/RAG/NLI) ───────────
GROQ_API_KEY=gsk_...
# Optional model overrides:
# GROQ_LLM_MODEL=openai/gpt-oss-120b
# GROQ_FAST_MODEL=openai/gpt-oss-20b

# ── Resend (Email) ────────────────────────────────────────
RESEND_API_KEY=re_...
RESEND_FROM_EMAIL=onboarding@resend.dev

# ── App URL ───────────────────────────────────────────────
NEXT_PUBLIC_APP_URL=http://localhost:3000
```

---

## Local Setup

### Prerequisites
- Node.js 20+ (Node 24+ recommended if running `evals/compare_dense_vs_rrf.ts` with `--experimental-strip-types`)
- A Supabase project
- A Clerk application
- A Groq API key ([console.groq.com](https://console.groq.com))

### Steps
```bash
# 1. Clone and install
git clone <repo-url>
cd meetmind-ai
npm install

# 2. Configure environment variables
cp .env.local.example .env.local
# Fill in Supabase, Clerk, Groq, and Resend keys

# 3. Apply Supabase migrations (see Supabase Setup below)

# 4. Start development server (uses --webpack for @huggingface/transformers ONNX externals)
npm run dev
```

Open [http://localhost:3000](http://localhost:3000).

---

## Supabase Setup

1. **Create a project** at [supabase.com](https://supabase.com).
2. **Run initial schema:** Copy `supabase/migrations/001_initial_schema.sql` into **Supabase → SQL Editor** and execute it.
3. **Ensure `384`-dim vectors on `meeting_embeddings`:**
   If `001` created `embedding vector(1536)`, convert it to `vector(384)` to match `Xenova/bge-small-en-v1.5`:
   ```sql
   DROP INDEX IF EXISTS meeting_embeddings_hnsw_idx;
   ALTER TABLE meeting_embeddings ALTER COLUMN embedding TYPE vector(384);
   CREATE INDEX meeting_embeddings_hnsw_idx
     ON meeting_embeddings USING hnsw (embedding vector_cosine_ops);
   ```
4. **Run Hybrid RRF + Decision Drift migration:**
   Copy `supabase/migrations/002_hybrid_rrf_and_decision_drift.sql` into **SQL Editor** and execute it.
5. **Create Storage Bucket:**
   Go to **Storage → New Bucket**, name it `meeting-audio`, and enable **Public**.
6. **(Optional) Reset all data:**
   ```sql
   TRUNCATE TABLE
     meeting_embeddings, meeting_attendees, meeting_extractions,
     processing_jobs, action_items, decisions, transcripts, meetings, users
   RESTART IDENTITY CASCADE;
   ```

---

## Email Setup (Resend)

1. Sign up at [resend.com](https://resend.com) and create an API key (`RESEND_API_KEY`).
2. For testing, use `RESEND_FROM_EMAIL=onboarding@resend.dev` (sends to your verified Resend account email).
3. For production, verify your domain in Resend and set `RESEND_FROM_EMAIL=meetings@yourdomain.com`.

---

## Deployment

```bash
npm run build
npm start
```

- `package.json` uses `next dev --webpack` and `next build --webpack`, and `next.config.ts` sets `serverExternalPackages: ['@huggingface/transformers', 'onnxruntime-node']` plus `bodySizeLimit: '110mb'`.
- On **Vercel**, add all `.env.local` variables and set function timeout to **60s** for `/api/upload` and `/api/meetings/[meetingId]/retry`.

---

## How the Upload & Processing Flow Works

```text
1. User opens UploadMeetingModal
   ├── Selects audio file (drag-and-drop)
   ├── OR records live microphone
   └── OR uses LiveCaptureBar (SilenceAwareVADCapture: Chrome Tab + Mic)

2. Click "Upload & Process"
   ├── POST /api/meetings { title }
   │     ├── ensureUser() — upserts Clerk user to users table
   │     └── INSERT INTO meetings (status: 'pending') → { id: meetingId }
   │
   └── POST /api/upload (multipart: file, meetingId, title)
         ├── Validate: size <= 100 MB, audio/* MIME or extension
         ├── UPDATE meetings SET status = 'processing'
         ├── Upload to Supabase Storage: {userId}/{meetingId}.{ext}
         ├── UPDATE meetings SET audio_url = publicUrl
         ├── processInBackground() — fire and forget
         └── Return { meetingId, status: 'processing' }

3. Background Processing (async)
   ├── transcribeAudio() → Groq Whisper Large-v3 (segment + word timestamps)
   │     └── UPSERT transcripts (content, speakers_json)
   │
   ├── extractMeetingInsights() → Groq openai/gpt-oss-120b (or 20b/120b map-reduce > 12k chars)
   │     ├── UPSERT meeting_extractions (summary, blockers, sentiment)
   │     └── INSERT action_items (task, owner, due_date)
   │
   ├── storeDecisionsWithDrift()
   │     ├── Embed decisions (384-dim) + groundClaimInTranscript()
   │     ├── match_active_decisions RPC (similarity >= 0.72)
   │     ├── Groq NLI judge → NEW | CONFIRMS | CONTRADICTS | REFINES
   │     └── INSERT decisions + update superseded/conflicting lineage
   │
   ├── embedAndStoreTranscript()
   │     ├── Chunk into ~150-word timestamped windows (20-word overlap)
   │     ├── Local Xenova/bge-small-en-v1.5 (384-dim)
   │     └── INSERT meeting_embeddings (tsv generated automatically)
   │
   ├── (If attendees exist) sendMeetingSummaryEmail() via Resend
   │
   └── UPDATE meetings SET status = 'done' (or 'failed' + error_message)
```

---

## Contributing

Issues and pull requests are welcome. Codebase conventions:
- **API routes:** Always call `await auth()` first and use `createServiceClient()` for DB operations.
- **Client components:** `'use client'`, fetch from `/api/*`, never import server-only modules.
- **Types:** Shared interfaces live in `lib/types.ts`.
- **Confirmations:** Use Sonner's `toast()` with `action`/`cancel` instead of `window.confirm()`.

---

## License

MIT

-- 002_hybrid_rrf_and_decision_drift.sql
-- Upgrades MeetMind AI from dense-only vector search to:
--   1. Hybrid Sparse (tsvector BM25) + Dense (pgvector 384-dim) Reciprocal Rank Fusion (RRF)
--   2. Cross-Meeting Decision Drift & Contradiction Lineage
--   3. Zombie Action-Item Streak Tracking & Timestamped Chunk Grounding

-- 1. Extend meeting_embeddings with generated tsvector + GIN index + optional timestamps
ALTER TABLE meeting_embeddings
  ADD COLUMN IF NOT EXISTS start_seconds DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS end_seconds DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS tsv tsvector GENERATED ALWAYS AS (to_tsvector('english', chunk_text)) STORED;

CREATE INDEX IF NOT EXISTS meeting_embeddings_tsv_idx
  ON meeting_embeddings USING GIN (tsv);

-- 2. Hybrid RRF Search RPC (Top-25 Dense + Top-25 BM25 merged with k=60)
CREATE OR REPLACE FUNCTION match_meeting_hybrid(
  query_text TEXT,
  query_embedding vector(384),
  match_count INT DEFAULT 8,
  filter_user_id TEXT DEFAULT NULL,
  rrf_k INT DEFAULT 60
)
RETURNS TABLE (
  id UUID,
  meeting_id UUID,
  chunk_text TEXT,
  dense_similarity FLOAT,
  bm25_score FLOAT,
  rrf_score FLOAT,
  start_seconds DOUBLE PRECISION,
  end_seconds DOUBLE PRECISION,
  meeting_title TEXT,
  meeting_created_at TIMESTAMPTZ
)
LANGUAGE sql STABLE
AS $$
  WITH ts_q AS (
    SELECT websearch_to_tsquery('english', query_text) AS q
  ),
  dense_top AS (
    SELECT
      me.id,
      me.meeting_id,
      me.chunk_text,
      (1 - (me.embedding <=> query_embedding))::FLOAT AS dense_similarity,
      me.start_seconds,
      me.end_seconds,
      m.title AS meeting_title,
      m.created_at AS meeting_created_at,
      ROW_NUMBER() OVER (ORDER BY me.embedding <=> query_embedding ASC) AS r_dense
    FROM meeting_embeddings me
    JOIN meetings m ON m.id = me.meeting_id
    WHERE filter_user_id IS NULL OR m.user_id = filter_user_id
    ORDER BY me.embedding <=> query_embedding ASC
    LIMIT 25
  ),
  bm25_top AS (
    SELECT
      me.id,
      me.meeting_id,
      me.chunk_text,
      ts_rank_cd(me.tsv, ts_q.q)::FLOAT AS bm25_score,
      me.start_seconds,
      me.end_seconds,
      m.title AS meeting_title,
      m.created_at AS meeting_created_at,
      ROW_NUMBER() OVER (ORDER BY ts_rank_cd(me.tsv, ts_q.q) DESC) AS r_bm25
    FROM meeting_embeddings me
    JOIN meetings m ON m.id = me.meeting_id
    CROSS JOIN ts_q
    WHERE
      (filter_user_id IS NULL OR m.user_id = filter_user_id)
      AND me.tsv @@ ts_q.q
    ORDER BY ts_rank_cd(me.tsv, ts_q.q) DESC
    LIMIT 25
  ),
  fused AS (
    SELECT
      COALESCE(d.id, b.id) AS id,
      COALESCE(d.meeting_id, b.meeting_id) AS meeting_id,
      COALESCE(d.chunk_text, b.chunk_text) AS chunk_text,
      COALESCE(d.dense_similarity, 0.0)::FLOAT AS dense_similarity,
      COALESCE(b.bm25_score, 0.0)::FLOAT AS bm25_score,
      (
        COALESCE(1.0 / (rrf_k + d.r_dense), 0.0) +
        COALESCE(1.0 / (rrf_k + b.r_bm25), 0.0)
      )::FLOAT AS rrf_score,
      COALESCE(d.start_seconds, b.start_seconds) AS start_seconds,
      COALESCE(d.end_seconds, b.end_seconds) AS end_seconds,
      COALESCE(d.meeting_title, b.meeting_title) AS meeting_title,
      COALESCE(d.meeting_created_at, b.meeting_created_at) AS meeting_created_at
    FROM dense_top d
    FULL OUTER JOIN bm25_top b ON d.id = b.id
  )
  SELECT *
  FROM fused
  ORDER BY rrf_score DESC
  LIMIT match_count;
$$;

-- 3. Extend decisions table for Decision Drift & Contradiction Lineage
ALTER TABLE decisions
  ADD COLUMN IF NOT EXISTS status TEXT NOT NULL DEFAULT 'ACTIVE'
    CHECK (status IN ('ACTIVE', 'SUPERSEDED', 'CONFLICTING')),
  ADD COLUMN IF NOT EXISTS supersedes_decision_id UUID REFERENCES decisions(id) ON DELETE SET NULL,
  ADD COLUMN IF NOT EXISTS drift_reason TEXT,
  ADD COLUMN IF NOT EXISTS source_quote TEXT,
  ADD COLUMN IF NOT EXISTS start_seconds DOUBLE PRECISION,
  ADD COLUMN IF NOT EXISTS embedding vector(384);

CREATE INDEX IF NOT EXISTS decisions_embedding_hnsw_idx
  ON decisions USING hnsw (embedding vector_cosine_ops);

-- 4. RPC to find active past decisions for a user ordered by cosine similarity
CREATE OR REPLACE FUNCTION match_active_decisions(
  query_embedding vector(384),
  filter_user_id TEXT,
  exclude_meeting_id UUID DEFAULT NULL,
  match_threshold FLOAT DEFAULT 0.68,
  match_count INT DEFAULT 8
)
RETURNS TABLE (
  id UUID,
  meeting_id UUID,
  decision_text TEXT,
  status TEXT,
  created_at TIMESTAMPTZ,
  meeting_title TEXT,
  similarity FLOAT
)
LANGUAGE sql STABLE
AS $$
  SELECT
    d.id,
    d.meeting_id,
    d.decision_text,
    d.status,
    d.created_at,
    m.title AS meeting_title,
    (1 - (d.embedding <=> query_embedding))::FLOAT AS similarity
  FROM decisions d
  JOIN meetings m ON m.id = d.meeting_id
  WHERE
    m.user_id = filter_user_id
    AND d.status = 'ACTIVE'
    AND d.embedding IS NOT NULL
    AND (exclude_meeting_id IS NULL OR d.meeting_id <> exclude_meeting_id)
    AND (1 - (d.embedding <=> query_embedding)) >= match_threshold
  ORDER BY d.embedding <=> query_embedding ASC
  LIMIT match_count;
$$;

-- 5. Extend action_items for Zombie Task detection
ALTER TABLE action_items
  ADD COLUMN IF NOT EXISTS stale_streak INTEGER NOT NULL DEFAULT 1,
  ADD COLUMN IF NOT EXISTS embedding vector(384);

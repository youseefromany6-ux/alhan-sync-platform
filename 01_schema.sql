-- ============================================================================
-- Alhan Sync Platform - Stage 1: Core Database Schema & Data Integrity Rules
-- Priority 1: Data Integrity | Priority 2: Security First
-- ============================================================================

-- 1. Enable required cryptographic extension for UUID generation
CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- 2. Secure trigger function to automatically update 'updated_at' timestamps
-- Setting search_path = public prevents search_path hijacking attacks
CREATE OR REPLACE FUNCTION public.update_updated_at_column()
RETURNS TRIGGER
LANGUAGE plpgsql
SET search_path = public
AS $$
BEGIN
    NEW.updated_at = now();
    RETURN NEW;
END;
$$;

-- 3. Authorized Admins Allowlist Table (Defense-in-Depth)
-- Ensures only explicitly approved admin accounts can modify content,
-- even if Supabase user signups are ever enabled accidentally.
CREATE TABLE IF NOT EXISTS public.admin_users (
    user_id UUID PRIMARY KEY REFERENCES auth.users(id) ON DELETE CASCADE,
    note TEXT CHECK (note IS NULL OR char_length(note) <= 200),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Categories Table (e.g., ألحان القداس، ألحان المناسبات)
CREATE TABLE IF NOT EXISTS public.categories (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 120),
    description TEXT CHECK (description IS NULL OR char_length(description) <= 500),
    sort_order INTEGER NOT NULL DEFAULT 0 CHECK (sort_order >= 0),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 5. Hymns Table
CREATE TABLE IF NOT EXISTS public.hymns (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    category_id UUID NOT NULL REFERENCES public.categories(id) ON DELETE RESTRICT,
    title TEXT NOT NULL CHECK (char_length(trim(title)) BETWEEN 2 AND 150),
    audio_url TEXT NOT NULL CHECK (char_length(trim(audio_url)) > 0),
    duration_seconds NUMERIC(10, 3) NOT NULL CHECK (duration_seconds > 0),
    is_published BOOLEAN NOT NULL DEFAULT false,
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 6. Hymn Pages Table (Full-Page Audio Synchronization)
CREATE TABLE IF NOT EXISTS public.hymn_pages (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hymn_id UUID NOT NULL REFERENCES public.hymns(id) ON DELETE CASCADE,
    page_number INTEGER NOT NULL CHECK (page_number >= 1),
    image_url TEXT NOT NULL CHECK (char_length(trim(image_url)) > 0),
    start_time NUMERIC(10, 3) NOT NULL CHECK (start_time >= 0),
    end_time NUMERIC(10, 3) NOT NULL CHECK (end_time > start_time),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_hymn_page_number UNIQUE (hymn_id, page_number)
);

-- 7. Hymn Segments Table (Verse / Phrase Audio Synchronization inside each page)
CREATE TABLE IF NOT EXISTS public.hymn_segments (
    id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
    hymn_id UUID NOT NULL REFERENCES public.hymns(id) ON DELETE CASCADE,
    page_id UUID NOT NULL REFERENCES public.hymn_pages(id) ON DELETE CASCADE,
    segment_order INTEGER NOT NULL CHECK (segment_order >= 1),
    label TEXT NOT NULL CHECK (char_length(trim(label)) BETWEEN 1 AND 250),
    start_time NUMERIC(10, 3) NOT NULL CHECK (start_time >= 0),
    end_time NUMERIC(10, 3) NOT NULL CHECK (end_time > start_time),
    created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    updated_at TIMESTAMPTZ NOT NULL DEFAULT now(),
    CONSTRAINT uq_page_segment_order UNIQUE (page_id, segment_order)
);

-- 8. Performance Indexes for Fast Querying & Audio Sync Lookups
CREATE INDEX IF NOT EXISTS idx_categories_sort_order
    ON public.categories (sort_order ASC, created_at ASC);

CREATE INDEX IF NOT EXISTS idx_hymns_category_published
    ON public.hymns (category_id, is_published);

CREATE INDEX IF NOT EXISTS idx_hymn_pages_hymn_time
    ON public.hymn_pages (hymn_id, start_time ASC, page_number ASC);

CREATE INDEX IF NOT EXISTS idx_hymn_segments_hymn_time
    ON public.hymn_segments (hymn_id, start_time ASC, segment_order ASC);

CREATE INDEX IF NOT EXISTS idx_hymn_segments_page_order
    ON public.hymn_segments (page_id, segment_order ASC);

-- 9. Attach updated_at Triggers
DROP TRIGGER IF EXISTS trg_categories_updated_at ON public.categories;
CREATE TRIGGER trg_categories_updated_at
    BEFORE UPDATE ON public.categories
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_hymns_updated_at ON public.hymns;
CREATE TRIGGER trg_hymns_updated_at
    BEFORE UPDATE ON public.hymns
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_hymn_pages_updated_at ON public.hymn_pages;
CREATE TRIGGER trg_hymn_pages_updated_at
    BEFORE UPDATE ON public.hymn_pages
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

DROP TRIGGER IF EXISTS trg_hymn_segments_updated_at ON public.hymn_segments;
CREATE TRIGGER trg_hymn_segments_updated_at
    BEFORE UPDATE ON public.hymn_segments
    FOR EACH ROW EXECUTE FUNCTION public.update_updated_at_column();

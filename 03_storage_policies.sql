-- ============================================================================
-- Alhan Sync Platform - Stage 1: Secure Storage Buckets & Upload Policies
-- Principle: Strict MIME Type Allowlist, Size Limits, and Admin-Only Writes
-- ============================================================================

-- 1. Create dedicated bucket for Hymn Audio files (Max 25 MB per file)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'hymn-audio',
    'hymn-audio',
    true,
    26214400, -- 25 MB in bytes
    ARRAY['audio/mpeg', 'audio/mp3', 'audio/mp4', 'audio/x-m4a', 'audio/ogg', 'audio/wav']
)
ON CONFLICT (id) DO UPDATE SET
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 2. Create dedicated bucket for Hymn Page images (Max 5 MB per file)
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES (
    'hymn-pages',
    'hymn-pages',
    true,
    5242880, -- 5 MB in bytes
    ARRAY['image/webp', 'image/png', 'image/jpeg']
)
ON CONFLICT (id) DO UPDATE SET
    public = EXCLUDED.public,
    file_size_limit = EXCLUDED.file_size_limit,
    allowed_mime_types = EXCLUDED.allowed_mime_types;

-- 3. Storage Access Policies (Read for Public, Write/Delete for Admins ONLY)
DROP POLICY IF EXISTS "Public can read hymn media" ON storage.objects;
CREATE POLICY "Public can read hymn media"
    ON storage.objects
    FOR SELECT
    TO anon, authenticated
    USING (bucket_id IN ('hymn-audio', 'hymn-pages'));

DROP POLICY IF EXISTS "Admins can upload hymn media" ON storage.objects;
CREATE POLICY "Admins can upload hymn media"
    ON storage.objects
    FOR INSERT
    TO authenticated
    WITH CHECK (
        bucket_id IN ('hymn-audio', 'hymn-pages')
        AND public.is_admin()
    );

DROP POLICY IF EXISTS "Admins can update hymn media" ON storage.objects;
CREATE POLICY "Admins can update hymn media"
    ON storage.objects
    FOR UPDATE
    TO authenticated
    USING (
        bucket_id IN ('hymn-audio', 'hymn-pages')
        AND public.is_admin()
    )
    WITH CHECK (
        bucket_id IN ('hymn-audio', 'hymn-pages')
        AND public.is_admin()
    );

DROP POLICY IF EXISTS "Admins can delete hymn media" ON storage.objects;
CREATE POLICY "Admins can delete hymn media"
    ON storage.objects
    FOR DELETE
    TO authenticated
    USING (
        bucket_id IN ('hymn-audio', 'hymn-pages')
        AND public.is_admin()
    );

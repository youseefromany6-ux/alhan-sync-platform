-- ============================================================================
-- Alhan Sync Platform - Stage 1: Row Level Security (RLS) Policies
-- Principle: Least Privilege & Secure by Default
-- ============================================================================

-- 1. Enable Row Level Security on ALL tables (mandatory)
ALTER TABLE public.admin_users ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.categories ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hymns ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hymn_pages ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.hymn_segments ENABLE ROW LEVEL SECURITY;

-- 2. Helper function to verify if current authenticated user is an approved admin
CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
    SELECT EXISTS (
        SELECT 1
        FROM public.admin_users
        WHERE user_id = auth.uid()
    );
$$;

-- Restrict function execution permissions
REVOKE ALL ON FUNCTION public.is_admin() FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.is_admin() TO anon, authenticated;

-- 3. Policies for 'admin_users'
-- An admin can only verify their own record; no client-side writes allowed
DROP POLICY IF EXISTS "Admins can read own record" ON public.admin_users;
CREATE POLICY "Admins can read own record"
    ON public.admin_users
    FOR SELECT
    TO authenticated
    USING (user_id = auth.uid());

-- 4. Policies for 'categories'
DROP POLICY IF EXISTS "Public can view categories" ON public.categories;
CREATE POLICY "Public can view categories"
    ON public.categories
    FOR SELECT
    TO anon, authenticated
    USING (true);

DROP POLICY IF EXISTS "Admins can insert categories" ON public.categories;
CREATE POLICY "Admins can insert categories"
    ON public.categories
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update categories" ON public.categories;
CREATE POLICY "Admins can update categories"
    ON public.categories
    FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete categories" ON public.categories;
CREATE POLICY "Admins can delete categories"
    ON public.categories
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- 5. Policies for 'hymns'
-- Visitors only see published hymns; admins see all hymns (including drafts)
DROP POLICY IF EXISTS "Public can view published hymns" ON public.hymns;
CREATE POLICY "Public can view published hymns"
    ON public.hymns
    FOR SELECT
    TO anon, authenticated
    USING (is_published = true OR public.is_admin());

DROP POLICY IF EXISTS "Admins can insert hymns" ON public.hymns;
CREATE POLICY "Admins can insert hymns"
    ON public.hymns
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update hymns" ON public.hymns;
CREATE POLICY "Admins can update hymns"
    ON public.hymns
    FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete hymns" ON public.hymns;
CREATE POLICY "Admins can delete hymns"
    ON public.hymns
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- 6. Policies for 'hymn_pages'
-- Visitors only see pages belonging to published hymns
DROP POLICY IF EXISTS "Public can view pages of published hymns" ON public.hymn_pages;
CREATE POLICY "Public can view pages of published hymns"
    ON public.hymn_pages
    FOR SELECT
    TO anon, authenticated
    USING (
        public.is_admin()
        OR EXISTS (
            SELECT 1
            FROM public.hymns h
            WHERE h.id = hymn_pages.hymn_id
              AND h.is_published = true
        )
    );

DROP POLICY IF EXISTS "Admins can insert hymn pages" ON public.hymn_pages;
CREATE POLICY "Admins can insert hymn pages"
    ON public.hymn_pages
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update hymn pages" ON public.hymn_pages;
CREATE POLICY "Admins can update hymn pages"
    ON public.hymn_pages
    FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete hymn pages" ON public.hymn_pages;
CREATE POLICY "Admins can delete hymn pages"
    ON public.hymn_pages
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- 7. Policies for 'hymn_segments'
-- Visitors only see segments belonging to published hymns
DROP POLICY IF EXISTS "Public can view segments of published hymns" ON public.hymn_segments;
CREATE POLICY "Public can view segments of published hymns"
    ON public.hymn_segments
    FOR SELECT
    TO anon, authenticated
    USING (
        public.is_admin()
        OR EXISTS (
            SELECT 1
            FROM public.hymns h
            WHERE h.id = hymn_segments.hymn_id
              AND h.is_published = true
        )
    );

DROP POLICY IF EXISTS "Admins can insert hymn segments" ON public.hymn_segments;
CREATE POLICY "Admins can insert hymn segments"
    ON public.hymn_segments
    FOR INSERT
    TO authenticated
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can update hymn segments" ON public.hymn_segments;
CREATE POLICY "Admins can update hymn segments"
    ON public.hymn_segments
    FOR UPDATE
    TO authenticated
    USING (public.is_admin())
    WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Admins can delete hymn segments" ON public.hymn_segments;
CREATE POLICY "Admins can delete hymn segments"
    ON public.hymn_segments
    FOR DELETE
    TO authenticated
    USING (public.is_admin());

-- ============================================================================
-- NOTE FOR ADMIN SETUP (Stage 2):
-- After creating your admin user in Supabase -> Authentication -> Users,
-- copy their User UID and run:
-- INSERT INTO public.admin_users (user_id, note) VALUES ('YOUR-USER-UUID-HERE', 'Main Admin');
-- ============================================================================

-- ============================================================================
-- WhereInTH — Future Supabase PostgreSQL + pgvector Security Blueprint
-- ============================================================================
-- NOTE: WhereInTH currently runs as a 0 THB 100% client-side static app
-- without an active SQL database. Apply this schema ONLY when migrating to
-- Supabase PostgreSQL to enforce Row Level Security (RLS), Least Privilege,
-- parameterized RPC vector search, and immutable audit logging from day one.
--
-- NEVER expose SUPABASE_SERVICE_ROLE_KEY in frontend code or VITE_* env vars.
-- ============================================================================

CREATE EXTENSION IF NOT EXISTS vector;
CREATE EXTENSION IF NOT EXISTS pgcrypto;

-- 1. Verified Thailand Locations (public read-only, admin/service-role write)
CREATE TABLE IF NOT EXISTS public.locations (
  id TEXT PRIMARY KEY CHECK (length(id) BETWEEN 2 AND 80),
  name TEXT NOT NULL CHECK (length(name) BETWEEN 1 AND 160),
  name_th TEXT NOT NULL CHECK (length(name_th) BETWEEN 1 AND 160),
  province TEXT NOT NULL CHECK (length(province) BETWEEN 1 AND 80),
  category TEXT NOT NULL CHECK (category IN ('mountain','beach','temple','waterfall','street','landmark','general')),
  lat DOUBLE PRECISION NOT NULL CHECK (lat BETWEEN 5.55 AND 20.55),
  lng DOUBLE PRECISION NOT NULL CHECK (lng BETWEEN 97.25 AND 105.75),
  osm_id TEXT NOT NULL,
  osm_url TEXT NOT NULL CHECK (osm_url ~ '^https://www\.openstreetmap\.org/'),
  text_embedding vector(768),
  centroid_embedding vector(768),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 2. Verified Reference Images (public read-only, strict open-license metadata)
CREATE TABLE IF NOT EXISTS public.reference_images (
  id TEXT PRIMARY KEY,
  location_id TEXT NOT NULL REFERENCES public.locations(id) ON DELETE CASCADE,
  title TEXT NOT NULL,
  url TEXT NOT NULL CHECK (url ~ '^https://(upload|thumb|commons)\.wikimedia\.org/'),
  thumb_url TEXT CHECK (thumb_url IS NULL OR thumb_url ~ '^https://(upload|thumb|commons)\.wikimedia\.org/'),
  author TEXT NOT NULL,
  license TEXT NOT NULL,
  license_url TEXT CHECK (license_url IS NULL OR license_url ~ '^https?://'),
  source_page_url TEXT NOT NULL CHECK (source_page_url ~ '^https://commons\.wikimedia\.org/'),
  embedding vector(768) NOT NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 3. Authenticated User Search History (strict per-user isolation — prevents IDOR)
CREATE TABLE IF NOT EXISTS public.search_history (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id UUID NOT NULL REFERENCES auth.users(id) ON DELETE CASCADE,
  top_location_id TEXT REFERENCES public.locations(id) ON DELETE SET NULL,
  method TEXT NOT NULL CHECK (method IN ('clip_embedding', 'exif_gps')),
  status TEXT NOT NULL CHECK (status IN ('matched','possible_match','low_confidence','no_dataset','outside_thailand')),
  visual_similarity DOUBLE PRECISION,
  processing_time_ms INTEGER CHECK (processing_time_ms >= 0),
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- 4. Immutable Audit Log (records INSERT/UPDATE/DELETE without storing secrets)
CREATE TABLE IF NOT EXISTS public.security_audit_logs (
  id BIGINT GENERATED ALWAYS AS IDENTITY PRIMARY KEY,
  actor_id UUID,
  table_name TEXT NOT NULL,
  action TEXT NOT NULL CHECK (action IN ('INSERT', 'UPDATE', 'DELETE')),
  record_id TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT now()
);

-- Enable Row Level Security on EVERY exposed table
ALTER TABLE public.locations ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.reference_images ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.search_history ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.security_audit_logs ENABLE ROW LEVEL SECURITY;

-- Least-Privilege RLS Policies: Locations & Reference Images (read-only for anon/authenticated)
DROP POLICY IF EXISTS "locations_public_read" ON public.locations;
CREATE POLICY "locations_public_read"
  ON public.locations FOR SELECT
  TO anon, authenticated
  USING (true);

DROP POLICY IF EXISTS "reference_images_public_read" ON public.reference_images;
CREATE POLICY "reference_images_public_read"
  ON public.reference_images FOR SELECT
  TO anon, authenticated
  USING (true);

-- Strict Owner-Only Policies on search_history (blocks IDOR, mass-edit, unauthorized delete)
DROP POLICY IF EXISTS "history_owner_select" ON public.search_history;
CREATE POLICY "history_owner_select"
  ON public.search_history FOR SELECT
  TO authenticated
  USING (auth.uid() = user_id);

DROP POLICY IF EXISTS "history_owner_insert" ON public.search_history;
CREATE POLICY "history_owner_insert"
  ON public.search_history FOR INSERT
  TO authenticated
  WITH CHECK (auth.uid() = user_id);

DROP POLICY IF EXISTS "history_owner_delete" ON public.search_history;
CREATE POLICY "history_owner_delete"
  ON public.search_history FOR DELETE
  TO authenticated
  USING (auth.uid() = user_id);

-- Audit logs: no direct public/authenticated reads or writes (service_role / trigger only)
REVOKE ALL ON public.security_audit_logs FROM anon, authenticated;

-- Trigger function for automatic audit logging
CREATE OR REPLACE FUNCTION public.record_audit_event()
RETURNS TRIGGER
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.security_audit_logs (actor_id, table_name, action, record_id)
  VALUES (
    auth.uid(),
    TG_TABLE_NAME,
    TG_OP,
    COALESCE(NEW.id::TEXT, OLD.id::TEXT)
  );
  RETURN COALESCE(NEW, OLD);
END;
$$;

DROP TRIGGER IF EXISTS trg_audit_locations ON public.locations;
CREATE TRIGGER trg_audit_locations
  AFTER INSERT OR UPDATE OR DELETE ON public.locations
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_event();

DROP TRIGGER IF EXISTS trg_audit_search_history ON public.search_history;
CREATE TRIGGER trg_audit_search_history
  AFTER INSERT OR UPDATE OR DELETE ON public.search_history
  FOR EACH ROW EXECUTE FUNCTION public.record_audit_event();

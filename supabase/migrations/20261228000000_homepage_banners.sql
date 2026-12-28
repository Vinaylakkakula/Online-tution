-- =====================================================================
-- Homepage hero: banners managed from Admin > Website management.
-- Apply after 20261220000000_lms_recorded_live_notes_tests.sql.
-- Idempotent and additive: no existing content is changed or removed.
--
-- Banners reuse the CMS workflow that already exists (cms_drafts ->
-- cms_publish -> content_versions). cms_publish runs in one transaction, so if
-- publishing fails the previously published banner stays exactly as it was.
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.homepage_banners (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  background_type text NOT NULL DEFAULT 'video' CHECK (background_type IN ('video','image','scene3d','gradient')),
  is_enabled boolean NOT NULL DEFAULT true,
  starts_on date,
  ends_on date,
  media jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(media) = 'object'),
  playback jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(playback) = 'object'),
  layout jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(layout) = 'object'),
  overlay jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(overlay) = 'object'),
  content jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(content) = 'object'),
  text_style jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(text_style) = 'object'),
  scene jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(scene) = 'object'),
  status public.cms_status NOT NULL DEFAULT 'draft',
  sort_order integer NOT NULL DEFAULT 0,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  CHECK (ends_on IS NULL OR starts_on IS NULL OR ends_on >= starts_on)
);
COMMENT ON TABLE public.homepage_banners IS 'Homepage hero banners. JSON columns are normalised by src/lib/hero/types.ts.';
CREATE INDEX IF NOT EXISTS homepage_banners_status_sort_idx ON public.homepage_banners (status, sort_order);
DROP TRIGGER IF EXISTS homepage_banners_set_updated_at ON public.homepage_banners;
CREATE TRIGGER homepage_banners_set_updated_at BEFORE UPDATE ON public.homepage_banners FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

ALTER TABLE public.homepage_banners ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Public reads published rows" ON public.homepage_banners;
CREATE POLICY "Public reads published rows" ON public.homepage_banners FOR SELECT TO anon, authenticated USING (status = 'published');
DROP POLICY IF EXISTS "Admins manage rows" ON public.homepage_banners;
CREATE POLICY "Admins manage rows" ON public.homepage_banners FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Let the CMS workflow accept the new content type.
ALTER TABLE public.cms_drafts DROP CONSTRAINT IF EXISTS cms_drafts_entity_type_check;
ALTER TABLE public.cms_drafts ADD CONSTRAINT cms_drafts_entity_type_check
  CHECK (entity_type IN ('document','courses','subjects','pricing_plans','testimonials','achievements','faqs','team_members','homepage_banners'));

CREATE OR REPLACE FUNCTION public.cms_collection_tables()
RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT ARRAY['courses','subjects','pricing_plans','testimonials','achievements','faqs','team_members','homepage_banners'];
$$;

-- Drag-and-drop order. Takes effect at once and also updates pending drafts, so a
-- later publish cannot put an item back in its old place.
CREATE OR REPLACE FUNCTION public.cms_reorder(p_entity_type text, p_ids uuid[])
RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can reorder website content' USING ERRCODE = '42501';
  END IF;
  IF NOT (p_entity_type = ANY (public.cms_collection_tables())) THEN
    RAISE EXCEPTION 'Unknown content type: %', p_entity_type USING ERRCODE = '22023';
  END IF;
  EXECUTE format('UPDATE public.%I t SET sort_order = x.ord::integer FROM unnest($1) WITH ORDINALITY AS x(id, ord) WHERE t.id = x.id', p_entity_type) USING p_ids;
  UPDATE public.cms_drafts d SET data = jsonb_set(d.data, '{sort_order}', to_jsonb(x.ord))
  FROM unnest(p_ids) WITH ORDINALITY AS x(id, ord)
  WHERE d.entity_type = p_entity_type AND d.entity_id = x.id::text AND d.data ? 'sort_order';
END;
$$;
REVOKE ALL ON FUNCTION public.cms_reorder(text, uuid[]) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.cms_reorder(text, uuid[]) TO authenticated;

-- Hero videos share the public website bucket. 50 MB is the Supabase Free per-file limit;
-- the admin form asks for far smaller files (20 MB) and images keep their 5 MB limit there.
UPDATE storage.buckets
SET file_size_limit = 52428800,
    allowed_mime_types = ARRAY['image/png','image/jpeg','image/webp','image/gif','image/avif','video/mp4','video/webm']
WHERE id = 'site-media';

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.homepage_banners;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL; END $$;

-- First banner: the cinematic book video with the hero text already on the site.
INSERT INTO public.homepage_banners (name, background_type, status, published_at, sort_order, media, content)
SELECT 'Cinematic book', 'video', 'published', NOW(), 1,
  '{"desktopVideoUrl":"/hero/book-desktop.mp4","desktopVideoWebmUrl":"/hero/book-desktop.webm","mobileVideoUrl":"/hero/book-mobile.mp4","desktopImageUrl":"/hero/book-desktop.webp","mobileImageUrl":"/hero/book-mobile.webp"}'::jsonb,
  jsonb_strip_nulls(jsonb_build_object(
    'eyebrow', h->'eyebrow', 'heading', h->'heading', 'highlight', h->'highlight', 'subtitle', h->'subtitle',
    'description', h->'description', 'primaryCta', h->'primaryCta', 'secondaryCta', h->'secondaryCta'))
FROM (SELECT data->'hero' AS h FROM public.site_content WHERE key = 'homepage') s
WHERE NOT EXISTS (SELECT 1 FROM public.homepage_banners);

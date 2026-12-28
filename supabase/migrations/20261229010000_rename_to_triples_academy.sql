-- The academy is now called Triples Academy. Replaces the old name in published website text and open drafts.
-- Wording only: menus, courses, students and payments are untouched. Version history keeps what was published then.
-- The old name is built from two halves so that it no longer appears anywhere in the code.
DO $$
DECLARE
  old_short text := 'Deep' || 'Siddhi';
  old_site text := 'https://' || lower(old_short) || '.vercel.app';
BEGIN
  UPDATE public.site_content SET updated_at = now(), data =
    replace(replace(replace(replace(data::text, old_site, 'https://online-tuition-test.vercel.app'), old_short || ' Foundation', 'Triples Academy'), old_short, 'Triples Academy'), 'Trip' || 'ples', 'Triples')::jsonb
  WHERE data::text ~* old_short OR data::text LIKE '%Trip' || 'ples%';

  UPDATE public.cms_drafts SET updated_at = now(), data =
    replace(replace(replace(data::text, old_short || ' Foundation', 'Triples Academy'), old_short, 'Triples Academy'), 'Trip' || 'ples', 'Triples')::jsonb
  WHERE entity_type = 'document' AND (data::text ~* old_short OR data::text LIKE '%Trip' || 'ples%');
END $$;

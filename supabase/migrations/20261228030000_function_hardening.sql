-- Follows Supabase's security advisor. Nothing here was exploitable: each function already
-- checks its caller. This removes access that is not needed. Safe to run twice.

-- Fixed search_path, so a function can never resolve a name to someone else's object.
ALTER FUNCTION public.cms_next_version(text, text) SET search_path = public;
ALTER FUNCTION public.cms_editable_columns(text) SET search_path = public;
ALTER FUNCTION public.cms_collection_tables() SET search_path = public;
ALTER FUNCTION public.set_attendance_updated_at() SET search_path = public;
ALTER FUNCTION public.set_updated_at() SET search_path = public;
ALTER FUNCTION public.sync_course_is_published() SET search_path = public;

-- Visitors who are not signed in have no use for these.
DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY[
    'get_test_for_student(uuid)', 'submit_test_attempt(uuid, jsonb, integer)', 'increment_material_download(uuid)',
    'cms_publish(text, text)', 'cms_unpublish(text, text, boolean)', 'cms_next_version(text, text)', 'cms_editable_columns(text)'
  ] LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM PUBLIC, anon';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.' || f || ' TO authenticated, service_role';
  END LOOP;
  -- Trigger functions run by themselves; nobody needs to call them.
  FOREACH f IN ARRAY ARRAY['check_lesson_video()', 'handle_new_auth_user()', 'queue_notification_email()'] LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM PUBLIC, anon, authenticated';
  END LOOP;
END $$;

-- Left as they are, on purpose:
--   is_admin(), in_batch() and similar: the security rules themselves call them, and they only
--   answer questions about the person asking.
--   staff_directory: shows signed-in users the names of active staff, nothing else.
--   rate_limits has no policy because nobody but the server may read it.
COMMENT ON VIEW public.staff_directory IS 'Names of active staff for signed-in users. Runs with owner rights on purpose: students cannot read profiles.';

-- A student account works on one device at a time: the newest sign-in wins. Teachers and admins are not limited.
ALTER TABLE public.billing_settings ADD COLUMN IF NOT EXISTS one_device boolean NOT NULL DEFAULT true;
COMMENT ON COLUMN public.billing_settings.one_device IS 'Students can be signed in on one device only; a new sign-in ends the older one';

-- Is the sign-in behind this request still the one that counts? Every Supabase token carries its session id.
CREATE OR REPLACE FUNCTION public.session_current()
RETURNS boolean LANGUAGE plpgsql STABLE SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_sid uuid := NULLIF(NULLIF(current_setting('request.jwt.claims', true), '')::jsonb->>'session_id', '')::uuid;
  v_user uuid;
  v_at timestamptz;
BEGIN
  IF v_sid IS NULL THEN RETURN true; END IF;
  SELECT user_id, created_at INTO v_user, v_at FROM auth.sessions WHERE id = v_sid;
  IF NOT FOUND THEN RETURN false; END IF;
  IF NOT EXISTS (SELECT 1 FROM public.profiles WHERE id = v_user AND role = 'student')
     OR NOT COALESCE((SELECT one_device FROM public.billing_settings LIMIT 1), true) THEN
    RETURN true;
  END IF;
  RETURN NOT EXISTS (SELECT 1 FROM auth.sessions s WHERE s.user_id = v_user AND s.id <> v_sid AND (s.created_at, s.id) > (v_at, v_sid));
END;
$$;
REVOKE ALL ON FUNCTION public.session_current() FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.session_current() TO authenticated, service_role;

-- Recordings, live classes, notes, tests and assignments all ask one of these two, so the older device loses them at once.
CREATE OR REPLACE FUNCTION public.enrolled_in_course(p_course uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.has_course_access(auth.uid(), p_course) AND public.session_current();
$$;
CREATE OR REPLACE FUNCTION public.in_batch(p_batch uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.course_enrollments e
    WHERE e.batch_id = p_batch AND e.student_id = auth.uid() AND e.is_active
      AND public.has_course_access(e.student_id, e.course_id)
  ) AND public.session_current();
$$;

-- Registration asks the server whether an e-mail already has an account. Not callable from a browser.
CREATE OR REPLACE FUNCTION public.email_registered(p_email text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  -- Someone who never entered their first code is not registered yet and may try again.
  SELECT EXISTS (SELECT 1 FROM auth.users WHERE lower(email) = lower(trim(p_email)) AND email_confirmed_at IS NOT NULL);
$$;
REVOKE ALL ON FUNCTION public.email_registered(text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.email_registered(text) TO service_role;

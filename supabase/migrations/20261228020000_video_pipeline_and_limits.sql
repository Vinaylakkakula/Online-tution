-- =====================================================================
-- Private course video (Cloudflare R2 + FFmpeg worker), playback sessions,
-- rate limits and the e-mail queue. Apply after 20261228010000. Idempotent.
-- Existing lessons (links and Supabase uploads) keep playing as before.
-- =====================================================================
CREATE TABLE IF NOT EXISTS public.video_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  original_name text NOT NULL CHECK (char_length(original_name) <= 200),
  original_key text NOT NULL UNIQUE,
  mime_type text NOT NULL CHECK (mime_type IN ('video/mp4','video/webm','video/quicktime','video/x-matroska')),
  size_bytes bigint NOT NULL CHECK (size_bytes > 0),
  upload_id text,
  status text NOT NULL DEFAULT 'uploading' CHECK (status IN ('uploading','uploaded','processing','ready','failed')),
  output_prefix text,
  renditions jsonb NOT NULL DEFAULT '[]'::jsonb,
  duration_seconds integer,
  progress smallint NOT NULL DEFAULT 0 CHECK (progress BETWEEN 0 AND 100),
  attempts integer NOT NULL DEFAULT 0,
  locked_at timestamptz,
  error text,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS video_assets_queue_idx ON public.video_assets (created_at) WHERE status IN ('uploaded','processing');
DROP TRIGGER IF EXISTS video_assets_set_updated_at ON public.video_assets;
CREATE TRIGGER video_assets_set_updated_at BEFORE UPDATE ON public.video_assets FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();
ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS video_asset_id uuid REFERENCES public.video_assets(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS lessons_video_asset_idx ON public.lessons (video_asset_id) WHERE video_asset_id IS NOT NULL;

ALTER TABLE public.video_assets ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Staff read video assets" ON public.video_assets;
CREATE POLICY "Staff read video assets" ON public.video_assets FOR SELECT TO authenticated
  USING (public.is_admin() OR (public.is_teacher() AND uploaded_by = auth.uid()));
-- Writes happen only through the server (service role), after its own checks.

-- A teacher may attach only a video they uploaded; otherwise a guessed id could expose another course.
CREATE OR REPLACE FUNCTION public.check_lesson_video()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.video_asset_id IS NOT NULL AND (TG_OP = 'INSERT' OR NEW.video_asset_id IS DISTINCT FROM OLD.video_asset_id)
     AND auth.uid() IS NOT NULL AND NOT public.is_admin()
     AND NOT EXISTS (SELECT 1 FROM public.video_assets v WHERE v.id = NEW.video_asset_id AND v.uploaded_by = auth.uid()) THEN
    RAISE EXCEPTION 'You can only attach videos you uploaded' USING ERRCODE = '42501';
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS lessons_check_video ON public.lessons;
CREATE TRIGGER lessons_check_video BEFORE INSERT OR UPDATE ON public.lessons FOR EACH ROW EXECUTE PROCEDURE public.check_lesson_video();

-- Worker queue: several workers can run; each job goes to one of them. A job whose
-- worker died is picked up again after 10 minutes, three times at most.
CREATE OR REPLACE FUNCTION public.claim_video_job()
RETURNS SETOF public.video_assets LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  UPDATE public.video_assets SET status = 'processing', locked_at = NOW(), attempts = attempts + 1, progress = 0, error = NULL
  WHERE id = (
    SELECT id FROM public.video_assets
    WHERE attempts < 3 AND (status = 'uploaded' OR (status = 'processing' AND locked_at < NOW() - interval '10 minutes'))
    ORDER BY created_at LIMIT 1 FOR UPDATE SKIP LOCKED)
  RETURNING *;
$$;
REVOKE ALL ON FUNCTION public.claim_video_job() FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_video_job() TO service_role;

-- Playback: one row per viewing. Doubles as the access log.
CREATE TABLE IF NOT EXISTS public.playback_sessions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  user_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  lesson_id uuid NOT NULL REFERENCES public.lessons(id) ON DELETE CASCADE,
  device_id uuid NOT NULL, -- random id kept by the browser: changing lesson or reloading is still one device
  started_at timestamptz NOT NULL DEFAULT NOW(),
  last_seen_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS playback_sessions_user_idx ON public.playback_sessions (user_id, last_seen_at DESC);
ALTER TABLE public.playback_sessions ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins read playback" ON public.playback_sessions;
CREATE POLICY "Admins read playback" ON public.playback_sessions FOR SELECT TO authenticated USING (public.is_admin());

CREATE OR REPLACE FUNCTION public.can_view_lesson(p_lesson uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.lessons l WHERE l.id = p_lesson AND auth.uid() IS NOT NULL AND (
      public.is_admin()
      OR (public.is_teacher() AND (l.uploaded_by = auth.uid() OR l.teacher_id = auth.uid() OR (l.batch_id IS NOT NULL AND public.teaches_batch(l.batch_id))))
      OR (l.is_published AND (l.is_free_preview
        OR (l.batch_id IS NOT NULL AND public.in_batch(l.batch_id))
        OR (l.course_id IS NOT NULL AND public.enrolled_in_course(l.course_id))))));
$$;

-- Opens a session or keeps one alive (call about every 30 s). Entitlement is checked every time.
CREATE OR REPLACE FUNCTION public.touch_playback(p_lesson uuid, p_session uuid DEFAULT NULL, p_device uuid DEFAULT NULL)
RETURNS jsonb LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  v_asset public.video_assets%ROWTYPE;
  v_id uuid;
  v_device uuid := p_device;
  v_max int;
BEGIN
  IF NOT public.can_view_lesson(p_lesson) THEN RAISE EXCEPTION 'You do not have access to this lesson' USING ERRCODE = '42501'; END IF;
  SELECT v.* INTO v_asset FROM public.video_assets v JOIN public.lessons l ON l.video_asset_id = v.id WHERE l.id = p_lesson;
  IF NOT FOUND OR v_asset.status <> 'ready' THEN RAISE EXCEPTION 'This video is still being prepared' USING ERRCODE = 'P0002'; END IF;
  PERFORM pg_advisory_xact_lock(hashtextextended('play' || auth.uid()::text, 0));
  IF p_session IS NOT NULL THEN
    UPDATE public.playback_sessions SET last_seen_at = NOW() WHERE id = p_session AND user_id = auth.uid() AND lesson_id = p_lesson AND last_seen_at > NOW() - interval '6 hours' RETURNING id, device_id INTO v_id, v_device;
  END IF;
  v_device := COALESCE(v_device, gen_random_uuid());
  SELECT max_streams INTO v_max FROM public.billing_settings;
  IF (SELECT count(DISTINCT device_id) FROM public.playback_sessions WHERE user_id = auth.uid() AND device_id <> v_device AND last_seen_at > NOW() - interval '75 seconds') >= v_max THEN
    RAISE EXCEPTION 'This account is already playing on % devices. Close one and try again.', v_max USING ERRCODE = '54000';
  END IF;
  IF v_id IS NULL THEN INSERT INTO public.playback_sessions (user_id, lesson_id, device_id) VALUES (auth.uid(), p_lesson, v_device) RETURNING id INTO v_id; END IF;
  RETURN jsonb_build_object('session', v_id, 'prefix', v_asset.output_prefix, 'renditions', v_asset.renditions, 'duration', v_asset.duration_seconds);
END;
$$;
REVOKE ALL ON FUNCTION public.can_view_lesson(uuid) FROM PUBLIC, anon;
REVOKE ALL ON FUNCTION public.touch_playback(uuid, uuid, uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.can_view_lesson(uuid), public.touch_playback(uuid, uuid, uuid) TO authenticated;

-- Fixed-window rate limits, shared by every server instance.
CREATE TABLE IF NOT EXISTS public.rate_limits (
  key text NOT NULL,
  window_start timestamptz NOT NULL,
  hits integer NOT NULL DEFAULT 1,
  PRIMARY KEY (key, window_start)
);
ALTER TABLE public.rate_limits ENABLE ROW LEVEL SECURITY;
CREATE OR REPLACE FUNCTION public.hit_rate_limit(p_key text, p_max integer, p_seconds integer)
RETURNS boolean LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  INSERT INTO public.rate_limits (key, window_start) VALUES (left(p_key, 200), to_timestamp(floor(extract(epoch FROM NOW()) / p_seconds) * p_seconds))
  ON CONFLICT (key, window_start) DO UPDATE SET hits = public.rate_limits.hits + 1
  RETURNING hits <= p_max;
$$;
REVOKE ALL ON FUNCTION public.hit_rate_limit(text, integer, integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.hit_rate_limit(text, integer, integer) TO service_role;

-- E-mail queue: money and subscription notices are also e-mailed, with retries and a delivery log.
CREATE TABLE IF NOT EXISTS public.email_outbox (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  notification_id uuid UNIQUE REFERENCES public.notifications(id) ON DELETE CASCADE,
  status text NOT NULL DEFAULT 'queued' CHECK (status IN ('queued','sent','failed')),
  attempts integer NOT NULL DEFAULT 0,
  next_attempt_at timestamptz NOT NULL DEFAULT NOW(),
  last_error text,
  sent_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS email_outbox_queue_idx ON public.email_outbox (next_attempt_at) WHERE status = 'queued';
ALTER TABLE public.email_outbox ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Admins read e-mail log" ON public.email_outbox;
CREATE POLICY "Admins read e-mail log" ON public.email_outbox FOR SELECT TO authenticated USING (public.is_admin());
CREATE OR REPLACE FUNCTION public.queue_notification_email()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.type IN ('payment','subscription') THEN INSERT INTO public.email_outbox (notification_id) VALUES (NEW.id) ON CONFLICT DO NOTHING; END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS notifications_queue_email ON public.notifications;
CREATE TRIGGER notifications_queue_email AFTER INSERT ON public.notifications FOR EACH ROW EXECUTE PROCEDURE public.queue_notification_email();

-- Claims a batch so two overlapping runs never send the same e-mail.
CREATE OR REPLACE FUNCTION public.claim_emails(p_limit integer)
RETURNS TABLE (id uuid, attempts integer, email text, full_name text, title text, message text, action_url text)
LANGUAGE sql SECURITY DEFINER SET search_path = public AS $$
  WITH c AS (
    UPDATE public.email_outbox o SET attempts = o.attempts + 1, next_attempt_at = NOW() + make_interval(mins => 10 * (o.attempts + 1) * (o.attempts + 1))
    WHERE o.id IN (SELECT q.id FROM public.email_outbox q WHERE q.status = 'queued' AND q.next_attempt_at <= NOW() ORDER BY q.created_at LIMIT p_limit FOR UPDATE SKIP LOCKED)
    RETURNING o.id, o.attempts, o.notification_id)
  SELECT c.id, c.attempts, p.email, p.full_name, n.title, n.message, n.action_url
  FROM c JOIN public.notifications n ON n.id = c.notification_id JOIN public.profiles p ON p.id = n.user_id;
$$;
REVOKE ALL ON FUNCTION public.claim_emails(integer) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.claim_emails(integer) TO service_role;

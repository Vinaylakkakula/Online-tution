-- Pop-up notifications for everyone, doubt alerts, and question papers on tests.
-- Safe to run twice. Adds columns, triggers and one storage rule; deletes nothing.

-- 1. Notifications ------------------------------------------------------
-- source_key says what a notice is about, so nobody is told twice and a hidden or
-- deleted item takes its notices with it.
ALTER TABLE public.notifications ADD COLUMN IF NOT EXISTS source_key text;
CREATE UNIQUE INDEX IF NOT EXISTS notifications_user_source_key ON public.notifications (user_id, source_key);
CREATE INDEX IF NOT EXISTS notifications_source_idx ON public.notifications (source_key) WHERE source_key IS NOT NULL;
CREATE INDEX IF NOT EXISTS notifications_user_created_idx ON public.notifications (user_id, created_at DESC);

DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.notifications;
EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
END $$;

-- A notice must never stop the thing it is about (a doubt, a payment, a sign-in) from being saved.
CREATE OR REPLACE FUNCTION public.notify_users(p_users uuid[], p_title text, p_message text, p_type text, p_url text, p_key text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.notifications (user_id, title, message, type, action_url, source_key)
  SELECT DISTINCT p.id, left(p_title, 200), left(COALESCE(p_message, ''), 1000), p_type, p_url, p_key
  FROM public.profiles p WHERE p.id = ANY (p_users) AND p.is_active
  ON CONFLICT (user_id, source_key) DO NOTHING;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'notification not sent: %', SQLERRM;
END $$;

CREATE OR REPLACE FUNCTION public.admin_ids() RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(array_agg(id), '{}') FROM public.profiles WHERE role IN ('admin', 'super_admin') AND is_active;
$$;

-- Students who may open the batch's (or, with no batch, the course's) content right now.
CREATE OR REPLACE FUNCTION public.audience_ids(p_batch uuid, p_course uuid) RETURNS uuid[]
LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE(array_agg(DISTINCT e.student_id), '{}') FROM public.course_enrollments e
  WHERE e.is_active AND public.has_course_access(e.student_id, e.course_id)
    AND CASE WHEN p_batch IS NOT NULL THEN e.batch_id = p_batch ELSE e.course_id = p_course END;
$$;

-- 2. Announcements ------------------------------------------------------
CREATE OR REPLACE FUNCTION public.on_announcement() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE r text; ids uuid[]; batch_ids uuid[] := '{}';
BEGIN
  IF TG_OP = 'DELETE' OR NOT NEW.is_active THEN
    DELETE FROM public.notifications WHERE source_key = 'announcement:' || OLD.id;
    RETURN NULL;
  END IF;
  IF NEW.expires_at IS NOT NULL AND NEW.expires_at <= NOW() THEN RETURN NULL; END IF;
  IF NEW.target_audience = 'batch' THEN
    batch_ids := public.audience_ids(NEW.batch_id, NULL) || ARRAY(SELECT teacher_id FROM public.batches WHERE id = NEW.batch_id AND teacher_id IS NOT NULL);
  END IF;
  FOREACH r IN ARRAY ARRAY['student', 'faculty', 'admin'] LOOP
    SELECT array_agg(p.id) INTO ids FROM public.profiles p
    WHERE p.is_active AND p.id IS DISTINCT FROM NEW.created_by
      AND (p.role::text = r OR (r = 'admin' AND p.role::text = 'super_admin'))
      AND CASE NEW.target_audience
        WHEN 'all' THEN true
        WHEN 'students' THEN r = 'student'
        WHEN 'teachers' THEN r = 'faculty'
        WHEN 'batch' THEN p.id = ANY (batch_ids)
        ELSE false END;
    PERFORM public.notify_users(ids, NEW.title, NEW.content, CASE WHEN NEW.priority = 'high' THEN 'important' ELSE 'announcement' END,
      CASE WHEN r = 'student' THEN '/dashboard/notifications' END, 'announcement:' || NEW.id);
  END LOOP;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS announcements_notify ON public.announcements;
CREATE TRIGGER announcements_notify AFTER INSERT OR DELETE OR UPDATE OF is_active ON public.announcements
  FOR EACH ROW EXECUTE FUNCTION public.on_announcement();

-- 3. Doubts and answers -------------------------------------------------
CREATE OR REPLACE FUNCTION public.notify_doubt_staff(p_post public.community_posts, p_except uuid, p_title text, p_message text, p_key text)
RETURNS void LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  PERFORM public.notify_users(array_remove(public.admin_ids(), p_except), p_title, p_message, 'doubt', '/admin/community', p_key);
  PERFORM public.notify_users(ARRAY(
    SELECT b.teacher_id FROM public.batches b
    WHERE b.teacher_id IS NOT NULL AND b.teacher_id IS DISTINCT FROM p_except
      AND CASE WHEN p_post.batch_id IS NOT NULL THEN b.id = p_post.batch_id ELSE b.course_id = p_post.course_id AND b.is_active END
  ), p_title, p_message, 'doubt', '/teacher/community', p_key);
END $$;

CREATE OR REPLACE FUNCTION public.on_doubt() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE who record;
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.notifications WHERE source_key = 'doubt:' || OLD.id;
    RETURN NULL;
  END IF;
  SELECT full_name, role::text AS role INTO who FROM public.profiles WHERE id = NEW.author_id;
  IF who.role = 'student' THEN
    PERFORM public.notify_doubt_staff(NEW, NEW.author_id, 'New doubt from ' || who.full_name, NEW.title, 'doubt:' || NEW.id);
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS community_posts_notify ON public.community_posts;
CREATE TRIGGER community_posts_notify AFTER INSERT OR DELETE ON public.community_posts
  FOR EACH ROW EXECUTE FUNCTION public.on_doubt();

CREATE OR REPLACE FUNCTION public.on_doubt_reply() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE post public.community_posts; who text; author_role text;
BEGIN
  IF TG_OP = 'DELETE' THEN
    DELETE FROM public.notifications WHERE source_key = 'reply:' || OLD.id;
    RETURN NULL;
  END IF;
  SELECT * INTO post FROM public.community_posts WHERE id = NEW.post_id;
  SELECT full_name INTO who FROM public.profiles WHERE id = NEW.author_id;
  IF NEW.author_id = post.author_id THEN
    PERFORM public.notify_doubt_staff(post, NEW.author_id, who || ' replied on a doubt', post.title, 'reply:' || NEW.id);
  ELSE
    SELECT role::text INTO author_role FROM public.profiles WHERE id = post.author_id;
    PERFORM public.notify_users(ARRAY[post.author_id],
      CASE WHEN NEW.is_faculty_reply THEN 'Your doubt has an answer' ELSE 'New reply on your doubt' END, post.title, 'doubt',
      CASE author_role WHEN 'student' THEN '/dashboard/community' WHEN 'faculty' THEN '/teacher/community' ELSE '/admin/community' END, 'reply:' || NEW.id);
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS community_replies_notify ON public.community_replies;
CREATE TRIGGER community_replies_notify AFTER INSERT OR DELETE ON public.community_replies
  FOR EACH ROW EXECUTE FUNCTION public.on_doubt_reply();

-- 4. Question papers on tests -------------------------------------------
ALTER TABLE public.tests ADD COLUMN IF NOT EXISTS question_paper_path text;
ALTER TABLE public.tests ADD COLUMN IF NOT EXISTS question_paper_name text;
ALTER TABLE public.tests ADD COLUMN IF NOT EXISTS question_count integer NOT NULL DEFAULT 0;

CREATE OR REPLACE FUNCTION public.count_test_questions() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE t uuid := CASE WHEN TG_OP = 'DELETE' THEN OLD.test_id ELSE NEW.test_id END;
BEGIN
  UPDATE public.tests SET question_count = (SELECT count(*) FROM public.test_questions WHERE test_id = t) WHERE id = t;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS test_questions_count ON public.test_questions;
CREATE TRIGGER test_questions_count AFTER INSERT OR DELETE ON public.test_questions
  FOR EACH ROW EXECUTE FUNCTION public.count_test_questions();

-- Attaching a paper lets the test's students read that file, so staff may only attach files
-- from a batch they are responsible for.
CREATE OR REPLACE FUNCTION public.check_test_paper() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF NEW.question_paper_path IS NULL THEN
    NEW.question_paper_name := NULL;
  ELSIF TG_OP = 'INSERT' OR NEW.question_paper_path IS DISTINCT FROM OLD.question_paper_path THEN
    IF NEW.question_paper_path !~* '^materials/[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}/[^/]+$'
       OR NOT (auth.uid() IS NULL OR public.is_admin() OR public.teaches_batch(split_part(NEW.question_paper_path, '/', 2)::uuid)) THEN
      RAISE EXCEPTION 'You can only attach a question paper from your own batch' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END $$;
DROP TRIGGER IF EXISTS tests_check_paper ON public.tests;
CREATE TRIGGER tests_check_paper BEFORE INSERT OR UPDATE OF question_paper_path, question_paper_name ON public.tests
  FOR EACH ROW EXECUTE FUNCTION public.check_test_paper();

-- Same rule as before, plus question papers. The inner SELECTs obey each table's own rules,
-- so a student sees a paper only while they can see the published test.
DROP POLICY IF EXISTS "Read permitted learning files" ON storage.objects;
CREATE POLICY "Read permitted learning files" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'learning-materials' AND (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.study_materials m WHERE m.storage_path = storage.objects.name)
    OR EXISTS (SELECT 1 FROM public.lessons l WHERE l.storage_path = storage.objects.name)
    OR EXISTS (SELECT 1 FROM public.assignments a WHERE a.attachment_path = storage.objects.name)
    OR EXISTS (SELECT 1 FROM public.tests t WHERE t.question_paper_path = storage.objects.name)
    OR ((storage.foldername(name))[1] = 'submissions' AND (storage.foldername(name))[2] = auth.uid()::text)
    OR EXISTS (SELECT 1 FROM public.assignment_submissions s WHERE s.file_path = storage.objects.name)
  ));

-- 5. New content: tests, assignments, recordings, notes, live classes ----
CREATE OR REPLACE FUNCTION public.on_content() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE
  n jsonb := CASE WHEN TG_OP = 'DELETE' THEN NULL ELSE to_jsonb(NEW) END;
  o jsonb := CASE WHEN TG_OP = 'INSERT' THEN NULL ELSE to_jsonb(OLD) END;
  key text := TG_TABLE_NAME || ':' || COALESCE(n->>'id', o->>'id');
  visible boolean; head text; kind text; url text; msg text; ids uuid[];
BEGIN
  visible := n IS NOT NULL AND CASE TG_TABLE_NAME
    -- A test is announced once there is something to open.
    WHEN 'tests' THEN n->>'status' <> 'draft' AND ((n->>'question_count')::int > 0 OR n->>'question_paper_path' IS NOT NULL)
    WHEN 'assignments' THEN n->>'status' = 'published'
    WHEN 'live_classes' THEN n->>'status' IN ('upcoming', 'live')
    ELSE (n->>'is_published')::boolean END;
  IF NOT COALESCE(visible, false) THEN
    IF TG_OP <> 'INSERT' AND NOT (TG_TABLE_NAME = 'live_classes' AND n->>'status' = 'completed') THEN
      DELETE FROM public.notifications WHERE source_key = key OR source_key LIKE key || ':%';
    END IF;
    RETURN NULL;
  END IF;

  msg := n->>'title';
  SELECT v.head, v.kind, v.url INTO head, kind, url FROM (VALUES
    ('tests', 'New test', 'test', '/dashboard/tests'),
    ('assignments', 'New assignment', 'assignment', '/dashboard/assignments'),
    ('lessons', 'New recorded class', 'recording', '/dashboard/recorded-classes'),
    ('study_materials', 'New notes and materials', 'material', '/dashboard/materials'),
    ('live_classes', 'Live class scheduled', 'live', '/dashboard/live-classes')
  ) v(tbl, head, kind, url) WHERE v.tbl = TG_TABLE_NAME;
  ids := public.audience_ids((n->>'batch_id')::uuid, (n->>'course_id')::uuid);

  IF TG_TABLE_NAME = 'live_classes' THEN
    msg := msg || ', ' || to_char((n->>'scheduled_at')::timestamptz AT TIME ZONE 'Asia/Kolkata', 'FMDD Mon, FMHH12:MI AM');
    IF TG_OP = 'UPDATE' AND n->>'scheduled_at' IS DISTINCT FROM o->>'scheduled_at' THEN
      PERFORM public.notify_users(ids, 'Live class time changed', msg, kind, url, key || ':' || (n->>'scheduled_at'));
      RETURN NULL;
    END IF;
  ELSIF TG_TABLE_NAME = 'tests' AND n->>'question_paper_path' IS NOT NULL THEN
    head := 'Question paper ready';
    -- Added to a test that students already know about: worth telling them again.
    IF TG_OP = 'UPDATE' AND o->>'question_paper_path' IS NULL AND o->>'status' <> 'draft' AND (o->>'question_count')::int > 0 THEN
      key := key || ':paper';
    END IF;
  ELSIF TG_TABLE_NAME = 'assignments' AND n->>'due_at' IS NOT NULL THEN
    msg := msg || ', due ' || to_char((n->>'due_at')::timestamptz AT TIME ZONE 'Asia/Kolkata', 'FMDD Mon, FMHH12:MI AM');
  END IF;
  PERFORM public.notify_users(ids, head, msg, kind, url, key);
  RETURN NULL;
END $$;

DO $$ DECLARE r record; BEGIN
  FOR r IN SELECT * FROM (VALUES
    ('tests', 'status, question_count, question_paper_path'), ('assignments', 'status'), ('lessons', 'is_published'),
    ('study_materials', 'is_published'), ('live_classes', 'status, scheduled_at')) v(tbl, cols)
  LOOP
    EXECUTE format('DROP TRIGGER IF EXISTS %I ON public.%I', r.tbl || '_notify', r.tbl);
    EXECUTE format('CREATE TRIGGER %I AFTER INSERT OR DELETE OR UPDATE OF %s ON public.%I FOR EACH ROW EXECUTE FUNCTION public.on_content()', r.tbl || '_notify', r.cols, r.tbl);
  END LOOP;
END $$;

-- 6. Marks, payments, new students, website messages --------------------
CREATE OR REPLACE FUNCTION public.on_result() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  IF TG_TABLE_NAME = 'exam_results' THEN
    PERFORM public.notify_users(ARRAY[NEW.student_id], 'New result', NEW.exam_name, 'result', '/dashboard/results', 'exam_results:' || NEW.id);
  ELSIF NEW.graded_at IS NOT NULL AND NEW.graded_at IS DISTINCT FROM OLD.graded_at THEN
    PERFORM public.notify_users(ARRAY[NEW.student_id], 'Your assignment has been marked',
      (SELECT title FROM public.assignments WHERE id = NEW.assignment_id), 'result', '/dashboard/assignments', 'graded:' || NEW.id || ':' || NEW.graded_at);
  END IF;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS exam_results_notify ON public.exam_results;
CREATE TRIGGER exam_results_notify AFTER INSERT ON public.exam_results FOR EACH ROW EXECUTE FUNCTION public.on_result();
DROP TRIGGER IF EXISTS submissions_notify ON public.assignment_submissions;
CREATE TRIGGER submissions_notify AFTER UPDATE OF graded_at ON public.assignment_submissions FOR EACH ROW EXECUTE FUNCTION public.on_result();

CREATE OR REPLACE FUNCTION public.on_admin_event() RETURNS trigger
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE who record;
BEGIN
  IF TG_TABLE_NAME = 'contact_submissions' THEN
    PERFORM public.notify_users(public.admin_ids(), 'New website message', 'From ' || NEW.full_name, 'enquiry', '/admin/enquiries', 'contact:' || NEW.id);
  ELSIF TG_TABLE_NAME = 'payments' THEN
    IF NEW.status::text = 'completed' AND (TG_OP = 'INSERT' OR OLD.status::text <> 'completed') THEN
      SELECT full_name INTO who FROM public.profiles WHERE id = NEW.student_id;
      -- Not type 'payment': that type also sends an e-mail, which is meant for the student.
      PERFORM public.notify_users(public.admin_ids(), 'Payment received', format('₹%s from %s', to_char(NEW.amount, 'FM99,99,99,990'), who.full_name), 'admin', '/admin/subscriptions', 'paid:' || NEW.id);
    END IF;
  ELSIF NEW.email_confirmed_at IS NOT NULL AND OLD.email_confirmed_at IS NULL THEN
    SELECT full_name, class_level::text AS cls, role::text AS role INTO who FROM public.profiles WHERE id = NEW.id;
    IF who.role = 'student' THEN
      PERFORM public.notify_users(public.admin_ids(), 'New student registered', concat_ws(', ', who.full_name, who.cls), 'admin', '/admin/students', 'student:' || NEW.id);
    END IF;
  END IF;
  RETURN NULL;
EXCEPTION WHEN OTHERS THEN
  RAISE WARNING 'notification not sent: %', SQLERRM;
  RETURN NULL;
END $$;
DROP TRIGGER IF EXISTS contact_submissions_notify ON public.contact_submissions;
CREATE TRIGGER contact_submissions_notify AFTER INSERT ON public.contact_submissions FOR EACH ROW EXECUTE FUNCTION public.on_admin_event();
DROP TRIGGER IF EXISTS payments_notify_admins ON public.payments;
CREATE TRIGGER payments_notify_admins AFTER INSERT OR UPDATE OF status ON public.payments FOR EACH ROW EXECUTE FUNCTION public.on_admin_event();
DROP TRIGGER IF EXISTS on_auth_user_confirmed_notify ON auth.users;
CREATE TRIGGER on_auth_user_confirmed_notify AFTER UPDATE OF email_confirmed_at ON auth.users FOR EACH ROW EXECUTE FUNCTION public.on_admin_event();

-- Existing tests get their count without telling anyone about old tests.
ALTER TABLE public.tests DISABLE TRIGGER tests_notify;
UPDATE public.tests t SET question_count = c.n FROM (SELECT test_id, count(*) n FROM public.test_questions GROUP BY 1) c WHERE c.test_id = t.id AND t.question_count <> c.n;
ALTER TABLE public.tests ENABLE TRIGGER tests_notify;

-- 7. Only the triggers above may call these.
DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY[
    'notify_users(uuid[], text, text, text, text, text)', 'admin_ids()', 'audience_ids(uuid, uuid)',
    'notify_doubt_staff(community_posts, uuid, text, text, text)', 'on_announcement()', 'on_doubt()', 'on_doubt_reply()',
    'on_content()', 'on_result()', 'on_admin_event()', 'count_test_questions()', 'check_test_paper()'
  ] LOOP EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM PUBLIC, anon, authenticated'; END LOOP;
END $$;

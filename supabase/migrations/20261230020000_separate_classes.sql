-- One course (for example "CBSE") can cover Classes 6 to 10. Recordings, live classes and plans are now separate by class.

-- 1. The class of a recording or live class. Empty means every class of its course.
ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS class_level text;
ALTER TABLE public.live_classes ADD COLUMN IF NOT EXISTS class_level text;

-- 2. A student's class now decides what they can open and buy, so only the office may change it.
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF (NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS DISTINCT FROM OLD.is_active OR NEW.class_level IS DISTINCT FROM OLD.class_level)
     AND current_user IN ('anon', 'authenticated')
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can change a role, class or account status'
      USING ERRCODE = '42501';
  END IF;
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

-- 3. The student's class inside a course: the only class it covers, else the class on their profile, else their batch's.
--    Keep in step with classInCourse() in the student dashboard.
CREATE OR REPLACE FUNCTION public.class_in_course(p_student uuid, p_course uuid)
RETURNS text LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT CASE
    WHEN cardinality(c.target_class) = 1 THEN c.target_class[1]
    WHEN p.class_level IS NOT NULL AND (cardinality(COALESCE(c.target_class, '{}')) = 0 OR p.class_level::text = ANY (c.target_class)) THEN p.class_level::text
    ELSE (SELECT b.class_level FROM public.course_enrollments e JOIN public.batches b ON b.id = e.batch_id
          WHERE e.student_id = p_student AND e.course_id = p_course AND e.is_active
            AND (cardinality(COALESCE(c.target_class, '{}')) = 0 OR b.class_level = ANY (c.target_class)) LIMIT 1)
  END
  FROM public.profiles p, public.courses c WHERE p.id = p_student AND c.id = p_course;
$$;
-- A course for a single class never hides anything from the students in it.
CREATE OR REPLACE FUNCTION public.class_allows(p_student uuid, p_course uuid, p_class text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT p_class IS NULL
    OR COALESCE((SELECT cardinality(target_class) = 1 FROM public.courses WHERE id = p_course), false)
    OR COALESCE(public.class_in_course(p_student, p_course) = p_class, false);
$$;
-- For the signed-in student only.
CREATE OR REPLACE FUNCTION public.for_my_class(p_course uuid, p_batch uuid, p_class text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.class_allows(auth.uid(), COALESCE(p_course, (SELECT course_id FROM public.batches WHERE id = p_batch)), p_class);
$$;

-- 4. Recordings
DROP POLICY IF EXISTS "Students view enrolled lessons" ON public.lessons;
CREATE POLICY "Students view enrolled lessons" ON public.lessons FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR (public.is_teacher() AND ((batch_id IS NOT NULL AND public.teaches_batch(batch_id)) OR uploaded_by = auth.uid() OR teacher_id = auth.uid()))
    OR (is_published AND is_free_preview)
    OR (is_published AND public.for_my_class(course_id, batch_id, class_level) AND (
      (batch_id IS NOT NULL AND public.in_batch(batch_id))
      OR (course_id IS NOT NULL AND public.enrolled_in_course(course_id))
      OR EXISTS (
        SELECT 1 FROM public.chapters c
        JOIN public.course_subjects cs ON cs.subject_id = c.subject_id
        WHERE c.id = lessons.chapter_id AND public.enrolled_in_course(cs.course_id)
      )
    ))
  );
CREATE OR REPLACE FUNCTION public.can_view_lesson(p_lesson uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.lessons l WHERE l.id = p_lesson AND auth.uid() IS NOT NULL AND (
      public.is_admin()
      OR (public.is_teacher() AND (l.uploaded_by = auth.uid() OR l.teacher_id = auth.uid() OR (l.batch_id IS NOT NULL AND public.teaches_batch(l.batch_id))))
      OR (l.is_published AND (l.is_free_preview
        OR (public.for_my_class(l.course_id, l.batch_id, l.class_level) AND (
          (l.batch_id IS NOT NULL AND public.in_batch(l.batch_id))
          OR (l.course_id IS NOT NULL AND public.enrolled_in_course(l.course_id))))))));
$$;

-- 5. Live classes
DROP POLICY IF EXISTS "Members read live classes" ON public.live_classes;
CREATE POLICY "Members read live classes" ON public.live_classes FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR (batch_id IS NOT NULL AND public.teaches_batch(batch_id))
    OR teacher_id = auth.uid()
    OR (public.for_my_class(course_id, batch_id, class_level) AND (
      (batch_id IS NOT NULL AND public.in_batch(batch_id))
      OR (course_id IS NOT NULL AND public.enrolled_in_course(course_id))))
  );

-- 6. Notifications go only to the students of that class.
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
  -- Recordings and live classes can be for one class of the course.
  IF n->>'class_level' IS NOT NULL THEN
    ids := ARRAY(SELECT s FROM unnest(ids) s WHERE public.class_allows(s, COALESCE((n->>'course_id')::uuid, (SELECT course_id FROM public.batches WHERE id = (n->>'batch_id')::uuid)), n->>'class_level'));
  END IF;
  IF TG_OP = 'UPDATE' AND n->>'class_level' IS DISTINCT FROM o->>'class_level' THEN
    DELETE FROM public.notifications WHERE (source_key = key OR source_key LIKE key || ':%') AND NOT (user_id = ANY (ids));
  END IF;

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
DROP TRIGGER IF EXISTS lessons_class_notify ON public.lessons;
CREATE TRIGGER lessons_class_notify AFTER UPDATE OF class_level ON public.lessons
  FOR EACH ROW WHEN (OLD.class_level IS DISTINCT FROM NEW.class_level) EXECUTE FUNCTION public.on_content();
DROP TRIGGER IF EXISTS live_classes_class_notify ON public.live_classes;
CREATE TRIGGER live_classes_class_notify AFTER UPDATE OF class_level ON public.live_classes
  FOR EACH ROW WHEN (OLD.class_level IS DISTINCT FROM NEW.class_level) EXECUTE FUNCTION public.on_content();

-- 7. Plans: a student may buy a plan for their own class. A plan without classes follows its course.
--    Someone already in a single-class course can always renew it.
CREATE OR REPLACE FUNCTION public.plan_allowed(p_student uuid, p_plan uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT COALESCE((
    SELECT cardinality(k.classes) = 0 OR COALESCE(mine.class = ANY (k.classes), false)
    FROM public.pricing_plans pl
    JOIN public.courses c ON c.id = pl.course_id
    JOIN public.profiles p ON p.id = p_student
    CROSS JOIN LATERAL (SELECT CASE WHEN cardinality(COALESCE(pl.class_levels, '{}')) > 0 THEN pl.class_levels ELSE COALESCE(c.target_class, '{}') END AS classes) k
    CROSS JOIN LATERAL (SELECT CASE WHEN EXISTS (SELECT 1 FROM public.course_enrollments e WHERE e.student_id = p_student AND e.course_id = c.id)
      THEN public.class_in_course(p_student, c.id) ELSE p.class_level::text END AS class) mine
    WHERE pl.id = p_plan), false);
$$;
CREATE OR REPLACE FUNCTION public.my_plan_ids()
RETURNS SETOF uuid LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT id FROM public.pricing_plans WHERE status = 'published' AND is_purchasable AND public.plan_allowed(auth.uid(), id);
$$;

-- Functions that take a student id are not callable from the browser: they would answer questions about other people.
DO $$ DECLARE f text; BEGIN
  FOREACH f IN ARRAY ARRAY['class_in_course(uuid, uuid)', 'class_allows(uuid, uuid, text)', 'plan_allowed(uuid, uuid)', 'for_my_class(uuid, uuid, text)', 'my_plan_ids()'] LOOP
    EXECUTE 'REVOKE ALL ON FUNCTION public.' || f || ' FROM PUBLIC, anon, authenticated';
    EXECUTE 'GRANT EXECUTE ON FUNCTION public.' || f || ' TO service_role';
  END LOOP;
END $$;
GRANT EXECUTE ON FUNCTION public.for_my_class(uuid, uuid, text), public.my_plan_ids() TO authenticated;

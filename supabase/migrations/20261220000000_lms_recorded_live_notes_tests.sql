-- =====================================================================
-- DeepSiddhi Foundation: Recorded Classes, Live Classes, Notes/Materials,
-- Bookmarks, CBT Tests, Community Doubts & Academic Calendar
-- Apply after:
--   20261102000000_deepsiddhi_schema.sql
--   20261218000000_client_readiness_attendance_auth.sql
--   20261219000000_website_cms_and_portals.sql
-- Idempotent: safe to re-run in Supabase SQL Editor.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 1. Chapters & Recorded Video Lessons
-- ---------------------------------------------------------------------
ALTER TABLE public.chapters ALTER COLUMN subject_id DROP NOT NULL;
ALTER TABLE public.chapters ADD COLUMN IF NOT EXISTS course_id uuid REFERENCES public.courses(id) ON DELETE CASCADE;

ALTER TABLE public.lessons ALTER COLUMN chapter_id DROP NOT NULL;
ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS course_id uuid REFERENCES public.courses(id) ON DELETE CASCADE;
ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS batch_id uuid REFERENCES public.batches(id) ON DELETE SET NULL;
ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL;
ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS chapter_title text;
ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS storage_path text;
ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS teacher_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.lessons ADD COLUMN IF NOT EXISTS uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS lessons_batch_idx ON public.lessons (batch_id, sort_order);
CREATE INDEX IF NOT EXISTS lessons_course_idx ON public.lessons (course_id, sort_order);

-- ---------------------------------------------------------------------
-- 2. Live Interactive Classes
-- ---------------------------------------------------------------------
ALTER TABLE public.live_classes ALTER COLUMN faculty_id DROP NOT NULL;
ALTER TABLE public.live_classes ALTER COLUMN course_id DROP NOT NULL;
ALTER TABLE public.live_classes ADD COLUMN IF NOT EXISTS teacher_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.live_classes ADD COLUMN IF NOT EXISTS subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL;
ALTER TABLE public.live_classes ADD COLUMN IF NOT EXISTS passcode text;
ALTER TABLE public.live_classes ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS live_classes_scheduled_idx ON public.live_classes (scheduled_at DESC);
CREATE INDEX IF NOT EXISTS live_classes_batch_idx ON public.live_classes (batch_id, scheduled_at DESC);

-- ---------------------------------------------------------------------
-- 3. Study Materials & Notes enhancements + safe download counter
-- ---------------------------------------------------------------------
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS material_category text NOT NULL DEFAULT 'Notes';
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS chapter_title text;

CREATE OR REPLACE FUNCTION public.increment_material_download(p_material_id uuid)
RETURNS void
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  UPDATE public.study_materials m
  SET download_count = COALESCE(m.download_count, 0) + 1
  WHERE m.id = p_material_id
    AND (
      public.is_admin()
      OR (m.batch_id IS NOT NULL AND public.teaches_batch(m.batch_id))
      OR (m.is_published AND (
        (m.batch_id IS NOT NULL AND public.in_batch(m.batch_id))
        OR (m.course_id IS NOT NULL AND public.enrolled_in_course(m.course_id))
      ))
    );
END;
$$;
REVOKE ALL ON FUNCTION public.increment_material_download(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.increment_material_download(uuid) TO authenticated;

-- ---------------------------------------------------------------------
-- 4. Student Bookmarks (Recorded Lectures & Notes)
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.student_bookmarks (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  item_type text NOT NULL CHECK (item_type IN ('lesson', 'material')),
  lesson_id uuid REFERENCES public.lessons(id) ON DELETE CASCADE,
  material_id uuid REFERENCES public.study_materials(id) ON DELETE CASCADE,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  CHECK (
    (item_type = 'lesson' AND lesson_id IS NOT NULL AND material_id IS NULL)
    OR (item_type = 'material' AND material_id IS NOT NULL AND lesson_id IS NULL)
  )
);
CREATE UNIQUE INDEX IF NOT EXISTS bookmarks_student_lesson_uidx
  ON public.student_bookmarks (student_id, lesson_id) WHERE lesson_id IS NOT NULL;
CREATE UNIQUE INDEX IF NOT EXISTS bookmarks_student_material_uidx
  ON public.student_bookmarks (student_id, material_id) WHERE material_id IS NOT NULL;
ALTER TABLE public.student_bookmarks ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------
-- 5. CBT Tests & Examinations
-- ---------------------------------------------------------------------
ALTER TABLE public.tests ALTER COLUMN course_id DROP NOT NULL;
ALTER TABLE public.tests ADD COLUMN IF NOT EXISTS batch_id uuid REFERENCES public.batches(id) ON DELETE CASCADE;
ALTER TABLE public.tests ADD COLUMN IF NOT EXISTS subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL;
ALTER TABLE public.tests ADD COLUMN IF NOT EXISTS category text NOT NULL DEFAULT 'Mock';
ALTER TABLE public.tests ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS tests_batch_idx ON public.tests (batch_id, created_at DESC);

ALTER TABLE public.test_attempts ADD COLUMN IF NOT EXISTS answers_json jsonb NOT NULL DEFAULT '{}'::jsonb;

-- Returns test questions & options without revealing is_correct or explanation before submission
CREATE OR REPLACE FUNCTION public.get_test_for_student(p_test_id uuid)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_test public.tests%ROWTYPE;
  v_questions jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_test FROM public.tests WHERE id = p_test_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Test not found';
  END IF;

  IF NOT (
    public.is_admin()
    OR (v_test.batch_id IS NOT NULL AND public.teaches_batch(v_test.batch_id))
    OR (v_test.status <> 'draft' AND (
      (v_test.batch_id IS NOT NULL AND public.in_batch(v_test.batch_id))
      OR (v_test.course_id IS NOT NULL AND public.enrolled_in_course(v_test.course_id))
    ))
  ) THEN
    RAISE EXCEPTION 'You do not have access to this test' USING ERRCODE = '42501';
  END IF;

  SELECT COALESCE(jsonb_agg(
    jsonb_build_object(
      'id', q.id,
      'question_text', q.question_text,
      'question_type', q.question_type,
      'marks', q.marks,
      'negative_marks', q.negative_marks,
      'sort_order', q.sort_order,
      'options', (
        SELECT COALESCE(jsonb_agg(
          jsonb_build_object('id', o.id, 'option_text', o.option_text, 'sort_order', o.sort_order)
          ORDER BY o.sort_order, o.id
        ), '[]'::jsonb)
        FROM public.test_options o
        WHERE o.question_id = q.id
      )
    )
    ORDER BY q.sort_order, q.id
  ), '[]'::jsonb)
  INTO v_questions
  FROM public.test_questions q
  WHERE q.test_id = p_test_id;

  RETURN jsonb_build_object(
    'test', jsonb_build_object(
      'id', v_test.id,
      'title', v_test.title,
      'description', v_test.description,
      'category', v_test.category,
      'total_marks', v_test.total_marks,
      'duration_minutes', v_test.duration_minutes,
      'passing_marks', v_test.passing_marks,
      'show_results_immediately', v_test.show_results_immediately
    ),
    'questions', v_questions
  );
END;
$$;
REVOKE ALL ON FUNCTION public.get_test_for_student(uuid) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.get_test_for_student(uuid) TO authenticated;

-- Grades a student's submission on the server and records test_attempts
CREATE OR REPLACE FUNCTION public.submit_test_attempt(
  p_test_id uuid,
  p_answers jsonb,
  p_time_taken integer DEFAULT 0
)
RETURNS jsonb
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_test public.tests%ROWTYPE;
  v_score numeric(6,2) := 0;
  v_total numeric(6,2) := 0;
  v_pct numeric(5,2) := 0;
  v_attempt_id uuid;
  v_q record;
  v_chosen uuid;
  v_correct uuid;
  v_breakdown jsonb := '[]'::jsonb;
BEGIN
  IF auth.uid() IS NULL THEN
    RAISE EXCEPTION 'Authentication required' USING ERRCODE = '42501';
  END IF;

  SELECT * INTO v_test FROM public.tests WHERE id = p_test_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Test not found';
  END IF;

  IF NOT (
    public.is_admin()
    OR (v_test.batch_id IS NOT NULL AND public.teaches_batch(v_test.batch_id))
    OR (v_test.status <> 'draft' AND (
      (v_test.batch_id IS NOT NULL AND public.in_batch(v_test.batch_id))
      OR (v_test.course_id IS NOT NULL AND public.enrolled_in_course(v_test.course_id))
    ))
  ) THEN
    RAISE EXCEPTION 'You do not have access to this test' USING ERRCODE = '42501';
  END IF;

  FOR v_q IN
    SELECT * FROM public.test_questions WHERE test_id = p_test_id ORDER BY sort_order, id
  LOOP
    v_total := v_total + COALESCE(v_q.marks, 0);
    v_chosen := NULL;
    BEGIN
      IF p_answers ? (v_q.id::text) AND NULLIF(p_answers->>(v_q.id::text), '') IS NOT NULL THEN
        v_chosen := (p_answers->>(v_q.id::text))::uuid;
      END IF;
    EXCEPTION WHEN invalid_text_representation THEN
      v_chosen := NULL;
    END;

    SELECT o.id INTO v_correct
    FROM public.test_options o
    WHERE o.question_id = v_q.id AND o.is_correct = true
    ORDER BY o.sort_order, o.id
    LIMIT 1;

    IF v_chosen IS NOT NULL THEN
      IF v_chosen = v_correct THEN
        v_score := v_score + COALESCE(v_q.marks, 0);
      ELSE
        v_score := v_score - COALESCE(v_q.negative_marks, 0);
      END IF;
    END IF;

    IF v_test.show_results_immediately THEN
      v_breakdown := v_breakdown || jsonb_build_object(
        'question_id', v_q.id,
        'question_text', v_q.question_text,
        'chosen_option_id', v_chosen,
        'correct_option_id', v_correct,
        'is_correct', (v_chosen IS NOT NULL AND v_chosen = v_correct),
        'marks', v_q.marks,
        'negative_marks', v_q.negative_marks,
        'explanation', v_q.explanation
      );
    END IF;
  END LOOP;

  IF v_total <= 0 THEN
    v_total := COALESCE(v_test.total_marks, 100);
  END IF;
  v_pct := GREATEST(0, ROUND((v_score / NULLIF(v_total, 0)) * 100.0, 2));

  INSERT INTO public.test_attempts (
    student_id, test_id, submitted_at, score, total_marks, percentage, time_taken_seconds, is_submitted, answers_json
  )
  VALUES (
    auth.uid(), p_test_id, NOW(), v_score, v_total, v_pct, GREATEST(0, COALESCE(p_time_taken, 0)), true, COALESCE(p_answers, '{}'::jsonb)
  )
  RETURNING id INTO v_attempt_id;

  RETURN jsonb_build_object(
    'attempt_id', v_attempt_id,
    'score', v_score,
    'total_marks', v_total,
    'percentage', v_pct,
    'show_results_immediately', v_test.show_results_immediately,
    'breakdown', v_breakdown
  );
END;
$$;
REVOKE ALL ON FUNCTION public.submit_test_attempt(uuid, jsonb, integer) FROM PUBLIC;
GRANT EXECUTE ON FUNCTION public.submit_test_attempt(uuid, jsonb, integer) TO authenticated;

-- ---------------------------------------------------------------------
-- 6. Community Doubts & Replies
-- ---------------------------------------------------------------------
ALTER TABLE public.community_posts ADD COLUMN IF NOT EXISTS batch_id uuid REFERENCES public.batches(id) ON DELETE SET NULL;
ALTER TABLE public.community_posts ADD COLUMN IF NOT EXISTS subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS community_posts_created_idx ON public.community_posts (created_at DESC);

CREATE TABLE IF NOT EXISTS public.community_replies (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  post_id uuid NOT NULL REFERENCES public.community_posts(id) ON DELETE CASCADE,
  author_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  content text NOT NULL CHECK (char_length(content) BETWEEN 2 AND 4000),
  is_faculty_reply boolean NOT NULL DEFAULT false,
  created_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS community_replies_post_idx ON public.community_replies (post_id, created_at ASC);
ALTER TABLE public.community_posts ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.community_replies ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------
-- 7. Academic Calendar & Holidays
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.academic_events (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 160),
  description text,
  event_date date NOT NULL,
  end_date date,
  event_type text NOT NULL DEFAULT 'Event' CHECK (event_type IN ('Holiday', 'Exam', 'Special Class', 'Event', 'Emergency')),
  batch_id uuid REFERENCES public.batches(id) ON DELETE CASCADE,
  is_emergency boolean NOT NULL DEFAULT false,
  is_active boolean NOT NULL DEFAULT true,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS academic_events_date_idx ON public.academic_events (event_date ASC);
ALTER TABLE public.academic_events ENABLE ROW LEVEL SECURITY;

-- ---------------------------------------------------------------------
-- 8. Row Level Security Policies
-- ---------------------------------------------------------------------
-- Chapters
DROP POLICY IF EXISTS "Teachers manage chapters" ON public.chapters;
CREATE POLICY "Teachers manage chapters" ON public.chapters FOR ALL TO authenticated
  USING (public.is_teacher()) WITH CHECK (public.is_teacher());

-- Lessons (Recorded Lectures)
DROP POLICY IF EXISTS "Teachers manage own lessons" ON public.lessons;
CREATE POLICY "Teachers manage own lessons" ON public.lessons FOR ALL TO authenticated
  USING (public.is_teacher() AND ((batch_id IS NOT NULL AND public.teaches_batch(batch_id)) OR uploaded_by = auth.uid() OR teacher_id = auth.uid()))
  WITH CHECK (public.is_teacher() AND ((batch_id IS NOT NULL AND public.teaches_batch(batch_id)) OR uploaded_by = auth.uid()));

DROP POLICY IF EXISTS "Students view enrolled lessons" ON public.lessons;
CREATE POLICY "Students view enrolled lessons" ON public.lessons FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR (public.is_teacher() AND ((batch_id IS NOT NULL AND public.teaches_batch(batch_id)) OR uploaded_by = auth.uid() OR teacher_id = auth.uid()))
    OR (is_published AND (
      is_free_preview
      OR (batch_id IS NOT NULL AND public.in_batch(batch_id))
      OR (course_id IS NOT NULL AND public.enrolled_in_course(course_id))
      OR EXISTS (
        SELECT 1 FROM public.chapters c
        JOIN public.course_subjects cs ON cs.subject_id = c.subject_id
        WHERE c.id = lessons.chapter_id AND public.enrolled_in_course(cs.course_id)
      )
    ))
  );

-- Live Classes
DROP POLICY IF EXISTS "Teachers manage own live classes" ON public.live_classes;
CREATE POLICY "Teachers manage own live classes" ON public.live_classes FOR ALL TO authenticated
  USING (public.is_teacher() AND ((batch_id IS NOT NULL AND public.teaches_batch(batch_id)) OR teacher_id = auth.uid() OR created_by = auth.uid()))
  WITH CHECK (public.is_teacher() AND ((batch_id IS NOT NULL AND public.teaches_batch(batch_id)) OR created_by = auth.uid()));

DROP POLICY IF EXISTS "Members read live classes" ON public.live_classes;
CREATE POLICY "Members read live classes" ON public.live_classes FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR (batch_id IS NOT NULL AND public.in_batch(batch_id))
    OR (course_id IS NOT NULL AND public.enrolled_in_course(course_id))
    OR (batch_id IS NOT NULL AND public.teaches_batch(batch_id))
    OR teacher_id = auth.uid()
  );

-- Bookmarks
DROP POLICY IF EXISTS "Students manage own bookmarks" ON public.student_bookmarks;
CREATE POLICY "Students manage own bookmarks" ON public.student_bookmarks FOR ALL TO authenticated
  USING (student_id = auth.uid()) WITH CHECK (student_id = auth.uid());

-- Tests & Questions
DROP POLICY IF EXISTS "Teachers manage own batch tests" ON public.tests;
CREATE POLICY "Teachers manage own batch tests" ON public.tests FOR ALL TO authenticated
  USING (public.is_teacher() AND ((batch_id IS NOT NULL AND public.teaches_batch(batch_id)) OR created_by = auth.uid()))
  WITH CHECK (public.is_teacher() AND ((batch_id IS NOT NULL AND public.teaches_batch(batch_id)) OR created_by = auth.uid()));

DROP POLICY IF EXISTS "Students read tests of their courses" ON public.tests;
CREATE POLICY "Students read tests of their courses" ON public.tests FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR (public.is_teacher() AND ((batch_id IS NOT NULL AND public.teaches_batch(batch_id)) OR created_by = auth.uid()))
    OR (status <> 'draft' AND (
      (batch_id IS NOT NULL AND public.in_batch(batch_id))
      OR (course_id IS NOT NULL AND public.enrolled_in_course(course_id))
    ))
  );

DROP POLICY IF EXISTS "Teachers manage questions for own tests" ON public.test_questions;
CREATE POLICY "Teachers manage questions for own tests" ON public.test_questions FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.tests t
    WHERE t.id = test_questions.test_id
      AND (public.is_admin() OR (public.is_teacher() AND ((t.batch_id IS NOT NULL AND public.teaches_batch(t.batch_id)) OR t.created_by = auth.uid())))
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.tests t
    WHERE t.id = test_questions.test_id
      AND (public.is_admin() OR (public.is_teacher() AND ((t.batch_id IS NOT NULL AND public.teaches_batch(t.batch_id)) OR t.created_by = auth.uid())))
  ));

DROP POLICY IF EXISTS "Teachers manage options for own tests" ON public.test_options;
CREATE POLICY "Teachers manage options for own tests" ON public.test_options FOR ALL TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.test_questions q
    JOIN public.tests t ON t.id = q.test_id
    WHERE q.id = test_options.question_id
      AND (public.is_admin() OR (public.is_teacher() AND ((t.batch_id IS NOT NULL AND public.teaches_batch(t.batch_id)) OR t.created_by = auth.uid())))
  ))
  WITH CHECK (EXISTS (
    SELECT 1 FROM public.test_questions q
    JOIN public.tests t ON t.id = q.test_id
    WHERE q.id = test_options.question_id
      AND (public.is_admin() OR (public.is_teacher() AND ((t.batch_id IS NOT NULL AND public.teaches_batch(t.batch_id)) OR t.created_by = auth.uid())))
  ));

DROP POLICY IF EXISTS "Teachers read attempts in own batches" ON public.test_attempts;
CREATE POLICY "Teachers read attempts in own batches" ON public.test_attempts FOR SELECT TO authenticated
  USING (EXISTS (
    SELECT 1 FROM public.tests t
    WHERE t.id = test_attempts.test_id
      AND (public.is_admin() OR (public.is_teacher() AND ((t.batch_id IS NOT NULL AND public.teaches_batch(t.batch_id)) OR t.created_by = auth.uid())))
  ));

-- Community Posts & Replies
DROP POLICY IF EXISTS "Members read community posts" ON public.community_posts;
CREATE POLICY "Members read community posts" ON public.community_posts FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR public.is_teacher()
    OR author_id = auth.uid()
    OR (batch_id IS NULL AND course_id IS NULL)
    OR (batch_id IS NOT NULL AND public.in_batch(batch_id))
    OR (course_id IS NOT NULL AND public.enrolled_in_course(course_id))
  );

DROP POLICY IF EXISTS "Members create community posts" ON public.community_posts;
CREATE POLICY "Members create community posts" ON public.community_posts FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid());

DROP POLICY IF EXISTS "Authors and staff update community posts" ON public.community_posts;
CREATE POLICY "Authors and staff update community posts" ON public.community_posts FOR UPDATE TO authenticated
  USING (author_id = auth.uid() OR public.is_admin() OR public.is_teacher())
  WITH CHECK (author_id = auth.uid() OR public.is_admin() OR public.is_teacher());

DROP POLICY IF EXISTS "Authors and admins delete community posts" ON public.community_posts;
CREATE POLICY "Authors and admins delete community posts" ON public.community_posts FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR public.is_admin());

DROP POLICY IF EXISTS "Members read community replies" ON public.community_replies;
CREATE POLICY "Members read community replies" ON public.community_replies FOR SELECT TO authenticated
  USING (EXISTS (SELECT 1 FROM public.community_posts p WHERE p.id = community_replies.post_id));

DROP POLICY IF EXISTS "Members create community replies" ON public.community_replies;
CREATE POLICY "Members create community replies" ON public.community_replies FOR INSERT TO authenticated
  WITH CHECK (author_id = auth.uid() AND (NOT is_faculty_reply OR public.is_admin() OR public.is_teacher()));

DROP POLICY IF EXISTS "Authors and admins delete community replies" ON public.community_replies;
CREATE POLICY "Authors and admins delete community replies" ON public.community_replies FOR DELETE TO authenticated
  USING (author_id = auth.uid() OR public.is_admin());

-- Academic Events
DROP POLICY IF EXISTS "Admins manage academic events" ON public.academic_events;
CREATE POLICY "Admins manage academic events" ON public.academic_events FOR ALL TO authenticated
  USING (public.is_admin()) WITH CHECK (public.is_admin());

DROP POLICY IF EXISTS "Teachers manage batch events" ON public.academic_events;
CREATE POLICY "Teachers manage batch events" ON public.academic_events FOR ALL TO authenticated
  USING (public.is_teacher() AND batch_id IS NOT NULL AND public.teaches_batch(batch_id))
  WITH CHECK (public.is_teacher() AND batch_id IS NOT NULL AND public.teaches_batch(batch_id));

DROP POLICY IF EXISTS "Members read academic events" ON public.academic_events;
CREATE POLICY "Members read academic events" ON public.academic_events FOR SELECT TO authenticated
  USING (
    public.is_admin()
    OR public.is_teacher()
    OR (is_active AND (batch_id IS NULL OR public.in_batch(batch_id)))
  );

-- ---------------------------------------------------------------------
-- 9. Storage: Allow video uploads in learning-materials (50 MB max)
-- ---------------------------------------------------------------------
UPDATE storage.buckets
SET
  file_size_limit = 52428800,
  allowed_mime_types = ARRAY[
    'application/pdf','image/png','image/jpeg','image/webp',
    'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    'application/vnd.openxmlformats-officedocument.presentationml.presentation',
    'application/msword','application/vnd.ms-powerpoint','text/plain',
    'video/mp4','video/webm','video/quicktime'
  ]
WHERE id = 'learning-materials';

DROP POLICY IF EXISTS "Read permitted learning files" ON storage.objects;
CREATE POLICY "Read permitted learning files" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'learning-materials' AND (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.study_materials m WHERE m.storage_path = storage.objects.name)
    OR EXISTS (SELECT 1 FROM public.lessons l WHERE l.storage_path = storage.objects.name)
    OR EXISTS (SELECT 1 FROM public.assignments a WHERE a.attachment_path = storage.objects.name)
    OR ((storage.foldername(name))[1] = 'submissions' AND (storage.foldername(name))[2] = auth.uid()::text)
    OR EXISTS (SELECT 1 FROM public.assignment_submissions s WHERE s.file_path = storage.objects.name)
  ));

-- ---------------------------------------------------------------------
-- 10. Realtime publication
-- ---------------------------------------------------------------------
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['live_classes','lessons','study_materials','academic_events','community_posts','community_replies'] LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
    END;
  END LOOP;
END $$;

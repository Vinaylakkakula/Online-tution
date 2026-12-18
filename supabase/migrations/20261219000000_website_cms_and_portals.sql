-- =====================================================================
-- DeepSiddhi Foundation: Website CMS, teacher/student portals, security
-- Apply after:
--   20261102000000_deepsiddhi_schema.sql
--   20261218000000_client_readiness_attendance_auth.sql
--
-- Summary
--   * Website CMS: site_content (published singleton documents), cms_drafts,
--     content_versions, media_assets and CMS collections (courses, subjects,
--     pricing_plans, testimonials, achievements, faqs, team_members).
--   * Public visitors can read ONLY published content. Only active admins
--     can write CMS data. Drafts and version history are admin-only.
--   * contact_submissions: public form inserts, admin-only reading.
--   * Portal tables: timetable_entries, assignments, assignment_submissions,
--     exam_results, fee_records; teacher assignment on batches.
--   * RLS enabled on every public table (several were previously open).
--   * Storage buckets: site-media (public read, admin write) and
--     learning-materials (private, RLS-controlled).
--   * Removes the free-trial model from the database (no trial tables existed;
--     legacy enquiry/demo data is not touched).
-- The script is idempotent: it can be re-run safely.
-- =====================================================================

-- ---------------------------------------------------------------------
-- 0. Shared helpers
-- ---------------------------------------------------------------------
DO $$ BEGIN
  CREATE TYPE public.cms_status AS ENUM ('draft', 'published', 'archived');
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

CREATE OR REPLACE FUNCTION public.set_updated_at()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;

CREATE OR REPLACE FUNCTION public.is_teacher()
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role = 'faculty' AND is_active = true
  );
$$;

-- ---------------------------------------------------------------------
-- 1. Profiles: protect privileged columns
-- ---------------------------------------------------------------------
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS guardian_name text;
ALTER TABLE public.profiles ADD COLUMN IF NOT EXISTS guardian_phone text;

-- SECURITY INVOKER on purpose: current_user must be the caller's role.
CREATE OR REPLACE FUNCTION public.protect_profile_privileged_columns()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
BEGIN
  IF (NEW.role IS DISTINCT FROM OLD.role OR NEW.is_active IS DISTINCT FROM OLD.is_active)
     AND current_user IN ('anon', 'authenticated')
     AND NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can change a role or account status'
      USING ERRCODE = '42501';
  END IF;
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS profiles_protect_privileged ON public.profiles;
CREATE TRIGGER profiles_protect_privileged
  BEFORE UPDATE ON public.profiles
  FOR EACH ROW EXECUTE PROCEDURE public.protect_profile_privileged_columns();

-- Email OTP sign-up: keep the safe default (always 'student'), accept only school classes.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, phone, role, class_level, guardian_name, guardian_phone)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, NULLIF(NEW.raw_user_meta_data->>'email', '')),
    COALESCE(NULLIF(left(NEW.raw_user_meta_data->>'full_name', 120), ''), split_part(COALESCE(NEW.email, 'Student'), '@', 1)),
    COALESCE(NEW.phone, NULLIF(left(NEW.raw_user_meta_data->>'phone', 20), '')),
    'student',
    CASE WHEN NEW.raw_user_meta_data->>'class_level' IN ('Class 6','Class 7','Class 8','Class 9','Class 10')
         THEN (NEW.raw_user_meta_data->>'class_level')::public.class_level ELSE NULL END,
    NULLIF(left(NEW.raw_user_meta_data->>'guardian_name', 120), ''),
    NULLIF(left(NEW.raw_user_meta_data->>'guardian_phone', 20), '')
  )
  ON CONFLICT (id) DO UPDATE SET email = COALESCE(EXCLUDED.email, public.profiles.email);
  RETURN NEW;
END;
$$;

-- Limited, safe directory of staff names (used for timetables and class pages).
CREATE OR REPLACE VIEW public.staff_directory AS
  SELECT id, full_name, avatar_url, role
  FROM public.profiles
  WHERE role IN ('faculty', 'admin', 'super_admin') AND is_active = true;
REVOKE ALL ON public.staff_directory FROM anon;
GRANT SELECT ON public.staff_directory TO authenticated;

-- ---------------------------------------------------------------------
-- 2. CMS core: published documents, drafts, versions, media
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.site_content (
  key text PRIMARY KEY CHECK (key IN ('website_settings','homepage','navigation','about','contact','footer','seo')),
  data jsonb NOT NULL DEFAULT '{}'::jsonb CHECK (jsonb_typeof(data) = 'object'),
  published_at timestamptz NOT NULL DEFAULT NOW(),
  published_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT NOW()
);
COMMENT ON TABLE public.site_content IS 'Published website documents (one row per page/area). Public read; admin write. Drafts live in cms_drafts.';

CREATE TABLE IF NOT EXISTS public.cms_drafts (
  entity_type text NOT NULL CHECK (entity_type IN ('document','courses','subjects','pricing_plans','testimonials','achievements','faqs','team_members')),
  entity_id text NOT NULL,
  data jsonb NOT NULL CHECK (jsonb_typeof(data) = 'object'),
  updated_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  PRIMARY KEY (entity_type, entity_id)
);
COMMENT ON TABLE public.cms_drafts IS 'Unpublished edits. Admin only. Never read by the public site (except in admin preview).';

CREATE TABLE IF NOT EXISTS public.content_versions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  entity_type text NOT NULL,
  entity_id text NOT NULL,
  version_no integer NOT NULL,
  action text NOT NULL CHECK (action IN ('publish','unpublish','archive','restore','delete')),
  data jsonb NOT NULL,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  UNIQUE (entity_type, entity_id, version_no)
);
CREATE INDEX IF NOT EXISTS content_versions_entity_idx ON public.content_versions (entity_type, entity_id, created_at DESC);

CREATE TABLE IF NOT EXISTS public.media_assets (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  bucket text NOT NULL DEFAULT 'site-media',
  path text NOT NULL,
  public_url text NOT NULL,
  alt_text text,
  mime_type text,
  size_bytes bigint,
  uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  UNIQUE (bucket, path)
);
CREATE INDEX IF NOT EXISTS media_assets_created_idx ON public.media_assets (created_at DESC);

-- ---------------------------------------------------------------------
-- 3. CMS collections
-- ---------------------------------------------------------------------
-- 3a. Courses (existing table, extended)
ALTER TABLE public.courses ALTER COLUMN category SET DEFAULT 'Foundation';
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS status public.cms_status NOT NULL DEFAULT 'draft';
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS sort_order integer NOT NULL DEFAULT 0;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS duration_label text;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS fee_period text NOT NULL DEFAULT 'month';
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS highlights text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS image_alt text;
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS published_at timestamptz;
DO $$ BEGIN
  ALTER TABLE public.courses ADD CONSTRAINT courses_fee_period_chk CHECK (fee_period IN ('month','quarter','year','course'));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;
DO $$ BEGIN
  ALTER TABLE public.courses ADD CONSTRAINT courses_price_chk CHECK (price >= 0 AND (discounted_price IS NULL OR (discounted_price >= 0 AND discounted_price <= price)));
EXCEPTION WHEN duplicate_object THEN NULL; END $$;

-- Carry over the old boolean once, then keep it in sync for legacy readers.
UPDATE public.courses SET status = 'published', published_at = COALESCE(published_at, updated_at)
WHERE is_published = true AND status = 'draft' AND published_at IS NULL;

-- The previous seed.sql inserted three sample competitive-exam courses with invented
-- prices and lesson counts. They do not match the Class 6-10 offering, so archive them
-- (only these exact sample rows; nothing else is changed).
UPDATE public.courses SET status = 'archived'
WHERE id IN ('a1111111-1111-1111-1111-111111111111','b2222222-2222-2222-2222-222222222222','c3333333-3333-3333-3333-333333333333')
  AND slug IN ('iit-jee-comprehensive-mastery','physics-olympiad-advanced-sprint','ntse-aptitude-mastery');

CREATE OR REPLACE FUNCTION public.sync_course_is_published()
RETURNS trigger LANGUAGE plpgsql AS $$
BEGIN
  NEW.is_published = (NEW.status = 'published');
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS courses_sync_published ON public.courses;
CREATE TRIGGER courses_sync_published
  BEFORE INSERT OR UPDATE ON public.courses
  FOR EACH ROW EXECUTE PROCEDURE public.sync_course_is_published();
CREATE INDEX IF NOT EXISTS courses_status_sort_idx ON public.courses (status, sort_order);

-- 3b. Subjects become a site-wide catalogue (linked to courses through course_subjects)
ALTER TABLE public.subjects ALTER COLUMN course_id DROP NOT NULL;
ALTER TABLE public.subjects ADD COLUMN IF NOT EXISTS slug text;
ALTER TABLE public.subjects ADD COLUMN IF NOT EXISTS icon text NOT NULL DEFAULT 'book';
ALTER TABLE public.subjects ADD COLUMN IF NOT EXISTS image_url text;
ALTER TABLE public.subjects ADD COLUMN IF NOT EXISTS colour text NOT NULL DEFAULT 'blue';
ALTER TABLE public.subjects ADD COLUMN IF NOT EXISTS class_levels text[] NOT NULL DEFAULT '{}';
ALTER TABLE public.subjects ADD COLUMN IF NOT EXISTS status public.cms_status NOT NULL DEFAULT 'draft';
ALTER TABLE public.subjects ADD COLUMN IF NOT EXISTS show_on_homepage boolean NOT NULL DEFAULT true;
ALTER TABLE public.subjects ADD COLUMN IF NOT EXISTS published_at timestamptz;
ALTER TABLE public.subjects ADD COLUMN IF NOT EXISTS updated_at timestamptz NOT NULL DEFAULT NOW();
UPDATE public.subjects SET slug = lower(regexp_replace(title, '[^a-zA-Z0-9]+', '-', 'g')) || '-' || left(id::text, 6) WHERE slug IS NULL;
CREATE UNIQUE INDEX IF NOT EXISTS subjects_slug_uidx ON public.subjects (slug);
CREATE INDEX IF NOT EXISTS subjects_status_sort_idx ON public.subjects (status, sort_order);
DROP TRIGGER IF EXISTS subjects_set_updated_at ON public.subjects;
CREATE TRIGGER subjects_set_updated_at BEFORE UPDATE ON public.subjects FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.course_subjects (
  course_id uuid NOT NULL REFERENCES public.courses(id) ON DELETE CASCADE,
  subject_id uuid NOT NULL REFERENCES public.subjects(id) ON DELETE CASCADE,
  sort_order integer NOT NULL DEFAULT 0,
  PRIMARY KEY (course_id, subject_id)
);
INSERT INTO public.course_subjects (course_id, subject_id)
  SELECT course_id, id FROM public.subjects WHERE course_id IS NOT NULL
ON CONFLICT DO NOTHING;
CREATE INDEX IF NOT EXISTS course_subjects_subject_idx ON public.course_subjects (subject_id);

-- The course editor stores subject links on the course row (so they follow draft/publish);
-- course_subjects is kept in step automatically for the rest of the LMS.
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS subject_ids uuid[] NOT NULL DEFAULT '{}';
CREATE OR REPLACE FUNCTION public.sync_course_subjects()
RETURNS trigger LANGUAGE plpgsql SET search_path = public AS $$
BEGIN
  IF TG_OP = 'INSERT' OR NEW.subject_ids IS DISTINCT FROM OLD.subject_ids THEN
    DELETE FROM public.course_subjects WHERE course_id = NEW.id AND NOT (subject_id = ANY (NEW.subject_ids));
    INSERT INTO public.course_subjects (course_id, subject_id, sort_order)
      SELECT NEW.id, s.id, s.ord::integer
      FROM unnest(NEW.subject_ids) WITH ORDINALITY AS s(id, ord)
      WHERE EXISTS (SELECT 1 FROM public.subjects x WHERE x.id = s.id)
    ON CONFLICT (course_id, subject_id) DO UPDATE SET sort_order = EXCLUDED.sort_order;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS courses_sync_subjects ON public.courses;
CREATE TRIGGER courses_sync_subjects
  AFTER INSERT OR UPDATE OF subject_ids ON public.courses
  FOR EACH ROW EXECUTE PROCEDURE public.sync_course_subjects();

-- 3c. Pricing plans
CREATE TABLE IF NOT EXISTS public.pricing_plans (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL CHECK (char_length(name) BETWEEN 2 AND 120),
  description text,
  course_id uuid REFERENCES public.courses(id) ON DELETE SET NULL,
  class_levels text[] NOT NULL DEFAULT '{}',
  price numeric(10,2) NOT NULL DEFAULT 0 CHECK (price >= 0),
  currency text NOT NULL DEFAULT 'INR',
  billing_period text NOT NULL DEFAULT 'month' CHECK (billing_period IN ('month','quarter','half_year','year','course','one_time')),
  validity_label text,
  discount_type text NOT NULL DEFAULT 'none' CHECK (discount_type IN ('none','percent','amount')),
  discount_value numeric(10,2) NOT NULL DEFAULT 0 CHECK (discount_value >= 0),
  discount_label text,
  discount_starts_on date,
  discount_ends_on date,
  features text[] NOT NULL DEFAULT '{}',
  cta_label text NOT NULL DEFAULT 'Enroll now',
  cta_href text NOT NULL DEFAULT '/register',
  is_featured boolean NOT NULL DEFAULT false,
  status public.cms_status NOT NULL DEFAULT 'draft',
  sort_order integer NOT NULL DEFAULT 0,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  CHECK (discount_type <> 'percent' OR discount_value <= 100),
  CHECK (discount_type <> 'amount' OR discount_value <= price),
  CHECK (discount_ends_on IS NULL OR discount_starts_on IS NULL OR discount_ends_on >= discount_starts_on)
);
CREATE INDEX IF NOT EXISTS pricing_plans_status_sort_idx ON public.pricing_plans (status, sort_order);
DROP TRIGGER IF EXISTS pricing_plans_set_updated_at ON public.pricing_plans;
CREATE TRIGGER pricing_plans_set_updated_at BEFORE UPDATE ON public.pricing_plans FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

-- 3d. Testimonials (must be approved; photo only with consent)
CREATE TABLE IF NOT EXISTS public.testimonials (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  author_name text NOT NULL CHECK (char_length(author_name) BETWEEN 2 AND 120),
  author_role text,
  quote text NOT NULL CHECK (char_length(quote) BETWEEN 10 AND 1200),
  rating smallint CHECK (rating BETWEEN 1 AND 5),
  photo_url text,
  photo_consent boolean NOT NULL DEFAULT false,
  is_approved boolean NOT NULL DEFAULT false,
  show_on_homepage boolean NOT NULL DEFAULT true,
  status public.cms_status NOT NULL DEFAULT 'draft',
  sort_order integer NOT NULL DEFAULT 0,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  CHECK (photo_url IS NULL OR photo_consent = true)
);
DROP TRIGGER IF EXISTS testimonials_set_updated_at ON public.testimonials;
CREATE TRIGGER testimonials_set_updated_at BEFORE UPDATE ON public.testimonials FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

-- 3e. Achievements
CREATE TABLE IF NOT EXISTS public.achievements (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 160),
  description text,
  student_name text,
  class_level text,
  achieved_on date,
  image_url text,
  image_consent boolean NOT NULL DEFAULT false,
  show_on_homepage boolean NOT NULL DEFAULT true,
  status public.cms_status NOT NULL DEFAULT 'draft',
  sort_order integer NOT NULL DEFAULT 0,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  CHECK (image_url IS NULL OR image_consent = true)
);
DROP TRIGGER IF EXISTS achievements_set_updated_at ON public.achievements;
CREATE TRIGGER achievements_set_updated_at BEFORE UPDATE ON public.achievements FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

-- 3f. FAQs
CREATE TABLE IF NOT EXISTS public.faqs (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  question text NOT NULL CHECK (char_length(question) BETWEEN 5 AND 300),
  answer text NOT NULL CHECK (char_length(answer) BETWEEN 2 AND 3000),
  category text NOT NULL DEFAULT 'General',
  show_on_homepage boolean NOT NULL DEFAULT true,
  status public.cms_status NOT NULL DEFAULT 'draft',
  sort_order integer NOT NULL DEFAULT 0,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS faqs_question_uidx ON public.faqs (question);
DROP TRIGGER IF EXISTS faqs_set_updated_at ON public.faqs;
CREATE TRIGGER faqs_set_updated_at BEFORE UPDATE ON public.faqs FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

-- 3g. Team / faculty shown on the website (independent of login accounts)
CREATE TABLE IF NOT EXISTS public.team_members (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 120),
  role_title text,
  qualification text,
  subjects text[] NOT NULL DEFAULT '{}',
  bio text,
  photo_url text,
  show_on_homepage boolean NOT NULL DEFAULT true,
  status public.cms_status NOT NULL DEFAULT 'draft',
  sort_order integer NOT NULL DEFAULT 0,
  published_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);
DROP TRIGGER IF EXISTS team_members_set_updated_at ON public.team_members;
CREATE TRIGGER team_members_set_updated_at BEFORE UPDATE ON public.team_members FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

-- ---------------------------------------------------------------------
-- 4. Contact form submissions
-- ---------------------------------------------------------------------
CREATE TABLE IF NOT EXISTS public.contact_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  full_name text NOT NULL CHECK (char_length(full_name) BETWEEN 2 AND 120),
  email text NOT NULL CHECK (char_length(email) <= 200 AND email ~* '^[^@\s]+@[^@\s]+\.[^@\s]+$'),
  phone text CHECK (phone IS NULL OR char_length(phone) <= 20),
  class_level text CHECK (class_level IS NULL OR char_length(class_level) <= 20),
  subject text CHECK (subject IS NULL OR char_length(subject) <= 160),
  message text NOT NULL CHECK (char_length(message) BETWEEN 5 AND 3000),
  source_page text CHECK (source_page IS NULL OR char_length(source_page) <= 200),
  status text NOT NULL DEFAULT 'new' CHECK (status IN ('new','in_progress','resolved','spam')),
  admin_notes text,
  handled_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  handled_at timestamptz,
  created_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS contact_submissions_status_idx ON public.contact_submissions (status, created_at DESC);

-- ---------------------------------------------------------------------
-- 5. Portal tables (teachers and students)
-- ---------------------------------------------------------------------
ALTER TABLE public.batches ADD COLUMN IF NOT EXISTS teacher_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.batches ADD COLUMN IF NOT EXISTS subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL;
ALTER TABLE public.batches ADD COLUMN IF NOT EXISTS class_level text;
ALTER TABLE public.batches ADD COLUMN IF NOT EXISTS description text;
CREATE INDEX IF NOT EXISTS batches_teacher_idx ON public.batches (teacher_id);
CREATE INDEX IF NOT EXISTS enrollments_batch_idx ON public.course_enrollments (batch_id) WHERE is_active;
CREATE INDEX IF NOT EXISTS enrollments_student_idx ON public.course_enrollments (student_id);

CREATE OR REPLACE FUNCTION public.teaches_batch(p_batch uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (SELECT 1 FROM public.batches b WHERE b.id = p_batch AND b.teacher_id = auth.uid())
     AND public.is_teacher();
$$;

CREATE OR REPLACE FUNCTION public.teaches_student(p_student uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.is_teacher() AND EXISTS (
    SELECT 1 FROM public.course_enrollments e
    JOIN public.batches b ON b.id = e.batch_id
    WHERE e.student_id = p_student AND e.is_active AND b.teacher_id = auth.uid()
  );
$$;

CREATE OR REPLACE FUNCTION public.in_batch(p_batch uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.course_enrollments e
    WHERE e.batch_id = p_batch AND e.student_id = auth.uid() AND e.is_active
  );
$$;

CREATE OR REPLACE FUNCTION public.enrolled_in_course(p_course uuid)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.course_enrollments e
    WHERE e.course_id = p_course AND e.student_id = auth.uid() AND e.is_active
  );
$$;

CREATE TABLE IF NOT EXISTS public.timetable_entries (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  teacher_id uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  day_of_week smallint NOT NULL CHECK (day_of_week BETWEEN 1 AND 7),
  start_time time NOT NULL,
  end_time time NOT NULL,
  meeting_url text,
  notes text,
  is_active boolean NOT NULL DEFAULT true,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  CHECK (end_time > start_time)
);
CREATE INDEX IF NOT EXISTS timetable_batch_idx ON public.timetable_entries (batch_id, day_of_week, start_time);

CREATE TABLE IF NOT EXISTS public.assignments (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  batch_id uuid NOT NULL REFERENCES public.batches(id) ON DELETE CASCADE,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 3 AND 200),
  instructions text,
  attachment_path text,
  due_at timestamptz,
  max_marks numeric(6,2) NOT NULL DEFAULT 10 CHECK (max_marks > 0),
  status text NOT NULL DEFAULT 'published' CHECK (status IN ('draft','published','closed')),
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE INDEX IF NOT EXISTS assignments_batch_idx ON public.assignments (batch_id, due_at);
DROP TRIGGER IF EXISTS assignments_set_updated_at ON public.assignments;
CREATE TRIGGER assignments_set_updated_at BEFORE UPDATE ON public.assignments FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

CREATE TABLE IF NOT EXISTS public.assignment_submissions (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  assignment_id uuid NOT NULL REFERENCES public.assignments(id) ON DELETE CASCADE,
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  answer_text text CHECK (answer_text IS NULL OR char_length(answer_text) <= 10000),
  file_path text,
  submitted_at timestamptz NOT NULL DEFAULT NOW(),
  marks numeric(6,2),
  feedback text,
  graded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  graded_at timestamptz,
  UNIQUE (assignment_id, student_id)
);
CREATE INDEX IF NOT EXISTS submissions_student_idx ON public.assignment_submissions (student_id);

-- Students may only change their answer, never their grade.
CREATE OR REPLACE FUNCTION public.protect_submission_grading()
RETURNS trigger LANGUAGE plpgsql SECURITY INVOKER SET search_path = public AS $$
DECLARE
  v_batch uuid;
BEGIN
  SELECT batch_id INTO v_batch FROM public.assignments WHERE id = NEW.assignment_id;
  IF current_user IN ('anon','authenticated') AND NOT (public.is_admin() OR public.teaches_batch(v_batch)) THEN
    IF TG_OP = 'INSERT' THEN
      NEW.marks := NULL; NEW.feedback := NULL; NEW.graded_by := NULL; NEW.graded_at := NULL;
    ELSIF NEW.marks IS DISTINCT FROM OLD.marks OR NEW.feedback IS DISTINCT FROM OLD.feedback
       OR NEW.graded_by IS DISTINCT FROM OLD.graded_by OR NEW.graded_at IS DISTINCT FROM OLD.graded_at THEN
      RAISE EXCEPTION 'Only teachers can grade submissions' USING ERRCODE = '42501';
    ELSIF OLD.graded_at IS NOT NULL THEN
      RAISE EXCEPTION 'This submission has already been graded' USING ERRCODE = '42501';
    END IF;
  END IF;
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS submissions_protect_grading ON public.assignment_submissions;
CREATE TRIGGER submissions_protect_grading
  BEFORE INSERT OR UPDATE ON public.assignment_submissions
  FOR EACH ROW EXECUTE PROCEDURE public.protect_submission_grading();

CREATE TABLE IF NOT EXISTS public.exam_results (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  batch_id uuid REFERENCES public.batches(id) ON DELETE SET NULL,
  subject_id uuid REFERENCES public.subjects(id) ON DELETE SET NULL,
  exam_name text NOT NULL CHECK (char_length(exam_name) BETWEEN 2 AND 160),
  exam_date date NOT NULL DEFAULT CURRENT_DATE,
  marks_obtained numeric(6,2) NOT NULL CHECK (marks_obtained >= 0),
  max_marks numeric(6,2) NOT NULL CHECK (max_marks > 0),
  remarks text,
  entered_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  CHECK (marks_obtained <= max_marks)
);
CREATE INDEX IF NOT EXISTS exam_results_student_idx ON public.exam_results (student_id, exam_date DESC);

CREATE TABLE IF NOT EXISTS public.fee_records (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id uuid NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  course_id uuid REFERENCES public.courses(id) ON DELETE SET NULL,
  pricing_plan_id uuid REFERENCES public.pricing_plans(id) ON DELETE SET NULL,
  title text NOT NULL CHECK (char_length(title) BETWEEN 2 AND 160),
  amount numeric(10,2) NOT NULL CHECK (amount >= 0),
  paid_amount numeric(10,2) NOT NULL DEFAULT 0 CHECK (paid_amount >= 0),
  due_date date,
  status text NOT NULL DEFAULT 'due' CHECK (status IN ('due','partially_paid','paid','waived')),
  paid_on date,
  payment_method text,
  reference text,
  notes text,
  created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at timestamptz NOT NULL DEFAULT NOW(),
  updated_at timestamptz NOT NULL DEFAULT NOW(),
  CHECK (paid_amount <= amount)
);
CREATE INDEX IF NOT EXISTS fee_records_student_idx ON public.fee_records (student_id, due_date);
DROP TRIGGER IF EXISTS fee_records_set_updated_at ON public.fee_records;
CREATE TRIGGER fee_records_set_updated_at BEFORE UPDATE ON public.fee_records FOR EACH ROW EXECUTE PROCEDURE public.set_updated_at();

ALTER TABLE public.study_materials ALTER COLUMN file_url DROP NOT NULL;
ALTER TABLE public.study_materials ALTER COLUMN course_id DROP NOT NULL;
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS batch_id uuid REFERENCES public.batches(id) ON DELETE CASCADE;
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS storage_path text;
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS external_url text;
ALTER TABLE public.study_materials ADD COLUMN IF NOT EXISTS uploaded_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
CREATE INDEX IF NOT EXISTS study_materials_batch_idx ON public.study_materials (batch_id);

ALTER TABLE public.announcements ADD COLUMN IF NOT EXISTS batch_id uuid REFERENCES public.batches(id) ON DELETE CASCADE;
ALTER TABLE public.announcements ADD COLUMN IF NOT EXISTS created_by uuid REFERENCES public.profiles(id) ON DELETE SET NULL;
ALTER TABLE public.announcements ADD COLUMN IF NOT EXISTS expires_at timestamptz;
DO $$ BEGIN
  ALTER TABLE public.announcements ADD CONSTRAINT announcements_audience_chk CHECK (target_audience IN ('all','students','teachers','batch'));
EXCEPTION WHEN duplicate_object THEN NULL; WHEN check_violation THEN
  RAISE NOTICE 'announcements contain other audience values; constraint not added';
END $$;

-- ---------------------------------------------------------------------
-- 6. Row Level Security
-- ---------------------------------------------------------------------
-- Enable RLS on every table in public (previously several were open to the anon key).
DO $$
DECLARE t record;
BEGIN
  FOR t IN SELECT tablename FROM pg_tables WHERE schemaname = 'public' LOOP
    EXECUTE format('ALTER TABLE public.%I ENABLE ROW LEVEL SECURITY', t.tablename);
  END LOOP;
END $$;

-- Helper to (re)create a policy idempotently.
CREATE OR REPLACE FUNCTION pg_temp.recreate_policy(p_table text, p_name text, p_sql text)
RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', p_name, p_table);
  EXECUTE p_sql;
END;
$$;

-- Old policies replaced below
DROP POLICY IF EXISTS "Public courses visible to all" ON public.courses;
DROP POLICY IF EXISTS "Admins full access to courses" ON public.courses;
DROP POLICY IF EXISTS "Students view enrolled lessons" ON public.lessons;
DROP POLICY IF EXISTS "Admins full access to enquiries" ON public.student_enquiries;
DROP POLICY IF EXISTS "Profiles visible to self and staff" ON public.profiles;
DROP POLICY IF EXISTS "Staff view attendance" ON public.attendance;
DROP POLICY IF EXISTS "Staff mark attendance" ON public.attendance;
DROP POLICY IF EXISTS "Staff update attendance" ON public.attendance;

-- 6a. CMS: published documents and collections are public; admins manage everything.
SELECT pg_temp.recreate_policy('site_content', 'Public reads published content',
  $p$CREATE POLICY "Public reads published content" ON public.site_content FOR SELECT TO anon, authenticated USING (true)$p$);
SELECT pg_temp.recreate_policy('site_content', 'Admins manage published content',
  $p$CREATE POLICY "Admins manage published content" ON public.site_content FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);

SELECT pg_temp.recreate_policy('cms_drafts', 'Admins manage drafts',
  $p$CREATE POLICY "Admins manage drafts" ON public.cms_drafts FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);
SELECT pg_temp.recreate_policy('content_versions', 'Admins read versions',
  $p$CREATE POLICY "Admins read versions" ON public.content_versions FOR SELECT TO authenticated USING (public.is_admin())$p$);
SELECT pg_temp.recreate_policy('content_versions', 'Admins add versions',
  $p$CREATE POLICY "Admins add versions" ON public.content_versions FOR INSERT TO authenticated WITH CHECK (public.is_admin())$p$);
SELECT pg_temp.recreate_policy('media_assets', 'Admins manage media',
  $p$CREATE POLICY "Admins manage media" ON public.media_assets FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);

DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['courses','subjects','pricing_plans','achievements','faqs','team_members'] LOOP
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'Public reads published rows', tbl);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR SELECT TO anon, authenticated USING (status = ''published'')', 'Public reads published rows', tbl);
    EXECUTE format('DROP POLICY IF EXISTS %I ON public.%I', 'Admins manage rows', tbl);
    EXECUTE format('CREATE POLICY %I ON public.%I FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())', 'Admins manage rows', tbl);
  END LOOP;
END $$;
-- Enrolled students and teachers can still see their own (even archived) course.
SELECT pg_temp.recreate_policy('courses', 'Members read their courses',
  $p$CREATE POLICY "Members read their courses" ON public.courses FOR SELECT TO authenticated
     USING (public.enrolled_in_course(id) OR EXISTS (SELECT 1 FROM public.batches b WHERE b.course_id = courses.id AND b.teacher_id = auth.uid()))$p$);
DROP POLICY IF EXISTS "Signed-in users read subjects" ON public.subjects;
SELECT pg_temp.recreate_policy('subjects', 'Teachers read all subjects',
  $p$CREATE POLICY "Teachers read all subjects" ON public.subjects FOR SELECT TO authenticated USING (public.is_faculty())$p$);

SELECT pg_temp.recreate_policy('testimonials', 'Public reads approved testimonials',
  $p$CREATE POLICY "Public reads approved testimonials" ON public.testimonials FOR SELECT TO anon, authenticated USING (status = 'published' AND is_approved = true)$p$);
SELECT pg_temp.recreate_policy('testimonials', 'Admins manage rows',
  $p$CREATE POLICY "Admins manage rows" ON public.testimonials FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);

SELECT pg_temp.recreate_policy('course_subjects', 'Public reads course subjects',
  $p$CREATE POLICY "Public reads course subjects" ON public.course_subjects FOR SELECT TO anon, authenticated USING (true)$p$);
SELECT pg_temp.recreate_policy('course_subjects', 'Admins manage course subjects',
  $p$CREATE POLICY "Admins manage course subjects" ON public.course_subjects FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);

-- 6b. Contact submissions: anyone can send; only admins read or update.
SELECT pg_temp.recreate_policy('contact_submissions', 'Anyone can submit the contact form',
  $p$CREATE POLICY "Anyone can submit the contact form" ON public.contact_submissions FOR INSERT TO anon, authenticated
     WITH CHECK (status = 'new' AND admin_notes IS NULL AND handled_by IS NULL AND handled_at IS NULL)$p$);
SELECT pg_temp.recreate_policy('contact_submissions', 'Admins manage submissions',
  $p$CREATE POLICY "Admins manage submissions" ON public.contact_submissions FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);
SELECT pg_temp.recreate_policy('student_enquiries', 'Admins manage legacy enquiries',
  $p$CREATE POLICY "Admins manage legacy enquiries" ON public.student_enquiries FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);

-- 6c. Profiles: self, admins, and teachers for students in their own batches.
SELECT pg_temp.recreate_policy('profiles', 'Profiles visible to self, admins and own teachers',
  $p$CREATE POLICY "Profiles visible to self, admins and own teachers" ON public.profiles FOR SELECT TO authenticated
     USING (id = auth.uid() OR public.is_admin() OR public.teaches_student(id))$p$);

-- 6d. Batches, enrollments, timetable
SELECT pg_temp.recreate_policy('batches', 'Admins manage batches',
  $p$CREATE POLICY "Admins manage batches" ON public.batches FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);
SELECT pg_temp.recreate_policy('batches', 'Teachers and students read their batches',
  $p$CREATE POLICY "Teachers and students read their batches" ON public.batches FOR SELECT TO authenticated
     USING (teacher_id = auth.uid() OR public.in_batch(id))$p$);
SELECT pg_temp.recreate_policy('course_enrollments', 'Teachers read enrollments in their batches',
  $p$CREATE POLICY "Teachers read enrollments in their batches" ON public.course_enrollments FOR SELECT TO authenticated
     USING (batch_id IS NOT NULL AND public.teaches_batch(batch_id))$p$);
SELECT pg_temp.recreate_policy('timetable_entries', 'Admins manage timetable',
  $p$CREATE POLICY "Admins manage timetable" ON public.timetable_entries FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);
SELECT pg_temp.recreate_policy('timetable_entries', 'Members read timetable',
  $p$CREATE POLICY "Members read timetable" ON public.timetable_entries FOR SELECT TO authenticated
     USING (public.teaches_batch(batch_id) OR teacher_id = auth.uid() OR public.in_batch(batch_id))$p$);

-- 6e. Attendance: admins, or the teacher of the student's batch.
SELECT pg_temp.recreate_policy('attendance', 'Staff view attendance',
  $p$CREATE POLICY "Staff view attendance" ON public.attendance FOR SELECT TO authenticated
     USING (public.is_admin() OR public.teaches_student(student_id))$p$);
SELECT pg_temp.recreate_policy('attendance', 'Staff mark attendance',
  $p$CREATE POLICY "Staff mark attendance" ON public.attendance FOR INSERT TO authenticated
     WITH CHECK ((public.is_admin() OR public.teaches_student(student_id)) AND marked_by = auth.uid())$p$);
SELECT pg_temp.recreate_policy('attendance', 'Staff update attendance',
  $p$CREATE POLICY "Staff update attendance" ON public.attendance FOR UPDATE TO authenticated
     USING (public.is_admin() OR public.teaches_student(student_id))
     WITH CHECK ((public.is_admin() OR public.teaches_student(student_id)) AND marked_by = auth.uid())$p$);
SELECT pg_temp.recreate_policy('attendance', 'Admins delete attendance',
  $p$CREATE POLICY "Admins delete attendance" ON public.attendance FOR DELETE TO authenticated USING (public.is_admin())$p$);

-- 6f. Assignments and submissions
SELECT pg_temp.recreate_policy('assignments', 'Staff manage assignments',
  $p$CREATE POLICY "Staff manage assignments" ON public.assignments FOR ALL TO authenticated
     USING (public.is_admin() OR public.teaches_batch(batch_id))
     WITH CHECK (public.is_admin() OR public.teaches_batch(batch_id))$p$);
SELECT pg_temp.recreate_policy('assignments', 'Students read published assignments',
  $p$CREATE POLICY "Students read published assignments" ON public.assignments FOR SELECT TO authenticated
     USING (status <> 'draft' AND public.in_batch(batch_id))$p$);
SELECT pg_temp.recreate_policy('assignment_submissions', 'Students manage own submissions',
  $p$CREATE POLICY "Students manage own submissions" ON public.assignment_submissions FOR SELECT TO authenticated USING (student_id = auth.uid())$p$);
SELECT pg_temp.recreate_policy('assignment_submissions', 'Students submit',
  $p$CREATE POLICY "Students submit" ON public.assignment_submissions FOR INSERT TO authenticated
     WITH CHECK (student_id = auth.uid() AND EXISTS (
       SELECT 1 FROM public.assignments a WHERE a.id = assignment_id AND a.status = 'published' AND public.in_batch(a.batch_id)))$p$);
SELECT pg_temp.recreate_policy('assignment_submissions', 'Students update ungraded submission',
  $p$CREATE POLICY "Students update ungraded submission" ON public.assignment_submissions FOR UPDATE TO authenticated
     USING (student_id = auth.uid()) WITH CHECK (student_id = auth.uid())$p$);
SELECT pg_temp.recreate_policy('assignment_submissions', 'Staff read and grade submissions',
  $p$CREATE POLICY "Staff read and grade submissions" ON public.assignment_submissions FOR ALL TO authenticated
     USING (public.is_admin() OR EXISTS (SELECT 1 FROM public.assignments a WHERE a.id = assignment_id AND public.teaches_batch(a.batch_id)))
     WITH CHECK (public.is_admin() OR EXISTS (SELECT 1 FROM public.assignments a WHERE a.id = assignment_id AND public.teaches_batch(a.batch_id)))$p$);

-- 6g. Results, fees, materials, announcements, notifications
SELECT pg_temp.recreate_policy('exam_results', 'Students read own results',
  $p$CREATE POLICY "Students read own results" ON public.exam_results FOR SELECT TO authenticated USING (student_id = auth.uid())$p$);
SELECT pg_temp.recreate_policy('exam_results', 'Staff manage results',
  $p$CREATE POLICY "Staff manage results" ON public.exam_results FOR ALL TO authenticated
     USING (public.is_admin() OR public.teaches_student(student_id))
     WITH CHECK (public.is_admin() OR (public.teaches_student(student_id) AND (batch_id IS NULL OR public.teaches_batch(batch_id))))$p$);

SELECT pg_temp.recreate_policy('fee_records', 'Students read own fees',
  $p$CREATE POLICY "Students read own fees" ON public.fee_records FOR SELECT TO authenticated USING (student_id = auth.uid())$p$);
SELECT pg_temp.recreate_policy('fee_records', 'Admins manage fees',
  $p$CREATE POLICY "Admins manage fees" ON public.fee_records FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);
SELECT pg_temp.recreate_policy('payments', 'Students read own payments',
  $p$CREATE POLICY "Students read own payments" ON public.payments FOR SELECT TO authenticated USING (student_id = auth.uid())$p$);
SELECT pg_temp.recreate_policy('payments', 'Admins manage payments',
  $p$CREATE POLICY "Admins manage payments" ON public.payments FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);

SELECT pg_temp.recreate_policy('study_materials', 'Admins manage materials',
  $p$CREATE POLICY "Admins manage materials" ON public.study_materials FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);
SELECT pg_temp.recreate_policy('study_materials', 'Teachers manage own batch materials',
  $p$CREATE POLICY "Teachers manage own batch materials" ON public.study_materials FOR ALL TO authenticated
     USING (batch_id IS NOT NULL AND public.teaches_batch(batch_id))
     WITH CHECK (batch_id IS NOT NULL AND public.teaches_batch(batch_id) AND uploaded_by = auth.uid())$p$);
SELECT pg_temp.recreate_policy('study_materials', 'Students read their materials',
  $p$CREATE POLICY "Students read their materials" ON public.study_materials FOR SELECT TO authenticated
     USING (is_published AND ((batch_id IS NOT NULL AND public.in_batch(batch_id)) OR (batch_id IS NULL AND course_id IS NOT NULL AND public.enrolled_in_course(course_id))))$p$);

SELECT pg_temp.recreate_policy('announcements', 'Admins manage announcements',
  $p$CREATE POLICY "Admins manage announcements" ON public.announcements FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);
SELECT pg_temp.recreate_policy('announcements', 'Teachers post to own batches',
  $p$CREATE POLICY "Teachers post to own batches" ON public.announcements FOR ALL TO authenticated
     USING (target_audience = 'batch' AND public.teaches_batch(batch_id))
     WITH CHECK (target_audience = 'batch' AND public.teaches_batch(batch_id) AND created_by = auth.uid())$p$);
SELECT pg_temp.recreate_policy('announcements', 'Members read relevant announcements',
  $p$CREATE POLICY "Members read relevant announcements" ON public.announcements FOR SELECT TO authenticated
     USING (is_active AND (expires_at IS NULL OR expires_at > NOW()) AND (
       target_audience = 'all'
       OR (target_audience = 'students' AND public.current_profile_role() = 'student')
       OR (target_audience = 'teachers' AND public.is_teacher())
       OR (target_audience = 'batch' AND (public.in_batch(batch_id) OR public.teaches_batch(batch_id)))))$p$);

SELECT pg_temp.recreate_policy('notifications', 'Users read own notifications',
  $p$CREATE POLICY "Users read own notifications" ON public.notifications FOR SELECT TO authenticated USING (user_id = auth.uid())$p$);
SELECT pg_temp.recreate_policy('notifications', 'Users mark own notifications read',
  $p$CREATE POLICY "Users mark own notifications read" ON public.notifications FOR UPDATE TO authenticated USING (user_id = auth.uid()) WITH CHECK (user_id = auth.uid())$p$);
SELECT pg_temp.recreate_policy('notifications', 'Admins manage notifications',
  $p$CREATE POLICY "Admins manage notifications" ON public.notifications FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);

-- 6h. Remaining legacy LMS tables: admins manage; members read what they are enrolled in.
SELECT pg_temp.recreate_policy('faculty_profiles', 'Admins manage faculty profiles',
  $p$CREATE POLICY "Admins manage faculty profiles" ON public.faculty_profiles FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);
SELECT pg_temp.recreate_policy('faculty_profiles', 'Faculty read own profile',
  $p$CREATE POLICY "Faculty read own profile" ON public.faculty_profiles FOR SELECT TO authenticated USING (user_id = auth.uid())$p$);
SELECT pg_temp.recreate_policy('chapters', 'Admins manage chapters',
  $p$CREATE POLICY "Admins manage chapters" ON public.chapters FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);
SELECT pg_temp.recreate_policy('chapters', 'Signed-in users read chapters',
  $p$CREATE POLICY "Signed-in users read chapters" ON public.chapters FOR SELECT TO authenticated USING (true)$p$);
SELECT pg_temp.recreate_policy('lessons', 'Admins manage lessons',
  $p$CREATE POLICY "Admins manage lessons" ON public.lessons FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);
SELECT pg_temp.recreate_policy('lessons', 'Students view enrolled lessons',
  $p$CREATE POLICY "Students view enrolled lessons" ON public.lessons FOR SELECT TO authenticated
     USING (is_published AND (is_free_preview OR EXISTS (
       SELECT 1 FROM public.chapters c
       JOIN public.course_subjects cs ON cs.subject_id = c.subject_id
       WHERE c.id = lessons.chapter_id AND public.enrolled_in_course(cs.course_id))))$p$);
SELECT pg_temp.recreate_policy('live_classes', 'Admins manage live classes',
  $p$CREATE POLICY "Admins manage live classes" ON public.live_classes FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);
SELECT pg_temp.recreate_policy('live_classes', 'Members read live classes',
  $p$CREATE POLICY "Members read live classes" ON public.live_classes FOR SELECT TO authenticated
     USING (public.enrolled_in_course(course_id) OR (batch_id IS NOT NULL AND public.teaches_batch(batch_id)))$p$);
SELECT pg_temp.recreate_policy('tests', 'Admins manage tests',
  $p$CREATE POLICY "Admins manage tests" ON public.tests FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);
SELECT pg_temp.recreate_policy('tests', 'Students read tests of their courses',
  $p$CREATE POLICY "Students read tests of their courses" ON public.tests FOR SELECT TO authenticated
     USING (status <> 'draft' AND public.enrolled_in_course(course_id))$p$);
SELECT pg_temp.recreate_policy('test_questions', 'Admins manage questions',
  $p$CREATE POLICY "Admins manage questions" ON public.test_questions FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);
SELECT pg_temp.recreate_policy('test_options', 'Admins manage options',
  $p$CREATE POLICY "Admins manage options" ON public.test_options FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);
SELECT pg_temp.recreate_policy('test_attempts', 'Students read own attempts',
  $p$CREATE POLICY "Students read own attempts" ON public.test_attempts FOR SELECT TO authenticated USING (student_id = auth.uid())$p$);
SELECT pg_temp.recreate_policy('test_attempts', 'Admins manage attempts',
  $p$CREATE POLICY "Admins manage attempts" ON public.test_attempts FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);
SELECT pg_temp.recreate_policy('video_watch_history', 'Students manage own watch history',
  $p$CREATE POLICY "Students manage own watch history" ON public.video_watch_history FOR ALL TO authenticated USING (student_id = auth.uid()) WITH CHECK (student_id = auth.uid())$p$);
SELECT pg_temp.recreate_policy('community_posts', 'Admins manage community posts',
  $p$CREATE POLICY "Admins manage community posts" ON public.community_posts FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin())$p$);

-- ---------------------------------------------------------------------
-- 7. CMS publishing functions (run with the caller's rights; RLS still applies)
-- ---------------------------------------------------------------------
CREATE OR REPLACE FUNCTION public.cms_collection_tables()
RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
  SELECT ARRAY['courses','subjects','pricing_plans','testimonials','achievements','faqs','team_members'];
$$;

CREATE OR REPLACE FUNCTION public.cms_next_version(p_type text, p_id text)
RETURNS integer LANGUAGE sql STABLE AS $$
  SELECT COALESCE(MAX(version_no), 0) + 1 FROM public.content_versions WHERE entity_type = p_type AND entity_id = p_id;
$$;

-- Columns an editor may change on a collection row.
CREATE OR REPLACE FUNCTION public.cms_editable_columns(p_table text)
RETURNS text[] LANGUAGE sql STABLE AS $$
  SELECT COALESCE(array_agg(a.attname::text ORDER BY a.attnum), '{}')
  FROM pg_attribute a
  WHERE a.attrelid = ('public.' || quote_ident(p_table))::regclass
    AND a.attnum > 0 AND NOT a.attisdropped AND a.attgenerated = ''
    AND a.attname NOT IN ('id','created_at','updated_at','status','published_at','is_published');
$$;

-- Publish a document draft or a collection row (applying any pending draft).
CREATE OR REPLACE FUNCTION public.cms_publish(p_entity_type text, p_entity_id text)
RETURNS jsonb LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_draft jsonb;
  v_cols text[];
  v_set text;
  v_snapshot jsonb;
  v_count integer;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can publish website content' USING ERRCODE = '42501';
  END IF;

  SELECT data INTO v_draft FROM public.cms_drafts WHERE entity_type = p_entity_type AND entity_id = p_entity_id;

  IF p_entity_type = 'document' THEN
    IF v_draft IS NULL THEN
      RAISE EXCEPTION 'There are no draft changes to publish' USING ERRCODE = 'P0002';
    END IF;
    INSERT INTO public.site_content (key, data, published_at, published_by, updated_at)
    VALUES (p_entity_id, v_draft, NOW(), auth.uid(), NOW())
    ON CONFLICT (key) DO UPDATE SET data = EXCLUDED.data, published_at = NOW(), published_by = auth.uid(), updated_at = NOW();
    v_snapshot := v_draft;
  ELSIF p_entity_type = ANY (public.cms_collection_tables()) THEN
    v_cols := public.cms_editable_columns(p_entity_type);
    IF v_draft IS NOT NULL THEN
      -- Only keys that are real editable columns are applied; anything else is ignored.
      SELECT string_agg(format('%1$I = r.%1$I', c), ', ') INTO v_set
      FROM unnest(v_cols) c WHERE v_draft ? c;
    END IF;
    EXECUTE format(
      'UPDATE public.%1$I t SET %2$s status = ''published'', published_at = NOW() FROM jsonb_populate_record(NULL::public.%1$I, $1) r WHERE t.id = $2::uuid',
      p_entity_type, CASE WHEN v_set IS NULL THEN '' ELSE v_set || ',' END)
    USING COALESCE(v_draft, '{}'::jsonb), p_entity_id;
    GET DIAGNOSTICS v_count = ROW_COUNT;
    IF v_count = 0 THEN
      RAISE EXCEPTION 'Item not found' USING ERRCODE = 'P0002';
    END IF;
    EXECUTE format('SELECT to_jsonb(t) FROM public.%I t WHERE t.id = $1::uuid', p_entity_type) INTO v_snapshot USING p_entity_id;
  ELSE
    RAISE EXCEPTION 'Unknown content type: %', p_entity_type USING ERRCODE = '22023';
  END IF;

  DELETE FROM public.cms_drafts WHERE entity_type = p_entity_type AND entity_id = p_entity_id;
  INSERT INTO public.content_versions (entity_type, entity_id, version_no, action, data, created_by)
  VALUES (p_entity_type, p_entity_id, public.cms_next_version(p_entity_type, p_entity_id), 'publish', v_snapshot, auth.uid());
  RETURN v_snapshot;
END;
$$;

-- Take content off the public site (kept as a draft; nothing is deleted).
CREATE OR REPLACE FUNCTION public.cms_unpublish(p_entity_type text, p_entity_id text, p_archive boolean DEFAULT false)
RETURNS void LANGUAGE plpgsql SET search_path = public AS $$
DECLARE
  v_snapshot jsonb;
BEGIN
  IF NOT public.is_admin() THEN
    RAISE EXCEPTION 'Only administrators can unpublish website content' USING ERRCODE = '42501';
  END IF;
  IF p_entity_type = 'document' THEN
    SELECT data INTO v_snapshot FROM public.site_content WHERE key = p_entity_id;
    IF v_snapshot IS NULL THEN
      RAISE EXCEPTION 'This content is not published' USING ERRCODE = 'P0002';
    END IF;
    -- Keep the content editable: if there is no draft, the published copy becomes the draft.
    INSERT INTO public.cms_drafts (entity_type, entity_id, data, updated_by)
    VALUES ('document', p_entity_id, v_snapshot, auth.uid())
    ON CONFLICT (entity_type, entity_id) DO NOTHING;
    DELETE FROM public.site_content WHERE key = p_entity_id;
  ELSIF p_entity_type = ANY (public.cms_collection_tables()) THEN
    EXECUTE format('UPDATE public.%I t SET status = $1::public.cms_status WHERE t.id = $2::uuid RETURNING to_jsonb(t)', p_entity_type)
      INTO v_snapshot USING CASE WHEN p_archive THEN 'archived' ELSE 'draft' END, p_entity_id;
    IF v_snapshot IS NULL THEN
      RAISE EXCEPTION 'Item not found' USING ERRCODE = 'P0002';
    END IF;
  ELSE
    RAISE EXCEPTION 'Unknown content type: %', p_entity_type USING ERRCODE = '22023';
  END IF;
  INSERT INTO public.content_versions (entity_type, entity_id, version_no, action, data, created_by)
  VALUES (p_entity_type, p_entity_id, public.cms_next_version(p_entity_type, p_entity_id),
          CASE WHEN p_archive THEN 'archive' ELSE 'unpublish' END, v_snapshot, auth.uid());
END;
$$;

GRANT EXECUTE ON FUNCTION public.cms_publish(text, text) TO authenticated;
GRANT EXECUTE ON FUNCTION public.cms_unpublish(text, text, boolean) TO authenticated;
REVOKE EXECUTE ON FUNCTION public.cms_publish(text, text) FROM anon;
REVOKE EXECUTE ON FUNCTION public.cms_unpublish(text, text, boolean) FROM anon;

-- ---------------------------------------------------------------------
-- 8. Storage buckets and policies
-- ---------------------------------------------------------------------
INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('site-media', 'site-media', true, 5242880, ARRAY['image/png','image/jpeg','image/webp','image/gif','image/avif'])
ON CONFLICT (id) DO UPDATE SET public = true, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

INSERT INTO storage.buckets (id, name, public, file_size_limit, allowed_mime_types)
VALUES ('learning-materials', 'learning-materials', false, 20971520,
        ARRAY['application/pdf','image/png','image/jpeg','image/webp',
              'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
              'application/vnd.openxmlformats-officedocument.presentationml.presentation',
              'application/msword','application/vnd.ms-powerpoint','text/plain'])
ON CONFLICT (id) DO UPDATE SET public = false, file_size_limit = EXCLUDED.file_size_limit, allowed_mime_types = EXCLUDED.allowed_mime_types;

DROP POLICY IF EXISTS "Admins upload site media" ON storage.objects;
DROP POLICY IF EXISTS "Admins update site media" ON storage.objects;
DROP POLICY IF EXISTS "Admins delete site media" ON storage.objects;
DROP POLICY IF EXISTS "Admins list site media" ON storage.objects;
CREATE POLICY "Admins upload site media" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'site-media' AND public.is_admin());
CREATE POLICY "Admins update site media" ON storage.objects FOR UPDATE TO authenticated
  USING (bucket_id = 'site-media' AND public.is_admin()) WITH CHECK (bucket_id = 'site-media' AND public.is_admin());
CREATE POLICY "Admins delete site media" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'site-media' AND public.is_admin());
CREATE POLICY "Admins list site media" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'site-media' AND public.is_admin());

-- learning-materials layout:
--   materials/<batch_id>/<file>            uploaded by admins or the batch teacher
--   submissions/<student_id>/<file>        uploaded by the student
DROP POLICY IF EXISTS "Staff upload materials" ON storage.objects;
DROP POLICY IF EXISTS "Staff remove materials" ON storage.objects;
DROP POLICY IF EXISTS "Students upload own submissions" ON storage.objects;
DROP POLICY IF EXISTS "Read permitted learning files" ON storage.objects;
CREATE POLICY "Staff upload materials" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'learning-materials' AND (storage.foldername(name))[1] = 'materials'
              AND (public.is_admin() OR public.teaches_batch(((storage.foldername(name))[2])::uuid)));
CREATE POLICY "Staff remove materials" ON storage.objects FOR DELETE TO authenticated
  USING (bucket_id = 'learning-materials' AND (storage.foldername(name))[1] = 'materials'
         AND (public.is_admin() OR public.teaches_batch(((storage.foldername(name))[2])::uuid)));
CREATE POLICY "Students upload own submissions" ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (bucket_id = 'learning-materials' AND (storage.foldername(name))[1] = 'submissions'
              AND (storage.foldername(name))[2] = auth.uid()::text);
CREATE POLICY "Read permitted learning files" ON storage.objects FOR SELECT TO authenticated
  USING (bucket_id = 'learning-materials' AND (
    public.is_admin()
    OR EXISTS (SELECT 1 FROM public.study_materials m WHERE m.storage_path = storage.objects.name)
    OR EXISTS (SELECT 1 FROM public.assignments a WHERE a.attachment_path = storage.objects.name)
    OR ((storage.foldername(name))[1] = 'submissions' AND (storage.foldername(name))[2] = auth.uid()::text)
    OR EXISTS (SELECT 1 FROM public.assignment_submissions s WHERE s.file_path = storage.objects.name)
  ));

-- ---------------------------------------------------------------------
-- 9. Realtime (public site refreshes when content is published)
-- ---------------------------------------------------------------------
DO $$
DECLARE tbl text;
BEGIN
  FOREACH tbl IN ARRAY ARRAY['site_content','courses','subjects','pricing_plans','testimonials','achievements','faqs','team_members','announcements','assignments'] LOOP
    BEGIN
      EXECUTE format('ALTER PUBLICATION supabase_realtime ADD TABLE public.%I', tbl);
    EXCEPTION WHEN duplicate_object THEN NULL; WHEN undefined_object THEN NULL;
    END;
  END LOOP;
END $$;

-- ---------------------------------------------------------------------
-- 10. Starter content (published). Neutral wording, no statistics,
--     testimonials, achievements, prices or contact details are invented.
--     Review and edit everything from Admin > Website Management.
-- ---------------------------------------------------------------------
INSERT INTO public.site_content (key, data) VALUES
('website_settings', $j${
  "siteName": "DeepSiddhi Foundation",
  "tagline": "Online tuition for Classes 6 to 10",
  "logoUrl": "",
  "logoAlt": "DeepSiddhi Foundation logo"
}$j$::jsonb),
('navigation', $j${
  "items": [
    {"id": "home", "label": "Home", "href": "/", "enabled": true, "showOnMobile": true, "children": []},
    {"id": "courses", "label": "Courses", "href": "/courses", "enabled": true, "showOnMobile": true, "children": []},
    {"id": "subjects", "label": "Subjects", "href": "/subjects", "enabled": true, "showOnMobile": true, "children": []},
    {"id": "pricing", "label": "Pricing", "href": "/pricing", "enabled": true, "showOnMobile": true, "children": []},
    {"id": "about", "label": "About Us", "href": "/about", "enabled": true, "showOnMobile": true, "children": []},
    {"id": "contact", "label": "Contact Us", "href": "/contact", "enabled": true, "showOnMobile": true, "children": []}
  ],
  "signIn": {"label": "Sign In", "href": "/login", "enabled": true},
  "register": {"label": "Student Registration", "href": "/register", "enabled": true}
}$j$::jsonb),
('homepage', $j${
  "hero": {
    "eyebrow": "Online tuition for Classes 6 to 10",
    "heading": "Learning that makes",
    "highlight": "every concept click",
    "subtitle": "Live online classes in Mathematics, Science, English and Social Studies.",
    "description": "Clear explanations, regular practice and steady guidance, so students build confidence one chapter at a time and parents can follow their progress.",
    "imageUrl": "",
    "imageAlt": "Students learning together online",
    "primaryCta": {"label": "Enroll now", "href": "/register"},
    "secondaryCta": {"label": "Explore courses", "href": "/courses"},
    "trustIndicators": [
      {"icon": "graduation", "label": "Classes 6 to 10"},
      {"icon": "video", "label": "Live online classes"},
      {"icon": "users", "label": "Parent progress updates"}
    ]
  },
  "stats": [],
  "classes": [
    {"level": "Class 6", "tagline": "Build strong basics"},
    {"level": "Class 7", "tagline": "Grow curiosity and skills"},
    {"level": "Class 8", "tagline": "Strengthen core concepts"},
    {"level": "Class 9", "tagline": "Prepare for board-level depth"},
    {"level": "Class 10", "tagline": "Board exam readiness"}
  ],
  "whyChoose": [
    {"icon": "lightbulb", "title": "Concepts before shortcuts", "description": "Every topic starts with the idea behind it, explained in simple language with everyday examples."},
    {"icon": "target", "title": "Regular practice", "description": "Assignments after lessons help students apply what they learned and spot gaps early."},
    {"icon": "users", "title": "Personal attention", "description": "Teachers track attendance, assignments and results for each student in their batch."},
    {"icon": "shield", "title": "Clear updates for parents", "description": "Students and parents can see attendance, assignments, results and fee status in one place."}
  ],
  "howItWorks": [
    {"title": "Register", "description": "Create a student account with your email address. We verify it with a one-time code."},
    {"title": "Choose a course", "description": "Pick your class and subjects. Our team confirms your batch and timetable."},
    {"title": "Attend live classes", "description": "Join scheduled online classes, ask questions and take notes."},
    {"title": "Practise and track progress", "description": "Complete assignments and follow your results and attendance on your dashboard."}
  ],
  "features": [
    {"icon": "video", "title": "Live online classes", "description": "Interactive sessions where students can ask questions as they learn."},
    {"icon": "file", "title": "Study materials", "description": "Notes and worksheets shared by teachers, available on the student dashboard."},
    {"icon": "check", "title": "Assignments with feedback", "description": "Submit work online and receive marks and comments from your teacher."},
    {"icon": "calendar", "title": "Timetable and attendance", "description": "See upcoming classes and your attendance record at any time."}
  ],
  "methodology": [
    {"title": "Explain", "description": "Introduce the concept with visuals and real-life examples."},
    {"title": "Practise", "description": "Solve guided questions together, then independently."},
    {"title": "Review", "description": "Check understanding with assignments and short tests."},
    {"title": "Support", "description": "Revisit weak areas with the teacher before moving on."}
  ],
  "featuredCourseIds": [],
  "featuredSubjectIds": [],
  "enroll": {
    "heading": "Ready to start learning?",
    "text": "Register as a student, choose your class and our team will help you join the right batch.",
    "primaryCta": {"label": "Register now", "href": "/register"},
    "secondaryCta": {"label": "Talk to us", "href": "/contact"}
  },
  "sections": [
    {"key": "hero", "enabled": true, "background": "sky", "title": "", "subtitle": ""},
    {"key": "stats", "enabled": true, "background": "white", "title": "", "subtitle": ""},
    {"key": "classes", "enabled": true, "background": "white", "title": "Explore classes", "subtitle": "Courses designed for each stage from Class 6 to Class 10."},
    {"key": "subjects", "enabled": true, "background": "mint", "title": "Explore subjects", "subtitle": "Core school subjects taught with clarity and care."},
    {"key": "courses", "enabled": true, "background": "white", "title": "Featured courses", "subtitle": "Start with a course made for your class."},
    {"key": "why", "enabled": true, "background": "lavender", "title": "Why choose DeepSiddhi Foundation?", "subtitle": "What students and parents can expect from us."},
    {"key": "how", "enabled": true, "background": "white", "title": "How learning works", "subtitle": "From registration to regular progress, in four simple steps."},
    {"key": "features", "enabled": true, "background": "sky", "title": "Interactive learning features", "subtitle": "Everything a student needs, in one online space."},
    {"key": "methodology", "enabled": true, "background": "white", "title": "Our teaching methodology", "subtitle": "A steady rhythm that turns understanding into confidence."},
    {"key": "faculty", "enabled": true, "background": "sun", "title": "Meet our teachers", "subtitle": ""},
    {"key": "achievements", "enabled": true, "background": "white", "title": "Student achievements", "subtitle": ""},
    {"key": "testimonials", "enabled": true, "background": "lavender", "title": "What parents say", "subtitle": ""},
    {"key": "pricing", "enabled": true, "background": "white", "title": "Fees and enrollment", "subtitle": "Simple, transparent plans."},
    {"key": "faq", "enabled": true, "background": "sky", "title": "Frequently asked questions", "subtitle": ""},
    {"key": "contact", "enabled": true, "background": "blue", "title": "", "subtitle": ""}
  ]
}$j$::jsonb),
('about', $j${
  "heading": "About DeepSiddhi Foundation",
  "intro": "DeepSiddhi Foundation provides online tuition for students in Classes 6 to 10, with a focus on clear understanding, regular practice and steady progress.",
  "imageUrl": "",
  "imageAlt": "",
  "mission": "To help every student understand their school subjects deeply and study with confidence.",
  "vision": "A learning space where curiosity is encouraged and every student is supported to do their best.",
  "philosophy": "Children learn best when ideas are explained simply, practised often and connected to everyday life.",
  "methodology": [
    {"title": "Concept clarity", "description": "Lessons begin with the why behind each topic."},
    {"title": "Guided practice", "description": "Teachers solve problems with students before independent work."},
    {"title": "Regular feedback", "description": "Assignments and results help students and parents see progress."}
  ],
  "foundation": "",
  "showTeam": true,
  "showAchievements": true
}$j$::jsonb),
('contact', $j${
  "heading": "Contact us",
  "intro": "Have a question about classes, timings or enrollment? Send us a message and our team will get back to you.",
  "email": "",
  "phone": "",
  "whatsapp": "",
  "address": "",
  "mapUrl": "",
  "officeHours": [],
  "social": {"facebook": "", "instagram": "", "youtube": "", "linkedin": "", "x": ""},
  "form": {"enabled": true, "heading": "Send us a message", "successMessage": "Thank you. Your message has been received and our team will contact you soon.", "showPhone": true, "showClass": true}
}$j$::jsonb),
('footer', $j${
  "logoUrl": "",
  "description": "Online tuition for Classes 6 to 10 in Mathematics, Science, English and Social Studies.",
  "columns": [
    {"title": "Explore", "links": [
      {"label": "Courses", "href": "/courses"},
      {"label": "Subjects", "href": "/subjects"},
      {"label": "Pricing", "href": "/pricing"}
    ]},
    {"title": "Institution", "links": [
      {"label": "About Us", "href": "/about"},
      {"label": "Contact Us", "href": "/contact"},
      {"label": "Student Sign In", "href": "/login"}
    ]}
  ],
  "legalLinks": [],
  "copyright": "© {year} DeepSiddhi Foundation. All rights reserved.",
  "showContact": true,
  "showSocial": true
}$j$::jsonb),
('seo', $j${
  "siteUrl": "https://deepsiddhi.vercel.app",
  "titleTemplate": "%s | DeepSiddhi Foundation",
  "defaultTitle": "DeepSiddhi Foundation | Online tuition for Classes 6 to 10",
  "defaultDescription": "Live online classes for Classes 6 to 10 in Mathematics, Science, English and Social Studies.",
  "keywords": "online tuition, Class 6, Class 7, Class 8, Class 9, Class 10, Mathematics, Science, English",
  "ogImageUrl": "",
  "pages": {
    "home": {"title": "", "description": "", "ogImageUrl": "", "canonical": ""},
    "courses": {"title": "Courses", "description": "Online courses for Classes 6 to 10.", "ogImageUrl": "", "canonical": ""},
    "subjects": {"title": "Subjects", "description": "Subjects we teach for Classes 6 to 10.", "ogImageUrl": "", "canonical": ""},
    "pricing": {"title": "Fees and plans", "description": "Fee plans for DeepSiddhi Foundation courses.", "ogImageUrl": "", "canonical": ""},
    "about": {"title": "About us", "description": "Our mission, vision and teaching approach.", "ogImageUrl": "", "canonical": ""},
    "contact": {"title": "Contact us", "description": "Get in touch with DeepSiddhi Foundation.", "ogImageUrl": "", "canonical": ""},
    "faculty": {"title": "Our teachers", "description": "Meet the teachers at DeepSiddhi Foundation.", "ogImageUrl": "", "canonical": ""}
  }
}$j$::jsonb)
ON CONFLICT (key) DO NOTHING;

INSERT INTO public.subjects (title, slug, description, icon, colour, class_levels, status, sort_order, show_on_homepage, published_at) VALUES
('Mathematics', 'mathematics', 'Numbers, algebra, geometry and data handling, built step by step with plenty of practice.', 'calculator', 'blue', ARRAY['Class 6','Class 7','Class 8','Class 9','Class 10'], 'published', 1, true, NOW()),
('Science', 'science', 'Curious questions about the world around us, explained with simple experiments and examples.', 'flask', 'teal', ARRAY['Class 6','Class 7','Class 8'], 'published', 2, true, NOW()),
('Physics', 'physics', 'Motion, force, energy, light and electricity, with clear diagrams and numerical practice.', 'atom', 'purple', ARRAY['Class 9','Class 10'], 'published', 3, true, NOW()),
('Chemistry', 'chemistry', 'Matter, reactions and the periodic table, connected to everyday life.', 'beaker', 'yellow', ARRAY['Class 9','Class 10'], 'published', 4, true, NOW()),
('Biology', 'biology', 'Cells, life processes and the environment, learned through visuals and diagrams.', 'leaf', 'green', ARRAY['Class 9','Class 10'], 'published', 5, true, NOW()),
('English', 'english', 'Reading, grammar and writing skills for clear and confident communication.', 'book', 'pink', ARRAY['Class 6','Class 7','Class 8','Class 9','Class 10'], 'published', 6, true, NOW()),
('Social Studies', 'social-studies', 'History, geography, civics and economics, explained as connected stories.', 'globe', 'orange', ARRAY['Class 6','Class 7','Class 8','Class 9','Class 10'], 'published', 7, true, NOW())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.courses (title, slug, description, short_description, category, target_class, price, duration_label, fee_period, highlights, status, sort_order, is_featured, published_at) VALUES
('Class 6 Foundation', 'class-6-foundation', 'A complete course for Class 6 covering Mathematics, Science, English and Social Studies with live classes, assignments and regular feedback.', 'All core subjects for Class 6.', 'Foundation', ARRAY['Class 6'], 0, 'Academic year', 'month', ARRAY['Live online classes','Assignments with feedback','Study materials'], 'published', 1, true, NOW()),
('Class 7 Foundation', 'class-7-foundation', 'A complete course for Class 7 covering Mathematics, Science, English and Social Studies with live classes, assignments and regular feedback.', 'All core subjects for Class 7.', 'Foundation', ARRAY['Class 7'], 0, 'Academic year', 'month', ARRAY['Live online classes','Assignments with feedback','Study materials'], 'published', 2, true, NOW()),
('Class 8 Foundation', 'class-8-foundation', 'A complete course for Class 8 covering Mathematics, Science, English and Social Studies with live classes, assignments and regular feedback.', 'All core subjects for Class 8.', 'Foundation', ARRAY['Class 8'], 0, 'Academic year', 'month', ARRAY['Live online classes','Assignments with feedback','Study materials'], 'published', 3, true, NOW()),
('Class 9 Foundation', 'class-9-foundation', 'A complete course for Class 9 covering Mathematics, Physics, Chemistry, Biology, English and Social Studies.', 'All core subjects for Class 9.', 'Foundation', ARRAY['Class 9'], 0, 'Academic year', 'month', ARRAY['Live online classes','Assignments with feedback','Study materials'], 'published', 4, true, NOW()),
('Class 10 Board Preparation', 'class-10-board-preparation', 'A complete course for Class 10 covering Mathematics, Physics, Chemistry, Biology, English and Social Studies, with focused board exam practice.', 'All core subjects for Class 10.', 'Foundation', ARRAY['Class 10'], 0, 'Academic year', 'month', ARRAY['Live online classes','Board exam practice','Study materials'], 'published', 5, true, NOW())
ON CONFLICT (slug) DO NOTHING;

INSERT INTO public.course_subjects (course_id, subject_id, sort_order)
SELECT c.id, s.id, s.sort_order
FROM public.courses c
JOIN public.subjects s ON (
  (c.slug IN ('class-6-foundation','class-7-foundation','class-8-foundation') AND s.slug IN ('mathematics','science','english','social-studies'))
  OR (c.slug IN ('class-9-foundation','class-10-board-preparation') AND s.slug IN ('mathematics','physics','chemistry','biology','english','social-studies'))
)
ON CONFLICT DO NOTHING;

UPDATE public.courses c SET subject_ids = sub.ids
FROM (SELECT course_id, array_agg(subject_id ORDER BY sort_order) AS ids FROM public.course_subjects GROUP BY course_id) sub
WHERE sub.course_id = c.id AND c.subject_ids = '{}';

INSERT INTO public.faqs (question, answer, category, status, sort_order, published_at) VALUES
('Which classes do you teach?', 'We teach students in Classes 6, 7, 8, 9 and 10.', 'General', 'published', 1, NOW()),
('How are classes conducted?', 'Classes are held live online. Students join from home at the scheduled time shown on their timetable.', 'Classes', 'published', 2, NOW()),
('How do I enroll?', 'Register as a student with your email address and verify it with the one-time code we send. Our team then confirms your course and batch.', 'Enrollment', 'published', 3, NOW()),
('Can parents follow a student''s progress?', 'Yes. The student dashboard shows attendance, assignments, results and fee status.', 'Parents', 'published', 4, NOW())
ON CONFLICT (question) DO NOTHING;

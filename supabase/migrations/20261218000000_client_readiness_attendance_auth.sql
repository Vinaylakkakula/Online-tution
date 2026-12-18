-- Client-readiness migration: phone-auth profiles, profile RLS and shared attendance.
-- Apply after 20261102000000_deepsiddhi_schema.sql.

ALTER TABLE public.profiles ALTER COLUMN email DROP NOT NULL;

CREATE OR REPLACE FUNCTION public.current_profile_role()
RETURNS public.user_role
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT role FROM public.profiles WHERE id = auth.uid() LIMIT 1;
$$;

CREATE OR REPLACE FUNCTION public.is_admin()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('admin', 'super_admin') AND is_active = true
  );
$$;

CREATE OR REPLACE FUNCTION public.is_faculty()
RETURNS BOOLEAN
LANGUAGE sql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
  SELECT EXISTS (
    SELECT 1 FROM public.profiles
    WHERE id = auth.uid() AND role IN ('faculty', 'admin', 'super_admin') AND is_active = true
  );
$$;

ALTER TABLE public.profiles ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Profiles visible to self and staff" ON public.profiles;
DROP POLICY IF EXISTS "Users can create own student profile" ON public.profiles;
DROP POLICY IF EXISTS "Users can update own profile" ON public.profiles;
DROP POLICY IF EXISTS "Staff can manage profiles" ON public.profiles;
CREATE POLICY "Profiles visible to self and staff" ON public.profiles
  FOR SELECT TO authenticated
  USING (id = auth.uid() OR public.is_faculty());
CREATE POLICY "Users can create own student profile" ON public.profiles
  FOR INSERT TO authenticated
  WITH CHECK (id = auth.uid() AND role = 'student');
CREATE POLICY "Users can update own profile" ON public.profiles
  FOR UPDATE TO authenticated
  USING (id = auth.uid())
  WITH CHECK (id = auth.uid() AND role = public.current_profile_role());
CREATE POLICY "Staff can manage profiles" ON public.profiles
  FOR ALL TO authenticated
  USING (public.is_admin())
  WITH CHECK (public.is_admin());

-- Create a safe student profile for every newly-created phone-auth user.
CREATE OR REPLACE FUNCTION public.handle_new_auth_user()
RETURNS trigger
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
BEGIN
  INSERT INTO public.profiles (id, email, full_name, phone, role, class_level)
  VALUES (
    NEW.id,
    COALESCE(NEW.email, NULLIF(NEW.raw_user_meta_data->>'email', '')),
    COALESCE(NULLIF(NEW.raw_user_meta_data->>'full_name', ''), 'Student'),
    COALESCE(NEW.phone, NULLIF(NEW.raw_user_meta_data->>'phone', '')),
    'student',
    CASE WHEN NEW.raw_user_meta_data->>'class_level' IN ('Class 6','Class 7','Class 8','Class 9','Class 10','Class 11','Class 12','Dropper') THEN (NEW.raw_user_meta_data->>'class_level')::public.class_level ELSE NULL END
  )
  ON CONFLICT (id) DO UPDATE SET
    email = EXCLUDED.email,
    phone = COALESCE(EXCLUDED.phone, public.profiles.phone);
  RETURN NEW;
END;
$$;

DROP TRIGGER IF EXISTS on_auth_user_created_profile ON auth.users;
CREATE TRIGGER on_auth_user_created_profile
  AFTER INSERT ON auth.users
  FOR EACH ROW EXECUTE PROCEDURE public.handle_new_auth_user();

DO $$ BEGIN
  CREATE TYPE public.attendance_status AS ENUM ('present', 'absent', 'late', 'special_class');
EXCEPTION WHEN duplicate_object THEN NULL;
END $$;

CREATE TABLE IF NOT EXISTS public.attendance (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  student_id UUID NOT NULL REFERENCES public.profiles(id) ON DELETE CASCADE,
  batch_id UUID REFERENCES public.batches(id) ON DELETE SET NULL,
  attendance_date DATE NOT NULL,
  status public.attendance_status NOT NULL,
  remarks TEXT,
  marked_by UUID REFERENCES public.profiles(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

DROP INDEX IF EXISTS public.attendance_student_batch_day_uidx;
CREATE UNIQUE INDEX IF NOT EXISTS attendance_student_day_uidx
  ON public.attendance (student_id, attendance_date);
CREATE INDEX IF NOT EXISTS attendance_date_idx ON public.attendance (attendance_date DESC);
CREATE INDEX IF NOT EXISTS attendance_student_date_idx ON public.attendance (student_id, attendance_date DESC);
ALTER TABLE public.attendance ENABLE ROW LEVEL SECURITY;

DROP POLICY IF EXISTS "Students view own attendance" ON public.attendance;
DROP POLICY IF EXISTS "Staff view attendance" ON public.attendance;
DROP POLICY IF EXISTS "Staff mark attendance" ON public.attendance;
DROP POLICY IF EXISTS "Staff update attendance" ON public.attendance;
CREATE POLICY "Students view own attendance" ON public.attendance
  FOR SELECT TO authenticated USING (student_id = auth.uid());
CREATE POLICY "Staff view attendance" ON public.attendance
  FOR SELECT TO authenticated USING (public.is_faculty());
CREATE POLICY "Staff mark attendance" ON public.attendance
  FOR INSERT TO authenticated WITH CHECK (public.is_faculty() AND marked_by = auth.uid());
CREATE POLICY "Staff update attendance" ON public.attendance
  FOR UPDATE TO authenticated
  USING (public.is_faculty())
  WITH CHECK (public.is_faculty() AND marked_by = auth.uid());

ALTER TABLE public.attendance REPLICA IDENTITY FULL;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.attendance;
EXCEPTION WHEN duplicate_object THEN NULL;
WHEN undefined_object THEN NULL;
END $$;
DO $$ BEGIN
  ALTER PUBLICATION supabase_realtime ADD TABLE public.profiles;
EXCEPTION WHEN duplicate_object THEN NULL;
WHEN undefined_object THEN NULL;
END $$;

COMMENT ON TABLE public.attendance IS 'Canonical student attendance records shared by staff and student portals.';


CREATE OR REPLACE FUNCTION public.set_attendance_updated_at()
RETURNS trigger
LANGUAGE plpgsql
AS $$
BEGIN
  NEW.updated_at = NOW();
  RETURN NEW;
END;
$$;
DROP TRIGGER IF EXISTS attendance_set_updated_at ON public.attendance;
CREATE TRIGGER attendance_set_updated_at
  BEFORE UPDATE ON public.attendance
  FOR EACH ROW EXECUTE PROCEDURE public.set_attendance_updated_at();

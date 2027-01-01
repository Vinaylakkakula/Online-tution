-- Administrators can add, rename, reorder and remove the folders of Notes & materials. Every subject has the same folders.
CREATE TABLE IF NOT EXISTS public.material_folders (
  id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  name text NOT NULL UNIQUE CHECK (name = btrim(name) AND char_length(name) BETWEEN 2 AND 40),
  about text CHECK (char_length(about) <= 120),
  -- What one row of the folder is: a chapter, an exam of a year, or a practice set.
  list_by text NOT NULL DEFAULT 'chapter' CHECK (list_by IN ('chapter', 'year', 'set')),
  icon text NOT NULL DEFAULT 'file',
  sort_order integer NOT NULL DEFAULT 0,
  created_at timestamptz NOT NULL DEFAULT NOW()
);
CREATE UNIQUE INDEX IF NOT EXISTS material_folders_name_idx ON public.material_folders (lower(name));
INSERT INTO public.material_folders (name, about, list_by, icon, sort_order) VALUES
  ('Textbook', 'Chapter-wise textbook', 'chapter', 'book', 1),
  ('Class Notes', 'Chapter-wise notes and slides', 'chapter', 'pen', 2),
  ('Study Material', 'Formula sheets, practice papers and worksheets', 'chapter', 'file', 3),
  ('Previous Exam Papers', 'Question papers from earlier years', 'year', 'check', 4),
  ('Model Papers', 'Practice sets for the exam', 'set', 'award', 5)
ON CONFLICT DO NOTHING;

ALTER TABLE public.material_folders ENABLE ROW LEVEL SECURITY;
DROP POLICY IF EXISTS "Signed-in people read folders" ON public.material_folders;
CREATE POLICY "Signed-in people read folders" ON public.material_folders FOR SELECT TO authenticated USING (true);
DROP POLICY IF EXISTS "Admins manage folders" ON public.material_folders;
CREATE POLICY "Admins manage folders" ON public.material_folders FOR ALL TO authenticated USING (public.is_admin()) WITH CHECK (public.is_admin());

-- Renaming a folder carries its files along, and a folder that still has files cannot be removed.
ALTER TABLE public.study_materials ALTER COLUMN material_category DROP DEFAULT;
ALTER TABLE public.study_materials DROP CONSTRAINT IF EXISTS study_materials_folder_fkey;
ALTER TABLE public.study_materials ADD CONSTRAINT study_materials_folder_fkey
  FOREIGN KEY (material_category) REFERENCES public.material_folders(name) ON UPDATE CASCADE ON DELETE RESTRICT;
CREATE INDEX IF NOT EXISTS study_materials_folder_idx ON public.study_materials (material_category);

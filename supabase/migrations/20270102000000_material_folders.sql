-- Notes & materials now has five folders per subject: Textbook, Class Notes, Study Material, Previous Exam Papers, Model Papers.
-- Files already shared move to the folder that fits them.
UPDATE public.study_materials SET material_category = CASE
  WHEN title ILIKE '%textbook%' OR title ILIKE '%text book%' THEN 'Textbook'
  WHEN material_category IN ('Notes', 'Slides') THEN 'Class Notes'
  ELSE 'Study Material' END
WHERE material_category NOT IN ('Textbook', 'Class Notes', 'Study Material', 'Previous Exam Papers', 'Model Papers');
ALTER TABLE public.study_materials ALTER COLUMN material_category SET DEFAULT 'Class Notes';

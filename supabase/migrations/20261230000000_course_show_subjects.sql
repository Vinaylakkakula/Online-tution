-- Lets the admin hide the list of subjects on one course. Every existing course keeps showing it.
ALTER TABLE public.courses ADD COLUMN IF NOT EXISTS show_subjects boolean NOT NULL DEFAULT true;
COMMENT ON COLUMN public.courses.show_subjects IS 'Show the subjects of this course on the website and to its students';

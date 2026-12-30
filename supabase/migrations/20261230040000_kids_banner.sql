-- A new built-in moving background for homepage banners: 3D school kids of Classes 6 to 10.
ALTER TABLE public.homepage_banners DROP CONSTRAINT IF EXISTS homepage_banners_background_type_check;
ALTER TABLE public.homepage_banners ADD CONSTRAINT homepage_banners_background_type_check
  CHECK (background_type IN ('video', 'image', 'scene3d', 'kids3d', 'gradient'));

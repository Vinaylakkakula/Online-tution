-- Only the office puts a student in a batch. So its members see what is made for the batch's own class,
-- even when their profile still says another class. Items for a different class of the course stay hidden.
CREATE OR REPLACE FUNCTION public.for_my_class(p_course uuid, p_batch uuid, p_class text)
RETURNS boolean LANGUAGE sql STABLE SECURITY DEFINER SET search_path = public AS $$
  SELECT public.class_allows(auth.uid(), COALESCE(p_course, (SELECT course_id FROM public.batches WHERE id = p_batch)), p_class)
    OR (EXISTS (SELECT 1 FROM public.batches WHERE id = p_batch AND class_level = p_class) AND public.in_batch(p_batch));
$$;

-- The same for notifications.
DO $do$ DECLARE d text; x text; BEGIN
  d := pg_get_functiondef('public.on_content()'::regprocedure);
  IF position('b.class_level' in d) = 0 THEN
    x := replace(d, $a$IF n->>'class_level' IS NOT NULL THEN$a$, $b$IF n->>'class_level' IS NOT NULL AND NOT EXISTS (SELECT 1 FROM public.batches b WHERE b.id = (n->>'batch_id')::uuid AND b.class_level = n->>'class_level') THEN$b$);
    IF x = d THEN RAISE EXCEPTION 'on_content not changed'; END IF;
    EXECUTE x;
  END IF;
END $do$;

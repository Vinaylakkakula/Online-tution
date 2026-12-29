-- One course for several classes: recordings, live classes and plans stay separate.
\set ON_ERROR_STOP 1
SET client_min_messages = warning;
CREATE OR REPLACE FUNCTION pg_temp.as_user(p_role text, p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN PERFORM set_config('request.jwt.claim.sub', COALESCE(p_uid::text, ''), false); EXECUTE format('SET ROLE %I', p_role); END $$;
CREATE OR REPLACE FUNCTION pg_temp.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN IF p_cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', p_msg; END IF; RAISE WARNING 'PASS: %', p_msg; END $$;
CREATE OR REPLACE FUNCTION pg_temp.refused(p_sql text, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  BEGIN EXECUTE p_sql; EXCEPTION WHEN insufficient_privilege THEN RAISE WARNING 'PASS: %', p_msg; RETURN; END;
  RAISE EXCEPTION 'FAIL: %', p_msg;
END $$;
CREATE OR REPLACE FUNCTION pg_temp.sees(p_table text, p_user text, p_want text) RETURNS boolean LANGUAGE plpgsql AS $$
DECLARE got text;
BEGIN
  PERFORM pg_temp.as_user('authenticated', ('00000000-0000-0000-0000-0000000006' || p_user)::uuid);
  EXECUTE format('SELECT COALESCE(string_agg(title, '','' ORDER BY title), '''') FROM %I WHERE title LIKE ''CB %%''', p_table) INTO got;
  RESET ROLE;
  IF got <> p_want THEN RAISE WARNING 'got % for %', got, p_user; END IF;
  RETURN got = p_want;
END $$;
RESET ROLE; SELECT set_config('request.jwt.claim.sub', '', false);
-- 06 Class 6, 07 Class 7, 00 no class (batch is Class 7), 09 Class 9 in a Class 8 course, 0a outsider in Class 6.
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
 ('00000000-0000-0000-0000-000000000606', 'c6@test.local', '{"full_name":"Six","class_level":"Class 6"}'),
 ('00000000-0000-0000-0000-000000000607', 'c7@test.local', '{"full_name":"Seven","class_level":"Class 7"}'),
 ('00000000-0000-0000-0000-000000000600', 'c0@test.local', '{"full_name":"None"}'),
 ('00000000-0000-0000-0000-000000000609', 'c9@test.local', '{"full_name":"Nine","class_level":"Class 9"}'),
 ('00000000-0000-0000-0000-00000000060a', 'cx@test.local', '{"full_name":"Out","class_level":"Class 6"}');
INSERT INTO courses (id, title, slug, description, target_class, price, status) VALUES
 ('c6000000-0000-0000-0000-000000000001', 'CB board', 'cb-board', 'x', '{"Class 6","Class 7","Class 8"}', 0, 'published'),
 ('c6000000-0000-0000-0000-000000000002', 'CB eight', 'cb-eight', 'x', '{"Class 8"}', 0, 'published');
INSERT INTO batches (id, name, course_id, start_date, class_level) VALUES
 ('b6000000-0000-0000-0000-000000000001', 'CB mixed', 'c6000000-0000-0000-0000-000000000001', CURRENT_DATE, NULL),
 ('b6000000-0000-0000-0000-000000000007', 'CB seven', 'c6000000-0000-0000-0000-000000000001', CURRENT_DATE, 'Class 7');
INSERT INTO course_enrollments (student_id, course_id, batch_id) VALUES
 ('00000000-0000-0000-0000-000000000606', 'c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000607', 'c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000001'),
 ('00000000-0000-0000-0000-000000000600', 'c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000007'),
 ('00000000-0000-0000-0000-000000000609', 'c6000000-0000-0000-0000-000000000002', NULL);
INSERT INTO lessons (id, title, course_id, batch_id, class_level, is_published, is_free_preview) VALUES
 ('e6000000-0000-0000-0000-000000000006', 'CB six', 'c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000001', 'Class 6', true, false),
 ('e6000000-0000-0000-0000-000000000007', 'CB sev', 'c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000001', 'Class 7', true, false),
 ('e6000000-0000-0000-0000-000000000001', 'CB all', 'c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000001', NULL, true, false),
 ('e6000000-0000-0000-0000-000000000008', 'CB one', 'c6000000-0000-0000-0000-000000000002', NULL, 'Class 8', true, false);
INSERT INTO live_classes (id, title, course_id, batch_id, class_level, scheduled_at, status) VALUES
 ('f6000000-0000-0000-0000-000000000006', 'CB six', 'c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000001', 'Class 6', NOW() + interval '1 day', 'upcoming'),
 ('f6000000-0000-0000-0000-000000000007', 'CB sev', NULL, 'b6000000-0000-0000-0000-000000000001', 'Class 7', NOW() + interval '1 day', 'upcoming'),
 ('f6000000-0000-0000-0000-000000000001', 'CB all', 'c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000001', NULL, NOW() + interval '1 day', 'upcoming');
SELECT pg_temp.ok(pg_temp.sees('lessons', '06', 'CB all,CB six') AND pg_temp.sees('lessons', '07', 'CB all,CB sev'), 'a recording for one class is hidden from the other classes, even in the same batch');
SELECT pg_temp.ok(pg_temp.sees('live_classes', '06', 'CB all,CB six') AND pg_temp.sees('live_classes', '07', 'CB all,CB sev'), 'and so is a live class');
SELECT pg_temp.ok(pg_temp.sees('lessons', '00', 'CB all,CB sev'), 'with no class on the profile, the batch class decides');
SELECT pg_temp.ok(pg_temp.sees('lessons', '09', 'CB one'), 'a one-class course never hides content from the students in it');
SELECT pg_temp.ok(pg_temp.sees('lessons', '0a', '') AND pg_temp.sees('live_classes', '0a', ''), 'the right class without a subscription opens nothing');
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-000000000607');
SELECT pg_temp.ok(NOT can_view_lesson('e6000000-0000-0000-0000-000000000006') AND can_view_lesson('e6000000-0000-0000-0000-000000000007'), 'protected video follows the same rule');
SELECT pg_temp.refused($$UPDATE profiles SET class_level = 'Class 6' WHERE id = auth.uid()$$, 'a student cannot change their own class');
UPDATE profiles SET full_name = 'Seven B' WHERE id = auth.uid();
SELECT pg_temp.refused($$SELECT plan_allowed('00000000-0000-0000-0000-000000000606', gen_random_uuid())$$, 'a student cannot ask about another student');
RESET ROLE;
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000a');
UPDATE profiles SET class_level = 'Class 7' WHERE id = '00000000-0000-0000-0000-000000000607';
SELECT pg_temp.ok((SELECT full_name = 'Seven B' FROM profiles WHERE id = '00000000-0000-0000-0000-000000000607'), 'they can still edit their name, and an admin can set the class');
RESET ROLE;
CREATE OR REPLACE FUNCTION pg_temp.note(p_user text, p_key text) RETURNS bigint LANGUAGE sql AS $$
  SELECT count(*) FROM notifications WHERE user_id = ('00000000-0000-0000-0000-0000000006' || p_user)::uuid AND source_key = p_key $$;
SELECT pg_temp.ok(pg_temp.note('06', 'lessons:e6000000-0000-0000-0000-000000000006') = 1 AND pg_temp.note('07', 'lessons:e6000000-0000-0000-0000-000000000006') = 0
  AND pg_temp.note('07', 'live_classes:f6000000-0000-0000-0000-000000000007') = 1 AND pg_temp.note('06', 'live_classes:f6000000-0000-0000-0000-000000000007') = 0
  AND pg_temp.note('06', 'lessons:e6000000-0000-0000-0000-000000000001') = 1, 'only that class is notified');
UPDATE lessons SET class_level = 'Class 7' WHERE id = 'e6000000-0000-0000-0000-000000000006';
SELECT pg_temp.ok(pg_temp.note('06', 'lessons:e6000000-0000-0000-0000-000000000006') = 0 AND pg_temp.note('07', 'lessons:e6000000-0000-0000-0000-000000000006') = 1, 'moving a recording to another class moves its notification');

INSERT INTO pricing_plans (id, name, course_id, price, billing_period, is_purchasable, status, class_levels) VALUES
 ('a6000000-0000-0000-0000-000000000006', 'p6', 'c6000000-0000-0000-0000-000000000001', 1000, 'month', true, 'published', '{"Class 6"}'),
 ('a6000000-0000-0000-0000-000000000007', 'p7', 'c6000000-0000-0000-0000-000000000001', 2000, 'month', true, 'published', '{"Class 7"}'),
 ('a6000000-0000-0000-0000-000000000001', 'pany', 'c6000000-0000-0000-0000-000000000001', 3000, 'month', true, 'published', '{}'),
 ('a6000000-0000-0000-0000-000000000008', 'p8', 'c6000000-0000-0000-0000-000000000002', 3000, 'month', true, 'published', '{}');
CREATE OR REPLACE FUNCTION pg_temp.plans(p_user text) RETURNS text LANGUAGE plpgsql AS $$
DECLARE got text;
BEGIN
  PERFORM pg_temp.as_user('authenticated', ('00000000-0000-0000-0000-0000000006' || p_user)::uuid);
  SELECT COALESCE(string_agg(name, ',' ORDER BY name), '') INTO got FROM pricing_plans WHERE id IN (SELECT my_plan_ids()) AND id::text LIKE 'a6%';
  RESET ROLE; RETURN got;
END $$;
SELECT pg_temp.ok(pg_temp.plans('06') = 'p6,pany' AND pg_temp.plans('07') = 'p7,pany' AND pg_temp.plans('0a') = 'p6,pany', 'students are offered only the plans of their class');
SELECT pg_temp.ok(NOT plan_allowed('00000000-0000-0000-0000-000000000607', 'a6000000-0000-0000-0000-000000000006') AND plan_allowed('00000000-0000-0000-0000-000000000607', 'a6000000-0000-0000-0000-000000000007'), 'the payment step refuses the cheaper plan of another class');
SELECT pg_temp.ok(pg_temp.plans('09') = 'p8', 'a student already in a one-class course can renew it');

-- A Class 8 student whom the office placed in the Class 7 batch.
RESET ROLE; SELECT set_config('request.jwt.claim.sub', '', false);
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES ('00000000-0000-0000-0000-000000000608', 'c8@test.local', '{"full_name":"Eight","class_level":"Class 8"}');
INSERT INTO course_enrollments (student_id, course_id, batch_id) VALUES ('00000000-0000-0000-0000-000000000608', 'c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000007');
INSERT INTO lessons (id, title, course_id, batch_id, class_level, is_published) VALUES
 ('e6000000-0000-0000-0000-000000000077', 'CB batch', 'c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000007', 'Class 7', true),
 ('e6000000-0000-0000-0000-000000000066', 'CB other', 'c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000007', 'Class 6', true);
INSERT INTO live_classes (id, title, course_id, batch_id, class_level, scheduled_at, status) VALUES
 ('f6000000-0000-0000-0000-000000000077', 'CB batch', 'c6000000-0000-0000-0000-000000000001', 'b6000000-0000-0000-0000-000000000007', 'Class 7', NOW() + interval '1 day', 'upcoming');
SELECT pg_temp.ok(pg_temp.sees('lessons', '08', 'CB all,CB batch') AND pg_temp.sees('live_classes', '08', 'CB all,CB batch'), 'a student placed in a batch sees what is made for that batch, and nothing of other classes');
SELECT pg_temp.ok(pg_temp.note('08', 'lessons:e6000000-0000-0000-0000-000000000077') = 1 AND pg_temp.note('08', 'lessons:e6000000-0000-0000-0000-000000000066') = 0, 'and is notified about it');
UPDATE course_enrollments SET is_active = false WHERE student_id = '00000000-0000-0000-0000-000000000608';
SELECT pg_temp.ok(pg_temp.sees('lessons', '08', ''), 'and loses it when the enrolment ends');

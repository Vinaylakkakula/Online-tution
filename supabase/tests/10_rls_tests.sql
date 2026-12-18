-- Behavioural tests for the CMS workflow and access rules.
-- Each check raises an exception on failure. Run as superuser; impersonates roles.
\set ON_ERROR_STOP 1
SET client_min_messages = warning;

CREATE OR REPLACE FUNCTION pg_temp.as_user(p_role text, p_uid uuid) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  PERFORM set_config('request.jwt.claim.sub', COALESCE(p_uid::text, ''), false);
  EXECUTE format('SET ROLE %I', p_role);
END $$;
CREATE OR REPLACE FUNCTION pg_temp.ok(p_cond boolean, p_msg text) RETURNS void LANGUAGE plpgsql AS $$
BEGIN
  IF p_cond IS NOT TRUE THEN RAISE EXCEPTION 'FAIL: %', p_msg; END IF;
  RAISE WARNING 'PASS: %', p_msg;
END $$;

-- Users (trigger creates student profiles)
INSERT INTO auth.users (id, email, raw_user_meta_data) VALUES
 ('00000000-0000-0000-0000-00000000000a', 'admin@test.local', '{"full_name":"Admin"}'),
 ('00000000-0000-0000-0000-00000000000b', 'teacher@test.local', '{"full_name":"Teacher"}'),
 ('00000000-0000-0000-0000-00000000000c', 'student@test.local', '{"full_name":"Student One","class_level":"Class 8","role":"admin"}'),
 ('00000000-0000-0000-0000-00000000000d', 'other@test.local', '{"full_name":"Student Two","class_level":"Class 9"}');
UPDATE profiles SET role = 'admin' WHERE id = '00000000-0000-0000-0000-00000000000a';
UPDATE profiles SET role = 'faculty' WHERE id = '00000000-0000-0000-0000-00000000000b';
SELECT pg_temp.ok((SELECT role FROM profiles WHERE id='00000000-0000-0000-0000-00000000000c') = 'student', 'sign-up metadata cannot choose an elevated role');

-- LMS fixtures
INSERT INTO batches (id, name, course_id, start_date, teacher_id)
SELECT '11111111-0000-0000-0000-000000000001', 'Class 8 A', id, CURRENT_DATE, '00000000-0000-0000-0000-00000000000b' FROM courses WHERE slug='class-8-foundation';
INSERT INTO course_enrollments (student_id, course_id, batch_id)
SELECT '00000000-0000-0000-0000-00000000000c', course_id, id FROM batches WHERE id='11111111-0000-0000-0000-000000000001';
INSERT INTO course_enrollments (student_id, course_id)
SELECT '00000000-0000-0000-0000-00000000000d', id FROM courses WHERE slug='class-9-foundation';

-- ===== Anonymous visitor =====
SELECT pg_temp.as_user('anon', NULL);
SELECT pg_temp.ok((SELECT count(*) FROM site_content) = 7, 'anon reads the 7 published documents');
SELECT pg_temp.ok((SELECT count(*) FROM cms_drafts) = 0, 'anon cannot see drafts');
SELECT pg_temp.ok((SELECT count(*) FROM courses) = 5, 'anon sees 5 published courses');
SELECT pg_temp.ok((SELECT count(*) FROM profiles) = 0, 'anon cannot read profiles');
DO $$ BEGIN
  UPDATE site_content SET data = '{}' WHERE key = 'homepage';
  PERFORM pg_temp.ok(NOT FOUND, 'anon cannot change published content');
END $$;
INSERT INTO contact_submissions (full_name, email, message) VALUES ('Parent', 'parent@test.local', 'Please share class timings');
SELECT pg_temp.ok((SELECT count(*) FROM contact_submissions) = 0, 'anon can submit the contact form but not read submissions');
DO $$ BEGIN
  BEGIN
    INSERT INTO contact_submissions (full_name, email, message, status) VALUES ('X', 'bad', 'hi', 'resolved');
    RAISE EXCEPTION 'FAIL: invalid submission accepted';
  EXCEPTION WHEN check_violation OR insufficient_privilege THEN
    PERFORM pg_temp.ok(true, 'invalid / tampered contact submission rejected');
  END;
END $$;
RESET ROLE;

-- ===== Student: TEST 13, cannot edit CMS =====
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000c');
DO $$ BEGIN
  BEGIN
    INSERT INTO cms_drafts (entity_type, entity_id, data) VALUES ('document', 'homepage', '{"x":1}');
    RAISE EXCEPTION 'FAIL: student wrote a draft';
  EXCEPTION WHEN insufficient_privilege THEN PERFORM pg_temp.ok(true, 'student cannot write CMS drafts'); END;
  BEGIN
    PERFORM cms_publish('document', 'homepage');
    RAISE EXCEPTION 'FAIL: student published';
  EXCEPTION WHEN insufficient_privilege THEN PERFORM pg_temp.ok(true, 'student cannot publish'); END;
  UPDATE courses SET price = 1 WHERE slug = 'class-8-foundation';
  PERFORM pg_temp.ok(NOT FOUND, 'student cannot change courses');
  BEGIN
    UPDATE profiles SET role = 'admin' WHERE id = auth.uid();
    RAISE EXCEPTION 'FAIL: student promoted self';
  EXCEPTION WHEN insufficient_privilege THEN PERFORM pg_temp.ok(true, 'student cannot change own role'); END;
END $$;
SELECT pg_temp.ok((SELECT count(*) FROM profiles) = 1, 'student sees only own profile');
SELECT pg_temp.ok((SELECT count(*) FROM staff_directory) = 2, 'student can read staff names');
RESET ROLE;

-- ===== Admin: draft -> preview -> publish (TESTS 1, 9, 10) =====
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000a');
INSERT INTO cms_drafts (entity_type, entity_id, data, updated_by)
SELECT 'document', 'homepage', jsonb_set(data, '{hero,heading}', '"New heading"'), auth.uid() FROM site_content WHERE key = 'homepage';
RESET ROLE;
SELECT pg_temp.as_user('anon', NULL);
SELECT pg_temp.ok((SELECT data#>>'{hero,heading}' FROM site_content WHERE key='homepage') = 'Learning that makes', 'draft heading is not public (TEST 9)');
RESET ROLE;
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000a');
SELECT cms_publish('document', 'homepage') IS NOT NULL AS published \gset
RESET ROLE;
SELECT pg_temp.as_user('anon', NULL);
SELECT pg_temp.ok((SELECT data#>>'{hero,heading}' FROM site_content WHERE key='homepage') = 'New heading', 'published heading is public (TESTS 1, 10)');
RESET ROLE;
SELECT pg_temp.ok((SELECT count(*) FROM cms_drafts WHERE entity_id='homepage') = 0, 'draft cleared after publish');
SELECT pg_temp.ok((SELECT count(*) FROM content_versions WHERE entity_id='homepage' AND action='publish') = 1, 'version recorded on publish');

-- Course: new draft course hidden until published (TEST 4); price draft (TEST 5)
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000a');
INSERT INTO courses (id, title, slug, description, target_class, price) VALUES
 ('22222222-0000-0000-0000-000000000001', 'Maths Booster', 'maths-booster', 'Extra maths practice', ARRAY['Class 8'], 1500);
RESET ROLE;
SELECT pg_temp.as_user('anon', NULL);
SELECT pg_temp.ok(NOT EXISTS (SELECT 1 FROM courses WHERE slug='maths-booster'), 'new course is hidden while draft');
RESET ROLE;
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000a');
SELECT cms_publish('courses', '22222222-0000-0000-0000-000000000001') IS NOT NULL AS p2 \gset
INSERT INTO cms_drafts (entity_type, entity_id, data) VALUES ('courses', '22222222-0000-0000-0000-000000000001', '{"price": 1800, "highlights": ["Weekly tests"], "bogus_column": 1, "status": "archived"}');
RESET ROLE;
SELECT pg_temp.as_user('anon', NULL);
SELECT pg_temp.ok((SELECT price FROM courses WHERE slug='maths-booster') = 1500, 'published course visible; draft price change not yet public');
RESET ROLE;
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000a');
SELECT cms_publish('courses', '22222222-0000-0000-0000-000000000001') IS NOT NULL AS p3 \gset
RESET ROLE;
SELECT pg_temp.as_user('anon', NULL);
SELECT pg_temp.ok((SELECT price FROM courses WHERE slug='maths-booster') = 1800, 'new price public after publish (TEST 5)');
SELECT pg_temp.ok((SELECT highlights FROM courses WHERE slug='maths-booster') = ARRAY['Weekly tests'], 'array fields applied from draft');
SELECT pg_temp.ok((SELECT status FROM courses WHERE slug='maths-booster') = 'published', 'draft cannot smuggle a status change');
RESET ROLE;

-- Subject disabled disappears (TEST 6)
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000a');
SELECT cms_unpublish('subjects', (SELECT id::text FROM subjects WHERE slug='biology'));
RESET ROLE;
SELECT pg_temp.as_user('anon', NULL);
SELECT pg_temp.ok(NOT EXISTS (SELECT 1 FROM subjects WHERE slug='biology'), 'unpublished subject removed from public list (TEST 6)');
RESET ROLE;
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000c');
SELECT pg_temp.ok(NOT EXISTS (SELECT 1 FROM subjects WHERE slug='biology'), 'signed-in student also cannot see the unpublished subject');
RESET ROLE;

-- Document unpublish keeps an editable draft
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000a');
SELECT cms_unpublish('document', 'about');
RESET ROLE;
SELECT pg_temp.ok(NOT EXISTS (SELECT 1 FROM site_content WHERE key='about') AND EXISTS (SELECT 1 FROM cms_drafts WHERE entity_id='about'), 'unpublished document becomes a draft');

-- Testimonials need approval
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000a');
INSERT INTO testimonials (author_name, quote, status) VALUES ('A parent', 'Clear teaching and regular updates.', 'published');
RESET ROLE;
SELECT pg_temp.as_user('anon', NULL);
SELECT pg_temp.ok((SELECT count(*) FROM testimonials) = 0, 'unapproved testimonial not public');
RESET ROLE;

-- ===== Teacher portal =====
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000b');
SELECT pg_temp.ok((SELECT count(*) FROM profiles WHERE role='student') = 1, 'teacher sees only students in own batch');
INSERT INTO attendance (student_id, batch_id, attendance_date, status, marked_by)
VALUES ('00000000-0000-0000-0000-00000000000c', '11111111-0000-0000-0000-000000000001', CURRENT_DATE, 'present', auth.uid());
DO $$ BEGIN
  BEGIN
    INSERT INTO attendance (student_id, attendance_date, status, marked_by)
    VALUES ('00000000-0000-0000-0000-00000000000d', CURRENT_DATE, 'present', auth.uid());
    RAISE EXCEPTION 'FAIL: teacher marked a student outside their batch';
  EXCEPTION WHEN insufficient_privilege THEN PERFORM pg_temp.ok(true, 'teacher cannot mark other batches'); END;
  BEGIN
    INSERT INTO cms_drafts (entity_type, entity_id, data) VALUES ('document', 'homepage', '{}');
    RAISE EXCEPTION 'FAIL: teacher wrote CMS';
  EXCEPTION WHEN insufficient_privilege THEN PERFORM pg_temp.ok(true, 'teacher cannot edit CMS (TEST 13)'); END;
END $$;
INSERT INTO assignments (id, batch_id, title, max_marks, created_by) VALUES
 ('33333333-0000-0000-0000-000000000001', '11111111-0000-0000-0000-000000000001', 'Fractions worksheet', 10, auth.uid());
RESET ROLE;

-- ===== Student portal =====
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000c');
SELECT pg_temp.ok((SELECT count(*) FROM assignments) = 1, 'student sees assignment for own batch');
SELECT pg_temp.ok((SELECT count(*) FROM attendance) = 1, 'student sees own attendance');
INSERT INTO assignment_submissions (assignment_id, student_id, answer_text, marks) VALUES
 ('33333333-0000-0000-0000-000000000001', auth.uid(), 'My answers', 10);
SELECT pg_temp.ok((SELECT marks FROM assignment_submissions) IS NULL, 'student cannot self-grade on submit');
DO $$ BEGIN
  BEGIN
    UPDATE assignment_submissions SET marks = 10;
    RAISE EXCEPTION 'FAIL: student graded own work';
  EXCEPTION WHEN insufficient_privilege THEN PERFORM pg_temp.ok(true, 'student cannot change marks'); END;
END $$;
RESET ROLE;
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000d');
SELECT pg_temp.ok((SELECT count(*) FROM assignments) = 0 AND (SELECT count(*) FROM attendance) = 0, 'other student sees nothing from another batch');
RESET ROLE;
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000b');
UPDATE assignment_submissions SET marks = 8, feedback = 'Good work', graded_by = auth.uid(), graded_at = NOW();
SELECT pg_temp.ok((SELECT marks FROM assignment_submissions) = 8, 'teacher grades submission');
RESET ROLE;

-- ===== Storage =====
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000c');
DO $$ BEGIN
  BEGIN
    INSERT INTO storage.objects (bucket_id, name) VALUES ('site-media', 'hero/x.png');
    RAISE EXCEPTION 'FAIL: student uploaded site media';
  EXCEPTION WHEN insufficient_privilege THEN PERFORM pg_temp.ok(true, 'student cannot upload website images'); END;
END $$;
INSERT INTO storage.objects (bucket_id, name) VALUES ('learning-materials', 'submissions/00000000-0000-0000-0000-00000000000c/answer.pdf');
SELECT pg_temp.ok(true, 'student uploads into own submissions folder');
RESET ROLE;
SELECT pg_temp.as_user('authenticated', '00000000-0000-0000-0000-00000000000a');
INSERT INTO storage.objects (bucket_id, name) VALUES ('site-media', 'hero/banner.webp');
SELECT pg_temp.ok(true, 'admin uploads website image (TEST 2 storage side)');
RESET ROLE;
